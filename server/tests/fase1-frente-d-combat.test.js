// ═══════════════════════════════════════════════════════════════
// Fase 1 — Frente D: PvP Global, Desmaio 90s, Sistema Médico,
// Indicador de Mob Morrendo (Opção A) e Repro Accio+Protego
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createDownedService,
    createMemoryDownedRepository,
    isHospitalEligibleRole,
} = require('../resources/viccs-core/server/downedService');
const {
    createMobHealthStateTracker,
    computeNextMobState,
    MOB_STATES,
} = require('../resources/viccs-core/server/mobHealthState');
const { createInventoryGridService } = require('../resources/viccs-ui/server/inventory-grid-service');
const { canApplySpellDamage } = require('../resources/viccs-spells/server/pvp-gate');
const { isReviveSpell, tryReviveDownedTarget } = require('../resources/viccs-spells/server/heal-revive');
const { createAccioProtegoRepro } = require('../resources/viccs-spells/server/accio-protego-repro');
const { createMobStateGlyphController } = require('../resources/viccs-ui/ui/hud/mob-state-glyph');

const LOCATIONS_PATH = path.resolve(__dirname, '../data/viccs-locations.json');
const ADMIN_DEFAULT_PATH = path.resolve(__dirname, '../resources/viccs-admin/config/default.json');

function createMockEvents() {
    const listeners = new Map();
    const emitted = [];
    return {
        emitted,
        on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
        },
        off(name, fn) {
            listeners.get(name)?.delete(fn);
        },
        emit(name, ...args) {
            emitted.push({ name, args });
            const set = listeners.get(name);
            if (!set) return;
            for (const fn of [...set]) fn(...args);
        },
    };
}

function createMockPlayer({ id = 1, characterId = 101, nickname = 'Harry', role = 'student', pos = { x: 100, y: 200, z: 300 } } = {}) {
    const uiEvents = [];
    const calls = {
        autoRespawn: [],
        endKneel: 0,
        revive: [],
        teleports: [],
        setHealth: [],
    };
    return {
        id,
        characterId,
        nickname,
        role,
        house: 'gryffindor',
        connected: true,
        pos,
        uiEvents,
        calls,
        getPosition: () => ({ ...pos }),
        setAutoRespawn: (flag) => calls.autoRespawn.push(flag),
        endKneel: () => { calls.endKneel += 1; },
        revive: (arg) => calls.revive.push(arg),
        setHealth: (hp) => calls.setHealth.push(hp),
        teleport: (x, y, z, yaw) => calls.teleports.push({ x, y, z, yaw }),
        emit: (ev, raw) => uiEvents.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
    };
}

// ── 1. viccs-locations.json ──────────────────────────────────────

test('viccs-locations.json promove Enfermaria e Hogsmeade com exatidão preservando chaves antigas', () => {
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const adminDefault = JSON.parse(fs.readFileSync(ADMIN_DEFAULT_PATH, 'utf8'));

    // Chaves antigas preservadas
    assert.ok(locations.spawns.londonDiagonAlley);
    assert.ok(locations.spawns.hogsmeadeStation);
    assert.ok(locations.interactions.gringottsCounter);
    assert.ok(locations.interactions.ollivandersStage);
    assert.ok(locations.diagonShops.ollivanders_diagon);
    assert.ok(locations.creatorBackdrop);
    assert.ok(locations.adminPresets['diagon-alley']);
    assert.ok(locations.adminPresets['hogsmeade-station']);

    for (const id of ['hogwarts-hospital', 'hogsmeade-central', 'hogsmeade-three-broomsticks']) {
        const expected = adminDefault.teleportCatalog.find((p) => p.id === id);
        assert.ok(expected, `Preset ${id} deve existir em viccs-admin/config/default.json`);
        const promoted = locations.adminPresets[id];
        assert.ok(promoted, `Preset ${id} deve existir em viccs-locations.json`);
        assert.equal(promoted.name, expected.name);
        assert.equal(promoted.map, expected.map);
        assert.equal(promoted.areaId, expected.areaId);
        assert.deepEqual(promoted.position, expected.position);
        assert.equal(promoted.yaw, expected.yaw);
    }
});

