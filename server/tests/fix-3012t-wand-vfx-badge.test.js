// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes Frente B (wave 1.20.3.0.0.12t):
//  - Calibracao do ponto da varinha (computeMuzzlePoint) em UE left-handed:
//    forward = (cos(yaw), sin(yaw), 0), right = (-sin(yaw), cos(yaw), 0)
//  - Pose 'selection' (mao direita abaixada: forward=26, right=26, z=74) em yaw=0 e yaw=90
//  - Pose 'channel' (varinha erguida: forward=56, right=22, z=106) em startGather e completeGather
//  - Atualizacao de posicao ao rotacionar/mover no setSelectionGlow com throttle >= 220ms e cleanup sem leak
//  - CSS .viccs-gf-badge com top >= 126px (12px de respiro abaixo do icone orbital em mode-orbit)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const gatherVfx = require('../resources/viccs-lifeskills/client/gather-vfx');

const GATHER_VFX_PATH = path.join(__dirname, '../resources/viccs-lifeskills/client/gather-vfx.js');
const GATHER_FOCUS_CSS_PATH = path.join(__dirname, '../resources/viccs-ui/ui/hud/gather-focus.css');

function assertNear(actual, expected, eps = 1e-6, msg) {
    assert.ok(
        Math.abs(actual - expected) <= eps,
        `${msg ? msg + ': ' : ''}expected ${expected}, got ${actual} (diff=${Math.abs(actual - expected)})`,
    );
}

function createHarness(initial = {}) {
    let nextHandle = 1;
    let now = 1000;
    let playerPos = initial.playerPos ? { ...initial.playerPos } : { x: 0, y: 0, z: 0 };
    let playerRot = initial.playerRot ? { ...initial.playerRot } : { yaw: 0 };
    let wandEquipped = initial.wandEquipped !== undefined ? initial.wandEquipped : true;

    const spawned = [];
    const destroyed = [];
    const soundPlays = [];
    const spellCasts = [];
    const timers = new Map();
    let timerId = 1;

    const ctrl = gatherVfx.createGatherVfxController({
        localPlayer: {
            getPosition: () => ({ ...playerPos }),
            getRotation: () => ({ ...playerRot }),
            wand: {
                isEquipped: () => wandEquipped,
                equip: () => { wandEquipped = true; },
            },
        },
        fx: {
            spawn: (assetPath, opts) => {
                const handle = nextHandle++;
                spawned.push({ handle, assetPath, opts: { ...opts } });
                return handle;
            },
            destroy: (handle) => {
                destroyed.push(handle);
            },
        },
        hmpAudio: {
            sounds: {
                play: (owner, event, opts) => {
                    soundPlays.push({ owner, event, opts });
                    return `snd_${soundPlays.length}`;
                },
                stop: () => {},
            },
        },
        isAudioAllowed: () => true,
        getAudioVolume: () => 0.7,
        nowFn: () => now,
        setTimeoutFn: (fn, ms) => {
            const id = timerId++;
            timers.set(id, { fn, ms });
            return id;
        },
        clearTimeoutFn: (id) => {
            timers.delete(id);
        },
        logger: { warn() {}, info() {} },
    });

    return {
        ctrl,
        spawned,
        destroyed,
        soundPlays,
        spellCasts,
        timers,
        advanceTime: (ms) => { now += ms; },
        setPlayerPose: (pos, yaw) => {
            if (pos) playerPos = { ...pos };
            if (yaw !== undefined) playerRot = { yaw };
        },
        getWandEquipped: () => wandEquipped,
    };
}

