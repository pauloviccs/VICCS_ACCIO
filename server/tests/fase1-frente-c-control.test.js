// ═══════════════════════════════════════════════════════════════
// Testes — Fase 1 Frente C:
//   - restartControl (start, tick, cancel rollback, saving + stopReadyAt)
//   - viccs-zones manifesto PvP & bridge hmp-pvp
//   - viccs-collectibles hot-reload em memória
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const { createRestartControl, atomicWriteJson } = require('../resources/viccs-core/server/restartControl');
const { validateManifest, resolveManifestConfig } = require('../resources/viccs-core/server/balanceManifest');
const { createModifiersController } = require('../resources/viccs-zones/server/modifiers');
const { createCollectiblesService } = require('../resources/viccs-collectibles/server/service');

function makeTempDir(prefix = 'viccs-frente-c-') {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function waitMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

test('restartControl: start, ticks sem desconexão e cancelamento com rollback limpo', async () => {
    const tmpDir = makeTempDir();
    const events = new EventEmitter();
    const emittedTicks = [];
    const emittedCancels = [];
    const kicked = [];

    events.on('viccs:server:restart:tick', (p) => emittedTicks.push(p));
    events.on('viccs:server:restart:cancel', (p) => emittedCancels.push(p));

    const players = [
        { id: 1, connected: true, kick: (msg) => kicked.push({ id: 1, msg }) },
        { id: 2, connected: true, kick: (msg) => kicked.push({ id: 2, msg }) },
    ];

    const ctrl = createRestartControl({
        overridesDir: tmpDir,
        events,
        listPlayers: () => players,
        tickIntervalMs: 30,
        heartbeatIntervalMs: 500,
        watchIntervalMs: 500,
    });

    try {
        ctrl.start();
        const startRes = ctrl.startRestart({
            id: 'rst-test-1',
            countdownSeconds: 20,
            reason: 'Teste de cancelamento',
            requestedBy: { discordId: '2002', username: 'Admin', role: 'admin' },
        });
        assert.equal(startRes.ok, true);
        assert.equal(ctrl.getStatus().state, 'countdown');
        assert.equal(ctrl.getStatus().activeRestart.remainingSeconds, 20);

        await waitMs(90);
        assert.ok(emittedTicks.length >= 2, 'Esperava múltiplos ticks emitidos');
        assert.equal(kicked.length, 0, 'Nenhum jogador pode ser desconectado durante countdown');

        const cancelRes = ctrl.cancelRestart({
            reason: 'Falso alarme',
            requestedBy: { discordId: '2002', username: 'Admin', role: 'admin' },
        });
        assert.equal(cancelRes.ok, true);
        assert.equal(cancelRes.cancelled, true);
        assert.equal(ctrl.getStatus().state, 'online');
        assert.equal(ctrl.getStatus().activeRestart, null);
        assert.equal(emittedCancels.length, 1);

        const diskStatus = JSON.parse(fs.readFileSync(ctrl.statusPath, 'utf8'));
        assert.equal(diskStatus.state, 'online');
        assert.equal(diskStatus.activeRestart, null);
    } finally {
        ctrl.stop();
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('restartControl: saving sequencial, prepareShutdown, kick educado, stopReadyAt e Server.shutdown', async () => {
    const tmpDir = makeTempDir();
    const events = new EventEmitter();
    const callOrder = [];
    const kicked = [];
    let shutdownCalled = false;

    events.on('viccs:server:prepareShutdown', () => {
        callOrder.push('prepareShutdown');
    });

    const apis = {
        'hmp-inventory': {
            async saveAll() {
                callOrder.push('inventory.saveAll');
                await waitMs(15);
            },
        },
        'viccs-needs': {
            async saveAll() {
                callOrder.push('needs.saveAll');
                await waitMs(15);
            },
        },
    };

    const players = [{ id: 10, connected: true, kick: (msg) => kicked.push(msg) }];

    const ctrl = createRestartControl({
        overridesDir: tmpDir,
        events,
        getOptApi: (name) => apis[name] || null,
        listPlayers: () => players,
        shutdownFn: async () => {
            callOrder.push('Server.shutdown');
            shutdownCalled = true;
        },
        tickIntervalMs: 25,
        saveTimeoutMs: 2000,
    });

    try {
        ctrl.start();
        ctrl.startRestart({
            id: 'rst-stop-1',
            countdownSeconds: 15,
            reason: 'Deploy rápido',
        });
        const execRes = await ctrl.executeShutdownSequence();
        assert.ok(execRes);
        assert.equal(shutdownCalled, true);
        assert.equal(kicked.length, 1);
        assert.match(kicked[0], /Deploy rápido/);
        assert.deepEqual(callOrder, [
            'inventory.saveAll',
            'needs.saveAll',
            'prepareShutdown',
            'Server.shutdown',
        ]);

        const diskStatus = JSON.parse(fs.readFileSync(ctrl.statusPath, 'utf8'));
        assert.equal(diskStatus.state, 'stopping');
        assert.ok(diskStatus.stopReadyAt, 'stopReadyAt deve ser preenchido');
    } finally {
        ctrl.stop();
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('restartControl: watcher de restart-request.json processa start e cancel por id único', () => {
    const tmpDir = makeTempDir();
    const ctrl = createRestartControl({
        overridesDir: tmpDir,
        minCountdownSeconds: 15,
        maxCountdownSeconds: 600,
        tickIntervalMs: 5000,
    });

    try {
        ctrl.start();
        atomicWriteJson(ctrl.requestPath, {
            id: 'req-100',
            action: 'start',
            countdownSeconds: 45,
            reason: 'Via painel',
        });
        const r1 = ctrl.checkRequestFile();
        assert.equal(r1.processed, true);
        assert.equal(ctrl.getStatus().state, 'countdown');
        assert.equal(ctrl.getStatus().activeRestart.totalSeconds, 45);

        // Mesmo id não deve reprocessar
        assert.equal(ctrl.checkRequestFile().processed, false);

        atomicWriteJson(ctrl.requestPath, {
            id: 'req-101',
            action: 'cancel',
            reason: 'Cancelado via painel',
        });
        const r2 = ctrl.checkRequestFile();
        assert.equal(r2.processed, true);
        assert.equal(ctrl.getStatus().state, 'online');
        assert.equal(ctrl.getStatus().activeRestart, null);
    } finally {
        ctrl.stop();
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('viccs-zones: manifesto PvP válido e bridge hmp-pvp respeita prioridades e multiplicador', () => {
    const manifestPath = path.resolve(__dirname, '../resources/viccs-zones/config/balance.manifest.json');
    const defaultPath = path.resolve(__dirname, '../resources/viccs-zones/config/default.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const defaultConfig = JSON.parse(fs.readFileSync(defaultPath, 'utf8'));

    assert.doesNotThrow(() => validateManifest(manifest));
    const fieldPaths = manifest.fields.map((f) => f.path);
    assert.ok(fieldPaths.includes('pvp.defaultDecision'));
    assert.ok(fieldPaths.includes('pvp.lethalMode'));
    assert.ok(fieldPaths.includes('pvp.openWorldAllowed'));
    assert.ok(fieldPaths.includes('pvp.globalDamageMultiplier'));

    const lethalField = manifest.fields.find((f) => f.path === 'pvp.lethalMode');
    assert.equal(lethalField.critical, true);

    const resolved = resolveManifestConfig({
        manifest,
        defaultConfig,
        overrideData: {
            pvp: {
                defaultDecision: 'deny',
                lethalMode: true,
                openWorldAllowed: false,
                globalDamageMultiplier: 1.5,
            },
        },
    });
    assert.equal(resolved.effective.pvp.defaultDecision, 'deny');
    assert.equal(resolved.effective.pvp.lethalMode, true);
    assert.equal(resolved.effective.pvp.openWorldAllowed, false);
    assert.equal(resolved.effective.pvp.globalDamageMultiplier, 1.5);

    const registeredRules = [];
    const setLethalCalls = [];
    const fakePvp = {
        mode: {
            setLethal(enabled, ctx) {
                setLethalCalls.push({ enabled, ctx });
                return true;
            },
        },
        policy: {
            register(rule) {
                registeredRules.push(rule);
                return () => {
                    const idx = registeredRules.indexOf(rule);
                    if (idx >= 0) registeredRules.splice(idx, 1);
                    return true;
                };
            },
        },
    };

    const controller = createModifiersController({
        resourceName: 'viccs-zones',
        config: {
            featureToggles: { enableZoneModifiers: true },
            pvp: {
                defaultDecision: 'allow',
                lethalMode: true,
                openWorldAllowed: true,
                globalDamageMultiplier: 1.5,
            },
        },
        zoneManager: {
            buildEffectivePlayerRules: (id) => ({ pvpAllowed: id !== 99, blockedSpellCategories: [] }),
        },
        events: new EventEmitter(),
        getOptApi: (name) => (name === 'hmp-pvp' ? fakePvp : null),
        resolveOnlinePlayer: () => null,
        logger: null,
    });

    controller.register();
    assert.equal(setLethalCalls.length, 1);
    assert.equal(setLethalCalls[0].enabled, true);

    const zoneGuard = registeredRules.find((r) => r.id === 'viccs-zones:pvp-guard');
    const globalRule = registeredRules.find((r) => r.id === 'viccs-zones:global-pvp');
    assert.ok(zoneGuard, 'Regra pvp-guard deve existir');
    assert.ok(globalRule, 'Regra global-pvp deve existir');
    assert.ok(zoneGuard.priority > globalRule.priority, 'pvp-guard deve ter prioridade maior que global-pvp');

    // Safe zone ainda bloqueia
    assert.deepEqual(zoneGuard.decide({ casterId: 1, victimId: 99, damage: 20 }), { allow: false });
    // Multiplicador aplicado em hit permitido
    assert.deepEqual(globalRule.decide({ casterId: 1, victimId: 2, damage: 20 }), { allow: true, damage: 30 });

    // Ao mudar openWorldAllowed para false / defaultDecision para deny, global-pvp bloqueia
    controller.reloadConfig({
        featureToggles: { enableZoneModifiers: true },
        pvp: { defaultDecision: 'deny', lethalMode: false, openWorldAllowed: false, globalDamageMultiplier: 1.0 },
    });
    assert.equal(setLethalCalls[setLethalCalls.length - 1].enabled, false);
    assert.deepEqual(globalRule.decide({ casterId: 1, victimId: 2, damage: 20 }), { allow: false });

    controller.stop();
    assert.equal(registeredRules.length, 0);
});

test('viccs-collectibles: setConfig atualiza XP e antiFarm em hot-reload sem reiniciar', async () => {
    const granted = [];
    let clock = 1000;
    const fakeDb = {
        async listProgress() { return []; },
        async listChallengeClaims() { return []; },
        async listChestClaims() { return []; },
        async recordProgress() { return { ok: true }; },
        async claimChallenge() { return { claimed: false }; },
        async claimChest() { return { alreadyClaimed: false }; },
    };
    const fakeCatalog = {
        categories: [],
        challenges: [],
        resolveCollectibleKey: () => null,
        resolveExplorationVeinKey: () => null,
        resolveCombatEntryKey: () => null,
        resolveBeastKey: () => null,
    };

    const service = createCollectiblesService({
        database: fakeDb,
        catalogProvider: () => fakeCatalog,
        config: {
            featureToggles: { enabled: true, grantXp: true, recordChests: true },
            xp: { chestOpened: 100 },
            antiFarm: { harvestCooldownMs: 1500, maxHarvestXpPerMinute: 20 },
        },
        getXpApi: () => ({
            async grant(opts) {
                granted.push(opts);
                return { ok: true, granted: true };
            },
        }),
        nowFn: () => clock,
    });

    await service.handleChestTaken({ characterId: 1, chestKey: 'chest-a' });
    assert.equal(granted[0].amount, 100);

    service.setConfig({
        featureToggles: { enabled: true, grantXp: true, recordChests: true },
        xp: { chestOpened: 250 },
        antiFarm: { harvestCooldownMs: 500, maxHarvestXpPerMinute: 20 },
    });

    await service.handleChestTaken({ characterId: 1, chestKey: 'chest-b' });
    assert.equal(granted[1].amount, 250);
});
