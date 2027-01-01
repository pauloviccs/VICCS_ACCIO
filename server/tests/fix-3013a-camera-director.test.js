// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Frente C (1.20.3.0.0.13a)
// Primeira pessoa nativa polida + Aba Director Cam no Painel F4
// Arquivo: server/tests/fix-3013a-camera-director.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
    MIN_DISTANCE_SCALE,
    MAX_DISTANCE_SCALE,
    MIN_FOV,
    MAX_FOV,
    DISTANCE_PRESETS,
    CAMERA_PRESETS,
    clampDistanceScale,
    clampFov,
    createCameraController,
} = require('../resources/viccs-ui/client/camera-controller');

const ROOT = path.resolve(__dirname, '..');
const PANEL_HTML_PATH = path.join(ROOT, 'resources', 'viccs-admin', 'ui', 'panel', 'index.html');
const PANEL_JS_PATH = path.join(ROOT, 'resources', 'viccs-admin', 'ui', 'panel', 'app.js');
const PANEL_CSS_PATH = path.join(ROOT, 'resources', 'viccs-admin', 'ui', 'panel', 'styles.css');
const ADMIN_CLIENT_PATH = path.join(ROOT, 'resources', 'viccs-admin', 'client', 'main.js');
const ADMIN_SERVER_PATH = path.join(ROOT, 'resources', 'viccs-admin', 'server', 'main.js');
const CAMERA_CTRL_PATH = path.join(ROOT, 'resources', 'viccs-ui', 'client', 'camera-controller.js');

function readText(filePath) {
    return fs.readFileSync(filePath, 'utf8');
}

// ── 1. camera-controller: compatibilidade + novos recursos ──────
test('1. camera-controller preserva DISTANCE_PRESETS e expoe CAMERA_PRESETS com first_person_clean', () => {
    assert.equal(MIN_DISTANCE_SCALE, 0.5);
    assert.equal(MAX_DISTANCE_SCALE, 4.0);
    assert.equal(MIN_FOV, 30);
    assert.equal(MAX_FOV, 120);
    assert.equal(clampDistanceScale(99), 4.0);
    assert.equal(clampFov(10), 30);
    assert.equal(clampFov(150), 120);
    assert.equal(clampFov('invalido'), 75);

    assert.ok(DISTANCE_PRESETS.some((p) => p.id === 'wide'));
    const fpClean = CAMERA_PRESETS.find((p) => p.id === 'first_person_clean');
    assert.ok(fpClean, 'CAMERA_PRESETS deve conter first_person_clean');
    assert.equal(fpClean.firstPerson, true);
    assert.equal(fpClean.smooth, false);

    for (const id of ['portrait', 'medium', 'aerial', 'duel']) {
        assert.ok(CAMERA_PRESETS.some((p) => p.id === id), `CAMERA_PRESETS deve conter preset ${id}`);
    }
});

test('2. camera-controller bloqueia conflito entre 1a pessoa (F7) e Director Cam (F4)', () => {
    let fp = false;
    let scale = 1.0;
    let fov = 75;
    let smooth = true;

    const ctrl = createCameraController({
        cameraApi: {
            getFirstPerson: () => fp,
            setFirstPerson: (v) => { fp = Boolean(v); },
            setDistanceScale: (s) => { scale = s; },
            getFov: () => fov,
            setFov: (f) => { fov = f; },
            setSmoothing: (s) => { smooth = Boolean(s); },
        },
    });

    assert.equal(ctrl.isDirectorActive(), false);
    assert.equal(ctrl.isSmoothEnabled(), true);

    const fpOn = ctrl.toggleFirstPerson();
    assert.equal(fpOn.ok, true);
    assert.equal(fpOn.firstPerson, true);

    // Ativa Director Cam -> impede F7 e presets de brigarem com a câmera
    const dirOn = ctrl.setDirectorActive(true);
    assert.equal(dirOn.ok, true);
    assert.equal(ctrl.isDirectorActive(), true);
    assert.equal(dirOn.directorActive, true);

    const blockedToggle = ctrl.toggleFirstPerson();
    assert.equal(blockedToggle.ok, false);
    assert.equal(blockedToggle.reason, 'director_cam_active');
    assert.equal(fp, true, 'Estado nativo não deve ser mutado enquanto Director Cam está ativa');

    const blockedSetFp = ctrl.setFirstPerson(false);
    assert.equal(blockedSetFp.ok, false);
    assert.equal(blockedSetFp.reason, 'director_cam_active');

    const blockedDist = ctrl.setDistanceScale(2.5);
    assert.equal(blockedDist.ok, false);
    assert.equal(blockedDist.reason, 'director_cam_active');
    assert.equal(scale, 1.0);

    const blockedPreset = ctrl.applyPreset('wide');
    assert.equal(blockedPreset.ok, false);
    assert.equal(blockedPreset.reason, 'director_cam_active');

    // Libera Director Cam -> controles voltam a funcionar
    const dirOff = ctrl.setDirectorActive(false);
    assert.equal(dirOff.ok, true);
    assert.equal(ctrl.isDirectorActive(), false);

    const cleanRes = ctrl.applyPreset('first_person_clean');
    assert.equal(cleanRes.ok, true);
    assert.equal(fp, true);
    assert.equal(smooth, false);
    assert.equal(fov, 82);

    const wideRes = ctrl.applyPreset('wide');
    assert.equal(wideRes.ok, true);
    assert.equal(fp, false);
    assert.equal(scale, 1.8);
    assert.equal(smooth, true);
});

