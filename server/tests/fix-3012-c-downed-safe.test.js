// ═══════════════════════════════════════════════════════════════
// Frente C (30/12) — Desmaio e Compartimento Seguro Sem Equipado Fantasma
// Verifica:
//   1. give_up, timeout e disconnect_while_downed preservam os 4 safe slots
//      (keepSafeSlots: true, maxSafeSlots: 4) e avisam corretamente.
//   2. Itens dentro dos 4 safe slots permanecem no inventário E continuam
//      equipados se equipáveis.
//   3. Itens fora dos 4 safe slots são removidos do inventário E desequipados
//      via player.gear.apply({ [slot]: null }) + syncGearSnapshot + eventos UI.
//   4. Suporta player.gear.equipped() em formato objeto E array.
//   5. Zero itens equipados fantasma após purgeUnsafeItems.
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createDownedService,
    createMemoryDownedRepository,
} = require('../resources/viccs-core/server/downedService');
const {
    createInventoryGridService,
} = require('../resources/viccs-ui/server/inventory-grid-service');

const LOCATIONS_PATH = path.resolve(__dirname, '../data/viccs-locations.json');

function createHarness({
    charId = 301201,
    safePins = [],
    items = [],
    initialEquipped = {},
    equippedFormat = 'object', // 'object' | 'array'
    gearApplyMode = 'callback', // 'callback' | 'promise'
} = {}) {
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const repo = createMemoryDownedRepository();
    const notifications = [];
    const savedLayouts = new Map([[charId, { characterId: charId, safePins: [...safePins], placements: {} }]]);
    const invRows = items.map((it) => ({ ...it }));
    const equippedMap = {};
    for (const [slot, val] of Object.entries(initialEquipped)) {
        equippedMap[slot] = val ? { ...val } : null;
    }

    const gearApplyCalls = [];
    const syncSnapshotCalls = [];
    const customRemoved = [];
    const nativePatched = [];
    const emittedEvents = [];

    const player = {
        id: 77,
        characterId: charId,
        nickname: 'BruxoTeste',
        role: 'student',
        house: 'ravenclaw',
        connected: true,
        pos: { x: 100, y: 200, z: 300 },
        getPosition: () => ({ ...player.pos }),
        isDead: () => false,
        setAutoRespawn: () => {},
        endKneel: () => {},
        setHealthRecovery: () => {},
        setHealth: () => {},
        restoreVitals: () => {},
        teleport: () => {},
        emit: (ev, raw) => {
            emittedEvents.push({
                ev,
                payload: typeof raw === 'string' ? JSON.parse(raw) : raw,
            });
        },
        inventory: {
            list: () => invRows.filter((r) => r.source !== 'custom').map((r) => ({ ...r })),
            waitForRevision: async () => ({ applyErrors: [] }),
            patch: (ops, _opts, cb) => {
                for (const op of ops) {
                    if (op.op === 'remove') {
                        nativePatched.push(op);
                        const idx = invRows.findIndex((r) =>
                            r.source !== 'custom'
                            && r.itemId === op.itemId
                            && String(r.variation || '') === String(op.variation || ''),
                        );
                        if (idx >= 0) invRows.splice(idx, 1);
                    }
                }
                cb?.(null, { revision: 2 });
            },
        },
        gear: {
            equipped: () => {
                if (equippedFormat === 'array') {
                    return Object.entries(equippedMap)
                        .filter(([, v]) => Boolean(v))
                        .map(([slot, v]) => ({ slot, itemId: v.itemId, variation: v.variation || '' }));
                }
                const out = {};
                for (const [slot, v] of Object.entries(equippedMap)) {
                    out[slot] = v ? { ...v } : null;
                }
                return out;
            },
            apply: (patch, cb) => {
                gearApplyCalls.push({ ...patch });
                for (const [slot, val] of Object.entries(patch)) {
                    equippedMap[slot] = val ? { ...val } : null;
                }
                if (gearApplyMode === 'promise') {
                    return Promise.resolve({ ok: true });
                }
                cb?.(null, { ok: true });
                return undefined;
            },
        },
    };

    const gridService = createInventoryGridService({
        getDatabase: () => ({
            getInventoryLayout: async (cid) => savedLayouts.get(cid),
            saveInventoryLayout: async (cid, patch) => {
                const cur = savedLayouts.get(cid) || {};
                savedLayouts.set(cid, { ...cur, ...patch });
                return savedLayouts.get(cid);
            },
        }),
        getInventoryApi: () => ({
            inventory: {
                get: async () => ({ items: invRows.map((r) => ({ ...r })) }),
                remove: async (_p, name, amount) => {
                    customRemoved.push({ name, amount });
                    const idx = invRows.findIndex((r) => r.source === 'custom' && r.name === name);
                    if (idx >= 0) invRows.splice(idx, 1);
                },
            },
            native: { save: async () => {} },
        }),
        getCoreApi: () => ({
            characters: { active: () => ({ id: charId, name: 'BruxoTeste' }) },
        }),
        getCharactersApi: () => ({
            wardrobe: {
                syncGearSnapshot: async (p, ch) => {
                    syncSnapshotCalls.push({
                        playerId: p.id,
                        charId: ch?.id,
                        equippedAfterSync: p.gear.equipped(),
                    });
                },
            },
        }),
    });

    const createDowned = (nowFn = () => Date.now(), opts = {}) => createDownedService({
        locations,
        repository: repo,
        inventoryService: gridService,
        getCharacterId: (p) => p.characterId,
        getPlayerByCharId: (cid) => (cid === charId ? player : null),
        getRoleInfo: async (p) => ({ roleKey: p.role }),
        notify: (_p, n) => notifications.push(n),
        now: nowFn,
        disconnectKeepSafeSlots: 4,
        ...opts,
    });

    return {
        player,
        invRows,
        equippedMap,
        savedLayouts,
        gearApplyCalls,
        syncSnapshotCalls,
        customRemoved,
        nativePatched,
        emittedEvents,
        notifications,
        gridService,
        createDowned,
    };
}

