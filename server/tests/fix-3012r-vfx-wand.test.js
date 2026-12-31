// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes Frentes C & D (fix-3012r):
//  - ZERO Shapes.create no gathering (herbology/mining/woodcutting, hand/orbit/wand_only)
//  - Camadas VFX Niagara reais (Fx.spawn) interpoladas muzzle -> target + fallback Incendo->Accio
//  - ZERO ABILITY_* quebradas e zero chamadas playAbility (evita Asset load failed)
//  - setSelectionGlow (Frente D): Lumos na ponta da varinha, scale 0.42, throttle >= 220ms,
//    cooldown desliga, zero Spells.castRecord/áudio/fala, cleanup em active:false/cancel/stop
//  - viccs-lifeskills/client/main.js ligado em viccs:worldDrops:nodeAimed e viccs:ui:eye:close
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const gatherVfx = require('../resources/viccs-lifeskills/client/gather-vfx');

const GATHER_VFX_PATH = path.join(__dirname, '../resources/viccs-lifeskills/client/gather-vfx.js');
const CLIENT_MAIN_PATH = path.join(__dirname, '../resources/viccs-lifeskills/client/main.js');

function createHarness(overrides = {}) {
    let nextHandle = 100;
    let now = 1000;
    const spawned = [];
    const destroyed = [];
    const shapeCreates = [];
    const playAbilities = [];
    const wandEquips = [];
    const soundPlays = [];
    const spellCasts = [];
    const timers = new Map();
    let timerId = 1;
    let wandEquipped = overrides.wandEquipped !== undefined ? overrides.wandEquipped : true;

    const ctrl = gatherVfx.createGatherVfxController({
        localPlayer: {
            getPosition: () => overrides.playerPos || { x: 0, y: 0, z: 0 },
            getRotation: () => overrides.playerRot || { yaw: 0 },
            wand: {
                isEquipped: () => wandEquipped,
                equip: () => {
                    wandEquipped = true;
                    wandEquips.push(true);
                },
            },
            playAbility: (...args) => {
                playAbilities.push(args);
                return true;
            },
        },
        shapes: {
            create: (...args) => {
                shapeCreates.push(args);
                return true;
            },
            destroy: () => {},
        },
        fx: {
            spawn: (assetPath, opts) => {
                if (typeof overrides.onSpawn === 'function') {
                    const custom = overrides.onSpawn(assetPath, opts);
                    if (custom !== undefined) {
                        if (custom !== false && custom !== null) {
                            spawned.push({ handle: custom, assetPath, opts });
                        }
                        return custom;
                    }
                }
                const handle = nextHandle++;
                spawned.push({ handle, assetPath, opts });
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
        isAudioAllowed: overrides.isAudioAllowed || (() => true),
        getAudioVolume: overrides.getAudioVolume || (() => 0.7),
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
        shapeCreates,
        playAbilities,
        wandEquips,
        soundPlays,
        spellCasts,
        timers,
        advanceTime: (ms) => { now += ms; },
        getWandEquipped: () => wandEquipped,
    };
}

test('Frente C: zero ABILITY_* quebradas e zero Shapes.create no codigo e em runtime', () => {
    const src = fs.readFileSync(GATHER_VFX_PATH, 'utf8');
    for (const bad of ['ABL_WandCast', 'ABL_WandCast_Diffindo', 'ABL_WandEquip', 'ABL_WandTwirl', 'COM_38_Chest_Appearing_Stinger']) {
        assert.ok(!src.includes(bad), `gather-vfx.js nao deve conter ${bad}`);
    }
    assert.ok(!/shapesApi\.create|Shapes\.create/.test(src.replace(/\/\/.*$/gm, '')), 'gather-vfx.js nao deve chamar Shapes.create');

    const h = createHarness({ wandEquipped: false });
    const targetPos = { x: 260, y: 0, z: 0 };

    for (const skillId of ['herbology', 'mining', 'woodcutting']) {
        for (const mode of ['hand', 'orbit', 'wand_only']) {
            const startRes = h.ctrl.startGather({ skillId, position: targetPos, ritual: { mode } });
            assert.equal(startRes.ok, true);
            assert.equal(startRes.shapesCount, 0, `${skillId}/${mode} startGather shapesCount deve ser 0`);
            assert.ok(startRes.fxCount >= 3, `${skillId}/${mode} startGather deve spawnar >= 3 camadas Niagara`);

            const completeRes = h.ctrl.completeGather({ skillId, position: targetPos, ritual: { mode } });
            assert.equal(completeRes.ok, true);
            assert.equal(completeRes.shapesCount, 0, `${skillId}/${mode} completeGather shapesCount deve ser 0`);
            assert.ok(completeRes.fxCount >= 3, `${skillId}/${mode} completeGather deve spawnar >= 3 camadas Niagara`);
        }
    }

    assert.equal(h.shapeCreates.length, 0, 'Shapes.create jamais deve ser invocado');
    assert.equal(h.playAbilities.length, 0, 'playAbility jamais deve ser invocado');
    assert.ok(h.wandEquips.length >= 1, 'wand.equip() silencioso deve ser chamado quando desarmado');

    for (const sp of h.soundPlays) {
        assert.equal(sp.opts?.volume, undefined, 'nunca passar volume em hmpAudio.sounds.play');
        assert.notEqual(String(sp.event).toLowerCase(), 'com_38_chest_appearing_stinger');
    }

    h.ctrl.stop();
    assert.equal(h.ctrl.getState().fxCount, 0);
    assert.equal(h.ctrl.getState().timersCount, 0);
    assert.equal(h.ctrl.getState().shapesCount, 0);
});

test('Frente C: identidade Niagara por cadeia, trajeto interpolado muzzle->target e fallback Incendo->Accio', () => {
    const h = createHarness();
    // playerPos=(0,0,0), yaw=0 => channel muzzle=(56, 22, 106), selection muzzle=(26, 26, 74)
    const targetBase = { x: 258, y: 0, z: 0 };

    // Herbology
    h.ctrl.startGather({ skillId: 'herbology', position: targetBase });
    const herbPaths = h.spawned.map((s) => s.assetPath);
    assert.ok(herbPaths.includes(gatherVfx.VFX_LUMOS_MUZZLE));
    assert.ok(herbPaths.includes(gatherVfx.VFX_FIREFLIES));
    const herbLumos = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_LUMOS_MUZZLE);
    assert.equal(herbLumos.opts.scale, 0.55);
    assert.equal(herbLumos.opts.x, 56);
    assert.equal(herbLumos.opts.y, 22);
    assert.equal(herbLumos.opts.z, 106);
    const herbLerp = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_FIREFLIES && s.opts.x > 56 && s.opts.x < 258);
    assert.ok(herbLerp, 'herbology deve ter Fireflies interpolado entre muzzle e target');
    assert.ok(herbLerp.opts.scale >= 0.65 && herbLerp.opts.scale <= 0.95);

    h.spawned.length = 0;
    h.ctrl.completeGather({ skillId: 'herbology', position: targetBase });
    assert.ok(h.spawned.some((s) => s.assetPath === gatherVfx.VFX_FIREFLIES));
    assert.ok(h.spawned.some((s) => s.assetPath === gatherVfx.VFX_LUMOS_MUZZLE));

    // Mining
    h.spawned.length = 0;
    h.ctrl.startGather({ skillId: 'mining', position: targetBase });
    const mineLumos = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_LUMOS_MUZZLE);
    assert.equal(mineLumos.opts.scale, 0.6);
    assert.ok(h.spawned.some((s) => s.assetPath === gatherVfx.VFX_DUST_MOTES));
    const mineIncendo = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_INCENDO_IMPACT);
    assert.ok(mineIncendo && mineIncendo.opts.scale >= 0.35 && mineIncendo.opts.scale <= 0.55);

    // Woodcutting
    h.spawned.length = 0;
    h.ctrl.startGather({ skillId: 'woodcutting', position: targetBase });
    const woodLumos = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_LUMOS_MUZZLE);
    assert.equal(woodLumos.opts.scale, 0.58);
    assert.ok(h.spawned.some((s) => s.assetPath === gatherVfx.VFX_DUST_MOTES && s.opts.z === 0));
    const woodAccio = h.spawned.find((s) => s.assetPath === gatherVfx.VFX_ACCIO_AOE);
    assert.ok(woodAccio && woodAccio.opts.x > 56 && woodAccio.opts.x < 258);
    assert.ok(woodAccio.opts.scale >= 0.55 && woodAccio.opts.scale <= 0.82);

    h.spawned.length = 0;
    h.ctrl.completeGather({ skillId: 'woodcutting', position: targetBase });
    assert.ok(h.spawned.some((s) => s.assetPath === gatherVfx.VFX_ACCIO_AOE && s.opts.scale === 0.82));
    h.ctrl.stop();

    // Fallback Mining: Incendo falha -> spawna Accio_AOE
    const hFallback = createHarness({
        onSpawn: (assetPath) => (assetPath === gatherVfx.VFX_INCENDO_IMPACT ? false : undefined),
    });
    hFallback.ctrl.completeGather({ skillId: 'mining', position: targetBase });
    assert.ok(hFallback.spawned.some((s) => s.assetPath === gatherVfx.VFX_ACCIO_AOE), 'mining deve cair em Accio_AOE se Incendo falhar');
    hFallback.ctrl.stop();
});

