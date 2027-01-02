// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Score, Audit & Anti-Abuse Tests
// Arquivo: test/sanctuary-score.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    computeSanctuaryScore,
    auditLayoutAbuse,
    enforceAntiAbuse,
} = require('../server/sanctuaryScore');

test('computeSanctuaryScore aplica prestígio puro sem Taça das Casas', () => {
    const res = computeSanctuaryScore({
        layout: {
            objects: [
                { id: 'a', mesh: 'SM_Chair_01', scale: 1.0 },
                { id: 'b', mesh: 'SM_Table_01', scale: 1.2 },
            ],
            locks: ['Nurture_SancExpansion01'],
            lighting: { preset: 'golden_hour' },
            dressing: ['rug_oak', 'banner_gryffindor'],
            beasts: [{ id: 'n1', vivarium: 'forest' }],
        },
        tierQuota: { maxObjects: 50 },
    });

    assert.equal(res.allowHouseCupPoints, false);
    assert.equal(res.houseCupPoints, 0);
    assert.equal(res.violations.length, 0);
    assert.equal(res.breakdown.objects, 20);
    assert.equal(res.breakdown.uniqueBonus, 10);
    assert.equal(res.breakdown.expansions, 150);
    assert.equal(res.breakdown.vivariums, 0);
    assert.equal(res.breakdown.lighting, 80);
    assert.equal(res.breakdown.dressing, 20);
    assert.equal(res.breakdown.beasts, 15);
    assert.equal(res.breakdown.antiSpamPenalty, 0);
    assert.equal(res.total, 20 + 10 + 150 + 80 + 20 + 15);
});

test('computeSanctuaryScore aplica anti-spam decrescente (1..3 = 100%, 4..6 = 40%, 7+ = 0%)', () => {
    const objects = Array.from({ length: 10 }, (_, i) => ({
        id: `chair_${i}`,
        mesh: 'SM_Chair_Wood',
        scale: 1,
    }));

    const res = computeSanctuaryScore({ layout: { objects } });

    // 3 * 10 + 3 * 4 + 4 * 0 = 42; penalidade = 100 - 42 = 58
    assert.equal(res.breakdown.objects, 42);
    assert.equal(res.breakdown.antiSpamPenalty, 58);
    assert.equal(res.breakdown.uniqueBonus, 5);
    assert.equal(res.total, 47);
    assert.equal(res.allowHouseCupPoints, false);
});

test('computeSanctuaryScore zera e sinaliza objetos com escala fora do limite', () => {
    const res = computeSanctuaryScore({
        layout: {
            objects: [
                { id: 'normal', mesh: 'SM_Chair', scale: 1.0 },
                { id: 'giant', mesh: 'SM_Chair_Giant', scale: 5.0 },
                { id: 'tiny', mesh: 'SM_Table', scale: { x: 0.2, y: 1.0, z: 1.0 } },
            ],
        },
    });

    assert.equal(res.breakdown.objects, 10);
    assert.equal(res.breakdown.uniqueBonus, 5);
    assert.equal(res.violations.length, 2);
    assert.equal(res.violations[0].code, 'scale_out_of_bounds');
    assert.equal(res.violations[0].id, 'giant');
    assert.equal(res.violations[1].code, 'scale_out_of_bounds');
    assert.equal(res.violations[1].id, 'tiny');
});

test('computeSanctuaryScore respeita tetos de expansões, viveiros, dressing e criaturas', () => {
    const beasts = {};
    // 6 viveiros com 15 criaturas cada -> 12 por viveiro = 72 -> 72 * 15 = 1080 -> teto global 720
    for (const biome of ['forest', 'coast', 'swamp', 'mountain', 'meadow', 'desert']) {
        beasts[biome] = Array.from({ length: 15 }, (_, idx) => ({ id: `${biome}_${idx}`, vivarium: biome }));
    }

    const res = computeSanctuaryScore({
        layout: {
            objects: [],
            locks: {
                Nurture_SancExpansion01: true,
                Nurture_SancExpansion02: true,
                Nurture_SancExpansion03: true,
                Nurture_SancExpansion04: true, // acima do teto/regex
                Nurture_BiomeUnlock_Forest: true,
                Nurture_BiomeUnlock_Coast: true,
                Nurture_BiomeUnlock_Swamp: true,
                Nurture_BiomeUnlock_Mountain: true,
                Nurture_BiomeUnlock_Extra: true, // acima do teto de 4
            },
            lighting: true,
            dressing: Array.from({ length: 12 }, (_, i) => `dress_${i}`),
            beasts,
        },
    });

    assert.equal(res.breakdown.expansions, 450); // 3 * 150
    assert.equal(res.breakdown.vivariums, 480);  // 4 * 120
    assert.equal(res.breakdown.lighting, 80);
    assert.equal(res.breakdown.dressing, 50);    // teto
    assert.equal(res.breakdown.beasts, 720);     // teto global
    assert.equal(res.violations.filter((v) => v.code === 'beast_quota_exceeded').length, 6);
    assert.equal(res.total, 450 + 480 + 80 + 50 + 720);
});

