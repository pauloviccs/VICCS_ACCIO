'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI_ROOT = path.resolve(__dirname, '..');
const RESOURCES_ROOT = path.resolve(UI_ROOT, '..');

function loadUiClientSandbox({ withNametags = true, hmpAudioApi = null } = {}) {
    const clientEvents = new Map();
    const emittedLocal = [];
    const emittedServer = [];
    const webEmits = [];
    const webListeners = [];
    const nametagVisibleCalls = [];
    const nametagLabelCalls = [];
    const playedSounds = [];
    const stoppedSounds = [];
    const shortcuts = new Map();
    const timers = [];
    let nextTimerId = 1;
    let nextSoundHandle = 1;
    let failPlayCount = 0;

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        Set,
        Map,
        Number,
        String,
        Boolean,
        Array,
        Object,
        RegExp,
        Error,
        setTimeout: (fn, ms) => {
            const id = nextTimerId++;
            timers.push({ id, fn, ms, cleared: false });
            return id;
        },
        clearTimeout: (id) => {
            const t = timers.find((x) => x.id === id);
            if (t) t.cleared = true;
        },
        setInterval: () => nextTimerId++,
        clearInterval: () => {},
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        input: {
                            controls: { acquire: () => ({ release: () => {} }), held: () => false },
                            shortcuts: {
                                register: (def) => {
                                    if (def?.id) shortcuts.set(def.id, def);
                                    return () => { if (def?.id) shortcuts.delete(def.id); };
                                },
                            },
                        },
                    };
                }
                if (name === 'hmp-interact') return { register: () => () => {} };
                if (name === 'hmp-audio') return hmpAudioApi;
                return null;
            },
        },
        Events: {
            on: (ev, fn) => {
                const list = clientEvents.get(ev) || [];
                list.push(fn);
                clientEvents.set(ev, list);
            },
            emit: (ev, data) => {
                emittedLocal.push({ ev, data: typeof data === 'string' ? JSON.parse(data) : data });
            },
            emitServer: (ev, data) => {
                emittedServer.push({ ev, data });
            },
        },
        Web: {
            createView: () => 55,
            on: (viewId, ev, fn) => webListeners.push({ viewId, ev, fn }),
            emit: (viewId, ev, data) => webEmits.push({ viewId, ev, data: typeof data === 'string' ? JSON.parse(data) : data }),
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Key: { isDown: () => false },
        Audio: {
            playSound: (name) => {
                playedSounds.push(name);
                if (failPlayCount > 0) {
                    failPlayCount--;
                    return 0;
                }
                return nextSoundHandle++;
            },
            stopSound: (handle) => {
                stoppedSounds.push(handle);
            },
        },
        Game: {
            setPauseMenuEnabled: () => {},
            setMenuPageEnabled: () => {},
            setActionScreenEnabled: () => {},
            setKeySwallowed: () => {},
            menuPageState: () => ({ open: false, hidden: ['map'] }),
            areControlsLocked: () => false,
        },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => {}, showGroup: () => {} },
        Camera: {
            capture: () => ({ position: { x: 0, y: 0, z: 90 }, rotation: { pitch: 0, yaw: 0 } }),
            worldToScreen: (pt) => ({ x: 0.5, y: 0.6 - Number(pt.z || 0) / 1000 }),
        },
        LocalPlayer: {
            getPosition: () => ({ x: 0, y: 0, z: 90 }),
            playClip: () => true,
            stopEmote: () => {},
            gameplayStat: () => 100,
            wand: { isEquipped: () => false },
        },
        World: { lineTrace: () => ({ hit: false }) },
        ...(withNametags ? {
            Nametags: {
                setVisible: (v) => nametagVisibleCalls.push(Boolean(v)),
                setLabel: (id, label) => nametagLabelCalls.push(['set', id, label]),
                clearLabel: (id) => nametagLabelCalls.push(['clear', id]),
            },
        } : {}),
    };

    const code = fs.readFileSync(path.join(UI_ROOT, 'client/main.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });

    const fire = (ev, payload) => {
        const list = clientEvents.get(ev) || [];
        for (const fn of list) fn(payload);
    };

    return {
        sandbox,
        fire,
        webListeners,
        webEmits,
        emittedLocal,
        emittedServer,
        nametagVisibleCalls,
        nametagLabelCalls,
        playedSounds,
        stoppedSounds,
        shortcuts,
        timers,
        setFailPlayCount: (n) => { failPlayCount = n; },
    };
}

function loadUiServerSandbox({ coreApi, invApi, charsApi, audioGlobal, configOverride } = {}) {
    const file = path.join(UI_ROOT, 'server/main.js');
    const code = fs.readFileSync(file, 'utf8');
    const serverEvents = new Map();
    const clientEvents = new Map();
    const warnings = [];

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        Set,
        Map,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Promise,
        Error,
        TypeError,
        RegExp,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        require: (id) => {
            if (id.startsWith('.')) return require(path.resolve(path.dirname(file), id));
            return require(id);
        },
        ...(audioGlobal !== undefined ? { Audio: audioGlobal } : {}),
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: {
                            create: () => ({
                                info: () => {},
                                warn: (m) => warnings.push(String(m)),
                                error: (m) => warnings.push(String(m)),
                                debug: () => {},
                            }),
                        },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-ui') return { notify: () => true };
                if (name === 'viccs-core') {
                    return {
                        config: {
                            load: (n, def) => (n === 'viccs-ui' && configOverride ? configOverride(def) : def),
                        },
                        registry: { register: () => {}, setReady: () => {} },
                        ecosystem: {
                            getApi: (n) => {
                                if (n === 'hmp-core') return coreApi ?? null;
                                if (n === 'hmp-inventory') return invApi ?? null;
                                if (n === 'viccs-characters') return charsApi ?? null;
                                return null;
                            },
                        },
                    };
                }
                return null;
            },
        },
        Exports: { register: () => {} },
        Events: {
            on: (ev, fn) => {
                const list = serverEvents.get(ev) || [];
                list.push(fn);
                serverEvents.set(ev, list);
            },
            onClient: (ev, fn) => {
                const list = clientEvents.get(ev) || [];
                list.push(fn);
                clientEvents.set(ev, list);
            },
            emit: () => {},
        },
        PlayerManager: { getById: () => null, getAll: () => [] },
    };

    vm.runInNewContext(code, sandbox, { filename: file });
    return { serverEvents, clientEvents, warnings };
}

