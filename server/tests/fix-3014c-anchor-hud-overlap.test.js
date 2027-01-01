'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

test('fix-3014c: exitCreatorBackdrop sempre emite enabled:false e para creatorAnchorTimer (sem rubberband)', () => {
    const handlersSrc = fs.readFileSync(
        path.join(ROOT, 'server/resources/viccs-characters/server/handlers.js'),
        'utf8',
    );
    const fnStart = handlersSrc.indexOf('function exitCreatorBackdrop(');
    assert.ok(fnStart >= 0, 'exitCreatorBackdrop deve existir em handlers.js');
    const fnBody = handlersSrc.slice(fnStart, fnStart + 1100);
    assert.match(fnBody, /viccs:characters:creator:backdrop/);
    assert.match(fnBody, /enabled:\s*false/);
    assert.ok(
        fnBody.indexOf('enabled: false') < fnBody.indexOf('if (!state)'),
        'Deve emitir enabled:false ANTES do retorno antecipado if (!state)',
    );

    // Verifica fim-a-fim no cliente: ao receber enabled:false, limpa timer e NÃO puxa jogador ao andar > 5m
    const clientSrc = fs.readFileSync(
        path.join(ROOT, 'server/resources/viccs-characters/client/main.js'),
        'utf8',
    );
    const listeners = new Map();
    const intervals = new Map();
    let seq = 0;
    let pos = { x: 357217.12, y: -449001.59, z: -77697 };
    const sandbox = {
        Imports: { get: () => ({ input: { controls: { acquire: () => ({ release() {} }), held: () => false }, shortcuts: { register: () => () => {} } } }) },
        Events: {
            on: (name, fn) => listeners.set(name, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Web: { createView: () => 1, on: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {}, emit: () => {}, destroyView: () => {} },
        LocalPlayer: {
            getPosition: () => pos,
            setPosition: (x, y, z) => { pos = { x, y, z }; },
            setCollision: () => {},
            clearVelocity: () => {},
            resetFall: () => {},
        },
        console: { info() {}, warn() {}, error() {} },
        setInterval: (fn) => { const id = ++seq; intervals.set(id, fn); return id; },
        clearInterval: (id) => { intervals.delete(id); },
        setTimeout: () => 1,
        clearTimeout: () => {},
        Date, Math, JSON, Number, Boolean, String, Array, Object,
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-characters/client/main.js' });
    listeners.get('viccs:characters:creator:backdrop')(JSON.stringify({
        enabled: true, x: 357217.12, y: -449001.59, z: -77697,
    }));
    assert.equal(intervals.size, 1);

    listeners.get('viccs:characters:creator:backdrop')(JSON.stringify({
        enabled: false, reason: 'cancelled',
    }));
    assert.equal(intervals.size, 0, 'Deve encerrar creatorAnchorTimer imediatamente ao receber enabled:false');

    // Jogador anda/spawna a > 200m (587542.9, -632100.3, -74910) -> permanece lá
    pos = { x: 587542.9, y: -632100.3, z: -74910 };
    for (const fn of intervals.values()) fn();
    assert.equal(pos.x, 587542.9);
    assert.equal(pos.y, -632100.3);
});

test('fix-3014c: bussola sem sobreposicao de texto nos graus e minimapa-region sem estourar pilula', () => {
    const html = fs.readFileSync(path.join(ROOT, 'server/resources/viccs-ui/ui/hud/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'server/resources/viccs-ui/ui/hud/styles.css'), 'utf8');
    const app = fs.readFileSync(path.join(ROOT, 'server/resources/viccs-ui/ui/hud/app.js'), 'utf8');

    assert.match(html, /id="hud-compass-marker-pill"/);
    assert.match(app, /compassMarkerPillEl\.textContent = `\$\{labelText\} · \$\{aligned\.meters\}m`/);
    assert.doesNotMatch(app, /lbl\.className = 'hud-compass-marker-label'/);

    const markerCss = /\.hud-compass-marker\s*\{[^}]*\}/.exec(css)?.[0] || '';
    assert.match(markerCss, /top:\s*5px;/, 'Dots devem ficar na trilho superior sem cobrir os graus');

    const labelCss = /\.hud-compass-marker-label\s*\{[^}]*\}/.exec(css)?.[0] || '';
    assert.doesNotMatch(labelCss, /text-overflow\s*:\s*ellipsis/i);

    const regionCss = /\.hud-minimap-region\s*\{[^}]*\}/.exec(css)?.[0] || '';
    assert.match(regionCss, /white-space:\s*normal;/);
    assert.match(regionCss, /box-sizing:\s*border-box;/);
    assert.doesNotMatch(regionCss, /text-overflow\s*:\s*ellipsis/i);

    const mediaBlock = css.slice(css.indexOf('@media (max-width: 1480px)'));
    assert.match(mediaBlock, /\.hud-minimap-region\s*\{[^}]*max-width:\s*132px;/);
});

