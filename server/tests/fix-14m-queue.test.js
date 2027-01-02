'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { describe, it } = require('node:test');

const SERVER_ROOT = path.resolve(__dirname, '..');
const LOADING_DIR = path.join(SERVER_ROOT, 'resources/viccs-loading');
const LOADING_SERVER = path.join(LOADING_DIR, 'server/main.js');
const QUEUE_SERVICE_PATH = path.join(LOADING_DIR, 'server/queueService.js');
const DEFAULT_CFG_PATH = path.join(LOADING_DIR, 'config/default.json');
const MANIFEST_PATH = path.join(LOADING_DIR, 'config/balance.manifest.json');
const QUEUE_DEFAULT_PATH = path.join(LOADING_DIR, 'config/queue.default.json');

const { createQueueService, resolvePlayerRole } = require(QUEUE_SERVICE_PATH);
const queueDefaults = JSON.parse(fs.readFileSync(QUEUE_DEFAULT_PATH, 'utf8'));
const defaultCfg = JSON.parse(fs.readFileSync(DEFAULT_CFG_PATH, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

function makeTempOverridesDir() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'accio-queue-14m-'));
}

function writeQueueOverride(dir, data) {
    fs.writeFileSync(path.join(dir, 'viccs-loading-queue.json'), JSON.stringify(data, null, 2), 'utf8');
}

function makePlayer(overrides = {}) {
    return {
        id: overrides.id ?? 1,
        connected: overrides.connected !== false,
        emitted: [],
        emit(ev, raw) {
            this.emitted.push([ev, JSON.parse(raw)]);
        },
        ...overrides,
    };
}

