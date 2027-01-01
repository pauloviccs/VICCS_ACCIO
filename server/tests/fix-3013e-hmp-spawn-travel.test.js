'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

test('3013e: hmp-spawn/dist/server.js normaliza status objeto/booleano e evita falso positivo quando ja chegou no mapa', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/resources/hmp-spawn/dist/server.js'), 'utf8');
    assert.match(src, /const unwrapped = status && typeof status === "object" \? status\.status : status;/);
    assert.match(src, /const alreadyArrived = Boolean\(observedPre && context\.location && matchesContext\(player, context\.location, false\)\);/);
    assert.match(src, /const statusOk = normalizedStatus === 0 \|\| normalizedStatus === 1 \|\| alreadyArrived;/);
    assert.match(src, /Cross-map spawn failed for #/);
});

test('3013e: client/logs/ArcaneMP.log evidencia 16 mods montados (sem falso erro de mod)', () => {
    const logPath = path.join(ROOT, 'client/logs/ArcaneMP.log');
    if (!fs.existsSync(logPath)) return;
    const text = fs.readFileSync(logPath, 'utf8');
    assert.match(text, /allow=16/);
    assert.match(text, /request 6 settled in 'Sil_LondonDungeon_DungeonMap'/);
});