function defaultLoadout() {
    return {
        // 4 itens seguros (inclui 2 equipáveis com variações/formatos diferentes)
        safePins: [
            'n:SafeHat:Gold',       // match por n:${itemId}:${variation}
            'n:SafeRobe:',          // match por n:${itemId}:
            'n:WoundCleaning:',     // poção segura
            'c:safe_amulet:1',      // item custom seguro
            'n:OverflowScarf:',     // 5º pin -> deve ser descartado (limite 4)!
        ],
        items: [
            { source: 'native', itemId: 'SafeHat', variation: 'Gold', count: 1 },
            { source: 'native', itemId: 'SafeRobe', variation: '', count: 1 },
            { source: 'native', itemId: 'WoundCleaning', count: 2 },
            { source: 'custom', name: 'safe_amulet', slot: 1, amount: 1 },
            { source: 'native', itemId: 'OverflowScarf', count: 1 },
            { source: 'native', itemId: 'UnsafeCloak', variation: 'Dark', count: 1 },
            { source: 'native', itemId: 'UnsafeGloves', count: 1 },
            { source: 'custom', name: 'butterbeer', slot: 2, amount: 3 },
        ],
        initialEquipped: {
            Head: { itemId: 'SafeHat', variation: 'Gold' },
            Outfit: { itemId: 'SafeRobe', variation: '' },
            Neck: { itemId: 'OverflowScarf', variation: '' },
            Back: { itemId: 'UnsafeCloak', variation: 'Dark' },
            Hand: { itemId: 'UnsafeGloves', variation: '' },
        },
    };
}

