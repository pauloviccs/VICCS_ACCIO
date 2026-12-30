'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
    BALANCE_MANIFEST_SCHEMA,
    BALANCE_MANIFEST_VERSION,
    validateManifest,
    resolveManifestConfig,
    createOverrideWatcher,
} = require('../resources/viccs-core/server/balanceManifest');
const defaultEconomyConfig = require('../resources/viccs-economy/config/default.json');
const {
    evaluateDebitGuardrail,
    computeStationFee,
    computeRepairCost,
    computeNpcTaxedPrice,
    createDailyMintStore,
    createDebitWithGuardrailExecutor,
} = require('../resources/viccs-economy/server/service');

function createMockMysql() {
    const tables = new Map();
    const queries = [];

    return {
        queries,
        tables,
        async query(sql, params = []) {
            queries.push({ sql, params });
            const text = String(sql);

            if (/CREATE TABLE IF NOT EXISTS viccs_economy_daily_mint/i.test(text)) {
                if (!tables.has('viccs_economy_daily_mint')) {
                    tables.set('viccs_economy_daily_mint', new Map());
                }
                return [];
            }

            const store = tables.get('viccs_economy_daily_mint') || new Map();

            if (/SELECT character_id, day_key, minted FROM viccs_economy_daily_mint WHERE day_key = \?/i.test(text)) {
                const dayKey = String(params[0]);
                const rows = [];
                for (const row of store.values()) {
                    if (row.day_key === dayKey) rows.push({ ...row });
                }
                return rows;
            }

            if (/SELECT minted FROM viccs_economy_daily_mint WHERE character_id = \? AND day_key = \?/i.test(text)) {
                const key = `${Number(params[0])}:${String(params[1])}`;
                const row = store.get(key);
                return row ? [{ minted: row.minted }] : [];
            }

            if (/INSERT INTO viccs_economy_daily_mint/i.test(text)) {
                const cid = Number(params[0]);
                const dayKey = String(params[1]);
                const delta = Number(params[2]);
                const updatedAt = Number(params[3]);
                const key = `${cid}:${dayKey}`;
                const existing = store.get(key);
                if (existing) {
                    existing.minted += delta;
                    existing.updated_at = updatedAt;
                } else {
                    store.set(key, {
                        character_id: cid,
                        day_key: dayKey,
                        minted: delta,
                        updated_at: updatedAt,
                    });
                }
                tables.set('viccs_economy_daily_mint', store);
                return { affectedRows: 1 };
            }

            return [];
        },
        async single(sql, params = []) {
            const rows = await this.query(sql, params);
            return Array.isArray(rows) ? (rows[0] || null) : null;
        },
    };
}

