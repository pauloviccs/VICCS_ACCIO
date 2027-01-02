'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { describe, it } = require('node:test');

const RESOURCE_DIR = path.resolve(__dirname, '..');
const readText = (rel) => fs.readFileSync(path.join(RESOURCE_DIR, rel), 'utf8');
const readJson = (rel) => JSON.parse(readText(rel));

describe('viccs-loading — Estrutura, contratos e manifesto', () => {
    it('package.json segue o padrão MafiaHub exigido', () => {
        const pkg = readJson('package.json');
        assert.equal(pkg.name, 'viccs-loading');
        assert.equal(pkg.version, '1.0.0');
        assert.equal(pkg.mafiahub.priority, 5);
        assert.deepEqual(pkg.mafiahub.serverScripts, ['server/main.js']);
        assert.deepEqual(pkg.mafiahub.clientScripts, ['client/main.js']);
        assert.deepEqual(pkg.mafiahub.files, ['client/main.js', 'ui/**/*']);
        assert.deepEqual(pkg.mafiahub.exports, ['getConfig', 'status']);
        const deps = pkg.mafiahub.resourceDependencies.map((d) => d.name);
        assert.ok(deps.includes('hmp-lib'));
        assert.ok(deps.includes('viccs-core'));
    });

    it('config/default.json contém todos os campos obrigatórios', () => {
        const cfg = readJson('config/default.json');
        assert.equal(cfg.enabled, true);
        assert.equal(cfg.title, 'ACCIO RP');
        assert.equal(cfg.subtitle, 'Sincronizando Hogwarts...');
        assert.equal(cfg.videoUrl, '');
        assert.equal(cfg.audioUrl, '');
        assert.equal(cfg.posterUrl, '');
        assert.equal(cfg.audioVolume, 0.45);
        assert.equal(cfg.loop, true);
        assert.equal(cfg.muted, false);
        assert.equal(cfg.autoPlay, true);
        assert.ok(cfg.tipText.includes('Shift'));
        assert.equal(cfg.websiteNoticeTitle, 'Acesso Exclusivo');
        assert.ok(cfg.websiteNoticeBody.includes('website'));
        assert.equal(cfg.btn1Label, 'Site Oficial');
        assert.equal(cfg.btn1Url, 'https://acciorp.com.br');
        assert.equal(cfg.btn2Label, 'Discord');
        assert.equal(cfg.btn2Url, 'https://discord.gg/acciorp');
        assert.equal(cfg.btn3Label, 'Regras');
        assert.equal(cfg.btn3Url, 'https://acciorp.com.br/regras');
        assert.equal(cfg.minDisplayMs, 8000);
        assert.equal(cfg.fadeOutMs, 550);
    });

    it('config/balance.manifest.json é válido e compatível com FieldControl.tsx', () => {
        const manifest = readJson('config/balance.manifest.json');
        const defaults = readJson('config/default.json');

        assert.equal(manifest.$schema, 'viccs-balance-manifest');
        assert.equal(manifest.resource, 'viccs-loading');
        assert.equal(manifest.label, 'Tela de Carregamento');
        assert.equal(manifest.overrideFile, 'viccs-loading.json');
        assert.equal(manifest.defaultFile, 'config/default.json');
        assert.equal(manifest.hotReload, true);
        assert.equal(manifest.restartRequired, false);

        const allowedTypes = new Set(['boolean', 'string', 'number']);
        const requiredKeys = Object.keys(defaults);
        const byPath = new Map(manifest.fields.map((f) => [f.path, f]));

        for (const key of requiredKeys) {
            const field = byPath.get(key);
            assert.ok(field, `Campo obrigatório ausente no manifesto: ${key}`);
            assert.ok(allowedTypes.has(field.type), `Tipo inválido em ${key}: ${field.type}`);
            assert.equal(field.default, defaults[key], `Default divergente em ${key}`);
        }

        assert.equal(byPath.get('audioVolume').min, 0);
        assert.equal(byPath.get('audioVolume').max, 1);
        assert.equal(byPath.get('audioVolume').step, 0.05);
        assert.equal(byPath.get('minDisplayMs').min, 0);
        assert.equal(byPath.get('minDisplayMs').max, 15000);
        assert.equal(byPath.get('fadeOutMs').min, 150);
        assert.equal(byPath.get('fadeOutMs').max, 2000);
    });

    it('UI não utiliza backdrop-filter e possui controles completos + brasão SVG', () => {
        const html = readText('ui/index.html');
        const css = readText('ui/styles.css');
        const js = readText('ui/app.js');

        assert.ok(!/backdrop-filter/i.test(html), 'index.html não pode usar backdrop-filter');
        assert.ok(!/backdrop-filter/i.test(css), 'styles.css não pode usar backdrop-filter');
        assert.ok(!/backdrop-filter/i.test(js), 'app.js não pode usar backdrop-filter');

        // Controles de mídia obrigatórios
        assert.ok(html.includes('id="btn-play"'));
        assert.ok(html.includes('id="btn-loop"'));
        assert.ok(html.includes('id="btn-mute"'));
        assert.ok(html.includes('id="volume-slider"'));
        assert.ok(html.includes('id="bg-video"'));
        assert.ok(html.includes('id="bg-audio"'));
        assert.ok(html.includes('id="info-toggle"'));
        assert.ok(html.includes('id="info-panel"'));

        // 3 botões clicáveis
        assert.ok(html.includes('data-btn-index="1"'));
        assert.ok(html.includes('data-btn-index="2"'));
        assert.ok(html.includes('data-btn-index="3"'));

        // Persistência em localStorage e toast de cópia
        assert.ok(js.includes('localStorage'));
        assert.ok(js.includes('Link copiado!'));
        assert.ok(js.includes('viccs:loading:ui:copy'));

        // Brasão copiado para ui/assets/
        assert.ok(fs.existsSync(path.join(RESOURCE_DIR, 'ui/assets/ACCIO_4Colors_RBG.svg')));
        assert.ok(html.includes('assets/ACCIO_4Colors_RBG.svg'));
    });
});

