'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const creator = require(path.join(ROOT, 'server/resources/hmp-characters/dist/creator.js'));

test('3013d: resolvePaletteSwatch nunca recicla cores modulo palette.length', () => {
    const sec = { key: 'hairColour', label: 'Cor do Cabelo' };
    const palette = creator.PALETTES.hairColour;
    assert.equal(palette.length, 32);

    // Dentro da paleta base -> cor base exata
    const base = creator.resolvePaletteSwatch(sec, 1, 'Hair_Base_01', palette);
    assert.equal(base.mode, 'base');
    assert.equal(base.color, palette[0]);

    // Indice 49 (o caso real do bug: mostrava cinza claro palette[16] mas aplicava vermelho!)
    const extra = creator.resolvePaletteSwatch(sec, 49, 'MoreHair_Red_49', palette);
    assert.equal(extra.mode, 'indexed');
    assert.equal(extra.color, null);
    assert.equal(extra.label, '#49');
    assert.ok(extra.title.includes('MoreHair_Red_49'));

    // Quando o metadado trouxer hex real -> usa hex exato
    const exact = creator.resolvePaletteSwatch(sec, 50, { id: 'Custom_50', hex: '#b8251e' }, palette);
    assert.equal(exact.mode, 'exact');
    assert.equal(exact.color, '#b8251e');
});

test('3013d: creator.js remove reciclagem modulo e define brightness padrao ensolarado', () => {
    const js = fs.readFileSync(path.join(ROOT, 'server/resources/hmp-characters/dist/creator.js'), 'utf8');
    assert.doesNotMatch(js, /palette\[\(i\s*-\s*1\)\s*%\s*palette\.length\]/);
    assert.match(js, /brightness:\s*42,/);
    assert.match(js, /daylight:\s*true,/);
});

test('3013d: client.js aplica iluminacao solar local sem alterar relogio global do servidor', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/resources/hmp-characters/dist/client.js'), 'utf8');
    assert.match(src, /baseBias = alwaysDay \? 1\.65 : -0\.1;/);
    assert.match(src, /sceneColorTint = \{ r: 1\.04, g: 1\.01, b: 0\.95 \}/);
    assert.doesNotMatch(src, /hmp-world.*setTime/);
});

test('3013d: creator.html estiliza swatch-chip.is-indexed sem backdrop-filter nem ellipsis', () => {
    const html = fs.readFileSync(path.join(ROOT, 'server/resources/hmp-characters/dist/creator.html'), 'utf8');
    assert.match(html, /\.swatch-chip\.is-indexed/);
    assert.doesNotMatch(html, /backdrop-filter/i);
    assert.doesNotMatch(html, /text-overflow\s*:\s*ellipsis/i);
});

