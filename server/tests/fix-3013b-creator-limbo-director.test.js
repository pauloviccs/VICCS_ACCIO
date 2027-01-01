'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

test('3013b: viccs-characters/client/main.js ancora jogador no criador e impede queda infinita', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/resources/viccs-characters/client/main.js'), 'utf8');
    const listeners = new Map();
    const intervals = new Map();
    let seq = 0;
    let collision = true;
    let velCleared = 0;
    let fallReset = 0;
    let pos = { x: 587189.69, y: -632313.69, z: -74909.13 };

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
            setCollision: (v) => { collision = Boolean(v); },
            clearVelocity: () => { velCleared += 1; },
            resetFall: () => { fallReset += 1; },
        },
        console: { info() {}, warn() {}, error() {} },
        setInterval: (fn) => { const id = ++seq; intervals.set(id, fn); return id; },
        clearInterval: (id) => { intervals.delete(id); },
        setTimeout: () => 1,
        clearTimeout: () => {},
        Date, Math, JSON, Number, Boolean, String, Array, Object,
    };

    vm.runInNewContext(src, sandbox, { filename: 'viccs-characters/client/main.js' });
    assert.ok(listeners.has('viccs:characters:creator:backdrop'));

    listeners.get('viccs:characters:creator:backdrop')(JSON.stringify({
        enabled: true, x: 587189.69, y: -632313.69, z: -74909.13,
    }));
    assert.equal(collision, true, 'Deve manter colisao LIGADA durante criador para evitar MOVE_Falling');
    assert.ok(velCleared >= 1 && fallReset >= 1, 'Deve limpar velocidade e resetar queda');
    assert.equal(intervals.size, 1, 'Deve manter guarda de limbo ativa');

    // Enquanto esta no chao normal (pequeno ajuste de ground-snap), NAO reposiciona
    pos = { x: 587189.69, y: -632313.69, z: -74930.0 };
    for (const fn of intervals.values()) fn();
    assert.equal(pos.z, -74930.0, 'Nao deve interromper personagem apoiado no chao');

    // Simula queda real abaixo do piso (-5000 cm) -> resgata acima do piso mantendo colisao
    pos = { x: 587189.69, y: -632313.69, z: -79909.13 };
    for (const fn of intervals.values()) fn();
    assert.equal(pos.z, -74909.13 + 25, 'Deve repuxar jogador acima do piso ao cair no limbo');
    assert.equal(collision, true, 'Deve manter colisao ligada apos resgate');

    // Sai do criador -> restaura colisao e limpa timer
    listeners.get('viccs:characters:creator:backdrop')(JSON.stringify({ enabled: false }));
    assert.equal(collision, true, 'Deve manter colisao ativa ao sair');
    assert.equal(intervals.size, 0, 'Deve encerrar timer da ancora');
});

test('3013b: viccs-admin/package.json declara export directorCam', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/resources/viccs-admin/package.json'), 'utf8'));
    assert.ok(pkg.mafiahub.exports.includes('directorCam'));
});