// ── 2. downedService.js ──────────────────────────────────────────

test('downedService: configurePvp, entrada em desmaio e reanimação em campo (Episkey)', async () => {
    let clock = 1_000_000;
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const events = createMockEvents();
    const repo = createMemoryDownedRepository();
    const configuredCalls = [];
    const pvpGlobal = {
        configure: (cfg) => configuredCalls.push(cfg),
    };

    const service = createDownedService({
        pvpGlobal,
        locations,
        repository: repo,
        events,
        now: () => clock,
        getCharacterId: (p) => p.characterId,
        getRoleInfo: (p) => ({ roleKey: p.role }),
    });

    await service.init();
    assert.equal(configuredCalls.length, 1);
    assert.deepEqual(configuredCalls[0], {
        who: 'everyone',
        aim: 'skillshot',
        curses: 'crosshair',
        defeat: 'kneel',
        kneelHp: 1,
        kneelSeconds: 0,
    });

    const victim = createMockPlayer({ id: 10, characterId: 1001, nickname: 'Ron', role: 'student' });
    const healer = createMockPlayer({ id: 11, characterId: 1002, nickname: 'Hermione', role: 'monitor', pos: { x: 250, y: 200, z: 300 } });

    const enterRes = await service.enterDowned(victim, { reason: 'pvp_defeat', attackerId: 99 });
    assert.equal(enterRes.ok, true);
    assert.equal(enterRes.alreadyDowned, false);
    assert.equal(enterRes.state.expiresAt, clock + 90_000);
    assert.deepEqual(victim.calls.autoRespawn, [false]);
    assert.equal(service.isDowned(victim), true);
    assert.ok(await repo.get(1001));

    const lastUi = victim.uiEvents.at(-1);
    assert.equal(lastUi.ev, 'viccs:ui:downed:state');
    assert.equal(lastUi.payload.visible, true);
    assert.equal(lastUi.payload.canUseHospital, true);

    assert.equal(isReviveSpell('Episkey'), true);
    const reviveRes = await tryReviveDownedTarget({
        targetPlayer: victim,
        helperPlayer: healer,
        method: 'episkey',
        downedService: service,
        healthAmount: 45,
        requireRange: true,
        rangeMeters: 10,
    });
    assert.equal(reviveRes.handled, true);
    assert.equal(reviveRes.revived, true);
    assert.equal(victim.calls.endKneel, 1);
    assert.deepEqual(victim.calls.revive, []);
    assert.equal(service.isDowned(victim), false);
    assert.equal(await repo.get(1001), null);
    assert.equal(victim.uiEvents.at(-1).payload.visible, false);
});

