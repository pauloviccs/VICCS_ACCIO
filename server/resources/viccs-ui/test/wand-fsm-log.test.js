'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const uiClientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

function createFakeClock(startMs = 200000) {
    let nowMs = startMs;
    let nextId = 1;
    const timers = new Map();
    const intervals = new Map();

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

    const clearTimeoutFake = (id) => timers.delete(id);

    const setIntervalFake = (fn, ms = 180) => {
        const id = nextId++;
        intervals.set(id, { fn, ms: Math.max(1, Number(ms) || 180) });
        return id;
    };

    const clearIntervalFake = (id) => intervals.delete(id);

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

    const tickIntervals = () => {
        for (const entry of [...intervals.values()]) {
            entry.fn();
        }
    };

    return {
        FakeDate,
        setTimeout: setTimeoutFake,
        clearTimeout: clearTimeoutFake,
        setInterval: setIntervalFake,
        clearInterval: clearIntervalFake,
        advance,
        tickIntervals,
    };
}

function loadUiClientEnv({ consoleImpl = null } = {}) {
    const clock = createFakeClock();
    const events = new Map();
    const shortcuts = new Map();
    const infos = [];
    let liveEquipped = false;
    let castBasicCalls = 0;
    let equipCalls = 0;
    let unequipCalls = 0;

    const add = (map, k, fn) => {
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(fn);
    };

    const sandboxConsole = consoleImpl !== null ? consoleImpl : {
        log: () => {},
        info: (...a) => infos.push(a.join(' ')),
        warn: () => {},
        error: () => {},
    };

    const sandbox = {
        console: sandboxConsole,
        Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Error,
        Date: clock.FakeDate,
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        setInterval: clock.setInterval,
        clearInterval: clock.clearInterval,
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info: () => {}, warn: () => {}, debug: () => {}, error: () => {} }) },
                        input: {
                            controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                            shortcuts: {
                                register: (def) => {
                                    shortcuts.set(def.id, def);
                                    return () => shortcuts.delete(def.id);
                                },
                            },
                        },
                    };
                }
                if (name === 'hmp-ui') return { notify: () => {} };
                return {};
            },
        },
        Events: {
            on: (ev, fn) => add(events, ev, fn),
            emit: (ev, raw) => {
                for (const fn of events.get(ev) || []) fn(raw);
            },
            emitServer: () => {},
        },
        Web: {
            createView: () => 5,
            on: () => {},
            emit: () => {},
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Game: {
            setPauseMenuEnabled: () => {},
            setMenuPageEnabled: () => {},
            setKeySwallowed: () => {},
            areControlsLocked: () => false,
            notify: () => {},
        },
        Audio: { playSound: () => 1, setMutedEvents: () => [] },
        Fx: { spawn: () => 1, destroy: () => {} },
        Camera: { capture: () => ({ rotation: { yaw: 0 } }) },
        Spells: { _castBasic: () => { castBasicCalls += 1; return true; } },
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 200, z: 300 }),
            gameplayStat: () => 100,
            setCastingEnabled: () => {},
            wand: {
                isEquipped: () => liveEquipped,
                equip: () => { equipCalls += 1; },
                unequip: () => { unequipCalls += 1; },
            },
        },
    };

    vm.runInNewContext(uiClientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });
    for (const fn of events.get('viccs:ui:hud:meta') || []) {
        fn(JSON.stringify({ hasCharacter: true, house: 'gryffindor', name: 'Harry' }));
    }

    return {
        clock,
        shortcuts,
        infos,
        fsmLogs: () => infos.filter((line) => line.startsWith('[viccs-ui][wand-fsm] ')),
        setLiveEquipped: (v) => { liveEquipped = v; },
        getStats: () => ({ castBasicCalls, equipCalls, unequipCalls }),
        emitLocal: (ev, raw) => {
            for (const fn of events.get(ev) || []) fn(raw);
        },
    };
}

