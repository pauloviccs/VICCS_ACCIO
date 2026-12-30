'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createDatabase } = require('../server/database');
const {
    CROSSHAIR_CODE_PREFIX,
    CROSSHAIR_MAX_PRESETS,
    encodeCrosshairCode,
    decodeCrosshairCode,
    normalizeCrosshairConfig,
    createCrosshairService,
} = require('../server/crosshair-service');

test('Crosshair: migration viccs-ui:5, CRUD, limite 12 presets, isolamento por personagem e ACCIO-XH1', async () => {
    const migrationsRun = [];
    const db = createDatabase({ mysql: null });
    await db.init();

    // Verifica que v5 existe no código de database.js
    const dbSrc = fs.readFileSync(path.join(__dirname, '../server/database.js'), 'utf8');
    assert.ok(dbSrc.includes('version: 5'), 'migration viccs-ui:5 deve existir');
    assert.ok(dbSrc.includes('viccs_crosshair_presets'), 'tabela viccs_crosshair_presets deve existir');
    void migrationsRun;

    const svc = createCrosshairService({ getDatabase: () => db });

    // Estado inicial cria Padrão Accio automaticamente
    const st1 = await svc.getState(101);
    assert.equal(st1.ok, true);
    assert.equal(st1.presets.length, 1);
    assert.equal(st1.activePreset.name, 'Padrão Accio');
    assert.equal(st1.activePreset.config.color, '#F5D276');

    // Salvar preset customizado e validar sanitização
    const saved = await svc.savePreset(101, {
        name: 'Duelo Verde',
        config: {
            color: '#00ff9c',
            opacity: 5, // deve clamp para 1
            innerLength: 99, // deve clamp para 24
            innerThickness: 0, // deve clamp para 1
            outerEnabled: true,
            movementErrorEnabled: false,
        },
        activate: true,
    });
    assert.equal(saved.ok, true);
    assert.equal(saved.state.activePreset.config.color, '#00FF9C');
    assert.equal(saved.state.activePreset.config.opacity, 1);
    assert.equal(saved.state.activePreset.config.innerLength, 24);
    assert.equal(saved.state.activePreset.config.innerThickness, 1);
    assert.equal(saved.state.activePreset.config.outerEnabled, true);
    assert.equal(saved.state.activePreset.config.movementErrorEnabled, false);

    // Personagem diferente (202) não vê nem altera presets de 101
    const stOther = await svc.getState(202);
    assert.equal(stOther.presets.length, 1);
    assert.equal(stOther.activePreset.name, 'Padrão Accio');
    const crossActivate = await svc.activatePreset(202, saved.presetId);
    assert.equal(crossActivate.ok, false);

    // Duplicar e respeitar limite de 12 presets
    const dup = await svc.duplicatePreset(101, saved.presetId);
    assert.equal(dup.ok, true);
    assert.equal(dup.state.presets.length, 3);
    while ((await svc.getState(101)).presets.length < CROSSHAIR_MAX_PRESETS) {
        const r = await svc.savePreset(101, { name: `Extra ${Math.random().toString(36).slice(2, 6)}`, config: {} });
        assert.equal(r.ok, true);
    }
    const overLimit = await svc.savePreset(101, { name: 'Excedente', config: {} });
    assert.equal(overLimit.ok, false);
    assert.match(overLimit.message, /12/);

    // Excluir e restaurar padrão
    const del = await svc.deletePreset(101, saved.presetId);
    assert.equal(del.ok, true);
    assert.equal(del.state.presets.length, 11);

    const reset = await svc.resetDefault(101);
    assert.equal(reset.ok, true);
    assert.equal(reset.state.activePresetId, 'default');
    assert.equal(reset.state.activePreset.config.color, '#F5D276');

    // Encode / Decode / Import ACCIO-XH1:...
    const customCfg = normalizeCrosshairConfig({
        color: '#4FD1FF',
        innerLength: 10,
        innerOffset: 6,
        outlineEnabled: false,
        centerDotEnabled: false,
        outerEnabled: true,
        outerLength: 4,
    });
    const code = encodeCrosshairCode(customCfg);
    assert.ok(code.startsWith(CROSSHAIR_CODE_PREFIX));
    const decoded = decodeCrosshairCode(code);
    assert.equal(decoded.ok, true);
    assert.deepEqual(decoded.config, customCfg);

    assert.equal(decodeCrosshairCode('INVALIDO').ok, false);
    assert.equal(decodeCrosshairCode(`${CROSSHAIR_CODE_PREFIX}!!!`).ok, false);
    const imp = await svc.importCode(202, code, 'Azul Importada');
    assert.equal(imp.ok, true);
    assert.equal(imp.state.activePreset.name, 'Azul Importada');
    assert.equal(imp.state.activePreset.config.color, '#4FD1FF');
});

