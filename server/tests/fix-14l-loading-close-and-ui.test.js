'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { describe, it } = require('node:test');

const SERVER_ROOT = path.resolve(__dirname, '..');
const LOADING_SERVER = path.join(SERVER_ROOT, 'resources/viccs-loading/server/main.js');
const LOADING_CLIENT = path.join(SERVER_ROOT, 'resources/viccs-loading/client/main.js');
const LOADING_CSS = path.join(SERVER_ROOT, 'resources/viccs-loading/ui/styles.css');
const LOADING_DEFAULT = path.join(SERVER_ROOT, 'resources/viccs-loading/config/default.json');
const LOADING_MANIFEST = path.join(SERVER_ROOT, 'resources/viccs-loading/config/balance.manifest.json');

describe('Wave 14l — Fix 78% travado (server push + destroyView)', () => {
    it('server/main.js emite viccs:loading:progress no worldReady e viccs:loading:close no loadingFinished (+ fallback 12s)', () => {
        const events = new Map();
        const timers = [];
        const emitted = [];
        const player = {
            id: 9,
            connected: true,
            emit: (ev, raw) => emitted.push([ev, JSON.parse(raw)]),
        };
        const defaults = JSON.parse(fs.readFileSync(LOADING_DEFAULT, 'utf8'));
        const manifest = JSON.parse(fs.readFileSync(LOADING_MANIFEST, 'utf8'));

        const sandbox = {
            console,
            Date,
            JSON,
            Math,
            Number,
            String,
            Boolean,
            Object,
            Array,
            Map,
            Error,
            setTimeout: (fn, ms) => {
                const entry = { fn, ms, cleared: false };
                timers.push(entry);
                return entry;
            },
            clearTimeout: (entry) => {
                if (entry) entry.cleared = true;
            },
            __dirname: path.join(SERVER_ROOT, 'resources/viccs-loading/server'),
            require: (id) => {
                if (id === '../config/default.json') return defaults;
                throw new Error(`Unexpected require: ${id}`);
            },
            Imports: {
                get: (name) => {
                    if (name === 'hmp-lib') return { logger: { create: () => ({ info() {}, warn() {}, error() {} }) } };
                    if (name === 'viccs-core') {
                        return {
                            config: { load: () => ({ ...defaults }) },
                            balance: {
                                loadManifest: () => manifest,
                                loadWithManifest: () => ({ effective: { ...defaults } }),
                                resolveOverridesDir: () => os.tmpdir(),
                                createOverrideWatcher: () => ({ start() {}, stop() {} }),
                            },
                        };
                    }
                    return null;
                },
            },
            PlayerManager: { getAll: () => [player] },
            Events: {
                on: (name, fn) => {
                    if (!events.has(name)) events.set(name, []);
                    events.get(name).push(fn);
                },
                emit: () => {},
            },
            Exports: { register: () => {} },
        };

        vm.runInNewContext(fs.readFileSync(LOADING_SERVER, 'utf8'), sandbox, { filename: 'server/main.js' });

        // 1. worldReady envia 85% e agenda fallback de 12s
        for (const fn of events.get('worldReady') || []) fn(player);
        assert.equal(emitted.length, 1);
        assert.equal(emitted[0][0], 'viccs:loading:progress');
        assert.equal(emitted[0][1].percent, 85);
        assert.equal(timers.length, 1);
        assert.equal(timers[0].ms, 12000);
        assert.equal(timers[0].cleared, false);

        // 2. loadingFinished cancela fallback, envia 100% e viccs:loading:close
        for (const fn of events.get('loadingFinished') || []) fn(player);
        assert.equal(timers[0].cleared, true);
        assert.equal(emitted[1][0], 'viccs:loading:progress');
        assert.equal(emitted[1][1].percent, 100);
        assert.equal(emitted[2][0], 'viccs:loading:close');
        assert.equal(emitted[2][1].reason, 'loadingFinished');

        // 3. Novo worldReady cujo loadingFinished nunca vem dispara fallback 12s -> close
        emitted.length = 0;
        for (const fn of events.get('worldReady') || []) fn(player);
        assert.equal(timers.length, 2);
        timers[1].fn();
        assert.ok(emitted.some(([ev, p]) => ev === 'viccs:loading:close' && p.reason === 'worldReady_fallback'));

        // 4. playerDisconnect limpa timer pendente
        for (const fn of events.get('worldReady') || []) fn(player);
        for (const fn of events.get('playerDisconnect') || []) fn(player);
        assert.equal(timers[2].cleared, true);
    });

    it('client/main.js fecha e DESTRÓI WebView + libera controlsLease ao receber viccs:loading:close do servidor', () => {
        const events = new Map();
        const webEvents = new Map();
        const webCalls = [];
        const timers = [];
        let leaseReleased = 0;

        const sandbox = {
            console: { info() {}, warn() {}, error() {}, log() {} },
            Date,
            JSON,
            Math,
            Number,
            String,
            Boolean,
            Object,
            Array,
            setTimeout: (fn, ms) => {
                const entry = { fn, ms, cleared: false };
                timers.push(entry);
                return timers.length - 1;
            },
            clearTimeout: (id) => {
                if (timers[id]) timers[id].cleared = true;
            },
            Imports: {
                get: (name) => name === 'hmp-lib'
                    ? { input: { controls: { acquire: () => ({ release: () => { leaseReleased += 1; } }) } } }
                    : null,
            },
            Input: { showCursor: () => {} },
            Web: {
                createView: (url, opts) => {
                    webCalls.push({ op: 'createView', url, opts });
                    return 5;
                },
                on: (_id, ev, fn) => {
                    if (!webEvents.has(ev)) webEvents.set(ev, []);
                    webEvents.get(ev).push(fn);
                },
                emit: () => {},
                showView: (id) => webCalls.push({ op: 'showView', id }),
                hideView: (id) => webCalls.push({ op: 'hideView', id }),
                focusView: (id, focus) => webCalls.push({ op: 'focusView', id, focus }),
                destroyView: (id) => webCalls.push({ op: 'destroyView', id }),
            },
            Events: {
                on: (name, fn) => {
                    if (!events.has(name)) events.set(name, []);
                    events.get(name).push(fn);
                },
                emitServer: () => {},
            },
        };

        vm.runInNewContext(fs.readFileSync(LOADING_CLIENT, 'utf8'), sandbox, { filename: 'client/main.js' });
        for (const fn of webEvents.get('ready') || []) fn();
        for (const fn of events.get('viccs:loading:config') || []) {
            fn(JSON.stringify({ minDisplayMs: 0, fadeOutMs: 250 }));
        }
        // Simula push do servidor (sem disparar loadingFinished local!)
        for (const fn of events.get('viccs:loading:close') || []) {
            fn(JSON.stringify({ fadeOutMs: 250, reason: 'loadingFinished' }));
        }

        const activeTimers = timers.filter((t) => !t.cleared);
        assert.ok(activeTimers.length >= 1, 'Timer de fade/safety deve estar agendado');
        activeTimers[0].fn();

        assert.ok(webCalls.some((c) => c.op === 'focusView' && c.id === 5 && c.focus === false), 'Deve desfocar view 5');
        assert.ok(webCalls.some((c) => c.op === 'hideView' && c.id === 5), 'Deve ocultar view 5');
        assert.ok(webCalls.some((c) => c.op === 'destroyView' && c.id === 5), 'Deve destruir view 5');
        assert.equal(leaseReleased, 1, 'Deve liberar controlsLease para desbloquear chat/gameplay');
    });

    it('ui/styles.css corrige [hidden] duplicado e usa barra minimalista sutil', () => {
        const css = fs.readFileSync(LOADING_CSS, 'utf8');
        assert.match(css, /\[hidden\][\s\S]*display:\s*none\s*!important/i, 'Regra [hidden] !important obrigatória');
        assert.match(css, /\.icon-btn\s*\{[^}]*width:\s*24px/i, 'Botões da barra de mídia devem ser sutis (24px)');
        assert.match(css, /\.progress-track\s*\{[^}]*height:\s*3px/i, 'Trilha de progresso deve ser fina (3px)');
        assert.ok(!/backdrop-filter/i.test(css), 'Zero backdrop-filter no CEF');
    });

    it('loadingEngine.saveUploadedAsset aceita .png/.mp3/.mp4 com magic bytes e auto-aplica targetField', async () => {
        const engineUrl = pathToFileURL(
            path.resolve(SERVER_ROOT, '..', 'web_accio_adminDashboard', 'server', 'loadingEngine.mjs'),
        ).href;
        const { createLoadingEngine } = await import(engineUrl);

        const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'accio-loading-14l-'));
        const overridesDir = path.join(tmpRoot, 'data', 'overrides');
        const cfgDir = path.join(tmpRoot, 'resources', 'viccs-loading', 'config');
        fs.mkdirSync(cfgDir, { recursive: true });
        fs.copyFileSync(LOADING_DEFAULT, path.join(cfgDir, 'default.json'));

        try {
            const engine = createLoadingEngine({ serverRoot: tmpRoot, overridesDir });
            const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
            const pngRes = await engine.saveUploadedAsset(fakePng, 'fundo.png', { targetField: 'posterUrl' });
            assert.equal(pngRes.kind, 'image');
            assert.equal(pngRes.autoApplied, true);
            assert.equal(engine.getConfig().config.posterUrl, 'fw://resources/viccs-loading/ui/assets/media/fundo.png');

            const fakeMp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(20, 0)]);
            const mp3Res = await engine.saveUploadedAsset(fakeMp3, 'tema.mp3', { targetField: 'audioUrl' });
            assert.equal(mp3Res.kind, 'audio');
            assert.equal(mp3Res.autoApplied, true);
            assert.equal(engine.getConfig().config.audioUrl, 'fw://resources/viccs-loading/ui/assets/media/tema.mp3');

            await assert.rejects(
                () => engine.saveUploadedAsset(Buffer.from('NOT_A_PNG_FILE_12345'), 'fake.png', { targetField: 'posterUrl' }),
                (err) => err && err.code === 'INVALID_ASSET_SIGNATURE',
            );
        } finally {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
    });
});