test('downedService: desistir (aluno -> Enfermaria, civil -> Hogsmeade, aluno pode escolher Hogsmeade)', async () => {
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const purgeCalls = [];
    const inventoryService = {
        purgeUnsafeItems: async (charId, player, opts) => {
            purgeCalls.push({ charId, opts });
            return { ok: true, keptCount: opts.keepSafeSlots ? 4 : 0, removedCount: 5 };
        },
    };

    const service = createDownedService({
        locations,
        inventoryService,
        getCharacterId: (p) => p.characterId,
        getRoleInfo: (p) => ({ roleKey: p.role }),
        giveUpLoseAll: true,
    });

    // Aluno -> Enfermaria (perde itens fora dos 4 espaços seguros no desistir)
    const student = createMockPlayer({ id: 20, characterId: 2001, role: 'student' });
    await service.enterDowned(student);
    const sRes = await service.giveUp(student);
    assert.equal(sRes.ok, true);
    assert.equal(sRes.destinationId, 'hogwarts-hospital');
    assert.equal(sRes.loseAll, true);
    assert.equal(purgeCalls[0].opts.keepSafeSlots, true);
    assert.deepEqual(student.calls.teleports[0], {
        x: 357217.12,
        y: -449001.59,
        z: -77697,
        yaw: { yaw: -2.65, snapToGround: true, groundSnapDistance: 2000 },
    });

    // Civil -> Hogsmeade (mesmo se tentar pedir hospital)
    const civil = createMockPlayer({ id: 21, characterId: 2002, role: 'civilian' });
    await service.enterDowned(civil);
    const cRes = await service.giveUp(civil, { destination: 'hogwarts-hospital' });
    assert.equal(cRes.ok, true);
    assert.equal(cRes.destinationId, 'hogsmeade-central');
    assert.equal(cRes.canUseHospital, false);
    assert.equal(purgeCalls[1].opts.keepSafeSlots, true);

    // Docente pode optar por Hogsmeade
    const faculty = createMockPlayer({ id: 22, characterId: 2003, role: 'professor' });
    await service.enterDowned(faculty);
    const fRes = await service.giveUp(faculty, { destination: 'hogsmeade-central' });
    assert.equal(fRes.destinationId, 'hogsmeade-central');
    assert.equal(fRes.canUseHospital, true);

    assert.equal(isHospitalEligibleRole('headmaster'), true);
    assert.equal(isHospitalEligibleRole('prefect'), true);
    assert.equal(isHospitalEligibleRole('auror'), false);
});

test('downedService: disconnect durante countdown aplica purge mantendo 4 safeSlots e spawna em Hogsmeade', async () => {
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const repo = createMemoryDownedRepository();
    const purgeCalls = [];
    const notifications = [];
    const inventoryService = {
        purgeUnsafeItems: async (charId, player, opts) => {
            purgeCalls.push({ charId, opts });
            return { ok: true, keptCount: 4, removedCount: 3 };
        },
    };

    const service = createDownedService({
        locations,
        repository: repo,
        inventoryService,
        getCharacterId: (p) => p.characterId,
        getRoleInfo: (p) => ({ roleKey: p.role }),
        notify: (p, n) => notifications.push({ p: p.id, n }),
        disconnectKeepSafeSlots: 4,
    });

    const student = createMockPlayer({ id: 30, characterId: 3001, role: 'student' });
    await service.enterDowned(student);
    const dcRes = await service.handleDisconnect(student);
    assert.equal(dcRes.handled, true);
    assert.equal(dcRes.state.disconnectedWhileDowned, true);
    assert.equal((await repo.get(3001)).disconnectedWhileDowned, true);

    // Re-login
    const loginRes = await service.handleLogin(student);
    assert.equal(loginRes.ok, true);
    assert.equal(loginRes.appliedPenalty, true);
    assert.equal(loginRes.destinationId, 'hogsmeade-central');
    assert.equal(purgeCalls.length, 1);
    assert.equal(purgeCalls[0].opts.keepSafeSlots, true);
    assert.equal(purgeCalls[0].opts.maxSafeSlots, 4);
    assert.equal(await repo.get(3001), null);
    assert.ok(notifications.some((x) => x.n.title === 'Desmaio Interrompido'));
});

test('downedService: timeout 90s roteia aluno para Enfermaria e civil para Hogsmeade', async () => {
    let clock = 5_000_000;
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const players = new Map();

    const service = createDownedService({
        locations,
        now: () => clock,
        getCharacterId: (p) => p.characterId,
        getPlayerByCharId: (cid) => players.get(cid) || null,
        getRoleInfo: (p) => ({ roleKey: p.role }),
    });

    const student = createMockPlayer({ id: 40, characterId: 4001, role: 'student' });
    const civil = createMockPlayer({ id: 41, characterId: 4002, role: 'civil' });
    players.set(4001, student);
    players.set(4002, civil);

    await service.enterDowned(student);
    await service.enterDowned(civil);

    clock += 89_000;
    assert.equal((await service.tick()).length, 0);

    clock += 1_000;
    const resolved = await service.tick();
    assert.equal(resolved.length, 2);
    const sRes = resolved.find((r) => r.characterId === 4001);
    const cRes = resolved.find((r) => r.characterId === 4002);
    assert.equal(sRes.destinationId, 'hogwarts-hospital');
    assert.equal(cRes.destinationId, 'hogsmeade-central');
    assert.equal(service.listActive().length, 0);
});