test('Item 1: RP nametags invariant — viccs-ui é dono único e nunca exibe nameplate/barra após abrir/fechar menus ou Studio', () => {
    const defaultCfg = JSON.parse(fs.readFileSync(path.join(UI_ROOT, 'config/default.json'), 'utf8'));
    assert.equal(defaultCfg.nametags?.showPlayerNametags, false, 'RP default deve ocultar nametags de jogadores');
    assert.equal(defaultCfg.voice?.showNametagIndicator, false, 'RP default deve manter indicador de voz diegético na HUD (sem label OOC flutuante)');

    const builderClientSrc = fs.readFileSync(path.join(RESOURCES_ROOT, 'viccs-builder/client/main.js'), 'utf8');
    assert.doesNotMatch(builderClientSrc, /Nametags\.setVisible\s*\(/, 'viccs-builder não pode disputar Nametags.setVisible com viccs-ui');

    const env = loadUiClientSandbox();
    assert.ok(env.nametagVisibleCalls.length >= 1, 'viccs-ui deve aplicar Nametags.setVisible(false) na inicialização');
    assert.ok(env.nametagVisibleCalls.every((v) => v === false), 'nenhum true em modo RP na inicialização');

    // Simula ciclo de vida e abertura/fechamento de menus + Studio
    env.fire('worldReady');
    env.fire('loadingFinished');
    env.fire('hmp-spawn:complete');
    env.fire('playerMapTravelComplete');
    env.fire('hmp-characters:close');
    env.fire('viccs:ui:nametags:policy', JSON.stringify({ showPlayerNametags: false }));
    env.fire('viccs:ui:menuState', JSON.stringify({ source: 'viccs-builder:panel', open: true }));
    env.fire('viccs:ui:menuState', JSON.stringify({ source: 'viccs-builder:panel', open: false }));
    env.fire('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-builder:panel' }));
    env.fire('viccs:ui:nametags:suppress', JSON.stringify({ source: 'viccs-zones', suppressed: true }));
    env.fire('viccs:ui:nametags:suppress', JSON.stringify({ source: 'viccs-zones', suppressed: false }));
    env.fire('resourceStop', 'viccs-ui');

    assert.equal(env.nametagVisibleCalls.some((v) => v === true), false, 'invariante: nunca reexibir nametag/barra em modo RP');

    // Política RP suprime labels de voz sobre a cabeça
    env.fire('viccs:ui:voice:config', JSON.stringify({ showNametagIndicator: true }));
    env.fire('viccs:ui:voice:peerTalking', JSON.stringify({ playerId: 77, talking: true, tier: 1 }));
    assert.equal(env.nametagLabelCalls.some((c) => c[0] === 'set'), false, 'label OOC de voz não deve aparecer com nametags RP desligados');

    // Quando política explícita permite nametags, supressão multi-fonte ainda arbitra corretamente
    const envOptIn = loadUiClientSandbox();
    envOptIn.fire('viccs:ui:nametags:policy', JSON.stringify({ showPlayerNametags: true }));
    assert.equal(envOptIn.nametagVisibleCalls.at(-1), true);
    envOptIn.fire('viccs:ui:menuState', JSON.stringify({ source: 'viccs-builder:panel', open: true }));
    envOptIn.fire('viccs:ui:nametags:suppress', JSON.stringify({ source: 'book', suppressed: true }));
    assert.equal(envOptIn.nametagVisibleCalls.at(-1), false);
    envOptIn.fire('viccs:ui:menuState', JSON.stringify({ source: 'viccs-builder:panel', open: false }));
    assert.equal(envOptIn.nametagVisibleCalls.at(-1), false, 'fechar Studio não pode reexibir nametag enquanto book estiver aberto');
    envOptIn.fire('viccs:ui:nametags:suppress', JSON.stringify({ source: 'book', suppressed: false }));
    assert.equal(envOptIn.nametagVisibleCalls.at(-1), true, 'só reexibe quando todos os supressores fecharem');
});