test('Frente C [give_up]: preserva 4 safe slots, mantém safe equipados e remove/desequipa fantasmas', async () => {
    const h = createHarness({ charId: 301201, ...defaultLoadout(), equippedFormat: 'object', gearApplyMode: 'callback' });
    const downed = h.createDowned();

    await downed.enterDowned(h.player);
    const res = await downed.giveUp(h.player);

    assert.equal(res.ok, true);
    assert.equal(res.reason, 'give_up');
    assert.equal(res.purgeResult.ok, true);
    assert.equal(res.purgeResult.keepSafeSlots, true);
    assert.equal(res.purgeResult.maxSafeSlots, 4);
    assert.equal(res.purgeResult.keptCount, 4);
    assert.equal(res.purgeResult.removedCount, 4);

    // Inventário: só os 4 seguros restam
    assert.deepEqual(
        h.invRows.map((r) => r.itemId || r.name).sort(),
        ['SafeHat', 'SafeRobe', 'WoundCleaning', 'safe_amulet'],
    );

    // Equipamento: seguros continuam equipados, inseguros (incluindo OverflowScarf) desequipados!
    assert.deepEqual(h.gearApplyCalls, [{ Neck: null, Back: null, Hand: null }]);
    assert.deepEqual(res.purgeResult.unequippedSlots, ['Neck', 'Back', 'Hand']);
    assert.deepEqual(res.purgeResult.keptEquippedSlots, ['Head', 'Outfit']);

    // Zero fantasma no estado equipado live
    const liveEq = h.player.gear.equipped();
    assert.equal(liveEq.Head.itemId, 'SafeHat');
    assert.equal(liveEq.Outfit.itemId, 'SafeRobe');
    assert.equal(liveEq.Neck, null);
    assert.equal(liveEq.Back, null);
    assert.equal(liveEq.Hand, null);

    // Snapshot MariaDB sincronizado após o unequip
    assert.equal(h.syncSnapshotCalls.length, 1);
    assert.equal(h.syncSnapshotCalls[0].charId, 301201);
    assert.equal(h.syncSnapshotCalls[0].equippedAfterSync.Back, null);

    // Eventos UI emitidos para limpar II • EQUIPAMENTO 3D
    const snapEv = h.emittedEvents.find((e) => e.ev === 'viccs:ui:equipment:snapshot');
    assert.ok(snapEv, 'deve emitir viccs:ui:equipment:snapshot');
    assert.deepEqual(snapEv.payload.unequippedSlots, ['Neck', 'Back', 'Hand']);
    assert.deepEqual(snapEv.payload.keptEquippedSlots, ['Head', 'Outfit']);
    assert.equal(snapEv.payload.equipped.Back, undefined);
    assert.equal(snapEv.payload.equipped.Head.itemId, 'SafeHat');

    const resEv = h.emittedEvents.find((e) => e.ev === 'viccs:ui:equipment:result');
    assert.ok(resEv, 'deve emitir viccs:ui:equipment:result');
    assert.equal(resEv.payload.ok, true);

    // Notificação precisa
    const giveUpNotif = h.notifications.find((n) => n.title === 'Você Desistiu');
    assert.ok(giveUpNotif);
    assert.equal(
        giveUpNotif.description,
        'Seus itens fora dos 4 espaços seguros foram perdidos e você foi levado para tratamento.',
    );
});

test('Frente C [timeout]: preserva 4 safe slots, suporta gear.equipped() em array e apply() Promise', async () => {
    let clock = 10_000_000;
    const h = createHarness({ charId: 301202, ...defaultLoadout(), equippedFormat: 'array', gearApplyMode: 'promise' });
    const downed = h.createDowned(() => clock);

    await downed.enterDowned(h.player);
    clock += 90_000;
    const results = await downed.tick();

    assert.equal(results.length, 1);
    const res = results[0];
    assert.equal(res.ok, true);
    assert.equal(res.reason, 'timeout');
    assert.equal(res.purgeResult.keepSafeSlots, true);
    assert.equal(res.purgeResult.keptCount, 4);
    assert.equal(res.purgeResult.removedCount, 4);

    assert.deepEqual(h.gearApplyCalls, [{ Neck: null, Back: null, Hand: null }]);
    assert.deepEqual(res.purgeResult.unequippedSlots, ['Neck', 'Back', 'Hand']);
    assert.deepEqual(res.purgeResult.keptEquippedSlots, ['Head', 'Outfit']);
    assert.deepEqual(
        h.player.gear.equipped().map((e) => e.itemId).sort(),
        ['SafeHat', 'SafeRobe'],
    );
    assert.equal(h.syncSnapshotCalls.length, 1);

    const timeoutNotif = h.notifications.find((n) => n.title === 'Tempo Esgotado');
    assert.ok(timeoutNotif);
    assert.equal(
        timeoutNotif.description,
        'Seus itens fora dos 4 espaços seguros foram perdidos e você foi levado para tratamento.',
    );
});