test('wand-fsm log: transições completas GUARDADA -> SACANDO -> NA_MAO -> GUARDANDO -> GUARDADA com cause/manaLocked/bt', () => {
    const env = loadUiClientEnv();
    const toggle = env.shortcuts.get('wand-equip-toggle');
    assert.ok(toggle, 'atalho wand-equip-toggle deve existir');

    toggle.handler(); // GUARDADA -> SACANDO
    env.setLiveEquipped(true);
    env.clock.tickIntervals(); // SACANDO -> NA_MAO

    env.clock.advance(400);
    toggle.handler(); // NA_MAO -> GUARDANDO
    env.setLiveEquipped(false);
    env.clock.tickIntervals(); // GUARDANDO -> GUARDADA

    const logs = env.fsmLogs();
    assert.ok(logs.some((l) => /GUARDADA -> SACANDO cause=f5 manaLocked=false bt=false/.test(l)), `faltou GUARDADA -> SACANDO: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /SACANDO -> NA_MAO cause=draw_settled manaLocked=false bt=false/.test(l)), `faltou SACANDO -> NA_MAO: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /NA_MAO -> GUARDANDO cause=f5 manaLocked=false bt=false/.test(l)), `faltou NA_MAO -> GUARDANDO: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /GUARDANDO -> GUARDADA cause=stow_settled manaLocked=false bt=false/.test(l)), `faltou GUARDANDO -> GUARDADA: ${JSON.stringify(logs)}`);
});

test('wand-fsm log: mouse1 buffered, refired (waitedMs) e expirado sem perder rastreio', () => {
    const env = loadUiClientEnv();
    const click = env.shortcuts.get('wand-basic-attack-buffer');
    assert.ok(click, 'atalho mouse1 deve existir');

    click.handler();
    env.clock.advance(250);
    env.setLiveEquipped(true);
    env.clock.tickIntervals();

    assert.equal(env.getStats().castBasicCalls, 1);
    const logs = env.fsmLogs();
    assert.ok(logs.some((l) => /cause=mouse1_buffered\b/.test(l)), `faltou mouse1_buffered: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /GUARDADA -> SACANDO cause=mouse1_buffer\b/.test(l)), `faltou mouse1_buffer draw: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /cause=mouse1_refired\b.*waitedMs=250\b/.test(l)), `faltou mouse1_refired com waitedMs=250: ${JSON.stringify(logs)}`);

    // Buffer expirado no timeout de saque
    env.setLiveEquipped(false);
    env.clock.tickIntervals();
    env.clock.advance(400);
    click.handler();
    env.clock.advance(2000);
    const afterExpire = env.fsmLogs();
    assert.ok(afterExpire.some((l) => /cause=mouse1_buffer_dropped_timeout\b/.test(l)), `faltou mouse1_buffer_dropped_timeout: ${JSON.stringify(afterExpire)}`);
});

test('wand-fsm log: BLOQUEADA_MANA com detalhe de mana/histerese, BT revert/backoff e stow_skipped_backoff', () => {
    const env = loadUiClientEnv();
    const toggle = env.shortcuts.get('wand-equip-toggle');
    env.setLiveEquipped(true);
    env.clock.tickIntervals(); // NA_MAO

    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 0, manaMax: 100 }));
    env.emitLocal('viccs:ui:wand:toggle:result', JSON.stringify({ ok: false, code: 'WAND_REVERTED', equipped: true, retryAfterMs: 1800 }));

    // Tenta guardar manualmente durante backoff
    env.clock.advance(400);
    toggle.handler();

    // Histerese abaixo de 10% mantém bloqueado; em 10% sai para GUARDADA
    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 9, manaMax: 100 }));
    env.setLiveEquipped(false);
    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 10, manaMax: 100 }));

    const logs = env.fsmLogs();
    assert.ok(logs.some((l) => /NA_MAO -> BLOQUEADA_MANA cause=mana_blocked manaLocked=true bt=false.*mana=0\.00\/100.*unlockPct=10/.test(l)), `faltou entrada BLOQUEADA_MANA detalhada: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /cause=bt_revert manaLocked=true bt=true.*backoffMs=1800/.test(l)), `faltou bt_revert com bt=true e backoffMs: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /cause=bt_backoff:/.test(l)), `faltou agendamento de backoff: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /cause=stow_skipped_backoff:/.test(l)), `faltou stow_skipped_backoff: ${JSON.stringify(logs)}`);
    assert.ok(logs.some((l) => /BLOQUEADA_MANA -> GUARDADA cause=mana_recovered manaLocked=false bt=(?:true|false).*pct=10\.0/.test(l)), `faltou saída por histerese: ${JSON.stringify(logs)}`);
});

test('wand-fsm log: zero spam no poll periódico e deduplicação de rajada em BLOQUEADA_MANA', () => {
    const env = loadUiClientEnv();
    const click = env.shortcuts.get('wand-basic-attack-buffer');
    env.clock.tickIntervals();
    const baseline = env.fsmLogs().length;

    // 50 polls estáveis não podem emitir nenhuma linha
    for (let i = 0; i < 50; i += 1) {
        env.clock.tickIntervals();
    }
    assert.equal(env.fsmLogs().length, baseline, 'poll periódico estável não deve spammar log');

    // Rajada de mana zerada + 10 cliques mouse1 na mesma janela
    env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 0, manaMax: 100 }));
    const afterLock = env.fsmLogs().length;
    for (let i = 0; i < 10; i += 1) {
        env.emitLocal('viccs:ui:wand:manaState', JSON.stringify({ locked: true, reason: 'server_mana_depleted' }));
        click.handler();
    }
    const spamAdded = env.fsmLogs().length - afterLock;
    assert.ok(spamAdded <= 2, `rajada de 10x manaState+mouse1 deve ser deduplicada (emitidas=${spamAdded}): ${JSON.stringify(env.fsmLogs().slice(afterLock))}`);

    // Após janela de dedupe (1200ms), novo clique volta a registrar
    env.clock.advance(1300);
    click.handler();
    assert.ok(env.fsmLogs().slice(afterLock).some((l) => /cause=mouse1_mana_blocked\b/.test(l) || /cause=fizzle:mana_depleted\b/.test(l)));
});