function makeTempDir(prefix = 'viccs-eco-test-') {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('balanceManifest aceita type integer, arredonda com Math.round, aplica clamp e rejeita definições inválidas', () => {
    const manifest = {
        $schema: BALANCE_MANIFEST_SCHEMA,
        $version: BALANCE_MANIFEST_VERSION,
        resource: 'viccs-test-int',
        label: 'Teste Integer',
        overrideFile: 'viccs-test-int.json',
        defaultFile: 'config/default.json',
        hotReload: true,
        restartRequired: false,
        fields: [
            {
                path: 'limits.maxSlots',
                type: 'integer',
                label: 'Slots máximos',
                category: 'Geral',
                min: 0,
                max: 100,
                step: 1,
                default: 10,
            },
            {
                path: 'limits.cooldownSec',
                type: 'integer',
                label: 'Cooldown',
                category: 'Geral',
                min: 5,
                max: 60,
                default: 15,
            },
        ],
    };

    assert.doesNotThrow(() => validateManifest(manifest));

    const defaultConfig = { limits: { maxSlots: 10, cooldownSec: 15 } };

    const rounded = resolveManifestConfig({
        manifest,
        defaultConfig,
        overrideData: { limits: { maxSlots: 12.6, cooldownSec: 14.4 } },
    });
    assert.equal(rounded.effective.limits.maxSlots, 13);
    assert.equal(rounded.effective.limits.cooldownSec, 14);
    assert.equal(rounded.clamped.length, 2);

    const clamped = resolveManifestConfig({
        manifest,
        defaultConfig,
        overrideData: { limits: { maxSlots: 999.9, cooldownSec: -5.2 } },
    });
    assert.equal(clamped.effective.limits.maxSlots, 100);
    assert.equal(clamped.effective.limits.cooldownSec, 5);

    const invalidRuntime = resolveManifestConfig({
        manifest,
        defaultConfig,
        overrideData: { limits: { maxSlots: 'abc', cooldownSec: true } },
    });
    assert.equal(invalidRuntime.effective.limits.maxSlots, 10);
    assert.equal(invalidRuntime.effective.limits.cooldownSec, 15);

    const badManifests = [
        { ...manifest, fields: [{ ...manifest.fields[0], min: 1.5 }] },
        { ...manifest, fields: [{ ...manifest.fields[0], max: 9.8 }] },
        { ...manifest, fields: [{ ...manifest.fields[0], step: 0.5 }] },
        { ...manifest, fields: [{ ...manifest.fields[0], step: 0 }] },
        { ...manifest, fields: [{ ...manifest.fields[0], default: 10.2 }] },
    ];
    for (const bad of badManifests) {
        assert.throws(() => validateManifest(bad), TypeError);
    }
});

test('service helpers: evaluateDebitGuardrail, computeStationFee, computeRepairCost e computeNpcTaxedPrice', () => {
    assert.deepEqual(evaluateDebitGuardrail(25), {
        ok: true,
        amount: 25,
        currency: 'galleons',
        reason: 'ok',
    });

    for (const invalid of [0, -10, 12.5, NaN, Infinity, -Infinity, '', null, true, 'abc']) {
        const res = evaluateDebitGuardrail(invalid);
        assert.equal(res.ok, false, `esperava bloqueio para ${String(invalid)}`);
        assert.equal(res.reason, 'invalid_amount');
    }

    const progBlocked = evaluateDebitGuardrail(10, { currency: 'crystals', forProgression: true });
    assert.equal(progBlocked.ok, false);
    assert.equal(progBlocked.reason, 'crystals_forbidden');

    const matBlocked = evaluateDebitGuardrail(10, { currency: 'crystals', forMaterial: true });
    assert.equal(matBlocked.ok, false);
    assert.equal(matBlocked.reason, 'crystals_forbidden');

    const implicitCrystalBlocked = evaluateDebitGuardrail(10, { currency: 'crystals' });
    assert.equal(implicitCrystalBlocked.ok, false);
    assert.equal(implicitCrystalBlocked.reason, 'crystals_forbidden');

    const cosmeticCrystal = evaluateDebitGuardrail(10, { currency: 'crystals', crystalAllowed: true });
    assert.equal(cosmeticCrystal.ok, true);

    const tooLarge = evaluateDebitGuardrail(250, { maxSingleDebit: 200 });
    assert.equal(tooLarge.ok, false);
    assert.equal(tooLarge.reason, 'exceeds_max_single_debit');

    // computeStationFee
    assert.equal(computeStationFee(10, defaultEconomyConfig), 10);
    assert.equal(computeStationFee(10, { lifeSkill: { stationFeeMultiplier: 1.5 } }), 15);
    assert.equal(computeStationFee(10, { fiscal: { stationFeeMultiplier: 2, stationFeeTaxPercent: 10 } }), 22);
    assert.equal(computeStationFee(0, { lifeSkill: { stationFeeMultiplier: 3 } }), 0);
    assert.equal(computeStationFee(-5, defaultEconomyConfig), 0);
    assert.equal(computeStationFee(10, { lifeSkill: { stationFeeMultiplier: -2 } }), 0);

    // computeRepairCost
    assert.equal(computeRepairCost(0, 100, 40, defaultEconomyConfig), 0);
    assert.equal(computeRepairCost(50, 100, 40, defaultEconomyConfig), 20);
    assert.equal(computeRepairCost(50, 100, 40, { lifeSkill: { repairCostMultiplier: 0.5 } }), 10);
    assert.equal(computeRepairCost(200, 100, 40, defaultEconomyConfig), 40);
    assert.equal(computeRepairCost(1, 1000, 10, defaultEconomyConfig), 1);
    assert.equal(computeRepairCost(20, 0, 40, defaultEconomyConfig), 0);

    // computeNpcTaxedPrice (default flag off!)
    assert.equal(computeNpcTaxedPrice(100, defaultEconomyConfig), 100);
    assert.equal(
        computeNpcTaxedPrice(100, { fiscal: { commercialTaxPercent: 4, applyCommercialTaxInNpcShops: false } }),
        100,
    );
    assert.equal(
        computeNpcTaxedPrice(100, { fiscal: { commercialTaxPercent: 4, applyCommercialTaxInNpcShops: true } }),
        104,
    );
    assert.equal(
        computeNpcTaxedPrice(50, { fiscal: { commercialTaxPercent: 10, applyCommercialTaxInNpcShops: true } }),
        55,
    );
});

test('debitWithGuardrail garante idempotência, saldo insuficiente, fallback espécie com rollback, auditoria e bloqueio de Cristais', async () => {
    const account = { id: 1, balance: 100 };
    let cash = 20;
    const txByRef = new Map();
    const auditLogs = [];
    const emitted = [];
    let failCashRemove = false;

    const banking = {
        accounts: { personal: async () => account },
        transactions: {
            get: async (ref) => txByRef.get(ref) || null,
            debit: async (_acc, amt, opts) => {
                if (account.balance < amt) {
                    throw Object.assign(new Error('insufficient funds'), { code: 'HMP_BANK_FUNDS' });
                }
                account.balance -= amt;
                const tx = { id: txByRef.size + 1, type: 'debit', amount: amt, reference: opts.reference };
                txByRef.set(opts.reference, tx);
                return tx;
            },
            credit: async (_acc, amt, opts) => {
                account.balance += amt;
                const tx = { id: txByRef.size + 1, type: 'credit', amount: amt, reference: opts.reference };
                txByRef.set(opts.reference, tx);
                return tx;
            },
        },
    };

    const inventory = {
        inventory: {
            count: async () => cash,
            remove: async (_p, _item, amt) => {
                if (failCashRemove) return 0;
                const taken = Math.min(cash, amt);
                cash -= taken;
                return taken;
            },
            add: async (_p, _item, amt) => {
                cash += amt;
                return amt;
            },
        },
    };

    const debit = createDebitWithGuardrailExecutor({
        getConfig: () => defaultEconomyConfig,
        core: { characters: { active: () => ({ id: 42 }) } },
        banking,
        inventory,
        audit: { record: async (entry) => auditLogs.push(entry) },
        events: { emit: (ev, data) => emitted.push({ ev, data }) },
    });

    const player = { id: 7, nickname: 'BruxoTeste' };

    // 1) Bloqueio de Cristais para material e progressão
    const blockedMat = await debit(player, 10, { currency: 'crystals', forMaterial: true, ref: 'c1' });
    assert.equal(blockedMat.ok, false);
    assert.equal(blockedMat.reason, 'crystals_forbidden');

    const blockedProg = await debit(player, 10, { currency: 'crystals', forProgression: true, ref: 'c2' });
    assert.equal(blockedProg.ok, false);
    assert.equal(blockedProg.reason, 'crystals_forbidden');

    // 2) Saldo insuficiente
    const noFunds = await debit(player, 500, { ref: 'too-expensive', sink: 'repair' });
    assert.equal(noFunds.ok, false);
    assert.equal(noFunds.reason, 'insufficient_funds');
    assert.equal(account.balance, 100);
    assert.equal(cash, 20);

    // 3) Débito + auditoria forçada + idempotência
    const ok = await debit(player, 30, {
        ref: 'repair:tool:42:1',
        sink: 'tool_repair',
        category: 'life_skill',
        reason: 'Reparo de picareta',
        auditAlways: true,
    });
    assert.equal(ok.ok, true);
    assert.equal(ok.bankDebited, 30);
    assert.equal(ok.cashDebited, 0);
    assert.equal(ok.audited, true);
    assert.equal(account.balance, 70);
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].action, 'economy.debit');
    assert.equal(auditLogs[0].after.sink, 'tool_repair');
    assert.equal(auditLogs[0].after.category, 'life_skill');
    assert.equal(auditLogs[0].after.amount, 30);
    assert.ok(emitted.some((e) => e.ev === 'hmp:banking:changed'));

    // Repetição idempotente não debita novamente nem reaudita
    const retry = await debit(player, 30, { ref: 'repair:tool:42:1', auditAlways: true });
    assert.equal(retry.ok, true);
    assert.equal(retry.idempotent, true);
    assert.equal(account.balance, 70);
    assert.equal(auditLogs.length, 1);

    // 4) Falha de espécie estorna banco corretamente
    failCashRemove = true;
    const rollbackRes = await debit(player, 80, { ref: 'mixed:fail:1' });
    assert.equal(rollbackRes.ok, false);
    assert.equal(rollbackRes.reason, 'cash_debit_failed');
    assert.equal(account.balance, 70);
    assert.equal(cash, 20);

    // 5) Fallback espécie com sucesso
    failCashRemove = false;
    const mixedOk = await debit(player, 80, { ref: 'mixed:ok:1' });
    assert.equal(mixedOk.ok, true);
    assert.equal(mixedOk.bankDebited, 70);
    assert.equal(mixedOk.cashDebited, 10);
    assert.equal(account.balance, 0);
    assert.equal(cash, 10);
    // abaixo de suspiciousCreditThreshold (150) e sem auditAlways não audita
    assert.equal(mixedOk.audited, false);
    assert.equal(auditLogs.length, 1);

    // 6) Débito >= threshold audita automaticamente mesmo sem auditAlways, e ref > 64 chars mantém idempotência
    account.balance = 300;
    const longRef = `viccs-economy:debit:very_long_idempotency_reference_${'x'.repeat(40)}`;
    const highDebit = await debit(player, 160, { ref: longRef, sink: 'auction_house', category: 'trade' });
    assert.equal(highDebit.ok, true);
    assert.equal(highDebit.audited, true);
    assert.equal(account.balance, 140);
    assert.equal(auditLogs.length, 2);

    const highRetry = await debit(player, 160, { ref: longRef, sink: 'auction_house', category: 'trade' });
    assert.equal(highRetry.ok, true);
    assert.equal(highRetry.idempotent, true);
    assert.equal(account.balance, 140);
});

