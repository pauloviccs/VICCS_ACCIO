'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createCalendarService } = require('../resources/viccs-core/server/calendarService');

const REPO_ROOT = path.resolve(__dirname, '../..');
const noopLogger = { info() {}, warn() {}, error() {}, debug() {} };

function withTempDir(fn) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'accio-cal-tick-'));
    return Promise.resolve()
        .then(() => fn(tmpDir))
        .finally(() => {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        });
}

test('tick fallback sem worldClock: acumula frações, não spamma segundos, emite ao virar minuto', () => withTempDir((tmpDir) => {
    let fakeNow = 0;
    const setTimeCalls = [];
    const emitted = [];

    const cal = createCalendarService({
        nativeWorld: {
            setTime: (h, m, s) => { setTimeCalls.push([h, m, s]); return true; },
            setDate: () => true,
            setSeason: () => true,
            setDecor: () => true,
            setWeather: () => true,
            setTimeScale: () => true,
        },
        events: { emit: (ev, data) => emitted.push({ ev, data }) },
        overridesDir: tmpDir,
        logger: noopLogger,
        now: () => fakeNow,
        tickIntervalMs: 60000,
    });

    cal.start();
    setTimeCalls.length = 0;
    emitted.length = 0;

    // Acúmulo fracionário: 0.4s + 0.6s = 1s (sem emitir, sem setTime)
    fakeNow = 400;
    let st = cal.tick();
    assert.equal(st.hour, 9);
    assert.equal(st.minute, 0);
    assert.equal(st.second, 0);

    fakeNow = 1000;
    st = cal.tick();
    assert.equal(st.second, 1);
    assert.equal(setTimeCalls.length, 0);
    assert.equal(emitted.length, 0);

    // 59s acumulados (ainda 09:00:59) -> zero emissão / zero setTime
    fakeNow = 59000;
    st = cal.tick();
    assert.equal(st.minute, 0);
    assert.equal(st.second, 59);
    assert.equal(setTimeCalls.length, 0);
    assert.equal(emitted.length, 0);

    // +1s -> 09:01:00 -> deve emitir viccs:calendar:changed e chamar setTime(9, 1, 0)
    fakeNow = 60000;
    st = cal.tick();
    assert.equal(st.hour, 9);
    assert.equal(st.minute, 1);
    assert.equal(st.second, 0);
    assert.deepEqual(setTimeCalls, [[9, 1, 0]]);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].ev, 'viccs:calendar:changed');
    assert.equal(emitted[0].data.hour, 9);
    assert.equal(emitted[0].data.minute, 1);

    cal.stop();
}));

test('tick fallback com world.environment.state() congelado e com espelhamento de setTime', () => withTempDir((tmpDir) => {
    // Caso 1: engine ignora setTime e fica congelada em 09:00:00
    let fakeNow = 1000;
    const frozenCalls = [];
    const frozenEmits = [];
    const calFrozen = createCalendarService({
        world: {
            environment: {
                state: () => ({ hour: 9, minute: 0, second: 0 }),
                setTime: (h, m, s) => { frozenCalls.push([h, m, s]); return true; },
            },
        },
        events: { emit: (ev, data) => frozenEmits.push({ ev, data }) },
        overridesDir: tmpDir,
        logger: noopLogger,
        now: () => fakeNow,
        tickIntervalMs: 60000,
    });
    calFrozen.start();
    frozenCalls.length = 0;

    fakeNow += 60000;
    let st = calFrozen.tick();
    assert.equal(st.hour, 9);
    assert.equal(st.minute, 1);
    assert.equal(frozenCalls.length, 1);
    assert.equal(frozenEmits.length, 1);

    fakeNow += 60000;
    st = calFrozen.tick();
    assert.equal(st.hour, 9);
    assert.equal(st.minute, 2);
    assert.equal(frozenCalls.length, 2);
    assert.equal(frozenEmits.length, 2);
    calFrozen.stop();

    // Caso 2: engine espelha setTime mas não tem ticker próprio
    const mirrored = { hour: 9, minute: 0, second: 0 };
    const mirrorEmits = [];
    fakeNow = 1000;
    const calMirror = createCalendarService({
        world: {
            environment: {
                state: () => ({ ...mirrored }),
                setTime: (h, m, s) => {
                    mirrored.hour = h;
                    mirrored.minute = m;
                    mirrored.second = s;
                    return true;
                },
            },
        },
        events: { emit: (ev, data) => mirrorEmits.push({ ev, data }) },
        overridesDir: tmpDir,
        logger: noopLogger,
        now: () => fakeNow,
        tickIntervalMs: 60000,
    });
    calMirror.start();
    fakeNow += 60000;
    st = calMirror.tick();
    assert.equal(st.minute, 1);
    fakeNow += 60000;
    st = calMirror.tick();
    assert.equal(st.minute, 2);
    assert.equal(mirrorEmits.length, 2);
    calMirror.stop();
}));

