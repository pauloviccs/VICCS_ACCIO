'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SPELLS_DIR = path.resolve(__dirname, '../resources/viccs-spells');
const CLIENT_MAIN_PATH = path.join(SPELLS_DIR, 'client/main.js');
const VFX_PACKS_PATH = path.join(SPELLS_DIR, 'config/vfx-packs.default.json');

const clientSrc = fs.readFileSync(CLIENT_MAIN_PATH, 'utf8');

function bootClientHarness({
    withModule = false,
    onFxSpawn = () => 1,
    origin = { x: 100, y: 200, z: 300 },
    hitPosition = { x: 500, y: 600, z: 320 },
} = {}) {
    const clientEvents = new Map();
    const emitted = [];
    const infoLogs = [];
    const warnLogs = [];
    const spawnCalls = [];
    const playAbilityCalls = [];

    const sandbox = {
        console,
        Date, Math, JSON, Number, String, Boolean, Error, Array, Object, Map, Set,
        setTimeout: () => 1,
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: {
                            create: () => ({
                                info: (msg) => infoLogs.push(String(msg)),
                                warn: (msg) => warnLogs.push(String(msg)),
                                error: (msg) => warnLogs.push(`ERROR:${String(msg)}`),
                            }),
                        },
                        input: {
                            shortcuts: { register: () => () => {} },
                            controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                        },
                    };
                }
                return null;
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: (ev, raw) => emitted.push({ ev, data: typeof raw === 'string' ? JSON.parse(raw) : raw }),
            emitServer: () => {},
        },
        Web: { createView: () => -1, on: () => {}, emit: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {} },
        Spells: {
            currentLoadout: () => 0,
            loadout: () => ({ slots: [null, null, null, null] }),
            cast: () => {},
            cooldowns: () => [],
        },
        LocalPlayer: {
            getPosition: () => origin,
            getRotation: () => ({ yaw: 0 }),
            playAbility: (ability, slot) => {
                playAbilityCalls.push({ ability, slot });
                return true;
            },
        },
        Camera: {
            capture: () => ({ position: origin, rotation: { pitch: 0, yaw: 0 } }),
        },
        World: {
            lineTrace: () => ({ position: hitPosition }),
        },
        Fx: {
            spawn: (assetPath, opts) => {
                spawnCalls.push({ assetPath, opts });
                return onFxSpawn(assetPath, opts);
            },
        },
    };

    if (withModule) {
        sandbox.module = { exports: {} };
        sandbox.exports = sandbox.module.exports;
    }

    const ctx = vm.createContext(sandbox);
    vm.runInContext(clientSrc, ctx, { filename: 'viccs-spells/client/main.js' });

    return {
        api: ctx.ViccsSpellVfxFallback,
        moduleExports: withModule ? sandbox.module.exports : null,
        clientEvents,
        emitted,
        infoLogs,
        warnLogs,
        spawnCalls,
        playAbilityCalls,
    };
}

test('3013a: vfx-packs.default.json é UTF-8 sem BOM, declara pacotes e não inventa paths externos', () => {
    const rawBuf = fs.readFileSync(VFX_PACKS_PATH);
    assert.ok(rawBuf.length >= 3);
    assert.notDeepEqual(
        [rawBuf[0], rawBuf[1], rawBuf[2]],
        [0xEF, 0xBB, 0xBF],
        'vfx-packs.default.json não deve ter BOM UTF-8',
    );

    const cfg = JSON.parse(rawBuf.toString('utf8'));
    assert.equal(cfg.defaultDensity, 'alta');
    assert.deepEqual(cfg.densityMultipliers, { alta: 1.0, media: 0.7, baixa: 0.4 });
    assert.deepEqual(cfg.scaleBounds, { min: 0.15, max: 3.0 });
    assert.ok(Array.isArray(cfg.packs));

    const byId = new Map(cfg.packs.map((p) => [p.id, p]));
    assert.ok(byId.has('native'));
    assert.ok(byId.has('imperio_core_1892481'));
    assert.ok(byId.has('forge_spells_1833904'));

    const nativePack = byId.get('native');
    assert.equal(nativePack.enabled, true);
    assert.equal(nativePack.modId, null);
    assert.ok(nativePack.effectFallbacks.fire_bolt.startsWith('/Game/VFX/'));
    assert.ok(nativePack.effectFallbacks.default.startsWith('/Game/VFX/'));

    for (const [id, expectedModId] of [['imperio_core_1892481', 1892481], ['forge_spells_1833904', 1833904]]) {
        const pack = byId.get(id);
        assert.equal(pack.modId, expectedModId);
        assert.equal(pack.enabled, false);
        assert.equal(typeof pack.priority, 'number');
        assert.deepEqual(pack.overrides, {}, `${id} deve manter overrides vazio até extrair paths reais`);
        assert.ok(typeof pack.notes === 'string' && pack.notes.length > 10);
    }

    assert.ok(byId.get('forge_spells_1833904').priority < byId.get('native').priority);
    assert.ok(byId.get('imperio_core_1892481').priority < byId.get('native').priority);
});

