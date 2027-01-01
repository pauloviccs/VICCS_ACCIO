// ===============================================================
// Wave 1.20.3.0.0.13a - Frente A
// Testes: mods-registry.default.json, posture-service.js, client/posture.js
// ===============================================================

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REGISTRY_PATH = path.resolve(
    __dirname,
    '..',
    'resources',
    'viccs-core',
    'config',
    'mods-registry.default.json',
);

const {
    POSTURE_MODES,
    DEFAULT_POSTURE_MODE,
    createPostureService,
} = require('../resources/viccs-core/server/posture-service');

const {
    createPostureClient,
} = require('../resources/viccs-core/client/posture');

test('mods-registry.default.json is UTF-8 without BOM and satisfies schema', () => {
    const rawBytes = fs.readFileSync(REGISTRY_PATH);
    assert.ok(rawBytes.length > 0, 'registry file must not be empty');
    const hasBom = rawBytes[0] === 0xEF && rawBytes[1] === 0xBB && rawBytes[2] === 0xBF;
    assert.equal(hasBom, false, 'mods-registry.default.json must NOT contain UTF-8 BOM');

    const registry = JSON.parse(rawBytes.toString('utf8'));
    assert.equal(registry.schemaVersion, 1);

    assert.deepEqual(registry.slotBudget, {
        hair: 120,
        face: 40,
        body: 20,
        anim: 200,
        vfx: 60,
    });

    const expectedGroups = [
        'posture',
        'anim',
        'body',
        'face',
        'hair',
        'hair_color',
        'vfx_core',
        'vfx_spell',
    ];
    for (const group of expectedGroups) {
        assert.ok(
            Object.prototype.hasOwnProperty.call(registry.groups, group),
            `missing group ${group}`,
        );
    }

    assert.ok(Array.isArray(registry.loadOrder));
    assert.ok(registry.loadOrder.length >= 3);
    for (let i = 1; i < registry.loadOrder.length; i += 1) {
        assert.ok(
            registry.loadOrder[i].priority >= registry.loadOrder[i - 1].priority,
            'loadOrder must be sorted ascending by priority',
        );
    }

    for (const entry of registry.loadOrder) {
        if (entry.verified === true) {
            assert.match(String(entry.sha256 || ''), /^[a-f0-9]{64}$/, `entry ${entry.modId} must have real 64-hex sha256`);
            assert.match(String(entry.modId || ''), /^\d+$/, `entry ${entry.name} must have numeric modId`);
            assert.match(String(entry.fileId || ''), /^\d+$/, `entry ${entry.name} must have numeric fileId`);
            assert.ok(String(entry.pluginName || '').length > 0, `entry ${entry.modId} must have pluginName`);
            assert.ok(String(entry.requiredFile || '').endsWith('.uplugin'), `entry ${entry.modId} requiredFile must end with .uplugin`);
            assert.ok(String(entry.downloadUrl || '').startsWith('https://mediafilez.forgecdn.net/files/'), `entry ${entry.modId} must use official forgecdn URL`);
        } else {
            assert.equal(entry.sha256, null, `unverified entry ${entry.name} must not fabricate sha256`);
        }
        assert.ok(
            Object.prototype.hasOwnProperty.call(registry.groups, entry.group),
            `loadOrder entry ${entry.modId || entry.name} references unknown group ${entry.group}`,
        );
    }
});

test('posture-service manages per-character posture modes and validates inputs', () => {
    let clock = 1000;
    const svc = createPostureService({
        registryPath: REGISTRY_PATH,
        now: () => (clock += 10),
    });

    assert.deepEqual(POSTURE_MODES, ['padrao', 'ereta']);
    assert.equal(DEFAULT_POSTURE_MODE, 'padrao');

    const initial = svc.getPosture(101);
    assert.equal(initial.ok, true);
    assert.equal(initial.characterId, '101');
    assert.equal(initial.mode, 'padrao');
    assert.equal(initial.updatedAt, null);

    const setRes = svc.setPosture(101, ' ERETA ');
    assert.equal(setRes.ok, true);
    assert.equal(setRes.mode, 'ereta');
    assert.equal(setRes.previousMode, 'padrao');
    assert.equal(setRes.changed, true);
    assert.equal(setRes.updatedAt, 1010);

    // Character isolation
    assert.equal(svc.getPosture(202).mode, 'padrao');
    assert.equal(svc.getPosture(101).mode, 'ereta');

    const sameSet = svc.setPosture('101', 'ereta');
    assert.equal(sameSet.ok, true);
    assert.equal(sameSet.changed, false);

    const toggled = svc.togglePosture(101);
    assert.equal(toggled.ok, true);
    assert.equal(toggled.mode, 'padrao');

    const cleared = svc.clearCharacter(101);
    assert.equal(cleared.ok, true);
    assert.equal(cleared.deleted, true);
    assert.equal(svc.getPosture(101).mode, 'padrao');
    assert.equal(svc.getPosture(101).updatedAt, null);

    // Invalid inputs
    assert.equal(svc.getPosture(0).ok, false);
    assert.equal(svc.getPosture(-5).ok, false);
    assert.equal(svc.getPosture('').ok, false);
    assert.equal(svc.getPosture(null).ok, false);
    assert.equal(svc.setPosture(101, 'agachada').ok, false);
    assert.equal(svc.setPosture(101, 'agachada').reason, 'invalid_mode');
    assert.equal(svc.setPosture(0, 'ereta').reason, 'invalid_character_id');
});