test('viccs_economy_daily_mint persiste no MySQL e sobrevive a restart (nova instância)', async () => {
    const mysql = createMockMysql();
    const fixedNow = Date.parse('2026-12-30T20:00:00Z');

    const storeBeforeRestart = createDailyMintStore({ mysql, nowFn: () => fixedNow });
    const ready1 = await storeBeforeRestart.init();
    assert.equal(ready1, true);
    assert.equal(storeBeforeRestart.isDbReady(), true);

    assert.equal(storeBeforeRestart.getSync(101), 0);
    await storeBeforeRestart.record(101, 40);
    await storeBeforeRestart.record(101, 35);
    assert.equal(storeBeforeRestart.getSync(101), 75);

    // Simula restart criando uma nova instância sobre o mesmo banco mockado
    const storeAfterRestart = createDailyMintStore({ mysql, nowFn: () => fixedNow });
    const ready2 = await storeAfterRestart.init();
    assert.equal(ready2, true);
    assert.equal(storeAfterRestart.getSync(101), 75);
    assert.equal(await storeAfterRestart.get(101), 75);

    // Acumula mais após restart
    await storeAfterRestart.record(101, 20);
    assert.equal(storeAfterRestart.getSync(101), 95);

    // Fallback gracioso em memória se MySQL indisponível
    const brokenMysql = {
        async query() {
            throw new Error('mysql offline');
        },
    };
    const fallbackStore = createDailyMintStore({ mysql: brokenMysql, nowFn: () => fixedNow });
    assert.equal(await fallbackStore.init(), false);
    assert.equal(fallbackStore.isDbReady(), false);
    await fallbackStore.record(202, 50);
    assert.equal(fallbackStore.getSync(202), 50);
});