test('3. camera-controller faz fallback gracioso quando Camera.setFov nao existe', () => {
    const warnings = [];
    const ctrl = createCameraController({
        cameraApi: {
            getFirstPerson: () => false,
            setFirstPerson: () => {},
        },
        logger: {
            info() {},
            debug() {},
            warn: (msg) => warnings.push(msg),
        },
    });

    assert.equal(ctrl.supportsFov(), false);
    const res = ctrl.setFov(50);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'fov_unsupported');
    assert.equal(res.fovSupported, false);
    assert.equal(res.fov, 50, 'Deve manter ultimo FOV solicitado para referencia');
    assert.ok(warnings.some((w) => w.includes('setFov')));

    const smoothRes = ctrl.setSmoothEnabled(false);
    assert.equal(smoothRes.ok, true);
    assert.equal(ctrl.isSmoothEnabled(), false);
});

// ── 2. UI Painel Admin F4 (HTML / JS / CSS) ─────────────────────
test('4. UI F4 possui aba Director Cam com controles obrigatorios e presets cinematograficos', () => {
    const html = readText(PANEL_HTML_PATH);
    const js = readText(PANEL_JS_PATH);

    assert.match(html, /data-tab="director"/);
    assert.match(html, /id="tab-director"/);
    assert.match(html, /data-cap="admin\.director_cam"/);

    for (const id of [
        'badge-director',
        'btn-toggle-director',
        'director-fov-warning',
        'inp-director-fov',
        'inp-director-speed',
        'inp-director-smoothing',
        'chk-director-hide-hud',
        'chk-director-invisible',
        'chk-director-lock-target',
        'sel-director-target',
    ]) {
        assert.match(html, new RegExp(`id="${id}"`), `HTML deve conter #${id}`);
        assert.match(js, new RegExp(id), `app.js deve referenciar #${id}`);
    }

    // Faixas dos sliders
    assert.match(html, /id="inp-director-fov"[^>]*min="30"[^>]*max="120"/);
    assert.match(html, /id="inp-director-speed"[^>]*min="250"[^>]*max="10000"/);
    assert.match(html, /id="inp-director-smoothing"[^>]*min="0"[^>]*max="100"/);

    // Presets cinematográficos
    for (const [preset, fov] of [['portrait', 45], ['medium', 60], ['aerial', 85], ['duel', 72]]) {
        assert.match(html, new RegExp(`data-director-preset="${preset}"`), `HTML deve conter preset ${preset}`);
        assert.match(js, new RegExp(`${preset}:[^}]*fov:\\s*${fov}`), `app.js deve configurar ${preset} com FOV ${fov}`);
    }

    // Textos obrigatórios em PT-BR
    assert.match(html, /Ocultar HUD/);
    assert.match(html, /Ficar invisível/);
    assert.match(html, /Travar foco no alvo selecionado/);
    assert.match(html, /Retrato/);
    assert.match(html, /Plano Médio/);
    assert.match(html, /Aérea/);
    assert.match(html, /Duelo/);
});

test('5. Invariantes de UI: zero backdrop-filter, zero ellipsis em director-cam e zero emoji no bloco novo', () => {
    const html = readText(PANEL_HTML_PATH);
    const css = readText(PANEL_CSS_PATH);
    const camJs = readText(CAMERA_CTRL_PATH);
    const adminClientJs = readText(ADMIN_CLIENT_PATH);

    assert.doesNotMatch(css, /backdrop-filter/i, 'styles.css nao pode usar backdrop-filter');

    const directorCssStart = css.indexOf('/* ── ABA DIRECTOR CAM');
    assert.ok(directorCssStart >= 0, 'styles.css deve conter secao ABA DIRECTOR CAM');
    const directorCss = css.slice(directorCssStart);
    assert.doesNotMatch(directorCss, /text-overflow\s*:\s*ellipsis/i, 'Classes director-cam nao podem usar ellipsis');
    assert.doesNotMatch(directorCss, /backdrop-filter/i, 'Classes director-cam nao podem usar backdrop-filter');

    const directorHtmlStart = html.indexOf('<!-- TAB 8: DIRECTOR CAM -->');
    assert.ok(directorHtmlStart >= 0, 'index.html deve conter TAB 8: DIRECTOR CAM');
    const directorHtml = html.slice(directorHtmlStart, html.indexOf('</main>', directorHtmlStart));

    // Faixas Unicode comuns de emoji (blocos pictográficos)
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    assert.doesNotMatch(directorHtml, emojiRe, 'HTML da Director Cam nao deve conter emoji');
    assert.doesNotMatch(directorCss, emojiRe, 'CSS da Director Cam nao deve conter emoji');
    assert.doesNotMatch(camJs, emojiRe, 'camera-controller.js nao deve conter emoji');
    assert.doesNotMatch(adminClientJs, emojiRe, 'viccs-admin/client/main.js nao deve conter emoji');
});