test('3013a: client/main.js exporta ViccsSpellVfxFallback em globalThis e module.exports sem quebrar ArcaneMP', () => {
    const arcaneEnv = bootClientHarness({ withModule: false });
    assert.ok(arcaneEnv.api);
    assert.equal(typeof arcaneEnv.api.resolveSpellVfxWithFallback, 'function');
    assert.equal(typeof arcaneEnv.api.scaleForVfxDensity, 'function');
    assert.equal(arcaneEnv.moduleExports, null);

    const nodeEnv = bootClientHarness({ withModule: true });
    assert.ok(nodeEnv.moduleExports);
    assert.strictEqual(nodeEnv.moduleExports, nodeEnv.api);
});

test('3013a: resolveSpellVfxWithFallback respeita prioridade, missingSet, fallbackFn e nunca lança', () => {
    const { api } = bootClientHarness();
    const { resolveSpellVfxWithFallback } = api;

    let fallbackCalls = 0;
    const fallbackFn = () => {
        fallbackCalls++;
        return '/Game/VFX/Native/CustomFallback';
    };

    const missing = new Set();

    // 1. Primeiro candidato (override de mod) vence sem chamar fallbackFn
    assert.equal(
        resolveSpellVfxWithFallback('fire_bolt', ['/Game/Mod/Override', '/Game/VFX/Muzzle'], missing, fallbackFn),
        '/Game/Mod/Override',
    );
    assert.equal(fallbackCalls, 0);

    // 2. Override ausente -> usa muzzleVfx
    missing.add('/Game/Mod/Override');
    assert.equal(
        resolveSpellVfxWithFallback('fire_bolt', [null, '   ', '/Game/Mod/Override', '/Game/VFX/Muzzle', '/Game/VFX/Muzzle'], missing, fallbackFn),
        '/Game/VFX/Muzzle',
    );
    assert.equal(fallbackCalls, 0);

    // 3. Todos candidatos ausentes -> usa fallbackFn
    missing.add('/Game/VFX/Muzzle');
    assert.equal(
        resolveSpellVfxWithFallback('fire_bolt', ['/Game/Mod/Override', '/Game/VFX/Muzzle'], missing, fallbackFn),
        '/Game/VFX/Native/CustomFallback',
    );
    assert.equal(fallbackCalls, 1);

    // 4. fallbackFn que lança exceção -> cai no fallback nativo do catálogo sem lançar
    const throwingFallback = () => { throw new Error('boom'); };
    const nativeFire = resolveSpellVfxWithFallback('fire_bolt', ['/Game/Mod/Override'], missing, throwingFallback);
    assert.equal(nativeFire, api.resolveCatalogVfxFallback('fire_bolt'));
    assert.ok(nativeFire.startsWith('/Game/VFX/'));

    // 5. Até o fallback nativo marcado como ausente -> retorna null sem travar
    missing.add(nativeFire);
    assert.equal(
        resolveSpellVfxWithFallback('fire_bolt', ['/Game/Mod/Override'], missing, throwingFallback),
        null,
    );
});

test('3013a: scaleForVfxDensity aplica multiplicadores alta/media/baixa e clamp [0.15, 3.0]', () => {
    const { api } = bootClientHarness();
    const { scaleForVfxDensity } = api;

    assert.equal(scaleForVfxDensity(1.0, 'alta'), 1.0);
    assert.equal(scaleForVfxDensity(1.0, 'media'), 0.7);
    assert.equal(scaleForVfxDensity(1.0, 'baixa'), 0.4);
    assert.equal(scaleForVfxDensity(0.9, 'media'), 0.63);
    assert.equal(scaleForVfxDensity(0.9, 'baixa'), 0.36);

    // Case/whitespace tolerance
    assert.equal(scaleForVfxDensity(1.0, '  MeDiA  '), 0.7);
    assert.equal(scaleForVfxDensity(1.0, 'BAIXA'), 0.4);

    // Clamp min/max
    assert.equal(scaleForVfxDensity(0.2, 'baixa'), 0.15);
    assert.equal(scaleForVfxDensity(0, 'baixa'), 0.15);
    assert.equal(scaleForVfxDensity(5.0, 'alta'), 3.0);
    assert.equal(scaleForVfxDensity(4.0, 'media'), 2.8);

    // Invalid inputs
    assert.equal(scaleForVfxDensity(1.2, 'ultra'), 1.2);
    assert.equal(scaleForVfxDensity(NaN, 'baixa'), 0.4);
    assert.equal(scaleForVfxDensity(-3, 'media'), 0.7);
});