test('Frente D: setSelectionGlow (equipa silencioso, scale 0.42, throttle >= 220ms, cooldown apaga, cleanup total)', () => {
    const h = createHarness({ wandEquipped: false });

    const r1 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 200, y: 0, z: 0 }, skillId: 'herbology', cooldown: false });
    assert.equal(r1.active, true);
    assert.equal(r1.throttled, false);
    assert.equal(h.getWandEquipped(), true, 'deve equipar varinha silenciosamente');
    assert.equal(h.playAbilities.length, 0, 'nao deve chamar playAbility');
    assert.equal(h.soundPlays.length, 0, 'nao deve tocar audio ao mirar no');
    assert.equal(h.spawned.length, 1);
    assert.equal(h.spawned[0].assetPath, gatherVfx.VFX_LUMOS_MUZZLE);
    assert.equal(h.spawned[0].opts.scale, 0.42);
    assert.equal(h.spawned[0].opts.x, 26);
    assert.equal(h.spawned[0].opts.y, 26);
    assert.equal(h.spawned[0].opts.z, 74);
    const firstHandle = r1.handle;

    // Throttle < 220ms: nao deve spawnar novo handle
    h.advanceTime(120);
    const r2 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 220, y: 10, z: 0 }, skillId: 'herbology', cooldown: false });
    assert.equal(r2.throttled, true);
    assert.equal(h.spawned.length, 1);
    assert.equal(h.destroyed.length, 0);

    // Apos >= 220ms: destroi handle anterior e spawna novo
    h.advanceTime(100);
    const r3 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 240, y: 0, z: 0 }, skillId: 'mining', cooldown: false });
    assert.equal(r3.active, true);
    assert.equal(r3.throttled, false);
    assert.equal(h.spawned.length, 2);
    assert.deepEqual(h.destroyed, [firstHandle], 'deve destruir handle anterior antes de spawnar novo');
    const secondHandle = r3.handle;

    // cooldown: true apaga o Lumos imediatamente e nao spawna outro
    h.advanceTime(300);
    const r4 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 240, y: 0, z: 0 }, skillId: 'mining', cooldown: true });
    assert.equal(r4.active, false);
    assert.equal(r4.cooldown, true);
    assert.ok(h.destroyed.includes(secondHandle));
    assert.equal(h.spawned.length, 2);
    assert.equal(h.ctrl.getState().selectionGlowActive, false);

    // Reativa e valida cleanup em active:false, cancel() e stop()
    const r5 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 240, y: 0, z: 0 }, skillId: 'woodcutting', cooldown: false });
    h.ctrl.setSelectionGlow({ active: false });
    assert.ok(h.destroyed.includes(r5.handle));
    assert.equal(h.ctrl.getState().selectionGlowActive, false);

    h.advanceTime(300);
    const r6 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 240, y: 0, z: 0 }, skillId: 'herbology', cooldown: false });
    h.ctrl.cancel('test');
    assert.ok(h.destroyed.includes(r6.handle));
    assert.equal(h.ctrl.getState().selectionGlowActive, false);

    h.advanceTime(300);
    const r7 = h.ctrl.setSelectionGlow({ active: true, pos: { x: 240, y: 0, z: 0 }, skillId: 'herbology', cooldown: false });
    h.ctrl.stop();
    assert.ok(h.destroyed.includes(r7.handle));
    assert.equal(h.ctrl.getState().selectionGlowActive, false);
});