test('wand-fsm log: F5 rápido draw -> stow -> stale WAND_REVERTED registra stale_server_result_ignored sem bt_revert', () => {
    const emittedServer = [];
    const clock = createFakeClock();
    const events = new Map();
    const shortcuts = new Map();
    const infos = [];
    let liveEquipped = false;

    const add = (map, k, fn) => {
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(fn);
    };

    const sandbox = {
        console: {
            log: () => {},
            info: (...a) => infos.push(a.join(' ')),
            warn: () => {},
            error: () => {},
        },
        Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Error,
        Date: clock.FakeDate,
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        setInterval: clock.setInterval,
        clearInterval: clock.clearInterval,
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info: () => {}, warn: () => {}, debug: () => {}, error: () => {} }) },
                        input: {
                            controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                            shortcuts: {
                                register: (def) => {
                                    shortcuts.set(def.id, def);
                                    return () => shortcuts.delete(def.id);
                                },
                            },
                        },
                    };
                }
                if (name === 'hmp-ui') return { notify: () => {} };
                return {};
            },
        },
        Events: {
            on: (ev, fn) => add(events, ev, fn),
            emit: (ev, raw) => {
                for (const fn of events.get(ev) || []) fn(raw);
            },
            emitServer: (ev, raw) => emittedServer.push({ ev, data: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        },
        Web: { createView: () => 5, on: () => {}, emit: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {}, destroyView: () => {} },
        Game: { setPauseMenuEnabled: () => {}, setMenuPageEnabled: () => {}, setKeySwallowed: () => {}, areControlsLocked: () => false, notify: () => {} },
        Audio: { playSound: () => 1, setMutedEvents: () => [] },
        Fx: { spawn: () => 1, destroy: () => {} },
        Camera: { capture: () => ({ rotation: { yaw: 0 } }) },
        Spells: { _castBasic: () => true },
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 200, z: 300 }),
            gameplayStat: () => 100,
            setCastingEnabled: () => {},
            wand: {
                isEquipped: () => liveEquipped,
                equip: () => { liveEquipped = true; },
                unequip: () => { liveEquipped = false; },
            },
        },
    };

    vm.runInNewContext(uiClientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });
    for (const fn of events.get('viccs:ui:hud:meta') || []) {
        fn(JSON.stringify({ hasCharacter: true, house: 'gryffindor', name: 'Harry' }));
    }

    const f5 = shortcuts.get('wand-equip-toggle');
    f5.handler(); // draw (seq=1)
    const drawSeq = emittedServer.filter((e) => e.ev === 'viccs:ui:wand:toggle').at(-1).data.seq;
    clock.advance(601);
    f5.handler(); // stow (seq=2)
    const stowSeq = emittedServer.filter((e) => e.ev === 'viccs:ui:wand:toggle').at(-1).data.seq;
    assert.equal(stowSeq, drawSeq + 1);

    clock.advance(208);
    for (const fn of events.get('viccs:ui:wand:toggle:result') || []) {
        fn(JSON.stringify({ ok: false, code: 'WAND_REVERTED', equipped: true, desired: true, retryAfterMs: 1800, seq: drawSeq }));
    }

    const logs = infos.filter((line) => line.startsWith('[viccs-ui][wand-fsm] '));
    assert.ok(logs.some((l) => new RegExp(`cause=stale_server_result_ignored.*seq=${drawSeq}.*currentSeq=${stowSeq}`).test(l)), `faltou stale_server_result_ignored: ${JSON.stringify(logs)}`);
    assert.equal(logs.some((l) => /cause=bt_revert\b/.test(l)), false, `não deve logar bt_revert: ${JSON.stringify(logs)}`);
});

test('wand-fsm log: seguro quando console.info está ausente ou lança erro', () => {
    for (const badConsole of [undefined, {}, { info: () => { throw new Error('boom'); }, warn: () => {}, log: () => {}, error: () => {} }]) {
        const env = loadUiClientEnv({ consoleImpl: badConsole });
        const toggle = env.shortcuts.get('wand-equip-toggle');
        assert.doesNotThrow(() => {
            toggle.handler();
            env.setLiveEquipped(true);
            env.clock.tickIntervals();
            env.emitLocal('viccs:needs:state', JSON.stringify({ mana: 0, manaMax: 100 }));
            env.emitLocal('resourceStop', 'viccs-ui');
        });
    }
});