test('auditLayoutAbuse detecta quota_exceeded, scale_out_of_bounds, out_of_bounds e beast_quota_exceeded', () => {
    const audit = auditLayoutAbuse({
        layout: {
            objects: [
                { id: 'o1', mesh: 'SM_A', scale: 1.0, pos: { x: 100, y: 200, z: 0 } },
                { id: 'o2', mesh: 'SM_B', scale: 3.0, pos: { x: 0, y: 0, z: 0 } },
                { id: 'o3', mesh: 'SM_C', scale: 1.0, pos: { x: NaN, y: 0, z: 0 } },
                { id: 'o4', mesh: 'SM_D', scale: 1.0, pos: { x: 999999, y: 0, z: 0 } },
            ],
            beasts: {
                forest: Array.from({ length: 14 }, (_, i) => ({ id: `b_${i}` })),
            },
        },
        tierQuota: { maxObjects: 2 },
    });

    assert.equal(audit.ok, false);
    assert.equal(audit.shouldRevokeEditor, true); // out_of_bounds presente
    const codes = new Set(audit.violations.map((v) => v.code));
    assert.ok(codes.has('quota_exceeded'));
    assert.ok(codes.has('scale_out_of_bounds'));
    assert.ok(codes.has('out_of_bounds'));
    assert.ok(codes.has('beast_quota_exceeded'));
});

test('auditLayoutAbuse revoga editor quando scale_out_of_bounds > 3, mas não quando <= 3', () => {
    const threeBad = auditLayoutAbuse({
        layout: {
            objects: [
                { id: 's1', mesh: 'SM_1', scale: 4.0 },
                { id: 's2', mesh: 'SM_2', scale: 0.1 },
                { id: 's3', mesh: 'SM_3', scale: 9.0 },
            ],
        },
        tierQuota: { maxObjects: 10 },
    });
    assert.equal(threeBad.ok, false);
    assert.equal(threeBad.shouldRevokeEditor, false);

    const fourBad = auditLayoutAbuse({
        layout: {
            objects: [
                { id: 's1', mesh: 'SM_1', scale: 4.0 },
                { id: 's2', mesh: 'SM_2', scale: 0.1 },
                { id: 's3', mesh: 'SM_3', scale: 9.0 },
                { id: 's4', mesh: 'SM_4', scale: 2.5 },
            ],
        },
        tierQuota: { maxObjects: 10 },
    });
    assert.equal(fourBad.ok, false);
    assert.equal(fourBad.shouldRevokeEditor, true);
});

test('enforceAntiAbuse chama accessApi.revokeEditor apenas quando shouldRevokeEditor && player', async () => {
    const calls = [];
    const accessApi = {
        async revokeEditor(houseId, player) {
            calls.push({ houseId, player });
            return { ok: true };
        },
    };
    const player = { id: 42, characterName: 'Test Player' };

    const skipped = await enforceAntiAbuse({
        accessApi,
        houseId: 7,
        player,
        auditResult: { ok: true, violations: [], shouldRevokeEditor: false },
    });
    assert.equal(skipped.revoked, false);
    assert.equal(calls.length, 0);

    const noPlayer = await enforceAntiAbuse({
        accessApi,
        houseId: 7,
        player: null,
        auditResult: { ok: false, violations: [], shouldRevokeEditor: true },
    });
    assert.equal(noPlayer.revoked, false);
    assert.equal(calls.length, 0);

    const revoked = await enforceAntiAbuse({
        accessApi,
        houseId: 7,
        player,
        auditResult: { ok: false, violations: [{ code: 'out_of_bounds' }], shouldRevokeEditor: true },
    });
    assert.equal(revoked.revoked, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].houseId, 7);
    assert.equal(calls[0].player, player);
});