describe('Wave 14m — Configurações e tempo mínimo de 8000ms', () => {
    it('default.json, balance.manifest.json e queue.default.json possuem os valores corretos', () => {
        assert.equal(defaultCfg.minDisplayMs, 8000);
        const minField = manifest.fields.find((f) => f.path === 'minDisplayMs');
        assert.ok(minField);
        assert.equal(minField.default, 8000);

        assert.equal(queueDefaults.enabled, true);
        assert.equal(queueDefaults.minLoadScreenMs, 8000);
        assert.equal(queueDefaults.entryIntervalMs, 1500);
        assert.equal(queueDefaults.maxWaitMs, 45000);
        assert.deepEqual(queueDefaults.assignments, []);

        const byId = new Map(queueDefaults.roles.map((r) => [r.id, r]));
        assert.deepEqual(byId.get('founder'), { id: 'founder', name: 'Fundador', priority: 100, color: '#F5D276', enabled: true });
        assert.deepEqual(byId.get('staff'), { id: 'staff', name: 'Staff', priority: 80, color: '#D89B35', enabled: true });
        assert.deepEqual(byId.get('vip'), { id: 'vip', name: 'VIP', priority: 50, color: '#7C3AED', enabled: true });
        assert.deepEqual(byId.get('default'), { id: 'default', name: 'Padrão', priority: 0, color: '#8C7F73', enabled: true });
    });

    it('segura jogador pelo tempo mínimo de 8000ms mesmo se loadingFinished chegar antes', () => {
        let nowMs = 10000;
        const released = [];
        const tmpDir = makeTempOverridesDir();
        try {
            const svc = createQueueService({
                defaultConfig: queueDefaults,
                overridesDir: tmpDir,
                now: () => nowMs,
                onRelease: (player, meta) => released.push({ id: player.id, at: nowMs, meta }),
            });

            const p = makePlayer({ id: 10 });
            svc.recordJoin(p, nowMs);

            // loadingFinished chega cedo (com 1500ms)
            nowMs += 1500;
            const enq = svc.enqueue(p, { reason: 'loadingFinished' });
            assert.equal(enq.queued, true);
            assert.equal(enq.released, false);
            assert.equal(released.length, 0);

            // Ainda em 7999ms desde join -> continua segurado
            nowMs = 17999;
            assert.equal(svc.processQueue(), null);
            assert.equal(released.length, 0);

            // Em exatos 8000ms -> liberado
            nowMs = 18000;
            const out = svc.processQueue();
            assert.equal(out.id, 10);
            assert.equal(released.length, 1);
            assert.equal(released[0].at, 18000);
            assert.equal(released[0].meta.forced, false);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});

describe('Wave 14m — Fila indiana, FIFO, intervalo, desconexão e fallback', () => {
    it('libera na ordem EXATA Fundador -> Staff -> VIP -> Padrão independente da ordem de entrada', () => {
        let nowMs = 0;
        const released = [];
        const tmpDir = makeTempOverridesDir();
        try {
            writeQueueOverride(tmpDir, {
                assignments: [
                    { playerKey: 'disc-founder', label: 'Dono', roleId: 'founder', assignedAt: '2027-01-01T00:00:00Z' },
                    { playerKey: 'ACC-STAFF', label: 'Mod', roleId: 'staff', assignedAt: '2027-01-01T00:00:00Z' },
                    { playerKey: 'vip_nick', label: 'VIP', roleId: 'vip', assignedAt: '2027-01-01T00:00:00Z' },
                ],
            });

            const svc = createQueueService({
                defaultConfig: queueDefaults,
                overridesDir: tmpDir,
                now: () => nowMs,
                onRelease: (player) => released.push(player.label),
            });

            const pDefault = makePlayer({ id: 1, label: 'Padrão' });
            const pVip = makePlayer({ id: 2, label: 'VIP', nickname: 'VIP_Nick' });
            const pStaff = makePlayer({ id: 3, label: 'Staff', accountId: 'acc-staff' });
            const pFounder = makePlayer({ id: 4, label: 'Fundador', discordId: 'DISC-FOUNDER' });

            // Todos conectam em t=0
            for (const p of [pDefault, pVip, pStaff, pFounder]) svc.recordJoin(p, 0);

            // Entram na fila em ordem INVERSA da prioridade
            nowMs = 100; svc.enqueue(pDefault);
            nowMs = 200; svc.enqueue(pVip);
            nowMs = 300; svc.enqueue(pStaff);
            nowMs = 400; svc.enqueue(pFounder);
            assert.equal(svc.size(), 4);
            assert.deepEqual(released, []);

            // Em t=8000 libera apenas 1: Fundador
            nowMs = 8000;
            svc.processQueue();
            assert.deepEqual(released, ['Fundador']);

            // Em t=9499 ainda dentro do entryIntervalMs (1500ms) -> ninguém sai
            nowMs = 9499;
            assert.equal(svc.processQueue(), null);
            assert.deepEqual(released, ['Fundador']);

            // Em t=9500 libera Staff
            nowMs = 9500;
            svc.processQueue();
            assert.deepEqual(released, ['Fundador', 'Staff']);

            // Em t=11000 libera VIP
            nowMs = 11000;
            svc.processQueue();
            assert.deepEqual(released, ['Fundador', 'Staff', 'VIP']);

            // Em t=12500 libera Padrão
            nowMs = 12500;
            svc.processQueue();
            assert.deepEqual(released, ['Fundador', 'Staff', 'VIP', 'Padrão']);
            assert.equal(svc.size(), 0);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('mantém FIFO estrito dentro do mesmo cargo (VIP1 antes de VIP2) e escolhe maior prioridade ativa', () => {
        let nowMs = 0;
        const released = [];
        const tmpDir = makeTempOverridesDir();
        try {
            writeQueueOverride(tmpDir, {
                assignments: [
                    { playerKey: 'vip-1', label: 'VIP1', roleId: 'vip', assignedAt: '2027-01-01T00:00:00Z' },
                    { playerKey: 'vip-2', label: 'VIP2', roleId: 'vip', assignedAt: '2027-01-01T00:00:00Z' },
                    { playerKey: 'dual-id', label: 'DualVIP', roleId: 'vip', assignedAt: '2027-01-01T00:00:00Z' },
                    { playerKey: 'dual-guid', label: 'DualStaff', roleId: 'staff', assignedAt: '2027-01-01T00:00:00Z' },
                ],
            });

            const svc = createQueueService({
                defaultConfig: queueDefaults,
                overridesDir: tmpDir,
                now: () => nowMs,
                onRelease: (player) => released.push(player.id),
            });

            const vip1 = makePlayer({ id: 'vip-1' });
            const vip2 = makePlayer({ id: 'vip-2' });
            const dual = makePlayer({ id: 'dual-id', guid: 'DUAL-GUID' });

            assert.equal(resolvePlayerRole(dual, svc.getConfig()).id, 'staff');

            svc.recordJoin(vip1, 0);
            svc.recordJoin(vip2, 0);
            svc.recordJoin(dual, 0);

            nowMs = 500;
            svc.enqueue(vip1);
            svc.enqueue(vip2);
            svc.enqueue(dual);

            nowMs = 8000; svc.processQueue();
            nowMs = 9500; svc.processQueue();
            nowMs = 11000; svc.processQueue();
            assert.deepEqual(released, ['dual-id', 'vip-1', 'vip-2']);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('playerDisconnect remove da fila sem travar o próximo e sem consumir intervalo', () => {
        let nowMs = 0;
        const released = [];
        const tmpDir = makeTempOverridesDir();
        try {
            writeQueueOverride(tmpDir, {
                assignments: [
                    { playerKey: 'p-staff', label: 'Staff', roleId: 'staff', assignedAt: '2027-01-01T00:00:00Z' },
                ],
            });

            const svc = createQueueService({
                defaultConfig: queueDefaults,
                overridesDir: tmpDir,
                now: () => nowMs,
                onRelease: (player) => released.push(player.id),
            });

            const staff = makePlayer({ id: 'p-staff' });
            const next = makePlayer({ id: 'p-next' });
            svc.recordJoin(staff, 0);
            svc.recordJoin(next, 0);
            nowMs = 100;
            svc.enqueue(staff);
            svc.enqueue(next);

            // Staff desconecta antes da liberação
            assert.equal(svc.remove(staff), true);
            assert.equal(svc.size(), 1);

            // Próximo sai imediatamente em t=8000
            nowMs = 8000;
            svc.processQueue();
            assert.deepEqual(released, ['p-next']);
            assert.equal(svc.size(), 0);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('fallback maxWaitMs (45000ms) libera jogador mesmo antes de minLoadScreenMs ou dentro do intervalo', () => {
        let nowMs = 0;
        const released = [];
        const tmpDir = makeTempOverridesDir();
        try {
            writeQueueOverride(tmpDir, {
                minLoadScreenMs: 60000,
                maxWaitMs: 45000,
                entryIntervalMs: 30000,
            });

            const svc = createQueueService({
                defaultConfig: queueDefaults,
                overridesDir: tmpDir,
                now: () => nowMs,
                onRelease: (player, meta) => released.push({ id: player.id, forced: meta.forced }),
            });

            const p1 = makePlayer({ id: 'stuck-1' });
            svc.recordJoin(p1, 0);
            svc.enqueue(p1);

            nowMs = 44999;
            assert.equal(svc.processQueue(), null);
            assert.equal(released.length, 0);

            nowMs = 45000;
            svc.processQueue();
            assert.deepEqual(released, [{ id: 'stuck-1', forced: true }]);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('hot-reload de viccs-loading-queue.json atualiza prioridades em tempo de execução', () => {
        let nowMs = 0;
        const tmpDir = makeTempOverridesDir();
        try {
            const svc = createQueueService({
                defaultConfig: queueDefaults,
                overridesDir: tmpDir,
                now: () => nowMs,
            });

            const p = makePlayer({ id: 'char-42', characterId: 'CHAR-42' });
            assert.equal(svc.resolveRole(p).id, 'default');
            svc.enqueue(p);

            writeQueueOverride(tmpDir, {
                assignments: [
                    { playerKey: 'char-42', label: 'Promovido', roleId: 'vip', assignedAt: '2027-01-01T00:00:00Z' },
                ],
            });
            const res = svc.loadConfig(false);
            assert.equal(res.reloaded, true);
            assert.equal(svc.resolveRole(p).id, 'vip');
            assert.equal(svc.getStatus().entries[0].priority, 50);
            assert.equal(svc.getStatus().reloadCount, 1);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});

describe('Wave 14m — Integração server/main.js (invisível ao jogador)', () => {
    it('payloads emitidos ao cliente NÃO contêm queue, position, fila ou contagem e respeita resourceStop', () => {
        const events = new Map();
        const exportsMap = new Map();
        const intervals = [];
        const timeouts = [];
        let fakeNow = 1000;
        const tmpDir = makeTempOverridesDir();

        const FakeDate = function (...args) {
            return args.length ? new Date(...args) : new Date(fakeNow);
        };
        FakeDate.now = () => fakeNow;
        FakeDate.prototype = Date.prototype;

        try {
            const sandbox = {
                console: { info() {}, warn() {}, error() {}, log() {} },
                Date: FakeDate,
                JSON,
                Math,
                Number,
                String,
                Boolean,
                Object,
                Array,
                Map,
                Set,
                Error,
                setInterval: (fn, ms) => {
                    const handle = { fn, ms, cleared: false, unref() {} };
                    intervals.push(handle);
                    return handle;
                },
                clearInterval: (handle) => {
                    if (handle) handle.cleared = true;
                },
                setTimeout: (fn, ms) => {
                    const handle = { fn, ms, cleared: false };
                    timeouts.push(handle);
                    return handle;
                },
                clearTimeout: (handle) => {
                    if (handle) handle.cleared = true;
                },
                __dirname: path.join(LOADING_DIR, 'server'),
                require: (id) => {
                    if (id === '../config/default.json') return defaultCfg;
                    if (id === '../config/queue.default.json') return queueDefaults;
                    if (id === './queueService') return require(QUEUE_SERVICE_PATH);
                    throw new Error(`Unexpected require: ${id}`);
                },
                Imports: {
                    get: (name) => {
                        if (name === 'hmp-lib') return { logger: { create: () => ({ info() {}, warn() {}, error() {} }) } };
                        if (name === 'viccs-core') {
                            return {
                                config: { load: () => ({ ...defaultCfg }) },
                                balance: {
                                    loadManifest: () => manifest,
                                    loadWithManifest: () => ({ effective: { ...defaultCfg } }),
                                    resolveOverridesDir: () => tmpDir,
                                    createOverrideWatcher: () => ({ start() {}, stop() {} }),
                                },
                            };
                        }
                        return null;
                    },
                },
                PlayerManager: { getAll: () => [] },
                Events: {
                    on: (name, fn) => {
                        if (!events.has(name)) events.set(name, []);
                        events.get(name).push(fn);
                    },
                    emit: () => {},
                },
                Exports: {
                    register: (name, fn) => exportsMap.set(name, fn),
                },
            };

            vm.runInNewContext(fs.readFileSync(LOADING_SERVER, 'utf8'), sandbox, { filename: 'server/main.js' });

            // Deve iniciar watcher de 5s + tick da fila
            assert.ok(intervals.some((i) => i.ms === 5000), 'Deve fazer watch de viccs-loading-queue.json a cada 5s');
            assert.ok(exportsMap.has('getQueueStatus'));

            const player = makePlayer({ id: 77 });
            for (const fn of events.get('playerJoin') || []) fn(player);
            fakeNow = 2000;
            for (const fn of events.get('loadingFinished') || []) fn(player);

            // Ainda não completou 8000ms -> close retido!
            assert.equal(player.emitted.some(([ev]) => ev === 'viccs:loading:close'), false);
            assert.equal(exportsMap.get('getQueueStatus')().size, 1);

            // Avança para 9000ms (8000ms desde join em 1000) e dispara tick da fila
            fakeNow = 9000;
            const tickInterval = intervals.find((i) => i.ms < 5000);
            assert.ok(tickInterval);
            tickInterval.fn();

            assert.equal(exportsMap.get('getQueueStatus')().size, 0);
            const closeMsgs = player.emitted.filter(([ev]) => ev === 'viccs:loading:close');
            assert.equal(closeMsgs.length, 1);

            // Nenhum payload enviado ao cliente pode conter queue, position, fila ou contagem
            const allPayloadsText = JSON.stringify(player.emitted);
            assert.ok(!/queue|position|fila|count|size|waiting/i.test(allPayloadsText), `Payload vazou metadado de fila: ${allPayloadsText}`);

            // resourceStop limpa todos os intervals
            for (const fn of events.get('resourceStop') || []) fn('viccs-loading');
            assert.ok(intervals.every((i) => i.cleared), 'Todos os intervals devem ser limpos no resourceStop');
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});