test('viccs-economy/server/main.js expõe helpers em policy, inicia/para watcher e emite configReloaded', async () => {
    const tempOverrides = makeTempDir('viccs-eco-ov-');
    const prevEnv = process.env.ACCIO_OVERRIDES_DIR;
    process.env.ACCIO_OVERRIDES_DIR = tempOverrides;

    const eventHandlers = new Map();
    const emittedEvents = [];
    const exportsMap = new Map();
    const mysql = createMockMysql();
    const overrideFile = path.join(tempOverrides, 'viccs-economy.json');
    fs.writeFileSync(overrideFile, JSON.stringify({ quests: { q1InstructionsStipendGalleons: 40 } }), 'utf8');

    const prevGlobals = {
        Imports: global.Imports,
        Exports: global.Exports,
        Events: global.Events,
    };

    try {
        const balanceApi = {
            ...require('../resources/viccs-core/server/balanceManifest'),
            resolveOverridesDir: () => tempOverrides,
            createOverrideWatcher: (opts) => createOverrideWatcher({ ...opts, overridesDir: tempOverrides }),
        };

        global.Imports = {
            get(name) {
                if (name === 'hmp-lib') return { logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) } };
                if (name === 'hmp-core') return { characters: { active: () => ({ id: 99 }) } };
                if (name === 'hmp-banking') {
                    return {
                        accounts: { personal: async () => ({ id: 1, balance: 200 }) },
                        transactions: {
                            get: async () => null,
                            debit: async (_a, amt, o) => ({ id: 1, amount: amt, reference: o.reference }),
                            credit: async (_a, amt, o) => ({ id: 2, amount: amt, reference: o.reference }),
                        },
                        organizations: { register: () => () => {} },
                    };
                }
                if (name === 'hmp-shops') return { currencies: { register: () => () => {} } };
                if (name === 'hmp-mysql') return mysql;
                if (name === 'viccs-ui') return {};
                if (name === 'viccs-core') {
                    return {
                        config: { load: (_r, def) => def },
                        balance: balanceApi,
                        safeImport: (n) => (n === 'hmp-mysql' ? mysql : null),
                        audit: { record: async () => {} },
                        registry: { register: () => {} },
                    };
                }
                return null;
            },
        };

        global.Exports = {
            register(name, value) {
                exportsMap.set(name, value);
            },
        };

        global.Events = {
            on(ev, fn) {
                if (!eventHandlers.has(ev)) eventHandlers.set(ev, []);
                eventHandlers.get(ev).push(fn);
            },
            emit(ev, payload) {
                emittedEvents.push({ ev, payload });
            },
        };

        const mainPath = require.resolve('../resources/viccs-economy/server/main.js');
        delete require.cache[mainPath];
        require(mainPath);

        const policy = exportsMap.get('policy');
        const statusFn = exportsMap.get('status');
        assert.equal(typeof policy.debitWithGuardrail, 'function');
        assert.equal(typeof policy.computeStationFee, 'function');
        assert.equal(typeof policy.computeRepairCost, 'function');
        assert.equal(typeof policy.computeNpcTaxedPrice, 'function');

        for (const fn of eventHandlers.get('resourceStart') || []) {
            await fn('viccs-economy');
        }
        assert.equal(statusFn().dailyMintPersisted, true);
        assert.equal(statusFn().hotReloadActive, true);

        const debitRes = await policy.debitWithGuardrail({ id: 5, nickname: 'Tester' }, 20, { ref: 'main-smoke-1' });
        assert.equal(debitRes.ok, true);

        for (const fn of eventHandlers.get('resourceStop') || []) {
            await fn('viccs-economy');
        }
        assert.equal(statusFn().hotReloadActive, false);
        assert.ok(emittedEvents.some((e) => e.ev === 'viccs:economy:ready'));
    } finally {
        global.Imports = prevGlobals.Imports;
        global.Exports = prevGlobals.Exports;
        global.Events = prevGlobals.Events;
        if (prevEnv === undefined) delete process.env.ACCIO_OVERRIDES_DIR;
        else process.env.ACCIO_OVERRIDES_DIR = prevEnv;
        fs.rmSync(tempOverrides, { recursive: true, force: true });
    }
});