// ── 3. RBAC server-side & auditoria ─────────────────────────────
test('6. viccs-admin/server/main.js aplica RBAC admin.director_cam sem bloquear Super Admin e audita enable/disable', () => {
    const serverSrc = readText(ADMIN_SERVER_PATH);

    assert.match(serverSrc, /function withDirectorCapability\(access\)/);
    assert.match(serverSrc, /access\.isBootstrapped/);
    assert.match(serverSrc, /access\.roleKey === 'super_admin'/);
    assert.match(serverSrc, /caps\.includes\('admin\.noclip'\)/);
    assert.match(serverSrc, /hasCapability\(player,\s*'admin\.director_cam'\)/);
    assert.match(serverSrc, /admin\.director_cam\.\$\{next \? 'enable' : 'disable'\}/);
    assert.match(serverSrc, /action === 'toggle-director'/);
    assert.match(serverSrc, /action === 'update-director'/);

    // Extrai e executa DEFAULT_DIRECTOR_SETTINGS + withDirectorCapability + normalizeDirectorSettings reais
    const defStart = serverSrc.indexOf('const DEFAULT_DIRECTOR_SETTINGS =');
    const defEnd = serverSrc.indexOf('let ready =', defStart);
    const fnStart = serverSrc.indexOf('function withDirectorCapability(');
    const fnEnd = serverSrc.indexOf('async function getAccess(', fnStart);
    assert.ok(defStart >= 0 && defEnd > defStart);
    assert.ok(fnStart >= 0 && fnEnd > fnStart);

    const sandbox = {
        activeGod: new Set(),
        activeNoClip: new Set(),
        activeWallLines: new Set(),
        activeDirectorCam: new Set(),
    };
    const snippet = serverSrc.slice(defStart, defEnd)
        + '\n' + serverSrc.slice(fnStart, fnEnd)
        + '\n;module.exports = { DEFAULT_DIRECTOR_SETTINGS, withDirectorCapability, normalizeDirectorSettings, buildAdminStates };';
    const ctx = { module: { exports: {} }, ...sandbox };
    vm.runInNewContext(snippet, ctx);
    const { withDirectorCapability, normalizeDirectorSettings } = ctx.module.exports;

    const superAccess = withDirectorCapability({
        allowed: true,
        isBootstrapped: true,
        roleKey: 'super_admin',
        capabilities: ['admin.panel'],
    });
    assert.ok(superAccess.capabilities.includes('admin.director_cam'));

    const modAccess = withDirectorCapability({
        allowed: true,
        isBootstrapped: false,
        roleKey: 'mod',
        capabilities: ['admin.panel', 'admin.noclip'],
    });
    assert.ok(modAccess.capabilities.includes('admin.director_cam'));

    const userAccess = withDirectorCapability({
        allowed: false,
        isBootstrapped: false,
        roleKey: 'user',
        capabilities: [],
    });
    assert.equal(userAccess.capabilities.includes('admin.director_cam'), false);

    const norm = normalizeDirectorSettings({ fov: 200, speed: 50, smoothing: -10, hideHud: 1, invisible: 0, lockTarget: true, targetId: 7 });
    assert.equal(norm.fov, 120);
    assert.equal(norm.speed, 250);
    assert.equal(norm.smoothing, 0);
    assert.equal(norm.hideHud, true);
    assert.equal(norm.invisible, false);
    assert.equal(norm.lockTarget, true);
    assert.equal(norm.targetId, 7);
});