test('tick sincroniza worldClock em movimento, vira meia-noite e muda dayPhase', () => withTempDir((tmpDir) => {
    let fakeNow = 0;
    const engineClock = { hour: 9, minute: 0, second: 0 };
    const emitted = [];
    const cal = createCalendarService({
        world: {
            environment: {
                state: () => ({ ...engineClock }),
                setTime: (h, m, s) => {
                    engineClock.hour = h;
                    engineClock.minute = m;
                    engineClock.second = s;
                    return true;
                },
            },
        },
        events: { emit: (ev, data) => emitted.push({ ev, data }) },
        overridesDir: tmpDir,
        logger: noopLogger,
        now: () => fakeNow,
        tickIntervalMs: 60000,
    });
    cal.start();
    emitted.length = 0;

    // Avanço externo para dusk (18:00)
    engineClock.hour = 18;
    engineClock.minute = 0;
    let st = cal.tick();
    assert.equal(st.hour, 18);
    assert.equal(st.dayPhase, 'dusk');
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].data.dayPhase, 'dusk');

    // Avanço externo para 23:55
    engineClock.hour = 23;
    engineClock.minute = 55;
    st = cal.tick();
    assert.equal(st.hour, 23);
    assert.equal(st.dayPhase, 'night');

    // Virada de meia-noite externa (23 -> 0) avança 1 dia
    engineClock.hour = 0;
    engineClock.minute = 5;
    st = cal.tick();
    assert.equal(st.day, 2);
    assert.equal(st.hour, 0);
    assert.equal(st.minute, 5);

    // Virada de meia-noite via fallback interno (23:59:30 + 60s -> dia 3 00:00:30)
    cal.setDate({ year: 2000, month: 12, day: 2, hour: 23, minute: 59, second: 30 });
    engineClock.hour = 23;
    engineClock.minute = 59;
    engineClock.second = 30;
    fakeNow += 60000;
    st = cal.tick();
    assert.equal(st.day, 3);
    assert.equal(st.hour, 0);
    assert.equal(st.minute, 0);
    assert.equal(st.second, 30);

    cal.stop();
}));

test('timeScale=0 congela fallback; setDate e hydrateFromWorldState resetam acumulador', () => withTempDir((tmpDir) => {
    let fakeNow = 0;
    const calPaused = createCalendarService({
        defaults: { timeScale: 0 },
        overridesDir: tmpDir,
        logger: noopLogger,
        now: () => fakeNow,
        tickIntervalMs: 60000,
    });
    calPaused.start();
    fakeNow = 120000;
    const pausedState = calPaused.tick();
    assert.equal(pausedState.hour, 9);
    assert.equal(pausedState.minute, 0);
    assert.equal(pausedState.second, 0);
    calPaused.stop();

    // setDate deve resetar lastTickAtMs e accumulatedSeconds para evitar salto brusco
    fakeNow = 0;
    const calReset = createCalendarService({
        overridesDir: tmpDir,
        logger: noopLogger,
        now: () => fakeNow,
        tickIntervalMs: 60000,
    });
    calReset.start();
    fakeNow = 500000;
    calReset.setDate({ year: 2000, month: 12, day: 1, hour: 12, minute: 0, second: 0 });
    fakeNow = 505000;
    let st = calReset.tick();
    assert.equal(st.hour, 12);
    assert.equal(st.minute, 0);
    assert.equal(st.second, 5);
    calReset.stop();

    // Hydrate do worldState deve resetar lastTickAtMs e acumulador
    const store = new Map([
        ['date', JSON.stringify({ y: 2001, m: 1, d: 5, sn: 1 })],
        ['time', JSON.stringify({ h: 14, m: 30, s: 0, ts: 1 })],
    ]);
    fakeNow = 1000000;
    const calHydrate = createCalendarService({
        worldState: {
            systems: { register: () => {}, has: () => true },
            state: {
                get: (_sys, key) => store.get(key) || null,
                set: (_sys, key, val) => store.set(key, val),
            },
        },
        overridesDir: tmpDir,
        logger: noopLogger,
        now: () => fakeNow,
        tickIntervalMs: 60000,
    });
    calHydrate.start();
    fakeNow = 1005000;
    st = calHydrate.tick();
    assert.equal(st.year, 2001);
    assert.equal(st.month, 1);
    assert.equal(st.day, 5);
    assert.equal(st.hour, 14);
    assert.equal(st.minute, 30);
    assert.equal(st.second, 5);
    calHydrate.stop();
}));

test('start agenda tickTimer automático e stop cancela o timer', async () => {
    await withTempDir(async (tmpDir) => {
        let ticks = 0;
        const origNow = Date.now();
        const emitted = [];
        const cal = createCalendarService({
            defaults: { timeScale: 600 }, // 100ms real = 60s in-game
            events: { emit: (ev, data) => emitted.push({ ev, data }) },
            overridesDir: tmpDir,
            logger: noopLogger,
            now: () => origNow + (++ticks) * 100,
            tickIntervalMs: 50,
        });

        cal.start();
        await new Promise((resolve) => setTimeout(resolve, 180));
        cal.stop();

        const afterStop = cal.getState();
        const emitsAtStop = emitted.length;
        assert.ok(emitsAtStop >= 1, `Esperava >= 1 emissão automática, recebeu ${emitsAtStop}`);
        assert.ok(afterStop.hour > 9 || afterStop.minute > 0, 'Relógio deveria ter avançado automaticamente');

        await new Promise((resolve) => setTimeout(resolve, 120));
        assert.equal(emitted.length, emitsAtStop, 'stop() deve cancelar tickTimer');
    });
});

test('server/data/hmp-world.json está alinhado com o default de calendarService', () => {
    const hmp = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'server/data/hmp-world.json'), 'utf8'));
    assert.deepEqual(hmp.environment.date, { day: 1, month: 12, year: 2000 });
    assert.equal(hmp.environment.season, 'winter');
    assert.deepEqual(hmp.environment.time, { hour: 9, minute: 0, second: 0, scale: 1 });
    assert.equal(hmp.environment.weather, 'Clear');
    assert.ok(hmp.policy && typeof hmp.policy === 'object');
});
