'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CLIENT_MAIN_PATH = path.resolve(__dirname, '..', 'client', 'main.js');
const CLIENT_SOURCE = fs.readFileSync(CLIENT_MAIN_PATH, 'utf8');

function extractFunctionSource(source, name) {
    const marker = `function ${name}(`;
    const start = source.indexOf(marker);
    assert.notEqual(start, -1, `Função ${name} não encontrada em viccs-ui/client/main.js`);
    let i = source.indexOf('{', start);
    assert.notEqual(i, -1);
    let depth = 0;
    for (; i < source.length; i += 1) {
        const ch = source[i];
        if (ch === '{') depth += 1;
        else if (ch === '}') {
            depth -= 1;
            if (depth === 0) return source.slice(start, i + 1);
        }
    }
    throw new Error(`Bloco não fechado para ${name}`);
}

test('v1.20.3 clearSeatingTimers chama Key.unbind com (key, state, handler) e avisa em erro', () => {
    const fnSource = extractFunctionSource(CLIENT_SOURCE, 'clearSeatingTimers');
    const unbindCalls = [];
    const warnings = [];
    let disposerCalls = 0;

    const ctx = {
        clearTimeout: () => {},
        clearInterval: () => {},
        Key: {
            unbind(key, state, handler) {
                unbindCalls.push({ key, state, handler });
                if (key === 'throw_key') {
                    throw new Error('boom unbind');
                }
            },
        },
        console: {
            warn(msg) {
                warnings.push(String(msg));
            },
        },
    };
    vm.createContext(ctx);
    vm.runInContext(`${fnSource}\nthis.clearSeatingTimers = clearSeatingTimers;`, ctx);

    const h1 = () => {};
    const h2 = () => {};
    const h3 = () => {};
    const state = {
        enterTimer: null,
        exitTimer: null,
        pollTimer: null,
        standKeyBinds: [
            { key: 'space', state: 'down', fn: h1 },
            { key: 'escape', state: undefined, fn: h2 },
            { key: 'throw_key', state: 'down', fn: h3 },
            () => {
                disposerCalls += 1;
            },
        ],
    };

    ctx.clearSeatingTimers(state);

    assert.equal(disposerCalls, 1);
    assert.equal(state.standKeyBinds.length, 0);
    assert.deepEqual(
        unbindCalls.map((c) => [c.key, c.state, typeof c.handler]),
        [
            ['space', 'down', 'function'],
            ['escape', undefined, 'function'],
            ['throw_key', 'down', 'function'],
        ]
    );
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /throw_key/);
    assert.match(warnings[0], /boom unbind/);
});

test('v1.20.3 viccs-ui/client/main.js guarda key+state+fn no bind de assentos e deduplica bootstrap no worldReady', () => {
    assert.match(
        CLIENT_SOURCE,
        /state\.standKeyBinds\.push\(typeof res === 'function' \? res : \{ key: k, state: 'down', fn: onStandKeyEvent \}\)/
    );
    assert.match(
        CLIENT_SOURCE,
        /state\.standKeyBinds\.push\(typeof res === 'function' \? res : \{ key: k, state: undefined, fn: onStandKeyEvent \}\)/
    );
    assert.doesNotMatch(CLIENT_SOURCE, /Key\.unbind\(entry\.key,\s*entry\.fn\)/);

    const expectedEvents = [
        'viccs:ui:crosshair:request',
        'viccs:npcs:nametags:request',
        'viccs:ui:worldmap:request',
        'viccs:ui:worldmap:npcs:request',
    ];
    for (const ev of expectedEvents) {
        const matches = CLIENT_SOURCE.match(new RegExp(`emitServer\\('${ev}'`, 'g')) || [];
        // worldmap:request também é chamado ao abrir o mapa (1x extra)
        const expectedCount = ev === 'viccs:ui:worldmap:request' ? 2 : 1;
        assert.equal(matches.length, expectedCount, `Contagem inesperada de emitServer('${ev}')`);
    }

    assert.match(CLIENT_SOURCE, /let worldReadyBootstrapSent = false;/);
    assert.match(CLIENT_SOURCE, /if \(!worldReadyBootstrapSent\)/);
});