// ── 3. inventory-grid-service.purgeUnsafeItems ───────────────────

test('inventory-grid-service purgeUnsafeItems respeita keepSafeSlots=true (4 safePins) e false (perde tudo)', async () => {
    const savedLayouts = new Map();
    const initialSafePins = [
        'n:WoundCleaning:',
        'n:ItemB:',
        'n:ItemC:',
        'n:ItemD:',
        'n:ItemOverflow:',
    ];
    savedLayouts.set(5001, {
        characterId: 5001,
        bonusRows: 0,
        bonusWeightKg: 0,
        safePins: [...initialSafePins],
        placements: {
            'n:WoundCleaning:': { x: 0, y: 0 },
            'n:UnsafeOne:': { x: 1, y: 0 },
            'c:butterbeer:2': { x: 2, y: 0 },
        },
    });

    const patchedOps = [];
    const customRemoved = [];
    const sampleItems = [
        { source: 'native', itemId: 'WoundCleaning', count: 2 },
        { source: 'native', itemId: 'ItemB', count: 1 },
        { source: 'native', itemId: 'ItemC', count: 1 },
        { source: 'native', itemId: 'ItemD', count: 1 },
        { source: 'native', itemId: 'ItemOverflow', count: 1 },
        { source: 'native', itemId: 'UnsafeOne', count: 3 },
        { source: 'custom', name: 'butterbeer', slot: 2, amount: 4 },
    ];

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
                get: async () => ({ items: sampleItems }),
                remove: async (_p, name, amount, itemOptions) => { customRemoved.push({ name, amount, itemOptions }); },
            },
            native: { save: async () => {} },
        }),
        getCoreApi: () => ({
            characters: { active: () => ({ id: 5001, name: 'Test' }) },
        }),
    });

    const mockPlayer = {
        id: 50,
        inventory: {
            patch: (ops, _opts, cb) => {
                patchedOps.push(...ops);
                cb?.(null, { revision: 1 });
            },
        },
    };

    // keepSafeSlots = true (disconnect): mantém 4 safePins e remove Overflow + UnsafeOne + butterbeer
    const keepRes = await gridService.purgeUnsafeItems(5001, mockPlayer, {
        keepSafeSlots: true,
        maxSafeSlots: 4,
        reason: 'disconnect_while_downed',
    });
    assert.equal(keepRes.ok, true);
    assert.equal(keepRes.keptCount, 4);
    assert.equal(keepRes.removedCount, 3);
    assert.deepEqual(patchedOps.map((o) => o.itemId).sort(), ['ItemOverflow', 'UnsafeOne']);
    assert.equal(customRemoved.length, 1);
    assert.equal(customRemoved[0].name, 'butterbeer');
    assert.equal(savedLayouts.get(5001).safePins.length, 4);

    // keepSafeSlots = false (desistir): perde tudo
    patchedOps.length = 0;
    customRemoved.length = 0;
    const loseAllRes = await gridService.purgeUnsafeItems(5001, mockPlayer, {
        keepSafeSlots: false,
        reason: 'give_up',
    });
    assert.equal(loseAllRes.ok, true);
    assert.equal(loseAllRes.keptCount, 0);
    assert.equal(loseAllRes.removedCount, 7);
    assert.equal(patchedOps.length, 6);
    assert.equal(customRemoved.length, 1);
    assert.deepEqual(savedLayouts.get(5001).safePins, []);
});

// ── 4. pvp-gate.js ───────────────────────────────────────────────