test('Frente D: client/main.js escuta viccs:worldDrops:nodeAimed e viccs:ui:eye:close e repassa para setSelectionGlow', () => {
    const mainSrc = fs.readFileSync(CLIENT_MAIN_PATH, 'utf8');
    const handlers = new Map();
    const glowCalls = [];
    const stopped = [];

    const sandbox = {
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info() {}, warn() {}, error() {} }) },
                        input: { controls: { acquire: () => () => {} }, shortcuts: { register: () => () => {} } },
                    };
                }
                return null;
            },
        },
        Events: {
            on: (ev, fn) => handlers.set(ev, fn),
            off: (ev) => handlers.delete(ev),
            emit: () => {},
            emitServer: () => {},
        },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }), getRotation: () => ({ yaw: 0 }) },
        Fx: { spawn: () => 1, destroy: () => {} },
        Audio: {},
        Web: { createView: () => -1 },
        setTimeout: () => 1,
        clearTimeout: () => {},
        require: (id) => {
            if (id === './gather-vfx') {
                return {
                    createGatherVfxController: () => ({
                        startGather() {},
                        completeGather() {},
                        cancel() {},
                        stop() { stopped.push(true); },
                        setSelectionGlow(payload) { glowCalls.push(payload); },
                    }),
                };
            }
            if (id === './procedural-nodes') {
                return { ensureStarted: () => ({ stop() {} }) };
            }
            throw new Error(`unexpected require: ${id}`);
        },
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(mainSrc, sandbox, { filename: 'viccs-lifeskills/client/main.js' });

    assert.ok(handlers.has('viccs:worldDrops:nodeAimed'), 'deve registrar viccs:worldDrops:nodeAimed');
    assert.ok(handlers.has('viccs:ui:eye:close'), 'deve registrar viccs:ui:eye:close');

    handlers.get('viccs:worldDrops:nodeAimed')(JSON.stringify({
        active: true,
        pos: { x: 150, y: 20, z: 0 },
        skillId: 'herbology',
        cooldown: false,
    }));
    handlers.get('viccs:ui:eye:close')('{}');

    assert.equal(glowCalls.length, 2);
    assert.equal(glowCalls[0].active, true);
    assert.equal(glowCalls[0].skillId, 'herbology');
    assert.equal(glowCalls[0].cooldown, false);
    assert.equal(glowCalls[1].active, false);

    handlers.get('resourceStop')('viccs-lifeskills');
    assert.equal(stopped.length, 1);
    assert.equal(handlers.has('viccs:worldDrops:nodeAimed'), false);
    assert.equal(handlers.has('viccs:ui:eye:close'), false);
});

test('Frente C: gate de audio e owner valido sem volume em hmpAudio.sounds.play', () => {
    const hMuted = createHarness({ isAudioAllowed: () => false });
    hMuted.ctrl.startGather({ skillId: 'herbology', position: { x: 200, y: 0, z: 0 } });
    hMuted.ctrl.completeGather({ skillId: 'herbology', position: { x: 200, y: 0, z: 0 } });
    assert.equal(hMuted.soundPlays.length, 0);
    hMuted.ctrl.stop();

    const hZeroVol = createHarness({ getAudioVolume: () => 0 });
    hZeroVol.ctrl.startGather({ skillId: 'mining', position: { x: 200, y: 0, z: 0 } });
    assert.equal(hZeroVol.soundPlays.length, 0);
    hZeroVol.ctrl.stop();
});
