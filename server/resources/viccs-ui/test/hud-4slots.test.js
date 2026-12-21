'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('viccs-ui HUD fallback de feitiços usa 4 slots nativos sem alterar editorMaxSlots (presets de HUD)', () => {
    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');

    // Preset de layout da HUD permanece intocado (nao e slot de magia)
    assert.match(hudApp, /let editorMaxSlots = 5;/);

    // Fallback de spells em renderSpells tem exatamente 4 slots (1..4) e fatia payloads antigos em 4
    assert.match(hudApp, /const MAX_SPELL_SLOTS = 4;/);
    assert.match(hudApp, /spellsData\.slots\.slice\(0, MAX_SPELL_SLOTS\)/);
    assert.doesNotMatch(hudApp, /\{\s*slot:\s*5,\s*empty:\s*true\s*\}/);

    // Comentarios atualizados para 4 espacos
    assert.match(hudHtml, /Barra de 4 Espaços de Magias/);
    assert.doesNotMatch(hudHtml, /Barra de 5 Espaços de Magias/);
    assert.match(hudCss, /Magias \(4 Espaços\)/);
    assert.doesNotMatch(hudCss, /Magias \(5 Espaços\)/);
});