// ── 4. Client bridge: restauração e fallback sem Camera.setFov ──
test('7. viccs-admin/client/main.js restaura estado anterior e faz fallback sem Camera.setFov', () => {
    const clientSrc = readText(ADMIN_CLIENT_PATH);
    const listeners = new Map();
    const emittedLocal = [];
    const emittedWeb = [];
    const restoredCalls = [];
    let hidden = false;
    let fp = true;
    let hudVisible = true;
    let collision = true;

    let emittedServer = [];
    const mockCamera = {
        capture: () => ({ position: { x: 100, y: 200, z: 300 }, rotation: { pitch: 5, yaw: 45, roll: 0 } }),
        getFirstPerson: () => fp,
        setFirstPerson: (v) => { fp = Boolean(v); },
        activate: () => {},
        setPose: () => {},
        restore: () => {},
        clearLookAt: () => {},
        // Propositalmente SEM setFov para validar fallback gracioso sem crash!
    };

    const sandbox = {
        Imports: { get: () => ({ input: { controls: { acquire: () => ({ release() {} }), held: () => false }, shortcuts: { register: () => () => {} } } }) },
        Events: {
            on: (name, fn) => listeners.set(name, fn),
            emit: (name, data) => emittedLocal.push({ name, data }),
            emitServer: (name, data) => emittedServer.push({ name, data }),
        },
        Web: {
            createView: () => 1,
            on: () => {},
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            emit: (_v, name, data) => emittedWeb.push({ name, data }),
            destroyView: () => {},
        },
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 200, z: 300 }),
            getControlRotation: () => ({ pitch: 0, yaw: 0 }),
            setVisibility: (vis) => { hidden = !vis; },
            setCollision: (c) => { collision = Boolean(c); },
            resetFall: () => {},
            clearVelocity: () => {},
            setPosition: () => {},
            stateInfo: { setInvulnerableToDamage: () => {}, setGodMode: () => {} },
        },
        Game: {
            areControlsLocked: () => false,
            setHudVisible: (v) => { hudVisible = Boolean(v); },
            notify: () => {},
        },
        Camera: mockCamera,
        Key: { isDown: () => false },
        console: { info() {}, warn() {}, error: (m) => restoredCalls.push(m) },
        setInterval: () => 999,
        clearInterval: () => {},
        setTimeout: () => 1,
        clearTimeout: () => {},
        Date,
        Math,
        JSON,
        Number,
        Boolean,
        String,
        Array,
        Object,
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-admin/client/main.js' });

    assert.ok(listeners.has('viccs:admin:director'));
    assert.ok(listeners.has('viccs:admin:director:update'));

    // Ativa Director Cam em runtime sem setFov -> não crasha e altera HUD/invisibilidade/1ª pessoa
    listeners.get('viccs:admin:director')(JSON.stringify({
        enabled: true,
        fov: 45,
        speed: 1200,
        smoothing: 75,
        hideHud: true,
        invisible: true,
        lockTarget: false,
    }));

    assert.equal(fp, false, 'Deve pausar 1a pessoa enquanto Director Cam estiver ativa');
    assert.equal(hudVisible, false, 'Deve ocultar HUD quando hideHud=true');
    assert.equal(hidden, true, 'Deve ocultar jogador local quando invisible=true');
    assert.ok(emittedLocal.some((e) => e.name === 'viccs:admin:directorState' && JSON.parse(e.data).active === true));

    // Ativa NoClip -> deve desativar Director Cam e restaurar HUD/1a pessoa sem conflito
    listeners.get('viccs:admin:noclip')(JSON.stringify({ enabled: true, hideLocal: true }));
    assert.equal(collision, false);
    assert.equal(hudVisible, true, 'HUD deve ser restaurado ao sair da Director Cam');
    assert.equal(fp, true, '1a pessoa anterior deve ser restaurada ao sair da Director Cam');
    assert.ok(emittedLocal.some((e) => e.name === 'viccs:admin:directorState' && JSON.parse(e.data).active === false));

    // Desativa NoClip e testa ativar/desativar Director Cam novamente
    listeners.get('viccs:admin:noclip')(JSON.stringify({ enabled: false }));
    assert.equal(collision, true);

    listeners.get('viccs:admin:director')(JSON.stringify({ enabled: true, hideHud: true, invisible: true }));
    assert.equal(hudVisible, false);
    listeners.get('viccs:admin:director')(JSON.stringify({ enabled: false }));
    assert.equal(hudVisible, true);
    assert.equal(hidden, false);
    assert.equal(fp, true);

    // Sem Camera.activate/setPose -> recusa modo fantasma e sincroniza desligamento no servidor
    delete mockCamera.activate;
    delete mockCamera.setPose;
    emittedServer = [];
    listeners.get('viccs:admin:director')(JSON.stringify({ enabled: true, hideHud: true, invisible: true }));
    assert.equal(hudVisible, true, 'Nao deve ocultar HUD sem pose API');
    assert.ok(
        emittedServer.some((e) => e.name === 'viccs:admin:panelAction' && JSON.parse(e.data).action === 'toggle-director' && JSON.parse(e.data).enabled === false),
        'Deve ressincronizar toggle-director=false com o servidor quando pose API estiver ausente',
    );
    assert.equal(restoredCalls.length, 0, `Nao deve logar erros: ${restoredCalls.join('; ')}`);
});