test('Item 2: áudio de caldeirão — Audio.setMutedEvents no servidor (1.19.3 server-only), filtro de variantes e cleanup no client', () => {
    // Client 1.19.3 NAO tem Audio.setMutedEvents: garante que o client nao finge chamar essa API
    const clientSrc = fs.readFileSync(path.join(UI_ROOT, 'client/main.js'), 'utf8');
    const clientCodeOnly = clientSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(clientCodeOnly, /Audio\.setMutedEvents\s*\(/, 'viccs-ui/client/main.js nao deve chamar API server-only Audio.setMutedEvents');

    const env = loadUiClientSandbox();
    // Config do servidor nao quebra o client mesmo sem Audio.setMutedEvents
    assert.doesNotThrow(() => {
        env.fire('worldReady');
        env.fire('viccs:ui:audio:config', JSON.stringify({
            mutedNativeEvents: ['Nurturing_Brewing_Cauldron_Bubble_Loop'],
        }));
    });

    // Servidor aplica Audio.setMutedEvents com dedupe lowercase, filtro de vazios e cap 64
    const serverMutedCalls = [];
    const manyEvents = Array.from({ length: 80 }, (_, idx) => `Event_${idx}`);
    const srvEnv = loadUiServerSandbox({
        configOverride: (def) => ({
            ...def,
            audio: {
                ...(def.audio || {}),
                mutedNativeEvents: [
                    '',
                    '   ',
                    'nurturing_brewing_completebrewing_play', // duplicata case-insensitive do default
                    'Nurturing_Brewing_Cauldron_Bubble_Loop',
                    ...manyEvents,
                ],
            },
        }),
        audioGlobal: {
            setMutedEvents: (list) => {
                serverMutedCalls.push([...list]);
                return [...list];
            },
        },
    });
    for (const fn of srvEnv.serverEvents.get('resourceStart') || []) fn('viccs-ui');
    assert.equal(serverMutedCalls.length, 1, 'deve aplicar Audio.setMutedEvents no resourceStart do servidor');
    const applied = serverMutedCalls[0];
    assert.ok(applied.includes('nurturing_brewing_completebrewing_play'));
    assert.ok(applied.includes('nurturing_brewing_cauldronspawn_play'));
    assert.ok(applied.includes('nurturing_brewing_cauldron_bubble_loop'));
    assert.equal(applied.length, 64, 'Audio.setMutedEvents deve respeitar limite maximo de 64 eventos distintos');
    assert.equal(new Set(applied).size, applied.length, 'Audio.setMutedEvents deve deduplicar case-insensitive');
    assert.ok(applied.every((e) => typeof e === 'string' && e.length > 0 && e === e.toLowerCase()));

    // resourceStop limpa Audio.setMutedEvents([])
    for (const fn of srvEnv.serverEvents.get('resourceStop') || []) fn('viccs-ui');
    assert.deepEqual(serverMutedCalls.at(-1), [], 'resourceStop deve limpar Audio.setMutedEvents com []');

    // Sem Audio.setMutedEvents no host antigo: nao pode lancar erro
    assert.doesNotThrow(() => {
        const legacySrv = loadUiServerSandbox({ audioGlobal: {} });
        for (const fn of legacySrv.serverEvents.get('resourceStart') || []) fn('viccs-ui');
        for (const fn of legacySrv.serverEvents.get('resourceStop') || []) fn('viccs-ui');
    });

    // Erro interno de Audio.setMutedEvents: nao pode quebrar server e deve logar warning
    const throwingSrv = loadUiServerSandbox({
        audioGlobal: {
            setMutedEvents: () => { throw new Error('host muted events failure'); },
        },
    });
    assert.doesNotThrow(() => {
        for (const fn of throwingSrv.serverEvents.get('resourceStart') || []) fn('viccs-ui');
        for (const fn of throwingSrv.serverEvents.get('resourceStop') || []) fn('viccs-ui');
    });
    assert.ok(throwingSrv.warnings.some((w) => /host muted events failure/.test(w)));

    // Variantes de brewing/caldeirão fora da blacklist exata são remapeadas para one-shot seguro no client
    const riskyCues = [
        'Nurturing_Brewing_CompleteBrewing_Play',
        'Nurturing_Brewing_CauldronSpawn_Play',
        'Nurturing_Brewing_CustomLoop_Play',
        'Cauldron_Simmer_Loop',
        'Brewing_Bubble_Play',
        'Potion_Boil_Loop',
    ];
    for (const cue of riskyCues) {
        env.fire('viccs:inventory:consumeFx', JSON.stringify({ sfx: cue }));
    }
    assert.equal(env.playedSounds.length, riskyCues.length);
    assert.ok(
        env.playedSounds.every((s) => s === 'fgb_magic_item_pickup_Play'),
        `todos os cues de risco devem ser saneados, obtido: ${JSON.stringify(env.playedSounds)}`,
    );

    // Saída de zona interrompe handles loop-risk rastreados
    const stoppedBeforeZone = env.stoppedSounds.length;
    env.fire('viccs:zones:exited', '{}');
    assert.ok(env.stoppedSounds.length > stoppedBeforeZone, 'viccs:zones:exited deve interromper SFX loop-risk rastreados');

    // Retry pendente não dispara após resourceStop
    env.setFailPlayCount(1);
    env.fire('viccs:inventory:consumeFx', JSON.stringify({ sfx: 'UI_Menu_Select' }));
    const playsBeforeStop = env.playedSounds.length;
    env.fire('resourceStop', 'viccs-ui');
    for (const t of env.timers) {
        if (!t.cleared && t.ms === 420) t.fn();
    }
    assert.equal(env.playedSounds.length, playsBeforeStop, 'nenhum retry deve disparar após resourceStop');
    assert.ok(env.timers.filter((t) => t.ms === 420).every((t) => t.cleared), 'retry timer deve ser cancelado no resourceStop');
});

test('Item 3: persistAppliedGear não lança ReferenceError: Core is not defined e protege callbacks nativos', async () => {
    const serverSrc = fs.readFileSync(path.join(UI_ROOT, 'server/main.js'), 'utf8');
    assert.doesNotMatch(serverSrc, /\bCore\s*(?:\?\.|\.)/, 'viccs-ui/server/main.js não deve referenciar global Core indefinido');

    let invSaveCalls = 0;
    let gearSyncCalls = 0;
    const emitted = [];

    const env = loadUiServerSandbox({
        coreApi: { characters: { active: () => ({ id: 42, name: 'Harry Teste' }) } },
        invApi: {
            inventory: { get: async () => ({ items: [{ source: 'native', itemId: 'cloak_1', holder: 'Back', amount: 1 }], native: [{ itemId: 'cloak_1' }] }) },
            native: { save: async () => { invSaveCalls++; } },
        },
        charsApi: { wardrobe: { syncGearSnapshot: async () => { gearSyncCalls++; } } },
    });

    const applyHandlers = env.clientEvents.get('viccs:ui:equipment:apply') || [];
    assert.equal(applyHandlers.length, 1);

    let gearCb = null;
    const mockPlayer = {
        id: 7,
        connected: true,
        emit: (ev, data) => emitted.push({ ev, data: typeof data === 'string' ? JSON.parse(data) : data }),
        gear: {
            equipped: () => ({}),
            apply: (_patch, cb) => { gearCb = cb; },
        },
    };

    applyHandlers[0](mockPlayer, JSON.stringify({ kind: 'gear', slot: 'Back', itemId: 'cloak_1' }));
    await new Promise((r) => setImmediate(r));
    assert.equal(typeof gearCb, 'function');
    assert.doesNotThrow(() => gearCb(null), 'callback de player.gear.apply não pode lançar ReferenceError: Core is not defined');
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));

    assert.equal(invSaveCalls, 1, 'deve persistir inventário via hmp-inventory.native.save');
    assert.equal(gearSyncCalls, 1, 'deve sincronizar snapshot via viccs-characters.wardrobe.syncGearSnapshot');
    const eqRes = emitted.find((e) => e.ev === 'viccs:ui:equipment:result');
    assert.equal(eqRes?.data?.ok, true);

    // Callback também sobrevive se hmp-core lançar exceção ou invApi retornar valor não-Promise
    const brokenEnv = loadUiServerSandbox({
        coreApi: { characters: { active: () => { throw new Error('core boom'); } } },
        invApi: {
            inventory: { get: async () => ({ items: [{ source: 'native', itemId: 'cloak_2', holder: 'Back', amount: 1 }], native: [{ itemId: 'cloak_2' }] }) },
            native: { save: () => 'not-a-promise' },
        },
        charsApi: { wardrobe: { syncGearSnapshot: async () => { throw new Error('core boom'); } } },
    });
    let brokenCb = null;
    const p2 = {
        id: 8,
        connected: true,
        emit: () => {},
        gear: { equipped: () => ({}), apply: (_patch, cb) => { brokenCb = cb; } },
    };
    brokenEnv.clientEvents.get('viccs:ui:equipment:apply')[0](p2, JSON.stringify({ kind: 'gear', slot: 'Back', itemId: 'cloak_2' }));
    await new Promise((r) => setImmediate(r));
    assert.equal(typeof brokenCb, 'function');
    assert.doesNotThrow(() => brokenCb(null), 'erro interno em persistAppliedGear não pode vazar como uncaughtException');
    await new Promise((r) => setImmediate(r));
    assert.ok(brokenEnv.warnings.some((w) => /core boom/.test(w)), 'erro deve ser logado como warning');

    // Emissão de política RP de nametags (incluindo server-side Player.setNametagVisible/HealthVisible) e eventos silenciados em hmp:character:loaded
    const charLoadedEmits = [];
    const serverNametagCalls = [];
    const loadedPlayer = {
        id: 9,
        connected: true,
        setNametagVisible: (v) => serverNametagCalls.push(['visible', v]),
        setNametagHealthVisible: (v) => serverNametagCalls.push(['health', v]),
        emit: (ev, data) => charLoadedEmits.push({ ev, data: typeof data === 'string' ? JSON.parse(data) : data }),
    };
    for (const fn of env.serverEvents.get('hmp:character:loaded') || []) {
        fn({ session: { player: loadedPlayer }, character: { id: 99 } });
    }
    assert.deepEqual(serverNametagCalls, [['visible', false], ['health', false]], 'servidor deve ocultar nametag e barra de vida em modo RP');
    const policy = charLoadedEmits.find((e) => e.ev === 'viccs:ui:nametags:policy');
    assert.equal(policy?.data?.showPlayerNametags, false);
    const audioCfg = charLoadedEmits.find((e) => e.ev === 'viccs:ui:audio:config');
    assert.ok(audioCfg?.data?.mutedNativeEvents?.includes('nurturing_brewing_completebrewing_play'));
});