test('pvp-gate bloqueia em zona segura e libera em PvP aberto respeitando policy', () => {
    const a = { id: 1 };
    const b = { id: 2 };

    // Zona segura no atacante
    const safeAtk = canApplySpellDamage({
        attacker: a,
        victim: b,
        spellMeta: { id: 'Diffindo', damage: 40 },
        zonesApi: { getPlayerModifiers: (id) => ({ pvpAllowed: id !== 1 }) },
        pvpApi: { policy: { evaluate: () => true } },
    });
    assert.equal(safeAtk.allowed, false);
    assert.equal(safeAtk.reason, 'attacker_in_safe_zone');

    // Zona segura na vítima
    const safeVic = canApplySpellDamage({
        attacker: a,
        victim: b,
        spellMeta: { id: 'Diffindo', damage: 40 },
        zonesApi: { getPlayerModifiers: (id) => ({ pvpAllowed: id !== 2 }) },
        pvpApi: { policy: { evaluate: () => true } },
    });
    assert.equal(safeVic.allowed, false);
    assert.equal(safeVic.reason, 'victim_in_safe_zone');

    // Política hmp-pvp bloqueando
    const denied = canApplySpellDamage({
        attacker: a,
        victim: b,
        spellMeta: { id: 'Bombarda', damage: 50 },
        zonesApi: { getPlayerModifiers: () => ({ pvpAllowed: true }) },
        pvpApi: { policy: { evaluate: () => ({ allow: false }) } },
    });
    assert.equal(denied.allowed, false);
    assert.equal(denied.reason, 'pvp_policy_denied');

    // PvP aberto com modificador de dano
    const allowed = canApplySpellDamage({
        attacker: a,
        victim: b,
        spellMeta: { id: 'Confringo', damage: 50 },
        zonesApi: { getPlayerModifiers: () => ({ pvpAllowed: true }) },
        pvpApi: { policy: { evaluate: () => ({ allow: true, damage: 25, minHp: 1 }) } },
    });
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.overrideDamage, 25);
    assert.equal(allowed.damageMultiplier, 0.5);
    assert.equal(allowed.minHp, 1);

    // Bloqueia self-damage por padrão
    const self = canApplySpellDamage({ attacker: a, victim: a, spellMeta: { id: 'Confringo', damage: 50 } });
    assert.equal(self.allowed, false);
    assert.equal(self.reason, 'self_damage_blocked');
});

// ── 5. mobHealthState.js + mob-state-glyph.js ────────────────────

test('mobHealthState aplica histerese sem flicker e emite apenas transições', () => {
    const events = createMockEvents();
    const transitions = [];
    let clock = 10_000;

    const tracker = createMobHealthStateTracker({
        events,
        ttlMs: 30_000,
        maxEntries: 16,
        defaultMaxHp: 100,
        now: () => clock,
        onTransition: (t) => transitions.push(t),
    });
    const detach = tracker.attachEvents(events);

    tracker.registerNpc('npc-1', { hp: 100, maxHp: 100, pos: { x: 0, y: 0, z: 0 } });
    assert.equal(tracker.getState('npc-1'), MOB_STATES.NORMAL);

    // Dano para 60% -> continua normal (sem transição)
    events.emit('npcDamaged', 'npc-1', 1, 40, null);
    assert.equal(transitions.length, 0);

    // Dano para 34% -> normal -> wounded
    events.emit('npcDamaged', 'npc-1', 1, 26, null);
    assert.equal(transitions.length, 1);
    assert.equal(transitions[0].prevState, 'normal');
    assert.equal(transitions[0].state, 'wounded');

    // Cura leve para 38% -> histerese mantém wounded (só volta >= 40%)
    assert.equal(tracker.setHealth('npc-1', 38).transitioned, false);
    assert.equal(tracker.getState('npc-1'), MOB_STATES.WOUNDED);

    // Cura para 40% -> volta para normal
    assert.equal(tracker.setHealth('npc-1', 40).transitioned, true);
    assert.equal(tracker.getState('npc-1'), MOB_STATES.NORMAL);

    // Dano para 14% -> critical
    events.emit('npcDamaged', 'npc-1', 1, 26, null);
    assert.equal(tracker.getState('npc-1'), MOB_STATES.CRITICAL);

    // Cura para 18% -> histerese mantém critical (só volta >= 20%)
    assert.equal(computeNextMobState(MOB_STATES.CRITICAL, 0.18), MOB_STATES.CRITICAL);
    assert.equal(tracker.setHealth('npc-1', 18).transitioned, false);

    // Cura para 20% -> volta para wounded
    assert.equal(tracker.setHealth('npc-1', 20).transitioned, true);
    assert.equal(tracker.getState('npc-1'), MOB_STATES.WOUNDED);

    // Hit fatal -> dead
    events.emit('npcDamaged', 'npc-1', 1, 50, null);
    assert.equal(tracker.getState('npc-1'), MOB_STATES.DEAD);

    // TTL cleanup
    clock += 31_000;
    assert.equal(tracker.pruneExpired(), 1);
    assert.equal(tracker.size(), 0);
    detach();
});

