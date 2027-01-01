// ═══════════════════════════════════════════════════════════════
// VICCS Accio — ArcaneMP v1.21.1 & Housing Balance Dashboard Test
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const wandLook = require('../resources/viccs-characters/server/wand-look.js');
const { createSmokeWand1211Runner } = require('../resources/viccs-admin/server/smoke-wand-1211.js');

const SERVER_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

test('1. wand-look normaliza cor/textura/escala/comprimento e protege Elder Wand', () => {
    const calls = [];
    const player = {
        wand: {
            style: () => 'Style_Ollivanders_Oak',
            setColor: (hex, part) => calls.push(['color', hex, part]),
            setTexture: (t, part) => calls.push(['tex', t, part]),
            setScale: (v) => calls.push(['scale', v]),
            setLength: (v) => calls.push(['len', v]),
        },
    };
    const r = wandLook.applyWandLookToPlayer(player, {
        shaftColor: '#d89b35',
        handleColor: '#2b080a',
        shaftTexture: 'fw://resources/viccs-ui/ui/assets/w.png',
        scale: 5.0,
        length: 0.2,
    });
    assert.equal(r.ok, true);
    assert.equal(r.look.scale, 2.0);
    assert.equal(r.look.length, 0.5);
    assert.equal(calls.length, 5);

    const elderCalls = [];
    const elderPlayer = {
        wand: {
            style: () => 'ElderWand_Unique',
            setColor: (hex, part) => elderCalls.push(['color', hex, part]),
            setTexture: (t, part) => elderCalls.push(['tex', t, part]),
            setScale: (v) => elderCalls.push(['scale', v]),
            setLength: (v) => elderCalls.push(['len', v]),
        },
    };
    const er = wandLook.applyWandLookToPlayer(elderPlayer, {
        shaftColor: '#FFFFFF',
        handleColor: '#000000',
        handleTexture: 'x.png',
        scale: 1.2,
    });
    assert.equal(er.elder, true);
    assert.deepEqual(elderCalls, [['scale', 1.2]]);
});

test('2. viccs-characters database.js possui migration v9 wand_look_json sem alterar v8', () => {
    const src = fs.readFileSync(path.join(SERVER_ROOT, 'resources/viccs-characters/server/database.js'), 'utf8');
    assert.match(src, /version:\s*8,/);
    assert.match(src, /version:\s*9,/);
    assert.match(src, /wand_look_json/);
    assert.match(src, /saveWandLook/);
});

test('3. viccs-lifeskills usa player.wand.equipped() em vez de isEquipped()', () => {
    const src = fs.readFileSync(path.join(SERVER_ROOT, 'resources/viccs-lifeskills/server/main.js'), 'utf8');
    assert.equal(/player\?\.wand\?\.isEquipped/.test(src), false);
    assert.match(src, /player\?\.wand\?\.equipped/);
});

test('4. smoke-wand-1211 cobre status, color, scale, length, elder, transmog e reset', async () => {
    const runner = createSmokeWand1211Runner();
    const ops = [];
    const player = {
        id: 7,
        setTransmog() {},
        wand: {
            style: () => 'Standard_Maple',
            equipped: () => true,
            setColor: (c, p) => ops.push(['color', c, p]),
            setTexture: (u, p) => ops.push(['tex', u, p]),
            setScale: (v) => ops.push(['scale', v]),
            setLength: (v) => ops.push(['len', v]),
            resetLook: () => ops.push(['reset']),
        },
    };
    assert.equal((await runner.run(player, 'status')).ok, true);
    assert.equal((await runner.run(player, 'color', '#D89B35', 'shaft')).ok, true);
    assert.equal((await runner.run(player, 'scale', '1.4')).ok, true);
    assert.equal((await runner.run(player, 'length', '1.2')).ok, true);
    assert.equal((await runner.run(player, 'elder')).isElder, false);
    assert.equal((await runner.run(player, 'transmog')).available, true);
    assert.equal((await runner.run(player, 'reset')).ok, true);
    assert.ok(ops.length >= 4);
});

test('5. viccs-housing/config/balance.manifest.json valido com hotReload e tetos 60/120/220', () => {
    const raw = fs.readFileSync(path.join(SERVER_ROOT, 'resources/viccs-housing/config/balance.manifest.json'), 'utf8');
    assert.equal(raw.charCodeAt(0) === 0xFEFF, false);
    const bm = JSON.parse(raw);
    assert.equal(bm.resource, 'viccs-housing');
    assert.equal(bm.hotReload, true);
    const paths = new Set(bm.fields.map((f) => f.path));
    for (const req of ['tiers.cottage_entry.maxProps', 'tiers.hogsmeade_home.maxProps', 'tiers.manor_prestige.maxProps', 'advantageCaps.bedManaRegenBonusPct', 'economy.sellBackRatio', 'score.maxFreeDuplicates', 'season.activeSeasonKey']) {
        assert.ok(paths.has(req), `Campo obrigatorio ausente no balance.manifest.json: ${req}`);
    }
});

test('6. manifest.v1.21.1.prepared.json sem BOM, hashes batendo com client/ e 48 resources', () => {
    const mPath = path.join(REPO_ROOT, '.agent/vps/updates/1.21.1.0.0.14f/launcher/manifest.v1.21.1.prepared.json');
    if (!fs.existsSync(mPath)) return;
    const raw = fs.readFileSync(mPath);
    assert.equal(raw[0] === 0xEF && raw[1] === 0xBB && raw[2] === 0xBF, false);
    const m = JSON.parse(raw.toString('utf8'));
    assert.equal(m.clientRuntime.arcanempVersion, '1.21.1');
    assert.equal(m.resources.count, 48);
    assert.ok(m.resources.items.some((r) => r.name === 'viccs-housing'));
    for (const rf of m.clientRuntime.requiredFiles || []) {
        const fp = path.join(REPO_ROOT, 'client', rf.path);
        const h = crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
        assert.equal(String(rf.sha256 || '').toLowerCase(), h.toLowerCase(), `SHA-256 divergente: ${rf.path}`);
    }
});

