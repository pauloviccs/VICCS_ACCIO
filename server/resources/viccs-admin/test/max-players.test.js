'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resolveServerMaxPlayers } = require('../server/service');

test('v1.20.3 resolveServerMaxPlayers lê ExecutionEnvironment.maxPlayers com fallback seguro', () => {
    assert.equal(resolveServerMaxPlayers({ maxPlayers: 128 }), 128);
    assert.equal(resolveServerMaxPlayers({ maxPlayers: 64.9 }), 64);
    assert.equal(resolveServerMaxPlayers({ maxPlayers: '32' }), 32);
    assert.equal(resolveServerMaxPlayers({ maxPlayers: 0 }), null);
    assert.equal(resolveServerMaxPlayers({ maxPlayers: -4 }), null);
    assert.equal(resolveServerMaxPlayers({ maxPlayers: Number.NaN }), null);
    assert.equal(resolveServerMaxPlayers({}), null);
    assert.equal(resolveServerMaxPlayers(null), null);
});

test('v1.20.3 server.json e server.example.json declaram limites explícitos max-script-*', () => {
    const serverDir = path.resolve(__dirname, '..', '..', '..');
    for (const file of ['server.json', 'server.example.json']) {
        const cfg = JSON.parse(fs.readFileSync(path.join(serverDir, file), 'utf8'));
        assert.equal(cfg['max-script-ms'], 10000, `${file}: max-script-ms`);
        assert.equal(cfg['max-script-heap-mb'], 1024, `${file}: max-script-heap-mb`);
        assert.equal(cfg['max-script-workers'], 64, `${file}: max-script-workers`);
    }
});

test('v1.20.3 painel F4 integra maxPlayers no servidor e na UI com fallback', () => {
    const serverMain = fs.readFileSync(path.resolve(__dirname, '..', 'server', 'main.js'), 'utf8');
    const panelApp = fs.readFileSync(path.resolve(__dirname, '..', 'ui', 'panel', 'app.js'), 'utf8');
    assert.match(serverMain, /maxPlayers:\s*resolveServerMaxPlayers\(\)/);
    assert.match(panelApp, /jogador\(es\) online/);
    assert.match(panelApp, /\$\{players\.length\}\/\$\{maxPlayers\}/);
});