test('mob-state-glyph respeita pool fixo de 12, distância <= 25m e prioriza críticos', () => {
    const ctrl = createMobStateGlyphController({ poolSize: 12, maxDistanceMeters: 25 });
    const entries = [];
    for (let i = 0; i < 16; i += 1) {
        entries.push({
            npcId: `w-${i}`,
            state: i === 14 ? 'critical' : 'wounded',
            distanceMeters: i === 15 ? 30 : i + 1,
        });
    }
    const ranked = ctrl.filterAndRank(entries);
    assert.equal(ranked.length, 12);
    assert.equal(ranked[0].npcId, 'w-14'); // crítico primeiro
    assert.ok(ranked.every((e) => e.distanceMeters <= 25));
});

// ── 6. accio-protego-repro.js ────────────────────────────────────

test('accio-protego-repro desligado por padrão, ring buffer e summarize()', () => {
    const reproOff = createAccioProtegoRepro({ env: {} });
    assert.equal(reproOff.isEnabled(), false);
    assert.equal(reproOff.recordCast({ spell: 'Accio', casterId: 1 }), null);
    assert.equal(reproOff.summarize().totalEvents, 0);

    const repro = createAccioProtegoRepro({ env: { ACCIO_PROTEGO_REPRO: '1' }, maxEntries: 20 });
    assert.equal(repro.isEnabled(), true);

    repro.recordCast({ spell: 'Accio', casterId: 1, npcId: 'goblin-1', templateName: 'Goblin_Duelist', shield: 'on' });
    repro.recordShield({ casterId: 2, npcId: 'goblin-1', templateName: 'Goblin_Duelist', shield: 'on' });
    repro.recordNpcDamage({ spell: 'Accio', casterId: 1, npcId: 'goblin-1', templateName: 'Goblin_Duelist', shield: 'on', hpBefore: 100, hpAfter: 80 });
    repro.recordNpcDamage({ spell: 'Accio', casterId: 1, npcId: 'goblin-1', templateName: 'Goblin_Duelist', shield: 'on', hpBefore: 80, hpAfter: 80 });
    repro.recordCopyState({ npcId: 'goblin-1', copyHidden: true, demoted: true });

    const summary = repro.summarize();
    assert.equal(summary.totalEvents, 5);
    assert.equal(summary.accioEvents, 3);
    assert.equal(summary.protegoEvents, 1);
    assert.equal(summary.anomalies.damageWithShieldOn, 2);
    assert.equal(summary.anomalies.zeroDeltaHits, 1);
    assert.equal(summary.anomalies.copyHiddenEvents, 1);
    assert.equal(summary.anomalies.demotedEvents, 1);
    assert.equal(summary.recent.length, 5);

    repro.clear();
    assert.equal(repro.getEntries().length, 0);
});
