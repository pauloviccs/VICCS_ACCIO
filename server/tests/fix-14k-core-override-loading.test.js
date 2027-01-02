'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const os = require('node:os');
const { describe, it } = require('node:test');

const SERVER_ROOT = path.resolve(__dirname, '..');
const CORE_MAIN = path.join(SERVER_ROOT, 'resources/viccs-core/server/main.js');
const LOADING_SERVER = path.join(SERVER_ROOT, 'resources/viccs-loading/server/main.js');
const LOADING_CLIENT = path.join(SERVER_ROOT, 'resources/viccs-loading/client/main.js');
const LOADING_UI_HTML = path.join(SERVER_ROOT, 'resources/viccs-loading/ui/index.html');
const LOADING_UI_JS = path.join(SERVER_ROOT, 'resources/viccs-loading/ui/app.js');
const LOADING_DEFAULT = path.join(SERVER_ROOT, 'resources/viccs-loading/config/default.json');
const LOADING_MANIFEST = path.join(SERVER_ROOT, 'resources/viccs-loading/config/balance.manifest.json');

describe('Wave 14k — viccs-core override merge (logs/93)', () => {
    it('mescla identity e featureToggles de data/viccs-core.json mesmo com balance.manifest.json e nunca loga segredos', () => {
        const src = fs.readFileSync(CORE_MAIN, 'utf8');
        assert.ok(src.includes('function mergeRuntimeCoreSecrets()'), 'mergeRuntimeCoreSecrets deve existir');
        assert.ok(src.includes('parsed.identity'), 'deve mesclar parsed.identity');
        assert.ok(src.includes('parsed.featureToggles'), 'deve mesclar parsed.featureToggles');

        // Extrai e executa apenas o bloco mergeRuntimeCoreSecrets em sandbox isolado com pasta temporária
        const match = src.match(/\(function mergeRuntimeCoreSecrets\(\) \{[\s\S]*?\}\)\(\);/);
        assert.ok(match, 'Bloco IIFE mergeRuntimeCoreSecrets não encontrado');

        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-core-14k-'));
        const dataDir = path.join(tmpDir, 'data');
        fs.mkdirSync(dataDir, { recursive: true });
        const fakeSecret = 'SECRET_KEY_MUST_NOT_APPEAR_IN_LOGS';
        const fakeUrl = 'https://projeto-teste.supabase.co';
        fs.writeFileSync(
            path.join(dataDir, 'viccs-core.json'),
            JSON.stringify({
                identity: {
                    supabaseTicketValidation: true,
                    supabaseUrl: fakeUrl,
                    supabaseServiceKey: fakeSecret,
                },
                featureToggles: {
                    enforceEraGate: false,
                },
            }),
            'utf8',
        );

        const logs = [];
        const sandbox = {
            RESOURCE_NAME: 'viccs-core',
            config: {
                identity: { supabaseTicketValidation: false, supabaseUrl: '', supabaseServiceKey: '' },
                featureToggles: { enforceEraGate: true },
            },
            fs,
            path,
            process: { cwd: () => tmpDir, env: {} },
            __dirname: path.join(tmpDir, 'resources', 'viccs-core', 'server'),
            logger: {
                info: (msg) => logs.push(msg),
                warn: (msg) => logs.push(msg),
            },
            Boolean,
            String,
            Array,
            Error,
        };

        try {
            vm.runInNewContext(match[0], sandbox);
            assert.equal(sandbox.config.identity.supabaseTicketValidation, true);
            assert.equal(sandbox.config.identity.supabaseUrl, fakeUrl);
            assert.equal(sandbox.config.identity.supabaseServiceKey, fakeSecret);
            assert.equal(sandbox.config.featureToggles.enforceEraGate, false);
            assert.equal(logs.length, 1);
            assert.ok(logs[0].includes('override=viccs-core.json'));
            assert.ok(logs[0].includes('ticketValidation=true'));
            assert.ok(logs[0].includes('hasUrl=true'));
            assert.ok(logs[0].includes('hasKey=true'));
            assert.ok(!logs[0].includes(fakeSecret), 'Chave secreta não pode vazar nos logs');
            assert.ok(!logs[0].includes(fakeUrl), 'URL do Supabase não pode vazar nos logs');
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});

describe('Wave 14k — viccs-loading destravamento sem viewReady (logs/93)', () => {
    it('fecha a tela e libera controles no loadingFinished mesmo se viewReady nunca disparar', () => {
        const events = new Map();
        const webCalls = [];
        const timers = [];
        let leaseReleased = 0;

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
                    return 77;
                },
                on: () => {},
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

        // Sem disparar web 'ready', dispara loadingFinished
        for (const fn of events.get('loadingFinished') || []) fn();

        const pending = timers.filter((t) => !t.cleared);
        assert.ok(pending.length >= 1, 'safetyCloseTimer deve estar agendado mesmo sem viewReady');
        pending[0].fn();

        assert.ok(webCalls.some((c) => c.op === 'hideView' && c.id === 77), 'hideView deve rodar mesmo sem viewReady');
        assert.equal(leaseReleased, 0, 'Não adquiriu lease pois viewReady não disparou');
    });

    it('agenda fallback de 25s no worldReady quando loadingFinished atrasa', () => {
        const events = new Map();
        const webCalls = [];
        const timers = [];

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
                timers.push(entry);
                return timers.length - 1;
            },
            clearTimeout: (id) => {
                if (timers[id]) timers[id].cleared = true;
            },
            Imports: { get: () => null },
            Input: { showCursor: () => {} },
            Web: {
                createView: () => 88,
                on: () => {},
                emit: () => {},
                showView: () => {},
                hideView: (id) => webCalls.push({ op: 'hideView', id }),
                focusView: () => {},
                destroyView: () => {},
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
        for (const fn of events.get('worldReady') || []) fn();

        const fallback = timers.find((t) => !t.cleared && t.ms === 12000);
        assert.ok(fallback, 'Timer de segurança de 12s deve ser criado no worldReady');
        fallback.fn();

        const closeTimers = timers.filter((t) => !t.cleared);
        assert.ok(closeTimers.length >= 1, 'Ao estourar 25s deve disparar sequência de fechamento');
        closeTimers[0].fn();
        assert.ok(webCalls.some((c) => c.op === 'hideView' && c.id === 88));
    });
});

describe('Wave 14k — viccs-loading YouTube audio + .mp4 autoplay', () => {
    it('server sanitiza links do YouTube, normaliza ID nu e rejeita esquemas inseguros', () => {
        const defaults = JSON.parse(fs.readFileSync(LOADING_DEFAULT, 'utf8'));
        const manifest = JSON.parse(fs.readFileSync(LOADING_MANIFEST, 'utf8'));
        const runServerWith = (effectiveCfg) => {
            const exportsMap = new Map();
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
                                config: { load: () => ({ ...effectiveCfg }) },
                                balance: {
                                    loadManifest: () => manifest,
                                    loadWithManifest: () => ({ effective: { ...effectiveCfg } }),
                                    resolveOverridesDir: () => os.tmpdir(),
                                    createOverrideWatcher: () => ({ start() {}, stop() {} }),
                                },
                            };
                        }
                        return null;
                    },
                },
                PlayerManager: { getAll: () => [] },
                Events: { on: () => {}, emit: () => {} },
                Exports: { register: (name, fn) => exportsMap.set(name, fn) },
            };
            vm.runInNewContext(fs.readFileSync(LOADING_SERVER, 'utf8'), sandbox, { filename: 'server/main.js' });
            return exportsMap.get('getConfig')();
        };

        // ID nu de 11 chars vira URL watch?v=
        assert.equal(runServerWith({ ...defaults, audioUrl: 'dQw4w9WgXcQ' }).audioUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');

        // Link youtu.be é preservado
        assert.equal(runServerWith({ ...defaults, audioUrl: 'https://youtu.be/abc123DEF45' }).audioUrl, 'https://youtu.be/abc123DEF45');

        // javascript: é rejeitado
        const unsafe = runServerWith({ ...defaults, audioUrl: 'javascript:alert(1)', videoUrl: 'javascript:alert(2)' });
        assert.equal(unsafe.audioUrl, '');
        assert.equal(unsafe.videoUrl, '');
    });

    it('ui/index.html e ui/app.js suportam YouTube autoplay, loop, mute de vídeo paralelo e teardown no close', () => {
        const html = fs.readFileSync(LOADING_UI_HTML, 'utf8');
        const js = fs.readFileSync(LOADING_UI_JS, 'utf8');

        assert.ok(html.includes('id="yt-audio-host"'), 'Host oculto do YouTube deve existir');
        assert.ok(/<video[^>]*autoplay/.test(html), 'Tag <video> deve ter atributo autoplay');
        assert.ok(/<audio[^>]*autoplay/.test(html), 'Tag <audio> deve ter atributo autoplay');

        assert.ok(js.includes('extractYoutubeVideoId'));
        assert.ok(js.includes('mountYoutubeAudio'));
        assert.ok(js.includes('destroyYoutubeAudio'));
        assert.ok(js.includes('strict-origin-when-cross-origin'));
        assert.ok(js.includes('bgVideo.muted = hasAudio ? true'));

        // Simula comportamento real do app.js com DOM mínimo
        const listeners = new Map();
        const appended = [];
        const posted = [];
        const elements = new Map();
        const makeEl = (id) => ({
            id,
            hidden: false,
            disabled: false,
            textContent: '',
            innerHTML: '',
            style: { setProperty() {} },
            attrs: {},
            src: '',
            autoplay: false,
            loop: false,
            muted: false,
            volume: 0.45,
            paused: true,
            classList: { add() {}, remove() {}, toggle() {} },
            setAttribute(k, v) { this.attrs[k] = v; },
            getAttribute(k) { return this.attrs[k]; },
            removeAttribute(k) { delete this.attrs[k]; if (k === 'src') this.src = ''; },
            addEventListener(ev, fn) {
                if (!this._ev) this._ev = {};
                (this._ev[ev] = this._ev[ev] || []).push(fn);
            },
            load() {},
            play() { this.paused = false; return Promise.resolve(); },
            pause() { this.paused = true; },
            appendChild(child) { appended.push(child); },
            remove() { this.removed = true; },
            contentWindow: { postMessage: (msg) => posted.push(JSON.parse(msg)) },
        });

        for (const id of [
            'loading-root', 'poster-bg', 'bg-video', 'bg-audio', 'yt-audio-host', 'embers-canvas',
            'loading-title', 'tip-text', 'panel-tip-text', 'card-notice-title', 'panel-notice-title',
            'panel-notice-body', 'media-label', 'status-text', 'progress-percent', 'progress-fill',
            'progress-bar-wrap', 'expanded-status-text', 'expanded-status-pct', 'info-toggle',
            'info-toggle-label', 'info-panel', 'info-collapse-btn', 'btn-play', 'icon-play',
            'icon-pause', 'btn-loop', 'btn-mute', 'icon-vol-on', 'icon-vol-off', 'volume-slider',
            'toast', 'toast-text',
        ]) {
            elements.set(id, makeEl(id));
        }

        const sandbox = {
            console,
            Math,
            Number,
            String,
            Boolean,
            Object,
            Array,
            JSON,
            Promise,
            encodeURIComponent,
            setTimeout: () => 1,
            clearTimeout: () => {},
            setInterval: () => 1,
            clearInterval: () => {},
            requestAnimationFrame: () => 1,
            cancelAnimationFrame: () => {},
            localStorage: {
                getItem: () => JSON.stringify({ playing: false, loop: true, muted: false, volume: 0.6 }),
                setItem: () => {},
            },
            navigator: {},
            document: {
                getElementById: (id) => elements.get(id) || null,
                querySelectorAll: () => [],
                createElement: () => makeEl('yt-audio-iframe'),
            },
            window: {
                innerWidth: 1920,
                innerHeight: 1080,
                addEventListener: (ev, fn) => {
                    if (!listeners.has(ev)) listeners.set(ev, []);
                    listeners.get(ev).push(fn);
                },
                matchMedia: () => ({ matches: true }),
                open: () => {},
            },
            callEvent: () => {},
        };

        vm.runInNewContext(js, sandbox, { filename: 'ui/app.js' });

        // Mesmo com playing:false antigo no localStorage, autoPlay:true toca YouTube + vídeo .mp4
        for (const fn of listeners.get('viccs:loading:config') || []) {
            fn({
                detail: {
                    videoUrl: 'fw://resources/viccs-loading/ui/assets/videos/intro.mp4',
                    audioUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
                    autoPlay: true,
                    loop: true,
                    muted: false,
                    audioVolume: 0.5,
                },
            });
        }

        assert.equal(appended.length, 1, 'Iframe do YouTube deve ser montado');
        assert.ok(appended[0].src.includes('https://www.youtube.com/embed/M7lc1UVf-VE'));
        assert.ok(appended[0].src.includes('autoplay=1'));
        assert.ok(appended[0].src.includes('loop=1&playlist=M7lc1UVf-VE'));
        assert.ok(appended[0].src.includes('mute=0'));
        assert.equal(appended[0].attrs.referrerpolicy, 'strict-origin-when-cross-origin');
        assert.equal(elements.get('bg-video').paused, false, 'Vídeo .mp4 deve fazer autoplay');
        assert.equal(elements.get('bg-video').muted, true, 'Vídeo .mp4 deve ser mutado quando há áudio YouTube');

        // Close destrói iframe do YouTube e pausa vídeo para não vazar áudio no jogo
        for (const fn of listeners.get('viccs:loading:close') || []) {
            fn({ detail: { fadeOutMs: 400 } });
        }
        assert.equal(appended[0].removed, true, 'Iframe do YouTube deve ser removido no close');
        assert.equal(elements.get('bg-video').paused, true, 'Vídeo .mp4 deve pausar no close');
        assert.ok(posted.some((p) => p.func === 'stopVideo'), 'stopVideo deve ser enviado ao fechar');
    });
});
