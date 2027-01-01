// ═══════════════════════════════════════════════════════════════
// VICCS Accio — ArcaneMP v1.21.0 Migration Verification Test
// Verifica: download-origin-secret, voice normalization/no getUserMedia,
//           billboard budget (0/32), manifest sem BOM, smoke-1210.
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createSmoke1210Runner, SMOKE_ACTIONS } = require('../resources/viccs-admin/server/smoke-1210.js');

const SERVER_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

test('1. server.example.json expõe download-origin-secret (v1.21.0)', () => {
    const raw = fs.readFileSync(path.join(SERVER_ROOT, 'server.example.json'), 'utf8');
    assert.equal(raw.charCodeAt(0) === 0xFEFF, false, 'server.example.json sem BOM');
    const cfg = JSON.parse(raw);
    assert.equal(Object.prototype.hasOwnProperty.call(cfg, 'download-origin-secret'), true);
});

test('2. viccs-voice atualizado para 1.21.0 sem getUserMedia em UIs', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(SERVER_ROOT, 'resources/viccs-voice/package.json'), 'utf8'));
    assert.match(pkg.description, /1\.21\.0/);
    const uiDir = path.join(SERVER_ROOT, 'resources/viccs-voice/ui');
    for (const f of fs.readdirSync(uiDir).filter((n) => n.endsWith('.js'))) {
        const content = fs.readFileSync(path.join(uiDir, f), 'utf8');
        assert.equal(/getUserMedia/i.test(content), false, `viccs-voice/ui/${f} não usa getUserMedia`);
    }
});

test('3. Billboard budget v1.21.0 dentro do teto de 32 páginas (0/32)', () => {
    const resourcesDir = path.join(SERVER_ROOT, 'resources');
    let billboardHits = 0;
    function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name === 'test' || entry.name === 'node_modules') continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.endsWith('.js')) {
                const txt = fs.readFileSync(full, 'utf8');
                if (/createBillboard|webBillboard|Billboard\.create/.test(txt)) billboardHits += 1;
            }
        }
    }
    walk(resourcesDir);
    assert.equal(billboardHits, 0, 'Accio usa 0/32 billboards');
});

test('4. launcher/manifest.example.json declara v1.21.0 sem BOM', () => {
    const raw = fs.readFileSync(path.join(REPO_ROOT, 'launcher/manifest.example.json'), 'utf8');
    assert.equal(raw.charCodeAt(0) === 0xFEFF, false, 'manifest.example.json sem BOM');
    const m = JSON.parse(raw);
    assert.equal(m.clientRuntime.arcanempVersion, '1.21.0');
    assert.match(m.clientRuntime.archiveUrl, /arcanemp-client-1\.21\.0\.zip$/);
    assert.ok(m.launcher.releaseNotes.some((n) => /1\.21\.0/.test(n)));
});

test('5. smoke-1210 testa status, squid, broom, frames e rejeita ação inválida', async () => {
    let eventStarted = null;
    let dismountSet = null;
    const runner = createSmoke1210Runner({
        worldApi: { async startEvent(name) { eventStarted = name; return true; } },
        broomApi: { setDismountEnabled(v) { dismountSet = v; } },
        framesApi: { async getStats() { return { fps: 60 }; } },
    });
    assert.deepEqual(SMOKE_ACTIONS.includes('squid'), true);
    const bad = await runner.run({ id: 1 }, 'invalida');
    assert.equal(bad.ok, false);
    const st = await runner.run({ id: 1 }, 'status');
    assert.equal(st.ok, true);
    assert.equal(st.capabilities.worldStartEvent, true);
    const sq = await runner.run({ id: 1 }, 'squid', 'BlackLakeSquid');
    assert.equal(sq.ok, true);
    assert.equal(eventStarted, 'BlackLakeSquid');
    const br = await runner.run({ id: 1 }, 'broom', 'off');
    assert.equal(br.ok, true);
    assert.equal(dismountSet, false);
    const fr = await runner.run({ id: 1 }, 'frames');
    assert.equal(fr.ok, true);
    assert.equal(fr.stats.fps, 60);
});

test('6. manifest.v1.21.0.prepared.json: requiredFiles SHA-256 batem 100% com client/ e lista 48 resources (incl. viccs-housing)', () => {
    const crypto = require('node:crypto');
    const mPath = path.join(REPO_ROOT, '.agent/vps/updates/1.21.0.0.0.14e/launcher/manifest.v1.21.0.prepared.json');
    if (!fs.existsSync(mPath)) return;
    const raw = fs.readFileSync(mPath);
    assert.equal(raw[0] === 0xEF && raw[1] === 0xBB && raw[2] === 0xBF, false, 'manifest.v1.21.0.prepared.json deve estar sem BOM');
    const m = JSON.parse(raw.toString('utf8'));
    assert.equal(m.clientRuntime.arcanempVersion, '1.21.0');
    assert.equal(m.resources.count, 48);
    assert.ok(m.resources.items.some((r) => r.name === 'viccs-housing'));
    for (const rf of m.clientRuntime.requiredFiles || []) {
        const fp = path.join(REPO_ROOT, 'client', rf.path);
        const h = crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
        assert.equal(String(rf.sha256 || '').toLowerCase(), h.toLowerCase(), `SHA-256 divergente em requiredFiles: ${rf.path}`);
    }
});