test('3013a: playCustomSpellCastVisualsAndAudio faz fallback automático em falha/throw de Fx.spawn e silencia após 1x', () => {
    const badModVfx = '/Game/Mods/FakeImperio/VFX_Broken';
    const goodMuzzleVfx = '/Game/VFX/Particles/Magic/Lumos/VFX_NS_Lumos_LensFlare_Muzzle.VFX_NS_Lumos_LensFlare_Muzzle';
    const badImpactVfx = '/Game/Mods/FakeForge/VFX_MissingImpact';

    const env = bootClientHarness({
        onFxSpawn: (assetPath) => {
            if (assetPath === badModVfx) throw new Error('Asset load failed');
            if (assetPath === badImpactVfx) return false;
            return 42;
        },
    });

    // Primeiro cast: override do mod falha -> tenta muzzle nativo; impact override retorna false -> tenta fallback seguinte
    env.clientEvents.get('viccs:spells:castApproved')(JSON.stringify({
        spellId: 'Aguamenti',
        nativeCast: false,
        active: true,
        effectType: 'water_jet',
        modMuzzleVfx: badModVfx,
        muzzleVfx: goodMuzzleVfx,
        modImpactVfx: badImpactVfx,
        impactVfx: goodMuzzleVfx,
    }));

    assert.ok(env.api.missingAssetsThisSession.has(badModVfx), 'override com throw deve ir para missingAssetsThisSession');
    assert.ok(env.api.missingAssetsThisSession.has(badImpactVfx), 'impacto que retornou false deve ir para missingAssetsThisSession');
    assert.deepEqual(
        env.spawnCalls.map((c) => c.assetPath),
        [badModVfx, goodMuzzleVfx, badImpactVfx, goodMuzzleVfx],
    );
    assert.equal(
        env.warnLogs.filter((l) => l.includes(badModVfx)).length,
        1,
        'aviso para badModVfx deve ser logado exatamente 1x',
    );
    assert.equal(
        env.warnLogs.filter((l) => l.includes(badImpactVfx)).length,
        1,
        'aviso para badImpactVfx deve ser logado exatamente 1x',
    );

    // Segundo cast: paths falhos já estão em missingAssetsThisSession -> pula direto para o fallback sem chamar Fx.spawn neles
    env.spawnCalls.length = 0;
    env.clientEvents.get('viccs:spells:castApproved')(JSON.stringify({
        spellId: 'Aguamenti',
        nativeCast: false,
        active: true,
        effectType: 'water_jet',
        modMuzzleVfx: badModVfx,
        muzzleVfx: goodMuzzleVfx,
        modImpactVfx: badImpactVfx,
        impactVfx: goodMuzzleVfx,
    }));

    assert.deepEqual(
        env.spawnCalls.map((c) => c.assetPath),
        [goodMuzzleVfx, goodMuzzleVfx],
        'segundo cast deve pular assets falhos sem retry nem log spam',
    );
    assert.equal(env.warnLogs.filter((l) => l.includes(badModVfx)).length, 1);
    assert.equal(env.warnLogs.filter((l) => l.includes(badImpactVfx)).length, 1);
});

test('3013a: evento viccs:spells:vfxDensity:set valida alta/media/baixa e escala spawns no cast e targetEffect', () => {
    const env = bootClientHarness();
    const fireNative = env.api.resolveCatalogVfxFallback('fire_bolt');

    // Valor inválido -> ignorado, mantém 'alta'
    env.clientEvents.get('viccs:spells:vfxDensity:set')('ultra');
    assert.equal(env.api.getVfxDensity(), 'alta');
    assert.ok(env.warnLogs.some((l) => l.includes('inválida')));

    // String simples 'baixa'
    env.clientEvents.get('viccs:spells:vfxDensity:set')('baixa');
    assert.equal(env.api.getVfxDensity(), 'baixa');
    const lastEv = env.emitted.at(-1);
    assert.equal(lastEv.ev, 'viccs:spells:vfxDensity:changed');
    assert.equal(lastEv.data.density, 'baixa');
    assert.equal(lastEv.data.multiplier, 0.4);

    env.clientEvents.get('viccs:spells:castApproved')(JSON.stringify({
        spellId: 'Confringo',
        nativeCast: false,
        active: true,
        effectType: 'fire_bolt',
    }));

    assert.equal(env.spawnCalls.length, 2);
    assert.equal(env.spawnCalls[0].assetPath, fireNative);
    assert.equal(env.spawnCalls[0].opts.scale, 0.36); // 0.9 * 0.4
    assert.equal(env.spawnCalls[1].opts.scale, 0.4);  // 1.0 * 0.4

    // JSON string '{ "density": "media" }'
    env.spawnCalls.length = 0;
    env.clientEvents.get('viccs:spells:vfxDensity:set')(JSON.stringify({ density: 'media' }));
    assert.equal(env.api.getVfxDensity(), 'media');

    env.clientEvents.get('viccs:spells:targetEffect')(JSON.stringify({
        spellId: 'Confringo',
        effectType: 'fire_bolt',
    }));
    assert.equal(env.spawnCalls.length, 1);
    assert.equal(env.spawnCalls[0].opts.scale, 0.665); // 0.95 * 0.7

    // Objeto '{ mode: "alta" }'
    env.clientEvents.get('viccs:spells:vfxDensity:set')({ mode: 'alta' });
    assert.equal(env.api.getVfxDensity(), 'alta');
});