test('frente-k: regressoes ReferenceError — RESOURCE_NAME em viccs-ui/client e activeView/setControlsLocked em viccs-quests/client', () => {
    const uiClientSrc = fs.readFileSync(path.join(UI_ROOT, 'client/main.js'), 'utf8');
    assert.doesNotMatch(uiClientSrc, /\bRESOURCE_NAME\b/, 'viccs-ui/client/main.js nao deve usar RESOURCE_NAME indefinido');
    const voiceCueCalls = [];
    const uiEnv = loadUiClientSandbox({
        hmpAudioApi: {
            sounds: {
                play: (owner, cue, opts) => { voiceCueCalls.push({ owner, cue, opts }); },
            },
        },
    });
    assert.doesNotThrow(() => uiEnv.fire('viccs:ui:voice:config', JSON.stringify({ enabled: true, tier: 1 })));
    const voiceCycleShortcut = uiEnv.shortcuts.get('voice-tier-cycle');
    assert.ok(voiceCycleShortcut, 'shortcut voice-tier-cycle deve estar registrado');
    assert.doesNotThrow(() => voiceCycleShortcut.handler());
    assert.equal(voiceCueCalls.some((c) => c.owner?.resource === 'viccs-ui' && c.cue === 'click'), true, 'playLocalVoiceUiCue deve chamar hmp-audio com resource viccs-ui');

    const questsClientPath = path.join(RESOURCES_ROOT, 'viccs-quests/client/main.js');
    const questsClientSrc = fs.readFileSync(questsClientPath, 'utf8');
    assert.doesNotMatch(questsClientSrc, /\bactiveView\b/, 'viccs-quests/client/main.js nao deve referenciar activeView inexistente');
    assert.doesNotMatch(questsClientSrc, /\bsetControlsLocked\b/, 'viccs-quests/client/main.js nao deve referenciar setControlsLocked inexistente');

    const qEvents = new Map();
    const webViews = new Map();
    let leaseReleased = 0;
    let leaseAcquired = 0;
    const qSandbox = {
        console, Date, Math, JSON, Set, Map, Number, String, Boolean, Array, Object, Error,
        setTimeout: () => 1,
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                input: {
                    controls: {
                        acquire: () => { leaseAcquired++; return { release: () => { leaseReleased++; } }; },
                        held: () => false,
                    },
                    shortcuts: { register: () => () => {} },
                },
            }),
        },
        Events: {
            on: (ev, fn) => qEvents.set(ev, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Web: {
            createView: (url) => { const id = webViews.size + 1; webViews.set(id, { url, handlers: new Map() }); return id; },
            on: (id, ev, fn) => { webViews.get(id)?.handlers.set(ev, fn); },
            emit: () => {},
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Input: { showCursor: () => {} },
    };
    vm.runInNewContext(questsClientSrc, qSandbox, { filename: 'viccs-quests/client/main.js' });
    // Abre modal terms e dispara playerMapTravelComplete: NAO pode soltar keyLease enquanto modal estiver aberto
    qEvents.get('viccs:quests:terms:open')?.('{}');
    const termsViewEntry = [...webViews.values()].find((v) => v.url.includes('/terms/'));
    termsViewEntry?.handlers.get('ready')?.();
    assert.equal(leaseAcquired, 1);
    assert.doesNotThrow(() => qEvents.get('playerMapTravelComplete')?.());
    assert.equal(leaseReleased, 0, 'nao deve liberar keyLease enquanto modal terms estiver aberto');
    // Fecha modal e verifica que keyLease e liberado normalmente
    termsViewEntry?.handlers.get('viccs:quests:terms:close')?.();
    assert.equal(leaseReleased, 1);
});