test('12t gather-vfx: nao usa APIs inexistentes e preserva exports', () => {
    const src = fs.readFileSync(GATHER_VFX_PATH, 'utf8');
    for (const forbidden of ['getBonePosition', 'getSocketPosition', 'attachTo', 'Spells.castRecord']) {
        assert.ok(
            !src.replace(/\/\/.*$/gm, '').includes(forbidden),
            `gather-vfx.js nao deve chamar ${forbidden}`,
        );
    }

    for (const key of [
        'RESOURCE_NAME',
        'AUDIO_OWNER',
        'CHAIN_PROFILES',
        'RITUAL_SCALES',
        'VFX_LUMOS_MUZZLE',
        'VFX_FIREFLIES',
        'VFX_INCENDO_IMPACT',
        'VFX_ACCIO_AOE',
        'VFX_DUST_MOTES',
        'SELECTION_GLOW_SCALE',
        'SELECTION_THROTTLE_MS',
        'MUZZLE_OFFSETS',
        'normalizeChain',
        'resolveRitualScale',
        'createGatherVfxController',
    ]) {
        assert.ok(key in gatherVfx, `export ${key} deve existir`);
    }

    assert.equal(gatherVfx.MUZZLE_OFFSETS.selection.forward, 26);
    assert.equal(gatherVfx.MUZZLE_OFFSETS.selection.right, 26);
    assert.equal(gatherVfx.MUZZLE_OFFSETS.selection.z, 74);
    assert.equal(gatherVfx.MUZZLE_OFFSETS.channel.forward, 56);
    assert.equal(gatherVfx.MUZZLE_OFFSETS.channel.right, 22);
    assert.equal(gatherVfx.MUZZLE_OFFSETS.channel.z, 106);
});

test('12t gather-vfx: offset selection abaixo da cabeca e a direita em yaw=0 e yaw=90', () => {
    const h = createHarness({ playerPos: { x: 100, y: 200, z: 10 }, playerRot: { yaw: 0 }, wandEquipped: false });

    // yaw=0 => forward=(1,0,0), right=(0,1,0) => (+26, +26, +74)
    const r0 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 300, y: 200, z: 10 }, skillId: 'herbology', cooldown: false });
    assert.equal(r0.active, true);
    assert.equal(r0.throttled, false);
    assert.equal(h.getWandEquipped(), true);
    assert.equal(h.soundPlays.length, 0);
    assert.equal(h.spawned.length, 1);
    assert.equal(h.spawned[0].assetPath, gatherVfx.VFX_LUMOS_MUZZLE);
    assert.equal(h.spawned[0].opts.scale, gatherVfx.SELECTION_GLOW_SCALE);
    assertNear(h.spawned[0].opts.x, 126, 1e-6, 'selection yaw=0 x');
    assertNear(h.spawned[0].opts.y, 226, 1e-6, 'selection yaw=0 y');
    assertNear(h.spawned[0].opts.z, 84, 1e-6, 'selection yaw=0 z (abaixo da cabeca)');
    assert.ok(h.spawned[0].opts.z < 10 + 128, 'selection z deve ficar bem abaixo da altura antiga (z+128)');

    // yaw=90 => forward=(0,1,0), right=(-1,0,0) => (-26, +26, +74)
    h.setPlayerPose({ x: 100, y: 200, z: 10 }, 90);
    h.advanceTime(gatherVfx.SELECTION_THROTTLE_MS);
    const r90 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 100, y: 400, z: 10 }, skillId: 'herbology', cooldown: false });
    assert.equal(r90.active, true);
    assert.equal(r90.throttled, false);
    assert.equal(h.spawned.length, 2);
    assert.deepEqual(h.destroyed, [r0.handle], 'deve destruir handle antigo ao atualizar rotacao');
    assertNear(h.spawned[1].opts.x, 74, 1e-6, 'selection yaw=90 x');
    assertNear(h.spawned[1].opts.y, 226, 1e-6, 'selection yaw=90 y');
    assertNear(h.spawned[1].opts.z, 84, 1e-6, 'selection yaw=90 z');

    h.ctrl.stop();
    assert.equal(h.ctrl.getState().selectionGlowActive, false);
    assert.equal(h.ctrl.getState().fxCount, 0);
    assert.ok(h.destroyed.includes(r90.handle));
});