test('posture-service lists registered animation packs and handles missing/corrupt registry', () => {
    const svc = createPostureService({ registryPath: REGISTRY_PATH });
    const reg = svc.getRegistry();
    assert.equal(reg.registryLoaded, true);
    assert.equal(reg.schemaVersion, 1);

    const packs = svc.listAnimationPacks();
    const labels = packs.map((p) => p.label);
    assert.deepEqual(labels, [
        'Stand Up Straight',
        'Animazioni',
        'LeyArcana Animations',
    ]);
    for (const pack of packs) {
        assert.equal(pack.installed, false);
        assert.equal(pack.status, 'pending_asset');
        assert.equal(pack.pluginName, null);
    }

    const readySvc = createPostureService({
        registryPath: REGISTRY_PATH,
        installedPackIds: ['pack-stand-up-straight'],
    });
    const readyStand = readySvc.listAnimationPacks().find((p) => p.id === 'pack-stand-up-straight');
    assert.equal(readyStand.installed, true);
    assert.equal(readyStand.status, 'ready');

    const missingPath = path.join(os.tmpdir(), `missing-registry-${process.pid}.json`);
    const missingSvc = createPostureService({ registryPath: missingPath });
    assert.equal(missingSvc.getRegistry().registryLoaded, false);
    assert.equal(missingSvc.getRegistry().registryError, 'registry_not_found');
    assert.equal(missingSvc.getRegistry().slotBudget.hair, 120);

    const corruptPath = path.join(os.tmpdir(), `corrupt-registry-${process.pid}.json`);
    fs.writeFileSync(corruptPath, '{not-valid-json', 'utf8');
    try {
        const corruptSvc = createPostureService({ registryPath: corruptPath });
        assert.equal(corruptSvc.getRegistry().registryLoaded, false);
        assert.ok(corruptSvc.getRegistry().registryError);
        assert.equal(corruptSvc.listAnimationPacks().length, 3);
    } finally {
        fs.rmSync(corruptPath, { force: true });
    }

    const budgetCheck = svc.validateSlotBudget({ hair: 120, anim: 201 });
    assert.equal(budgetCheck.ok, false);
    assert.equal(budgetCheck.exceeded.length, 1);
    assert.equal(budgetCheck.exceeded[0].key, 'anim');
    assert.equal(budgetCheck.exceeded[0].overflow, 1);
});

test('client/posture.js falls back cleanly and deduplicates warnings once per session', () => {
    const warnings = [];
    const fallbacks = [];
    const client = createPostureClient({
        isAssetAvailable: () => false,
        applyPostureAsset: () => {
            throw new Error('should not be called when unavailable');
        },
        applyFallbackPosture: (mode, ctx) => {
            fallbacks.push({ mode, reason: ctx.reason });
        },
        logger: {
            warn(msg) {
                warnings.push(msg);
            },
        },
    });

    const first = client.apply('ereta');
    assert.equal(first.ok, true);
    assert.equal(first.appliedMode, 'padrao');
    assert.equal(first.fallbackUsed, true);
    assert.equal(first.warningEmitted, true);
    assert.equal(client.getCurrentMode(), 'padrao');

    const second = client.apply('ereta');
    assert.equal(second.ok, true);
    assert.equal(second.appliedMode, 'padrao');
    assert.equal(second.fallbackUsed, true);
    assert.equal(second.warningEmitted, false);
    assert.equal(warnings.length, 1, 'warning must be deduplicated 1x per session');
    assert.equal(fallbacks.length, 2);

    client.resetSessionWarnings();
    const third = client.apply('ereta');
    assert.equal(third.warningEmitted, true);
    assert.equal(warnings.length, 2);

    // Invalid mode does not throw or alter current mode
    const invalid = client.apply('invalido');
    assert.equal(invalid.ok, false);
    assert.equal(invalid.reason, 'invalid_mode');
});

test('client/posture.js applies ereta when available and handles runtime apply errors', () => {
    const applied = [];
    const warnings = [];

    const working = createPostureClient({
        isAssetAvailable: (mode) => mode === 'ereta',
        applyPostureAsset: (mode) => {
            applied.push(mode);
            return { ok: true };
        },
        logger: { warn(msg) { warnings.push(msg); } },
    });

    const okRes = working.apply('ERETA');
    assert.equal(okRes.ok, true);
    assert.equal(okRes.appliedMode, 'ereta');
    assert.equal(okRes.fallbackUsed, false);
    assert.equal(working.getCurrentMode(), 'ereta');
    assert.deepEqual(applied, ['ereta']);
    assert.equal(warnings.length, 0);

    const throwing = createPostureClient({
        isAssetAvailable: () => true,
        applyPostureAsset: () => {
            throw new Error('boom');
        },
        logger: { warn(msg) { warnings.push(msg); } },
    });
    const errRes1 = throwing.apply('ereta');
    const errRes2 = throwing.apply('ereta');
    assert.equal(errRes1.ok, true);
    assert.equal(errRes1.appliedMode, 'padrao');
    assert.equal(errRes1.fallbackUsed, true);
    assert.equal(errRes1.warningEmitted, true);
    assert.equal(errRes2.warningEmitted, false);
    assert.equal(warnings.length, 1);
});