test('3013b: Director Cam emite hideHud em directorState e sai ao pressionar ESC', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/resources/viccs-admin/client/main.js'), 'utf8');
    const listeners = new Map();
    const shortcuts = [];
    const emittedLocal = [];
    const emittedServer = [];

    const sandbox = {
        Imports: {
            get: () => ({
                input: {
                    controls: { acquire: () => ({ release() {} }), held: () => false },
                    shortcuts: { register: (cfg) => { shortcuts.push(cfg); return () => {}; } },
                },
            }),
        },
        Events: {
            on: (name, fn) => listeners.set(name, fn),
            emit: (name, data) => emittedLocal.push({ name, data }),
            emitServer: (name, data) => emittedServer.push({ name, data }),
        },
        Web: { createView: () => 1, on: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {}, emit: () => {}, destroyView: () => {} },
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 200, z: 300 }),
            getControlRotation: () => ({ pitch: 0, yaw: 0 }),
            setVisibility: () => {},
            setCollision: () => {},
            resetFall: () => {},
            clearVelocity: () => {},
            setPosition: () => {},
            stateInfo: { setInvulnerableToDamage: () => {}, setGodMode: () => {} },
        },
        Game: { areControlsLocked: () => true, setHudVisible: () => {}, notify: () => {} },
        Camera: {
            capture: () => ({ position: { x: 100, y: 200, z: 300 }, rotation: { pitch: 0, yaw: 0 }, lens: { fov: 75 } }),
            activate: () => {}, setPose: () => {}, restore: () => {}, clearLookAt: () => {},
        },
        Key: { isDown: () => false },
        console: { info() {}, warn() {}, error() {} },
        setInterval: () => 1, clearInterval: () => {},
        setTimeout: () => 1, clearTimeout: () => {},
        Date, Math, JSON, Number, Boolean, String, Array, Object,
    };

    vm.runInNewContext(src, sandbox, { filename: 'viccs-admin/client/main.js' });
    listeners.get('viccs:admin:permissions')(JSON.stringify({ allowed: true, roleKey: 'super_admin', capabilities: ['*'] }));
    listeners.get('viccs:admin:director')(JSON.stringify({ enabled: true, hideHud: true }));
    assert.ok(
        emittedLocal.some((e) => e.name === 'viccs:admin:directorState' && JSON.parse(e.data).active === true && JSON.parse(e.data).hideHud === true),
        'Deve emitir hideHud: true no directorState',
    );

    const escDirector = shortcuts.find((s) => s.id === 'director-cam-esc-exit' && s.key === 'escape');
    assert.ok(escDirector, 'Deve registrar atalho escape director-cam-esc-exit');
    assert.equal(escDirector.when(), true, 'Atalho ESC deve estar ativo durante Director Cam');

    escDirector.handler();
    assert.ok(
        emittedLocal.some((e) => e.name === 'viccs:admin:directorState' && JSON.parse(e.data).active === false && JSON.parse(e.data).hideHud === false),
        'ESC deve desligar Director Cam e restaurar HUD',
    );
    assert.ok(
        emittedServer.some((e) => e.name === 'viccs:admin:panelAction' && JSON.parse(e.data).action === 'toggle-director' && JSON.parse(e.data).enabled === false && JSON.parse(e.data).reason === 'esc_key'),
        'ESC deve sincronizar desligamento no servidor',
    );
});

test('3013b: viccs-ui/client/main.js oculta HUD CEF e nativa quando directorState hideHud=true', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/resources/viccs-ui/client/main.js'), 'utf8');
    assert.match(src, /let directorHudHidden = false;/);
    assert.match(src, /if \(logoutWakeInProgress \|\| directorHudHidden\) return false;/);
    assert.match(src, /const hideHud = Boolean\(active && parsed\?\.hideHud\);/);
    assert.match(src, /setBookHudHidden\(hideHud\);/);
    assert.match(src, /hideHudViewNow\(true\);/);
});

test('3013b: creator remove categoria/badges artificiais de Mod e integra opcoes como nativas', () => {
    const html = fs.readFileSync(path.join(ROOT, 'server/resources/hmp-characters/dist/creator.html'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'server/resources/hmp-characters/dist/creator.js'), 'utf8');
    assert.doesNotMatch(html, /data-tax-chip="mod"/);
    assert.doesNotMatch(html, /data-tax-chip="vanilla"/);
    assert.doesNotMatch(js, /tile-btn \$\{item\.origin === 'mod'/);
});

test('3013b: mods-registry.default.json possui 15 mods verificados sem BOM (incluindo WCRP, MM Hair e MoreHairColors)', () => {
    const raw = fs.readFileSync(path.join(ROOT, 'server/resources/viccs-core/config/mods-registry.default.json'));
    assert.notEqual(raw[0], 0xef, 'mods-registry.default.json nao deve ter BOM');
    const reg = JSON.parse(raw.toString('utf8'));
    assert.equal(reg.loadOrder.length, 15);
    const ids = new Set(reg.loadOrder.map((m) => String(m.modId)));
    for (const id of ['1197646', '1840142', '1859739', '1891638', '1894554', '1889372', '1867833', '1130295', '1897641', '1116261', '1494999', '1901829', '1400730', '1892481', '1833904']) {
        assert.ok(ids.has(id), `Mod verificado ausente: ${id}`);
    }
});