test('12t gather-vfx: offset channel frente/direita coerente em startGather e completeGather (yaw=0 e yaw=90)', () => {
    const h = createHarness({ playerPos: { x: 0, y: 0, z: 0 }, playerRot: { yaw: 0 } });
    const target0 = { x: 256, y: 0, z: 0 };

    // Herbology channel yaw=0 => muzzle=(56, 22, 106)
    h.ctrl.startGather({ skillId: 'herbology', position: target0 });
    const herbMuzzle = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_LUMOS_MUZZLE);
    assert.ok(herbMuzzle, 'herbology deve spawnar lumos no muzzle');
    assertNear(herbMuzzle.opts.x, 56, 1e-6, 'channel yaw=0 x');
    assertNear(herbMuzzle.opts.y, 22, 1e-6, 'channel yaw=0 y');
    assertNear(herbMuzzle.opts.z, 106, 1e-6, 'channel yaw=0 z');

    const herbLerp = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_FIREFLIES && s.opts.x > 56 && s.opts.x < 256);
    assert.ok(herbLerp, 'fireflies interpolado deve sair entre novo muzzle.x=56 e target.x=256');
    assert.ok(herbLerp.opts.y > 0 && herbLerp.opts.y < 22, 'fireflies interpolado deve carregar deslocamento lateral do muzzle');

    // Mining complete yaw=0 => tambem usa muzzle=(56, 22, 106)
    h.spawned.length = 0;
    h.ctrl.completeGather({ skillId: 'mining', position: target0 });
    const mineCompleteMuzzle = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_LUMOS_MUZZLE);
    assert.ok(mineCompleteMuzzle, 'mining complete deve spawnar lumos no muzzle');
    assertNear(mineCompleteMuzzle.opts.x, 56, 1e-6, 'mining complete yaw=0 x');
    assertNear(mineCompleteMuzzle.opts.y, 22, 1e-6, 'mining complete yaw=0 y');
    assertNear(mineCompleteMuzzle.opts.z, 106, 1e-6, 'mining complete yaw=0 z');

    // Woodcutting channel yaw=90 => forward=(0,1,0), right=(-1,0,0) => muzzle=(-22, 56, 106)
    h.spawned.length = 0;
    h.setPlayerPose({ x: 0, y: 0, z: 0 }, 90);
    h.ctrl.startGather({ skillId: 'woodcutting', position: { x: 0, y: 260, z: 0 } });
    const woodMuzzle = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_LUMOS_MUZZLE);
    assert.ok(woodMuzzle, 'woodcutting deve spawnar lumos no muzzle');
    assertNear(woodMuzzle.opts.x, -22, 1e-6, 'channel yaw=90 x');
    assertNear(woodMuzzle.opts.y, 56, 1e-6, 'channel yaw=90 y');
    assertNear(woodMuzzle.opts.z, 106, 1e-6, 'channel yaw=90 z');

    h.ctrl.stop();
    assert.equal(h.ctrl.getState().fxCount, 0);
    assert.equal(h.ctrl.getState().timersCount, 0);
});