describe('viccs-loading — Runtime server/main.js e client/main.js', () => {
    it('server emite viccs:loading:config no playerJoin e faz broadcast no reload do override', () => {
        const events = new Map();
        const exportsMap = new Map();
        let watcherOpts = null;
        let watcherStarted = false;
        let watcherStopped = false;
        let currentEffective = { ...readJson('config/default.json') };

        const emittedJoin = [];
        const emittedAll = [];
        const p1 = { id: 1, connected: true, emit: (ev, raw) => emittedJoin.push([ev, JSON.parse(raw)]) };
        const p2 = { id: 2, connected: true, emit: (ev, raw) => emittedAll.push([ev, JSON.parse(raw)]) };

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
            Error,
            __dirname: path.join(RESOURCE_DIR, 'server'),
            require: (id) => {
                if (id === '../config/default.json') return readJson('config/default.json');
                throw new Error(`Unexpected require: ${id}`);
            },
            Imports: {
                get: (name) => {
                    if (name === 'hmp-lib') {
                        return { logger: { create: () => ({ info() {}, warn() {}, error() {} }) } };
                    }
                    if (name === 'viccs-core') {
                        return {
                            config: { load: () => ({ ...currentEffective }) },
                            balance: {
                                loadManifest: () => readJson('config/balance.manifest.json'),
                                loadWithManifest: () => ({ effective: { ...currentEffective } }),
                                resolveOverridesDir: () => path.join(RESOURCE_DIR, '__tmp_overrides__'),
                                createOverrideWatcher: (opts) => {
                                    watcherOpts = opts;
                                    return {
                                        start: () => { watcherStarted = true; },
                                        stop: () => { watcherStopped = true; },
                                    };
                                },
                            },
                        };
                    }
                    return null;
                },
            },
            PlayerManager: { getAll: () => [p1, p2] },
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

        vm.runInNewContext(readText('server/main.js'), sandbox, { filename: 'server/main.js' });

        assert.equal(watcherStarted, true);
        assert.equal(watcherOpts.overrideFile, 'viccs-loading.json');
        assert.equal(watcherOpts.intervalMs, 5000);
        assert.ok(exportsMap.has('getConfig'));
        assert.ok(exportsMap.has('status'));

        // playerJoin envia config
        for (const fn of events.get('playerJoin') || []) fn(p1);
        assert.equal(emittedJoin.length, 1);
        assert.equal(emittedJoin[0][0], 'viccs:loading:config');
        assert.equal(emittedJoin[0][1].title, 'ACCIO RP');

        // hot-reload faz broadcast para todos os jogadores
        currentEffective = { ...currentEffective, title: 'ACCIO TESTE', videoUrl: 'https://cdn.example.com/intro.mp4' };
        watcherOpts.onReload();
        assert.equal(emittedJoin.length, 2);
        assert.equal(emittedJoin[1][1].title, 'ACCIO TESTE');
        assert.equal(emittedAll.length, 1);
        assert.equal(emittedAll[0][1].videoUrl, 'https://cdn.example.com/intro.mp4');

        // resourceStop encerra watcher
        for (const fn of events.get('resourceStop') || []) fn('viccs-loading');
        assert.equal(watcherStopped, true);
    });

    it('client cria WebView zIndex 250, transiciona worldReady→loadingFinished e libera recursos no resourceStop', () => {
        const events = new Map();
        const webEvents = new Map();
        const webCalls = [];
        const emittedToView = [];
        const emittedToServer = [];
        const scheduledTimers = [];
        let copiedText = null;
        let leaseReleased = 0;
        let viewDestroyed = false;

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
            setTimeout: (fn, ms) => {
                const entry = { fn, ms, cleared: false };
                scheduledTimers.push(entry);
                return scheduledTimers.length - 1;
            },
            clearTimeout: (id) => {
                if (scheduledTimers[id]) scheduledTimers[id].cleared = true;
            },
            setClipboard: (text) => {
                copiedText = text;
                return true;
            },
            Imports: {
                get: (name) => {
                    if (name === 'hmp-lib') {
                        return {
                            input: {
                                controls: {
                                    acquire: () => ({ release: () => { leaseReleased += 1; } }),
                                },
                            },
                        };
                    }
                    return null;
                },
            },
            Input: { showCursor: () => {} },
            Web: {
                createView: (url, opts) => {
                    webCalls.push({ op: 'createView', url, opts });
                    return 42;
                },
                on: (_viewId, ev, fn) => {
                    if (!webEvents.has(ev)) webEvents.set(ev, []);
                    webEvents.get(ev).push(fn);
                },
                emit: (_viewId, ev, payload) => {
                    emittedToView.push([ev, payload]);
                },
                showView: (id) => webCalls.push({ op: 'showView', id }),
                hideView: (id) => webCalls.push({ op: 'hideView', id }),
                focusView: (id, focus) => webCalls.push({ op: 'focusView', id, focus }),
                destroyView: (id) => {
                    webCalls.push({ op: 'destroyView', id });
                    viewDestroyed = true;
                },
            },
            Events: {
                on: (name, fn) => {
                    if (!events.has(name)) events.set(name, []);
                    events.get(name).push(fn);
                },
                emitServer: (name, payload) => emittedToServer.push([name, payload]),
            },
        };

        vm.runInNewContext(readText('client/main.js'), sandbox, { filename: 'client/main.js' });

        // WebView criada com zIndex 250
        assert.equal(webCalls[0].op, 'createView');
        assert.equal(webCalls[0].url, 'fw://resources/viccs-loading/ui/index.html');
        assert.equal(webCalls[0].opts.zIndex, 250);

        // View pronta -> exibe e solicita config
        for (const fn of webEvents.get('ready') || []) fn();
        assert.ok(emittedToServer.some(([ev]) => ev === 'viccs:loading:config:request'));
        assert.ok(webCalls.some((c) => c.op === 'showView'));

        // Config com minDisplayMs=0 e fadeOutMs=300 para testar fechamento determinístico
        for (const fn of events.get('viccs:loading:config') || []) {
            fn(JSON.stringify({ minDisplayMs: 0, fadeOutMs: 300 }));
        }

        // worldReady -> 85%
        for (const fn of events.get('worldReady') || []) fn();
        const wr = emittedToView.filter(([ev]) => ev === 'viccs:loading:progress').pop();
        assert.equal(wr[1].percent, 85);
        assert.equal(wr[1].status, 'Preparando o castelo...');

        // copy URL via WebView event
        const copyRes = (webEvents.get('viccs:loading:ui:copy') || [])[0](
            JSON.stringify({ url: 'https://acciorp.com.br' }),
        );
        assert.equal(copiedText, 'https://acciorp.com.br');
        assert.deepEqual({ ...copyRes }, { ok: true, url: 'https://acciorp.com.br' });
        const copyEvent = emittedToView.filter(([ev]) => ev === 'viccs:loading:ui:copyResult').pop();
        assert.deepEqual({ ...copyEvent[1] }, { ok: true, url: 'https://acciorp.com.br' });

        // loadingFinished -> 100% + close event + hideView após fadeOutMs
        for (const fn of events.get('loadingFinished') || []) fn();
        const lf = emittedToView.filter(([ev]) => ev === 'viccs:loading:progress').pop();
        assert.equal(lf[1].percent, 100);
        assert.equal(lf[1].status, 'Bem-vindo a Hogwarts');
        const closeEvt = emittedToView.filter(([ev]) => ev === 'viccs:loading:close').pop();
        assert.equal(closeEvt[1].fadeOutMs, 300);

        // Executa timer pendente do fade-out
        const hideTimer = scheduledTimers.find((t) => !t.cleared);
        assert.ok(hideTimer, 'Timer de hideView deve estar agendado');
        hideTimer.fn();
        assert.ok(webCalls.some((c) => c.op === 'hideView'));
        assert.ok(leaseReleased >= 1);

        // resourceStop destrói a view
        for (const fn of events.get('resourceStop') || []) fn('viccs-loading');
        assert.equal(viewDestroyed, true);
    });
});