test('Crosshair: UI higiene, ícones raw HL, overlay RMB 33ms e /mira registrados', () => {
    const uiDir = path.join(__dirname, '../ui/crosshair');
    const html = fs.readFileSync(path.join(uiDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(uiDir, 'styles.css'), 'utf8');
    const app = fs.readFileSync(path.join(uiDir, 'app.js'), 'utf8');
    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const clientJs = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const serverJs = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');

    // Higiene UI
    assert.equal(css.includes('backdrop-filter'), false);
    assert.ok(css.includes('prefers-reduced-motion'));
    assert.ok(css.includes('min-height: 44px'));
    assert.ok(html.includes('UI_T_Map_Reticle.png'));
    assert.ok(html.includes('UI_T_TUT_AimMode.png'));
    assert.ok(app.includes('ACCIO-XH1:'));

    // Assets HL raw no disco
    const iconsDir = path.join(__dirname, '../ui/assets/hl/icons');
    assert.ok(fs.existsSync(path.join(iconsDir, 'UI_T_Map_Reticle.png')));
    assert.ok(fs.existsSync(path.join(iconsDir, 'UI_T_TUT_AimMode.png')));

    // HUD overlay, RMB 33ms poll, atalho HUD editor, /mira e ocultação do reticle nativo
    assert.ok(hudHtml.includes('id="hud-crosshair"'));
    assert.ok(hudHtml.includes('id="hud-ed-crosshair"'));
    assert.ok(clientJs.includes('setInterval(tickCrosshairPoll, 33)'));
    assert.ok(clientJs.includes("Hud.hideGroup('reticle')"));
    assert.ok(clientJs.includes('RightMouseButton'));
    assert.ok(serverJs.includes("Hmp.commands.register('mira'"));

    // Garantir exatamente 1 bloco de crosshair no client/main.js
    const matches = clientJs.match(/const CROSSHAIR_EDITOR_URL/g) || [];
    assert.equal(matches.length, 1);
});

test('logs/67: crosshair detecta mouse2 via shortcut+poll, exibe/oculta ao soltar e gera diagnóstico ligável', () => {
    const clientJs = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));

    assert.equal(cfg.crosshair.debug, false, 'debug da crosshair desligado por padrão');
    assert.ok(clientJs.includes("id: 'crosshair-aim-down'"));
    assert.ok(clientJs.includes("id: 'crosshair-aim-up'"));
    assert.ok(clientJs.includes("key: 'mouse2'"));
    assert.ok(clientJs.includes('[crosshair:diag]'));
    assert.ok(clientJs.includes('api_probe'));
    assert.ok(clientJs.includes('shortcut_down'));
    assert.ok(clientJs.includes('shortcut_up'));
    assert.ok(hudApp.includes("Web.on('viccs:ui:crosshair:hud'"));
    assert.ok(hudCss.includes('z-index: 9999'));
    assert.equal(hudCss.includes('backdrop-filter'), false);
});

test('crosshair: overlay fixo central fora de #hud-root, âncora 50%/50% sem projeção 3D e visível apenas com RMB', () => {
    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');
    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const clientJs = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    // #hud-crosshair é irmão anterior de #hud-root (filho direto de <body>)
    const xhIdx = hudHtml.indexOf('id="hud-crosshair"');
    const rootIdx = hudHtml.indexOf('id="hud-root"');
    assert.ok(xhIdx > 0 && rootIdx > xhIdx, '#hud-crosshair deve ficar fora de #hud-root, direto no <body>');
    assert.ok(hudHtml.includes('id="xh-anchor"'));

    // Âncora fixa exata em 50%/50% sem transform nem will-change
    assert.match(hudCss, /\.xh-anchor\s*\{[^}]*position:\s*fixed;[^}]*left:\s*50%;[^}]*top:\s*50%;/s);
    assert.equal(hudCss.includes('will-change: top, left'), false);

    // Zero projeção 3D ou posição de mundo na renderização da crosshair
    const fnStart = hudApp.indexOf('function renderHudCrosshair');
    const fnEnd = hudApp.indexOf('window.addEventListener(\'viccs:ui:crosshair:hud\'');
    const fnBody = hudApp.slice(fnStart, fnEnd);
    assert.equal(/worldToScreen|camera|targetPos|screenPos/i.test(fnBody), false);
    assert.ok(fnBody.includes('Math.round'), 'offsets em pixels inteiros relativos à âncora central');
    assert.equal(fnBody.includes('calc(50%'), false);

    // Crosshair só visível com botão direito (pushCrosshairHud(false, 0) quando solta/bloqueada)
    const xhStart = clientJs.indexOf('// ── Crosshair Personalizável');
    const xhEnd = clientJs.indexOf('// ── Restart imersivo overlay', xhStart);
    const clientXh = xhEnd > xhStart ? clientJs.slice(xhStart, xhEnd) : clientJs.slice(xhStart);
    assert.equal(/worldToScreen|targetPos|screenPos/i.test(clientXh), false);
    assert.ok(clientXh.includes('pushCrosshairHud(false, 0)'));
    assert.ok(clientXh.includes('pushCrosshairHud(true,'));
});