test('12t gather-vfx: setSelectionGlow acompanha movimento/rotacao respeitando throttle >= 220ms e sem leak', () => {
    const h = createHarness({ playerPos: { x: 0, y: 0, z: 0 }, playerRot: { yaw: 0 } });
    const sameNodePos = { x: 200, y: 0, z: 0 };

    const r1 = h.ctrl.setSelectionGlow({ active: true, pos: sameNodePos, skillId: 'mining', cooldown: false });
    assert.equal(r1.active, true);
    assertNear(h.spawned[0].opts.x, 26);
    assertNear(h.spawned[0].opts.y, 26);
    assertNear(h.spawned[0].opts.z, 74);

    // Move e gira dentro da janela de throttle (150ms < 220ms): nao recria handle
    h.setPlayerPose({ x: 50, y: 40, z: 10 }, 90);
    h.advanceTime(150);
    const r2 = h.ctrl.setSelectionGlow({ active: true, pos: sameNodePos, skillId: 'mining', cooldown: false });
    assert.equal(r2.throttled, true);
    assert.equal(r2.handle, r1.handle);
    assert.equal(h.spawned.length, 1);
    assert.equal(h.destroyed.length, 0);

    // Completa >= 220ms mesmo com mesmo node pos: destroi handle antigo e recria na nova mao direita
    h.advanceTime(70);
    const r3 = h.ctrl.setSelectionGlow({ active: true, pos: sameNodePos, skillId: 'mining', cooldown: false });
    assert.equal(r3.throttled, false);
    assert.notEqual(r3.handle, r1.handle);
    assert.equal(h.spawned.length, 2);
    assert.deepEqual(h.destroyed, [r1.handle]);
    assertNear(h.spawned[1].opts.x, 24, 1e-6, 'moved+yaw90 x');
    assertNear(h.spawned[1].opts.y, 66, 1e-6, 'moved+yaw90 y');
    assertNear(h.spawned[1].opts.z, 84, 1e-6, 'moved+yaw90 z');

    // Cooldown apaga e nao vaza
    h.ctrl.setSelectionGlow({ active: true, pos: sameNodePos, skillId: 'mining', cooldown: true });
    assert.deepEqual(h.destroyed, [r1.handle, r3.handle]);
    assert.equal(h.ctrl.getState().selectionGlowActive, false);
    assert.equal(h.soundPlays.length, 0);
});

test('12t gather-focus.css: .viccs-gf-badge com top >= 126px sem sobrepor icone orbital nem backdrop-filter', () => {
    const css = fs.readFileSync(GATHER_FOCUS_CSS_PATH, 'utf8');
    assert.ok(!/backdrop-filter/i.test(css), 'gather-focus.css nao deve usar backdrop-filter');

    const badgeMatch = css.match(/\.viccs-gf-badge\s*\{([^}]+)\}/);
    assert.ok(badgeMatch, 'regra .viccs-gf-badge deve existir');
    const topMatch = badgeMatch[1].match(/\btop\s*:\s*(\d+(?:\.\d+)?)px/);
    assert.ok(topMatch, '.viccs-gf-badge deve declarar top em px');
    const badgeTop = Number(topMatch[1]);
    assert.ok(badgeTop >= 126, `.viccs-gf-badge top (${badgeTop}px) deve ser >= 126px`);

    const nodeMatch = css.match(/\.viccs-gf-node\s*\{([^}]+)\}/);
    assert.ok(nodeMatch, 'regra .viccs-gf-node deve existir');
    const nodeHeight = Number(nodeMatch[1].match(/\bheight\s*:\s*(\d+)px/)[1]);

    const toolMatch = css.match(/\.viccs-gf-tool-wrap\s*\{([^}]+)\}/);
    assert.ok(toolMatch, 'regra .viccs-gf-tool-wrap deve existir');
    const toolHeight = Number(toolMatch[1].match(/\bheight\s*:\s*(\d+)px/)[1]);

    // Em mode-orbit (gather-focus.js): ty max = +38px
    const orbitToolBottom = nodeHeight / 2 + 38 + toolHeight / 2;
    assert.equal(orbitToolBottom, 118);
    assert.ok(badgeTop - orbitToolBottom >= 8, `folga entre icone orbital (${orbitToolBottom}px) e badge (${badgeTop}px) deve ser >= 8px`);
    assert.equal(badgeTop, 130, 'badge deve ficar em top: 130px (12px de respiro)');

    // Verifica que em 1360x768 e 1920x1080 um no centralizado nao sofre corte vertical
    const badgeEstimatedHeight = 40;
    const totalBelowCenter = badgeTop - nodeHeight / 2 + badgeEstimatedHeight;
    for (const vp of [{ w: 1360, h: 768 }, { w: 1920, h: 1080 }]) {
        const centerY = vp.h / 2;
        assert.ok(centerY + totalBelowCenter < vp.h, `sem corte vertical em ${vp.w}x${vp.h}`);
    }
});
