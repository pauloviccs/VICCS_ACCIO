'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveAnimationTickMs } = require('../server/npcs');

test('v1.20.3 resolveAnimationTickMs respeita padrão de 500ms sem clamp invertido em 250ms', () => {
    assert.equal(resolveAnimationTickMs({}), 500);
    assert.equal(resolveAnimationTickMs({ npc: {} }), 500);
    assert.equal(resolveAnimationTickMs({ npc: { animationTickMs: 0 } }), 500);
    assert.equal(resolveAnimationTickMs({ npc: { animationTickMs: -10 } }), 500);
    assert.equal(resolveAnimationTickMs({ npc: { animationTickMs: 'invalido' } }), 500);
    assert.equal(resolveAnimationTickMs({ npc: { animationTickMs: 500 } }), 500);
    assert.equal(resolveAnimationTickMs({ npc: { animationTickMs: 750 } }), 750);
    assert.equal(resolveAnimationTickMs({ npc: { animationTickMs: 50 } }), 150);
    assert.equal(resolveAnimationTickMs({ npc: { animationTickMs: 99999 } }), 5000);
});

