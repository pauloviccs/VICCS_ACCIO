// ═══════════════════════════════════════════════════════════════
// Wave 1.21.1.0.0.14n — Alertas de Debuff no Editor de Layout da HUD
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const HUD_HTML_PATH = path.join(ROOT, 'resources/viccs-ui/ui/hud/index.html');
const HUD_APP_PATH = path.join(ROOT, 'resources/viccs-ui/ui/hud/app.js');
const CLIENT_MAIN_PATH = path.join(ROOT, 'resources/viccs-ui/client/main.js');

const hudHtml = fs.readFileSync(HUD_HTML_PATH, 'utf8');
const hudApp = fs.readFileSync(HUD_APP_PATH, 'utf8');
const clientMain = fs.readFileSync(CLIENT_MAIN_PATH, 'utf8');

test('index.html: define âncora arrastável #debuffsAnchor com data-hud-key="debuffs" e controles de escala/opacidade/visibilidade', () => {
    assert.match(hudHtml, /id="debuffsAnchor"/);
    assert.match(hudHtml, /data-hud-widget="debuffs"/);
    assert.match(hudHtml, /data-hud-key="debuffs"/);
    assert.match(hudHtml, /data-widget-label="Alertas de Debuff"/);
    assert.match(hudHtml, /class="hud-notify-anchor"[^>]*id="debuffsAnchor"|id="debuffsAnchor"[^>]*class="hud-notify-anchor"/);
    assert.match(hudHtml, /id="hud-ed-debuffs-enabled"/);
    assert.match(hudHtml, /id="hud-ed-debuffs-opacity"/);
    assert.match(hudHtml, /id="hud-ed-debuffs-scale"/);
});

test('app.js: registra debuffs em WIDGET_LABELS, getWidgetMap e editorDraftLayout.debuffs', () => {
    assert.match(hudApp, /debuffsAnchorEl\s*=\s*document\.getElementById\('debuffsAnchor'\)/);
    assert.match(hudApp, /debuffs:\s*'Alertas de Debuff'/);
    assert.match(hudApp, /debuffs:\s*debuffsAnchorEl/);
    assert.match(hudApp, /editorDraftLayout\.debuffs/);
    assert.match(hudApp, /send\('debuffs:layout',\s*payload\)/);
});

test('app.js: buildDebuffsLayoutPayload, applyHudLayout, editorSaveBtn e viccs:ui:hud:layout integram debuffs:layout', () => {
    assert.match(hudApp, /function buildDebuffsLayoutPayload\(/);
    assert.match(hudApp, /function applyDebuffsPrefs\(/);
    assert.match(hudApp, /function emitDebuffsLayout\(/);
    assert.match(hudApp, /editorDebuffsEnabledEl\?\.addEventListener\('change'/);
    assert.match(hudApp, /editorDebuffsOpacityEl\?\.addEventListener\('input'/);
    assert.match(hudApp, /editorDebuffsScaleEl\?\.addEventListener\('input'/);
    assert.match(hudApp, /editorSaveBtn\?\.addEventListener\('click'[\s\S]*?editorDraftLayout\.debuffs[\s\S]*?emitDebuffsLayout\(debuffsPayload,\s*true\)/);
    assert.match(hudApp, /window\.addEventListener\('viccs:ui:hud:layout'[\s\S]*?emitDebuffsLayout\(debuffsPayload,\s*true\)/);
});

test('app.js: arraste preserva opacity/scale do widget em editorDraftLayout', () => {
    assert.match(hudApp, /editorDraftLayout\[dragState\.key\]\s*=\s*\{\s*\.\.\.existing,\s*leftPct,\s*topPct\s*\}/);
});

test('viccs-ui/client/main.js: repassa debuffs:layout e layout salvo da HUD via Events.emit("viccs:ui:debuffLayout")', () => {
    assert.match(clientMain, /function emitDebuffLayoutFromPayload\(/);
    assert.match(clientMain, /Events\.emit\('viccs:ui:debuffLayout',\s*JSON\.stringify\(payload\)\)/);
    assert.match(clientMain, /Web\.on\(hudView,\s*'debuffs:layout'/);
    assert.match(clientMain, /Web\.on\(hudView,\s*'hud:layout:save'[\s\S]*?emitDebuffLayoutFromPayload\(d\.layout\.debuffs\)/);
    assert.match(clientMain, /Events\.on\('viccs:ui:hud:layout'[\s\S]*?emitDebuffLayoutFromPayload\(/);
});