test('Frente C [disconnect_while_downed]: preserva 4 safe slots e remove equipado fantasma no re-login', async () => {
    const h = createHarness({ charId: 301203, ...defaultLoadout(), equippedFormat: 'object', gearApplyMode: 'callback' });
    const downed = h.createDowned();

    await downed.enterDowned(h.player);
    const dcRes = await downed.handleDisconnect(h.player);
    assert.equal(dcRes.handled, true);

    const loginRes = await downed.handleLogin(h.player);
    assert.equal(loginRes.ok, true);
    assert.equal(loginRes.appliedPenalty, true);
    assert.equal(loginRes.destinationId, 'hogsmeade-central');
    assert.equal(loginRes.purgeResult.keepSafeSlots, true);
    assert.equal(loginRes.purgeResult.keptCount, 4);
    assert.equal(loginRes.purgeResult.removedCount, 4);

    assert.deepEqual(h.gearApplyCalls, [{ Neck: null, Back: null, Hand: null }]);
    assert.deepEqual(loginRes.purgeResult.unequippedSlots, ['Neck', 'Back', 'Hand']);
    assert.deepEqual(loginRes.purgeResult.keptEquippedSlots, ['Head', 'Outfit']);
    assert.equal(h.player.gear.equipped().Neck, null);
    assert.equal(h.player.gear.equipped().Back, null);
    assert.equal(h.player.gear.equipped().Hand, null);
    assert.equal(h.syncSnapshotCalls.length, 1);
    assert.equal(h.savedLayouts.get(301203).safePins.length, 4);
});

test('Frente C [match case-insensitive itemId]: protege equipado quando safePin é apenas itemId', async () => {
    const h = createHarness({
        charId: 301204,
        safePins: ['safehat'],
        items: [
            { source: 'native', itemId: 'SafeHat', variation: 'Red', count: 1 },
            { source: 'native', itemId: 'UnsafeHat', variation: '', count: 1 },
        ],
        initialEquipped: {
            Head: { itemId: 'SafeHat', variation: 'Red' },
            Face: { itemId: 'UnsafeHat', variation: '' },
        },
    });

    const res = await h.gridService.purgeUnsafeItems(301204, h.player, {
        keepSafeSlots: true,
        maxSafeSlots: 4,
        reason: 'give_up',
    });

    assert.equal(res.ok, true);
    assert.equal(res.keptCount, 1);
    assert.equal(res.removedCount, 1);
    assert.deepEqual(res.keptEquippedSlots, ['Head']);
    assert.deepEqual(res.unequippedSlots, ['Face']);
    assert.deepEqual(h.gearApplyCalls, [{ Face: null }]);
    assert.equal(h.player.gear.equipped().Head.itemId, 'SafeHat');
    assert.equal(h.player.gear.equipped().Face, null);
    assert.equal(h.syncSnapshotCalls.length, 1);
});

test('Frente C [keepSafeSlots: false explícito]: remove tudo e desequipa todos os slots', async () => {
    const h = createHarness({ charId: 301205, ...defaultLoadout() });
    const downed = h.createDowned();

    await downed.enterDowned(h.player);
    const res = await downed.giveUp(h.player, { keepSafeSlots: false });

    assert.equal(res.ok, true);
    assert.equal(res.purgeResult.keepSafeSlots, false);
    assert.equal(res.purgeResult.keptCount, 0);
    assert.equal(res.purgeResult.removedCount, 8);
    assert.deepEqual(res.purgeResult.keptEquippedSlots, []);
    assert.deepEqual(res.purgeResult.unequippedSlots.sort(), ['Back', 'Hand', 'Head', 'Neck', 'Outfit']);
    assert.deepEqual(h.gearApplyCalls, [{ Head: null, Outfit: null, Neck: null, Back: null, Hand: null }]);
    assert.equal(h.syncSnapshotCalls.length, 1);
    assert.deepEqual(h.savedLayouts.get(301205).safePins, []);
});
