'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const voiceConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
const accioCatalog = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../viccs-spells/config/default.json'), 'utf8'),
).catalog;
const hmpSpellsServerSrc = fs.readFileSync(
    path.resolve(__dirname, '../../hmp-spells/dist/server.js'),
    'utf8',
);

const {
    METADATA_KEY_DEVICE,
    METADATA_KEY_CALIBRATION,
    SPEECH_INCANTATIONS_1_20_0,
    SPEECH_SPOKEN_PHRASES_1_20_0,
    normalizeDeviceKey,
    resolveRuntimeVersion,
    crossReferenceCatalog,
    resolvePlayerSpellSlots,
    createVoiceServer,
} = require('../server/main');

const {
    CALIBRATION_TARGET_HITS,
    computeListenableIds,
    calibrationLabelForHits,
    createCalibrationTracker,
    tryPlayCastClip,
    createVoicePanelController,
    createVoiceClient,
} = require('../client/main');

function makePlayer(id = 1, extra = {}) {
    const emitted = [];
    return {
        id,
        nickname: `Wizard${id}`,
        connected: true,
        accountId: extra.accountId ?? id * 100,
        characterId: extra.characterId ?? id * 1000,
        emitted,
        emit(event, payload) {
            emitted.push({ event, payload: typeof payload === 'string' ? JSON.parse(payload) : payload });
        },
    };
}

function makeCoreMock({ ready = true } = {}) {
    const accountMeta = new Map();
    const charMeta = new Map();
    let isReady = ready;
    return {
        setReady(v) { isReady = Boolean(v); },
        accountMeta,
        charMeta,
        sessions: {
            isReady: () => isReady,
            get: (player) => (isReady ? {
                player,
                account: { id: player.accountId },
                character: { id: player.characterId },
            } : null),
        },
        characters: {
            active: (player) => (isReady ? { id: player.characterId, accountId: player.accountId } : null),
        },
        metadata: {
            async getAccount(accountId, key) {
                return accountMeta.get(`${accountId}:${key}`);
            },
            async setAccount(accountId, key, val) {
                accountMeta.set(`${accountId}:${key}`, val);
                return val;
            },
            async getCharacter(charId, key) {
                return charMeta.get(`${charId}:${key}`);
            },
            async setCharacter(charId, key, val) {
                charMeta.set(`${charId}:${key}`, val);
                return val;
            },
        },
    };
}

function makeViccsSpellsMock({ learned = [], slots = [null, null, null, null, null], cooldowns = {}, validateCast = null } = {}) {
    const api = {
        async getState() {
            return {
                learned: learned.map((id) => ({ id })),
                slots: slots.map((s, i) => {
                    if (!s) return { slot: i + 1, spellId: null, empty: true };
                    const meta = accioCatalog.find((c) => c.id.toLowerCase() === s.toLowerCase()) || { id: s, name: s, manaCost: 10, nativeCastable: true };
                    return {
                        slot: i + 1,
                        spellId: meta.id,
                        name: meta.name,
                        manaCost: meta.manaCost,
                        nativeCastable: meta.nativeCastable !== false,
                        cooldownEndsAt: Number(cooldowns[meta.id] || 0),
                        empty: false,
                    };
                }),
            };
        },
    };
    if (typeof validateCast === 'function') api.validateCast = validateCast;
    return api;
}

test('config default ativa conjuração server-authoritative (1.20.0) com travas de segurança e rollback fácil', () => {
    assert.equal(voiceConfig.runtimeVersion, '1.20.0');
    assert.equal(voiceConfig.speechCastEnabled, true);
    assert.equal(voiceConfig.cast, true);
    assert.equal(voiceConfig.minConfidence, null);
    assert.equal(voiceConfig.maxSlots, 4);
    assert.equal(voiceConfig.requirePtt, true);
    assert.equal(voiceConfig.requireWandEquipped, true);
    assert.equal(voiceConfig.minPttHoldMs, 120);
    assert.equal(voiceConfig.clientDebounceMs, 650);
    assert.equal(voiceConfig.filters.allowDuplicateWindowMs, 450);
    assert.equal(voiceConfig.filters.maxEventsPerWindow, 4);
    assert.equal(voiceConfig.filters.windowMs, 3000);
    assert.ok(voiceConfig.globalCooldownMs >= 500);
});

test('runtimeVersion dinâmico no servidor e no cliente (sem hardcode 1.19.3)', async () => {
    const server = createVoiceServer({
        runtimeVersion: '1.20.0-rc2',
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos'], slots: ['Lumos', null, null, null, null] }),
    });
    assert.equal(server.status().runtimeVersion, '1.20.0-rc2');
    assert.equal(server.getClientConfig().runtimeVersion, '1.20.0-rc2');
    const synced = await server.syncSlotsToPlayer(makePlayer(1));
    assert.equal(synced.runtimeVersion, '1.20.0-rc2');

    assert.equal(resolveRuntimeVersion({ runtimeVersion: '1.20.5' }), '1.20.5');

    const client = createVoiceClient({ runtimeVersion: '1.20.1' });
    assert.equal(client.status().runtimeVersion, '1.20.1');
    assert.equal(client.buildDiagnosticSnapshot().runtimeVersion, '1.20.1');

    const clientFromServer = createVoiceClient({});
    clientFromServer.applyServerState({ runtimeVersion: '1.20.9', slots: [] });
    assert.equal(clientFromServer.buildDiagnosticSnapshot().runtimeVersion, '1.20.9');
});

test('cruzamento real: somente feitiços equipáveis (nativeCastable: true) entram na lista calibrável (18 IDs, ZERO false)', () => {
    assert.equal(SPEECH_INCANTATIONS_1_20_0.length, 18);

    const catalogById = new Map(accioCatalog.map((c) => [c.id.toLowerCase(), c]));

    // Trava permanente: nenhum feitiço com nativeCastable: false pode existir em SPEECH_INCANTATIONS_1_20_0 nem em spokenPhrases
    const excluded = ['Expulso', 'Protego', 'Revelio', 'Oppugno'];
    for (const bad of excluded) {
        assert.equal(SPEECH_INCANTATIONS_1_20_0.includes(bad), false, `${bad} (nativeCastable: false) NÃO pode voltar para a lista de calibração`);
        assert.equal(Object.prototype.hasOwnProperty.call(voiceConfig.spokenPhrases, bad), false, `${bad} NÃO pode existir em config.spokenPhrases`);
    }

    for (const sid of SPEECH_INCANTATIONS_1_20_0) {
        const meta = catalogById.get(sid.toLowerCase());
        assert.ok(meta, `${sid} precisa existir no catálogo real do Accio`);
        assert.equal(meta.nativeCastable !== false, true, `${sid} precisa ser equipável (nativeCastable: true)`);
        assert.match(hmpSpellsServerSrc, new RegExp(`\\["${sid}",\\s*"Spell_`), `hmp-spells precisa conhecer ${sid}`);
        assert.ok(Array.isArray(SPEECH_SPOKEN_PHRASES_1_20_0[sid]) && SPEECH_SPOKEN_PHRASES_1_20_0[sid].length > 0);
    }

    const xref = crossReferenceCatalog(accioCatalog, voiceConfig.spellIdToSpeechId);
    assert.equal(xref.speechTotal, 18);
    assert.equal(xref.catalogTotal, accioCatalog.length);
    assert.equal(xref.speechOnly.length, 0, 'Todos os 18 feitiços calibráveis devem existir no catálogo Accio');
    assert.equal(xref.matched.length, 18);
    assert.ok(xref.matched.every((m) => m.nativeCastable === true), 'matched nunca pode conter nativeCastable: false');

    // Bombarda resolve para o próprio Bombarda (sem apontar para Expulso)
    const bombarda = xref.matched.find((m) => m.accioId === 'Bombarda');
    assert.ok(bombarda);
    assert.equal(bombarda.speechId, 'Bombarda');
    assert.equal(bombarda.viaAlias, false);
    assert.equal(bombarda.manaCost, 22);
    assert.deepEqual(bombarda.spokenPhrases, ['bombarda']);

    // Glacius entra com encantamento próprio
    const glacius = xref.matched.find((m) => m.accioId === 'Glacius');
    assert.ok(glacius);
    assert.equal(glacius.speechId, 'Glacius');
    assert.deepEqual(glacius.spokenPhrases, ['glacius']);

    // Fora da voz: não equipáveis e equipáveis sem encantamento próprio
    const unsupportedIds = new Set(xref.unsupported.map((u) => u.accioId));
    for (const id of ['Expulso', 'Protego', 'Revelio', 'Oppugno', 'Stupefy', 'Alohomora', 'Disillusionment', 'Transformation', 'Firestorm']) {
        assert.ok(unsupportedIds.has(id), `${id} deve estar fora da voz`);
    }
});

test('modo sombra explícito (cast: false): apenas loga e responde com latência, NUNCA conjura nem debita mana', async () => {
    let manaCalls = 0;
    let castCalls = 0;
    const logs = [];
    const player = makePlayer(10);

    const server = createVoiceServer({
        config: { ...voiceConfig, speechCastEnabled: false, cast: false },
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos', 'Accio'], slots: ['Lumos', 'Accio', null, null, null] }),
        needs: { consumeMana: async () => { manaCalls++; return { ok: true, remaining: 90 }; } },
        castDispatcher: async () => { castCalls++; return { ok: true }; },
        logger: { info: (m) => logs.push(m), warn() {}, debug() {}, error() {} },
    });

    const res = await server.handleIncantation(player, {
        id: 'Lumos',
        pttHeld: true,
        pttHoldMs: 250,
        wandEquipped: true,
        clientLatencyMs: 145,
    });

    assert.equal(res.ok, true);
    assert.equal(res.mode, 'shadow');
    assert.equal(res.cast, false);
    assert.equal(res.spellId, 'Lumos');
    assert.equal(res.slotIndex, 0);
    assert.equal(res.clientLatencyMs, 145);
    assert.ok(Number.isFinite(res.serverProcessedMs));
    assert.equal(manaCalls, 0);
    assert.equal(castCalls, 0);
    assert.equal(server.getShadowLog().length, 1);
    assert.ok(logs.some((l) => l.includes('[shadow]') && l.includes('Lumos')));
});

test('listen dinâmico fica restrito aos 4 slots aprendidos e equipáveis (ignora slot 5, não aprendidos e nativeCastable: false)', () => {
    const ids = computeListenableIds({
        slots: [
            { slotIndex: 0, spellId: 'Lumos', learned: true, nativeCastable: true, speechId: 'Lumos' },
            { slotIndex: 1, spellId: 'Bombarda', learned: true, nativeCastable: true },
            { slotIndex: 2, spellId: 'Protego', learned: true, nativeCastable: false },
            { slotIndex: 3, spellId: 'Incendio', learned: false, nativeCastable: true },
            { slotIndex: 4, spellId: 'Accio', learned: true, nativeCastable: true, speechId: 'Accio' },
        ],
        availableIncantations: [...SPEECH_INCANTATIONS_1_20_0],
        aliasMap: voiceConfig.spellIdToSpeechId,
    });

    assert.deepEqual(ids, ['Lumos', 'Bombarda']);
});

test('PTT + varinha + minPttHoldMs (120ms) + allowDuplicateWindowMs (450ms) protegem contra falso positivo', () => {
    let clock = 1000;
    const listenCalls = [];
    let stopCalls = 0;
    let wandState = false;
    const emittedToServer = [];

    const client = createVoiceClient({
        now: () => clock,
        speech: {
            isAvailable: () => true,
            incantations: () => [...SPEECH_INCANTATIONS_1_20_0],
            listen: (ids) => listenCalls.push([...ids]),
            stop: () => { stopCalls++; },
        },
        localPlayer: { wand: { isEquipped: () => wandState } },
        events: {
            emitServer: (ev, raw) => emittedToServer.push({ ev, data: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        },
    });

    client.applyServerState({
        source: 'viccs-spells',
        slots: [
            { slotIndex: 0, spellId: 'Lumos', learned: true, speechId: 'Lumos' },
            { slotIndex: 1, spellId: 'Accio', learned: true, speechId: 'Accio' },
        ],
        config: { clientDebounceMs: 300, minPttHoldMs: 120, allowDuplicateWindowMs: 450 },
    });

    assert.equal(client.status().isListening, false);
    assert.equal(listenCalls.length, 0);

    // Só PTT sem varinha
    client.setPttState(true);
    assert.equal(client.status().isListening, false);
    assert.equal(client.handleNativeIncantation({ id: 'Lumos' }).forwarded, false);

    // Só varinha (null -> true) sem PTT
    client.setPttState(false);
    wandState = null;
    client.reconcileListening();
    assert.equal(client.status().isListening, false);
    wandState = true;
    client.reconcileListening();
    assert.equal(client.status().isListening, false);

    // PTT + varinha sacada -> ativa escuta
    clock = 1500;
    client.setPttState(true);
    assert.equal(client.status().isListening, true);
    assert.deepEqual(listenCalls.at(-1), ['Lumos', 'Accio']);

    // Toque acidental curtíssimo (< 120ms) -> rejeitado
    clock = 1560;
    const tooShort = client.handleNativeIncantation({ id: 'Accio' });
    assert.equal(tooShort.forwarded, false);
    assert.equal(tooShort.reason, 'ptt_hold_too_short');

    // Agora >= 120ms -> encaminha com clientLatencyMs e pttHoldMs
    clock = 1820;
    const ok = client.handleNativeIncantation({ id: 'Accio' });
    assert.equal(ok.forwarded, true);
    assert.equal(ok.clientLatencyMs, 320);
    assert.equal(ok.pttHoldMs, 320);
    assert.equal(emittedToServer.length, 1);

    // Mesmo encantamento dentro de allowDuplicateWindowMs (450ms) -> duplicate_window
    clock = 2100;
    const dup = client.handleNativeIncantation({ id: 'Accio' });
    assert.equal(dup.forwarded, false);
    assert.equal(dup.reason, 'duplicate_window');

    // Encantamento fora da lista -> bloqueado
    clock = 2600;
    assert.equal(client.handleNativeIncantation({ id: 'Crucio' }).forwarded, false);

    // Ack mede serverRttMs e expõe no snapshot
    clock = 1900;
    client.handleServerAck({
        ok: true,
        accepted: true,
        cast: true,
        mode: 'cast',
        speechId: 'Accio',
        spellId: 'Accio',
        slotIndex: 1,
        clientLatencyMs: 320,
        serverProcessedMs: 6,
    });
    assert.equal(client.buildDiagnosticSnapshot().lastHeard.serverRttMs, 80);
    assert.equal(client.buildDiagnosticSnapshot().lastHeard.clientLatencyMs, 320);
    assert.equal(client.buildDiagnosticSnapshot().lastHeard.serverProcessedMs, 6);

    // Soltar PTT encerra escuta
    client.setPttState(false);
    assert.equal(client.status().isListening, false);
    assert.ok(stopCalls >= 1);
});

test('persistência de microfone + normalização Windows + detecção de fallback sem loop', async () => {
    assert.equal(
        normalizeDeviceKey('Microfone (3- Fifine Microphone)'),
        'microfone (fifine microphone)',
    );
    assert.equal(
        normalizeDeviceKey('  Headset (12 - HyperX Cloud)  '),
        'headset (hyperx cloud)',
    );

    const core = makeCoreMock({ ready: true });
    const player = makePlayer(21);
    const logs = [];
    const server = createVoiceServer({
        core,
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos'], slots: ['Lumos', null, null, null, null] }),
        logger: { info: (m) => logs.push(m), warn() {}, debug() {}, error() {} },
    });

    // Salva nome antigo sem numeração dinâmica no hmp-core metadata
    await server.saveDevice(player, { device: 'Microfone (Fifine Microphone)' });
    const persisted = core.accountMeta.get(`${player.accountId}:${METADATA_KEY_DEVICE}`);
    assert.equal(persisted.device, 'Microfone (Fifine Microphone)');
    assert.equal(persisted.normalizedKey, 'microfone (fifine microphone)');

    // Sincroniza no login -> envia savedDevice
    const state = await server.syncSlotsToPlayer(player);
    assert.equal(state.savedDevice, 'Microfone (Fifine Microphone)');

    // Cliente recebe savedDevice e Windows agora enumera 'Microfone (3- Fifine Microphone)'
    let activeDevice = 'Alto-falante Padrão';
    const emitted = [];
    const client = createVoiceClient({
        voice: {
            getInputDevices: () => ['Microfone (3- Fifine Microphone)', 'Headset USB'],
            getInputDevice: () => activeDevice,
            setInputDevice: (d) => { activeDevice = d; },
            getTransmitMode: () => 'pushToTalk',
            getPushToTalkKey: () => 'v',
            isTalking: () => false,
            getInputLevel: () => 0.8,
        },
        events: { emitServer: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }) },
    });

    client.applyServerState(state);
    const snap = client.buildDiagnosticSnapshot();
    assert.equal(activeDevice, 'Microfone (3- Fifine Microphone)', 'Deve aplicar match normalizado');
    assert.equal(snap.mic.deviceFallback, true);
    assert.equal(
        snap.mic.deviceFallbackMessage,
        "Microfone salvo não encontrado; usando 'Microfone (3- Fifine Microphone)'.",
    );
    const saveCalls = emitted.filter((e) => e.ev === 'viccs:voice:saveDevice');
    assert.equal(saveCalls.length, 1);
    assert.equal(saveCalls[0].data.device, 'Microfone (3- Fifine Microphone)');

    // Reaplicar estado convergido não cria loop nem limpa o aviso nesta sessão
    await server.saveDevice(player, saveCalls[0].data);
    client.applyServerState(await server.syncSlotsToPlayer(player));
    assert.equal(emitted.filter((e) => e.ev === 'viccs:voice:saveDevice').length, 1);
    assert.equal(client.buildDiagnosticSnapshot().mic.deviceFallback, true);

    // Escolha manual limpa fallback/erro e persiste no servidor
    const manual = client.setInputDevice('Headset USB');
    assert.equal(manual.ok, true);
    assert.equal(client.buildDiagnosticSnapshot().mic.deviceFallback, false);
    assert.equal(client.buildDiagnosticSnapshot().mic.deviceFallbackMessage, null);
    const manualSave = emitted.filter((e) => e.ev === 'viccs:voice:saveDevice').at(-1);
    assert.equal(manualSave.data.device, 'Headset USB');
    await server.saveDevice(player, manualSave.data);
    assert.equal(await server.loadSavedDevice(player), 'Headset USB');
});

test('nível do microfone zera em silêncio, em transição true->false, ao desligar micTest e ao fechar painel', () => {
    let talking = true;
    let level = 0.77;
    const snapshots = [];

    const client = createVoiceClient({
        speech: {
            isAvailable: () => true,
            incantations: () => [...SPEECH_INCANTATIONS_1_20_0],
            listen: () => {},
            stop: () => {},
        },
        voice: {
            getInputDevices: () => ['Mic'],
            getInputDevice: () => 'Mic',
            getTransmitMode: () => 'pushToTalk',
            isTalking: () => talking,
            getInputLevel: () => level,
        },
        uiEmit: (snap) => snapshots.push(snap),
    });

    client.setPanelOpen(true);
    client.setMicTest(true);
    assert.equal(snapshots.at(-1).mic.talking, true);
    assert.equal(snapshots.at(-1).mic.level, 0.77);

    // Transição talking true -> false durante pollTimer (reconcileListening) zera imediatamente
    talking = false;
    level = 0.91; // mesmo que API reporte lixo residual, !talking => level === 0 ESTRITO!
    client.reconcileListening();
    assert.equal(snapshots.at(-1).mic.talking, false);
    assert.equal(snapshots.at(-1).mic.level, 0);

    // Desligar micTest zera imediatamente mesmo se talking ainda estiver true
    talking = true;
    level = 0.65;
    client.setMicTest(false);
    assert.equal(snapshots.at(-1).mic.talking, false);
    assert.equal(snapshots.at(-1).mic.level, 0);

    // Fechar painel zera imediatamente
    client.setMicTest(true);
    client.setPanelOpen(false);
    assert.equal(snapshots.at(-1).mic.talking, false);
    assert.equal(snapshots.at(-1).mic.level, 0);
});

test('calibração persiste cross-reload via hmp-core metadata, emite log estruturado com manaBefore/manaAfter/unchanged e nunca conjura', async () => {
    const core = makeCoreMock({ ready: true });
    const logs = [];
    let mana = 85;
    let castCalls = 0;
    const player = makePlayer(30);

    const server = createVoiceServer({
        core,
        config: { ...voiceConfig, speechCastEnabled: true, cast: true },
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos', 'Accio'], slots: ['Lumos', 'Accio', null, null, null] }),
        needs: {
            async get() { return { mana, manaMax: 100 }; },
            async consumeMana() { mana -= 10; return { ok: true, remaining: mana }; },
        },
        castDispatcher: async () => { castCalls++; return { ok: true }; },
        logger: { info: (m) => logs.push(m), warn() {}, debug() {}, error() {} },
    });

    // 2 acertos via incantation(practice: true) + 1 miss via calibrationAttempt + 1 acerto final
    await server.handleIncantation(player, { id: 'Lumos', practice: true, slotIndex: 0, speechId: 'Lumos', spellId: 'Lumos', clientLatencyMs: 210 });
    await server.handleIncantation(player, { id: 'Lumos', practice: true, slotIndex: 0, speechId: 'Lumos', spellId: 'Lumos', clientLatencyMs: 190 });
    await server.handleCalibrationAttempt(player, { slotIndex: 0, speechId: 'Lumos', spellId: 'Lumos', heard: null, recognized: false, confidence: null, clientLatencyMs: 6000 });
    await server.handleIncantation(player, { id: 'Lumos', practice: true, slotIndex: 0, speechId: 'Lumos', spellId: 'Lumos', clientLatencyMs: 175 });

    // 1 acerto de Accio
    await server.handleIncantation(player, { id: 'Accio', practice: true, slotIndex: 1, speechId: 'Accio', spellId: 'Accio', clientLatencyMs: 220 });

    assert.equal(castCalls, 0, 'Calibração NUNCA conjura');
    assert.equal(mana, 85, 'Calibração NUNCA debita mana');

    const stored = core.charMeta.get(`${player.characterId}:${METADATA_KEY_CALIBRATION}`);
    assert.equal(stored.bySpeechId.Lumos.hits, 3);
    assert.equal(stored.bySpeechId.Lumos.calibrated, true);
    assert.equal(stored.bySpeechId.Accio.hits, 1);

    const calLogs = logs.filter((l) => l.startsWith('[viccs-voice][calibration]'));
    assert.equal(calLogs.length, 5);
    assert.match(
        calLogs[0],
        /\[viccs-voice\]\[calibration\] player=#30 slot=1 speech=Lumos attempt=1\/3 heard=Lumos recognized=true confidence=n\/a cast=false manaBefore=85 manaAfter=85 unchanged=true/,
    );
    assert.match(
        calLogs[2],
        /\[viccs-voice\]\[calibration\] player=#30 slot=1 speech=Lumos attempt=2\/3 heard=none recognized=false confidence=n\/a cast=false manaBefore=85 manaAfter=85 unchanged=true/,
    );

    // Simula relog: novo client recebe viccs:voice:state e restaura Lumos = Calibrado!
    const reloadedState = await server.syncSlotsToPlayer(player);
    const clientAfterRelog = createVoiceClient({});
    clientAfterRelog.applyServerState(reloadedState);
    const snap = clientAfterRelog.buildDiagnosticSnapshot();
    assert.equal(snap.slots[0].calibrationLabel, 'Calibrado');
    assert.equal(snap.slots[0].calibrated, true);
    assert.equal(snap.slots[1].calibrationLabel, '1/3');
});

test('sem warning ruidoso quando sessão hmp-core não está pronta', async () => {
    const warns = [];
    const debugs = [];
    const core = makeCoreMock({ ready: false });
    const player = makePlayer(40);
    let resolveCalled = false;

    const r1 = await resolvePlayerSpellSlots(player, {
        core,
        hmpSpells: {
            policy: {
                async resolve() {
                    resolveCalled = true;
                    throw new Error('Player does not have a ready hmp-core session');
                },
            },
        },
        logger: { warn: (m) => warns.push(m), debug: (m) => debugs.push(m) },
    });
    assert.equal(r1.source, 'pending_session');
    assert.equal(resolveCalled, false);
    assert.equal(warns.length, 0);

    // Mesmo se chamado sem core.sessions.isReady, erro transitório é rebaixado para debug
    const r2 = await resolvePlayerSpellSlots(player, {
        hmpSpells: {
            policy: {
                async resolve() {
                    throw new Error('Player does not have a ready hmp-core session');
                },
            },
        },
        logger: { warn: (m) => warns.push(m), debug: (m) => debugs.push(m) },
    });
    assert.equal(r2.source, 'pending_session');
    assert.equal(warns.length, 0);
    assert.ok(debugs.length >= 1);
});

test('cast server-authoritative valida PTT, varinha, minPttHoldMs, spell_cooldown, global_cooldown, alvo, mana 1x e reembolso integral', async () => {
    let clock = 20_000;
    let mana = 100;
    let debits = 0;
    let refunds = 0;
    let allowTarget = false;
    const logs = [];
    const core = makeCoreMock({ ready: true });
    const player = makePlayer(50);
    const cooldowns = { Lumos: clock + 5000 };

    const server = createVoiceServer({
        now: () => clock,
        core,
        config: { ...voiceConfig, speechCastEnabled: true, cast: true, globalCooldownMs: 1200, minPttHoldMs: 120 },
        viccsSpells: makeViccsSpellsMock({
            learned: ['Lumos', 'Accio', 'Bombarda'],
            slots: ['Lumos', 'Accio', 'Bombarda', null, null],
            cooldowns,
            validateCast: async (_p, spellId) => (
                spellId === 'Accio' && !allowTarget ? { ok: false, reason: 'no_target_in_range' } : { ok: true }
            ),
        }),
        needs: {
            needs: {
                async get() { return { mana, manaMax: 100 }; },
                async consumeMana(_p, amt) { debits++; mana -= amt; return { ok: true, remaining: mana }; },
                async refundMana(_p, amt) { refunds++; mana += amt; return { ok: true, refunded: amt, remaining: mana }; },
            },
        },
        castDispatcher: async ({ speechId }) => (
            speechId === 'Bombarda' ? { ok: false, reason: 'client_cast_failed' } : { ok: true }
        ),
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m), debug() {}, error() {} },
    });

    // minPttHoldMs
    const shortPtt = await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 40, wandEquipped: true });
    assert.equal(shortPtt.ok, false);
    assert.equal(shortPtt.reason, 'ptt_hold_too_short');

    // spell_cooldown
    const onCd = await server.handleIncantation(player, { id: 'Lumos', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(onCd.ok, false);
    assert.equal(onCd.reason, 'spell_cooldown');
    assert.equal(debits, 0);

    // alvo inválido -> recusa antes do débito
    clock += 600;
    const badTarget = await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(badTarget.ok, false);
    assert.equal(badTarget.reason, 'no_target_in_range');
    assert.equal(debits, 0);

    // falha pós-débito (Bombarda) -> debita 1x e reembolsa integralmente com log estruturado
    clock += 3100; // nova janela do rate limiter (windowMs=3000)
    const failed = await server.handleIncantation(player, { id: 'Bombarda', pttHeld: true, pttHoldMs: 300, wandEquipped: true, clientLatencyMs: 300 });
    assert.equal(failed.ok, false);
    assert.equal(failed.fizzled, true);
    assert.equal(failed.refund.method, 'viccs-needs:refundMana');
    assert.equal(debits, 1);
    assert.equal(refunds, 1);
    assert.equal(mana, 100);
    assert.ok(logs.some((l) => l.includes('[viccs-voice][mana] action=debit')));
    assert.ok(logs.some((l) => l.includes('[viccs-voice][mana] action=refund')));

    // global_cooldown bloqueia logo em seguida
    clock += 200;
    allowTarget = true;
    const gcd = await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(gcd.ok, false);
    assert.equal(gcd.reason, 'global_cooldown');

    // após cooldown global -> sucesso, debita 1x
    clock += 1200;
    const ok = await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 250, wandEquipped: true, clientLatencyMs: 250 });
    assert.equal(ok.ok, true);
    assert.equal(ok.cast, true);
    assert.equal(ok.clientLatencyMs, 250);
    assert.ok(Number.isFinite(ok.serverProcessedMs));
    assert.equal(debits, 2);
    assert.ok(mana < 100);

    // 4º evento ok na janela, 5º evento é bloqueado por rate_limited
    clock += 1300;
    assert.equal((await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 250, wandEquipped: true })).ok, true);
    clock += 100;
    const rateLimited = await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(rateLimited.ok, false);
    assert.equal(rateLimited.reason, 'rate_limited');
});

test('refundMana fallback ledger usado SOMENTE se viccs-needs.refundMana falhar', async () => {
    let manaB = 100;
    let clockB = 5000;
    let shouldFail = true;
    const playerB = makePlayer(2);
    const serverLedger = createVoiceServer({
        now: () => clockB,
        config: { ...voiceConfig, speechCastEnabled: true, globalCooldownMs: 500 },
        viccsSpells: makeViccsSpellsMock({ learned: ['Accio'], slots: ['Accio', null, null, null, null] }),
        needs: {
            async consumeMana(_p, amt) { manaB -= amt; return { ok: true, remaining: manaB }; },
            async refundMana() { throw new Error('refund_offline'); },
        },
        castDispatcher: async () => (shouldFail ? { ok: false, reason: 'wand_stowed_before_cast' } : { ok: true }),
    });

    const r1 = await serverLedger.handleIncantation(playerB, { id: 'Accio', pttHeld: true, pttHoldMs: 200, wandEquipped: true });
    assert.equal(r1.fizzled, true);
    assert.equal(r1.refund.method, 'voice_credit_ledger_fallback');
    assert.equal(serverLedger.getRefundCredit(playerB), 10);
    assert.equal(manaB, 90);

    shouldFail = false;
    clockB += 1000;
    const r2 = await serverLedger.handleIncantation(playerB, { id: 'Accio', pttHeld: true, pttHoldMs: 200, wandEquipped: true });
    assert.equal(r2.ok, true);
    assert.equal(r2.creditUsed, 10);
    assert.equal(r2.debitedMana, 0);
    assert.equal(manaB, 90);
    assert.equal(serverLedger.getRefundCredit(playerB), 0);
});

test('playClip com upperBody/blendIn/blendOut tolera unsupported_option sem bloquear Spells.cast', () => {
    const receivedClipOpts = [];
    const castSlots = [];
    const emitted = [];

    const client = createVoiceClient({
        localPlayer: {
            wand: { isEquipped: () => true },
            playClip: (clip, opts) => {
                receivedClipOpts.push({ clip, opts });
                throw new Error('unsupported_option: upperBody');
            },
        },
        spells: {
            cast: (slotIndex) => {
                castSlots.push(slotIndex);
                return { accepted: true };
            },
        },
        events: {
            emitServer: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
        },
    });

    client.handleCastExecute({
        requestId: 'vcast-1-1',
        slotIndex: 0,
        castAnimation: { clip: 'Anim_WandCast', upperBody: true, blendIn: 0.1, blendOut: 0.2 },
    });

    assert.equal(receivedClipOpts.length, 1);
    assert.equal(receivedClipOpts[0].opts.upperBody, true);
    assert.equal(receivedClipOpts[0].opts.blendIn, 0.1);
    assert.equal(receivedClipOpts[0].opts.blendOut, 0.2);
    assert.deepEqual(castSlots, [0], 'Spells.cast deve rodar mesmo quando playClip lança unsupported_option');

    const resultEv = emitted.find((e) => e.ev === 'viccs:voice:castResult');
    assert.ok(resultEv);
    assert.equal(resultEv.data.ok, true);
    assert.equal(resultEv.data.clipResult.reason, 'unsupported_option');

    // Helper standalone com retorno literal 'unsupported_option'
    const res = tryPlayCastClip(
        { playClip: () => 'unsupported_option' },
        'Anim_WandCast',
        { upperBody: true, blendIn: 0.12, blendOut: 0.18 },
    );
    assert.equal(res.attempted, true);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'unsupported_option');
    assert.equal(res.ignored, true);
});

test('cleanup em resourceStop encerra escuta nativa e limpa estado de cliente e servidor', async () => {
    let stopCalls = 0;
    const client = createVoiceClient({
        speech: {
            isAvailable: () => true,
            incantations: () => [...SPEECH_INCANTATIONS_1_20_0],
            listen: () => {},
            stop: () => { stopCalls++; },
        },
        localPlayer: { wand: { isEquipped: () => true } },
    });

    client.applyServerState({
        source: 'viccs-spells',
        slots: [{ slotIndex: 0, spellId: 'Lumos', learned: true, speechId: 'Lumos' }],
    });
    client.setPttState(true);
    assert.equal(client.status().isListening, true);

    client.stop();
    assert.equal(client.status().stopped, true);
    assert.equal(client.status().isListening, false);
    assert.deepEqual(client.status().activeListenIds, []);
    assert.ok(stopCalls >= 1);

    const server = createVoiceServer({ config: { ...voiceConfig, speechCastEnabled: true } });
    server.stop();
    assert.equal(server.status().stopped, true);
    const afterStop = await server.handleIncantation(makePlayer(9), { id: 'Lumos', pttHeld: true, wandEquipped: true });
    assert.equal(afterStop.ok, false);
    assert.equal(afterStop.reason, 'stopped');
});

test('regressão /voice: ui/app.js usa callEvent + window.addEventListener e ZERO window.mafiahub', () => {
    const appSrc = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8');
    const htmlSrc = fs.readFileSync(path.join(__dirname, '../ui/index.html'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(__dirname, '../ui/styles.css'), 'utf8');

    assert.equal(appSrc.includes('mafiahub'), false);
    assert.match(appSrc, /\bcallEvent\s*\(/);
    assert.match(appSrc, /window\.addEventListener\(\s*'viccs:voice:ui:state'/);
    assert.match(appSrc, /emitHost\(\s*'viccs:voice:ui:ready'\s*\)/);
    assert.match(appSrc, /emitHost\(\s*'viccs:voice:ui:close'\s*\)/);

    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    assert.equal(emojiRe.test(appSrc), false);
    assert.equal(emojiRe.test(htmlSrc), false);
    assert.equal(emojiRe.test(cssSrc), false);
    assert.match(htmlSrc, /nada é gravado/i);
    assert.match(htmlSrc, /local/i);
    assert.match(htmlSrc, /proximity/i);
    assert.doesNotMatch(htmlSrc, /modelo/i, 'Linguagem sem jargão técnico na tela do jogador');
});

test('regressão /voice: painel sempre libera controles/foco em ESC, Fechar, /voice, erro e resourceStop', () => {
    let locked = false;
    let leaseCount = 0;
    let focused = false;
    let visible = false;
    let failFocus = false;
    let pendingTimer = null;
    const visibilityLog = [];

    const controls = {
        acquire: ({ resource, id }) => {
            locked = true;
            leaseCount += 1;
            let released = false;
            return {
                resource,
                id,
                release() {
                    if (released) return false;
                    released = true;
                    leaseCount = Math.max(0, leaseCount - 1);
                    if (leaseCount === 0) locked = false;
                    return true;
                },
            };
        },
        release: () => {
            leaseCount = 0;
            locked = false;
            return true;
        },
    };
    const web = {
        showView: () => { visible = true; },
        hideView: () => { visible = false; },
        focusView: (_id, state) => {
            if (state && failFocus) throw new Error('focus_boom');
            focused = Boolean(state);
        },
    };

    const panel = createVoicePanelController({
        web,
        controls,
        readyTimeoutMs: 3000,
        setTimeout: (fn) => { pendingTimer = fn; return 1; },
        clearTimeout: () => { pendingTimer = null; },
        onVisibilityChange: (open, reason) => visibilityLog.push({ open, reason }),
    });
    panel.setViewId(6);

    assert.equal(panel.open().state, 'pending_ready');
    assert.equal(locked, false);
    assert.ok(pendingTimer);
    pendingTimer();
    assert.equal(panel.isPendingOpen(), false);
    assert.equal(locked, false);

    panel.markReady();
    assert.equal(panel.open().state, 'open');
    assert.equal(locked, true);
    assert.equal(focused, true);
    assert.equal(visible, true);

    panel.close({ force: true, reason: 'ui_close' });
    assert.equal(locked, false);
    assert.equal(focused, false);
    assert.equal(visible, false);

    assert.equal(panel.toggle().state, 'open');
    assert.equal(panel.toggle().state, 'closed');
    assert.equal(locked, false);

    panel.open();
    panel.close({ force: true, reason: 'escape_shortcut' });
    assert.equal(locked, false);

    failFocus = true;
    const failed = panel.open();
    assert.equal(failed.ok, false);
    assert.equal(failed.state, 'rolled_back');
    assert.equal(locked, false);
    failFocus = false;

    panel.open();
    panel.stop();
    assert.equal(locked, false);
    assert.equal(visible, false);
    assert.ok(visibilityLog.some((e) => e.reason === 'resourceStop'));
});

test('calibração cliente 3x + calibration.state (idle/listening/recognized/not_heard/error) + reset sincronizado', () => {
    assert.equal(CALIBRATION_TARGET_HITS, 3);
    assert.equal(calibrationLabelForHits(0), 'Não calibrado');
    assert.equal(calibrationLabelForHits(1), '1/3');
    assert.equal(calibrationLabelForHits(2), '2/3');
    assert.equal(calibrationLabelForHits(3), 'Calibrado');

    let timeoutCb = null;
    let clock = 1000;
    let shouldThrowListen = false;
    const emitted = [];

    const client = createVoiceClient({
        now: () => clock,
        setTimeout: (fn) => { timeoutCb = fn; return 42; },
        clearTimeout: () => { timeoutCb = null; },
        speech: {
            isAvailable: () => true,
            incantations: () => [...SPEECH_INCANTATIONS_1_20_0],
            listen: () => { if (shouldThrowListen) throw new Error('listen_boom'); },
            stop: () => {},
        },
        localPlayer: { wand: { isEquipped: () => false } },
        events: { emitServer: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }) },
    });

    client.applyServerState({
        source: 'viccs-spells',
        slots: [{ slotIndex: 0, spellId: 'Lumos', name: 'Lumos', learned: true, speechId: 'Lumos', spokenPhrases: ['lumos'] }],
    });

    assert.equal(client.buildDiagnosticSnapshot().calibration.state, 'idle');

    // listening -> recognized (1/3)
    client.startCalibration('Lumos', 'Lumos');
    assert.equal(client.buildDiagnosticSnapshot().calibration.state, 'listening');
    clock += 400;
    const h1 = client.handleNativeIncantation({ id: 'Lumos' });
    assert.equal(h1.recognized, true);
    assert.equal(client.buildDiagnosticSnapshot().calibration.state, 'recognized');
    assert.equal(client.buildDiagnosticSnapshot().slots[0].calibrationLabel, '1/3');

    // timeout -> not_heard + envia viccs:voice:calibrationAttempt
    clock += 1000;
    client.startCalibration('Lumos', 'Lumos');
    assert.ok(timeoutCb);
    timeoutCb();
    assert.equal(client.buildDiagnosticSnapshot().calibration.state, 'not_heard');
    assert.equal(client.buildDiagnosticSnapshot().slots[0].calibrationLabel, '1/3');
    const missEv = emitted.find((e) => e.ev === 'viccs:voice:calibrationAttempt');
    assert.ok(missEv);
    assert.equal(missEv.data.recognized, false);
    assert.equal(missEv.data.confidence, null);

    // erro em Speech.listen -> error
    shouldThrowListen = true;
    client.startCalibration('Lumos', 'Lumos');
    assert.equal(client.buildDiagnosticSnapshot().calibration.state, 'error');
    shouldThrowListen = false;

    // 2/3 e 3/3 -> Calibrado
    clock += 1000;
    client.startCalibration('Lumos', 'Lumos');
    client.handleNativeIncantation({ id: 'Lumos' });
    clock += 1000;
    client.startCalibration('Lumos', 'Lumos');
    client.handleNativeIncantation({ id: 'Lumos' });
    assert.equal(client.buildDiagnosticSnapshot().slots[0].calibrationLabel, 'Calibrado');

    // reset envia viccs:voice:calibrationReset e volta para idle
    client.resetCalibration('Lumos');
    assert.equal(client.buildDiagnosticSnapshot().calibration.state, 'idle');
    assert.ok(emitted.some((e) => e.ev === 'viccs:voice:calibrationReset' && e.data.speechId === 'Lumos'));

    const tracker = createCalibrationTracker(3);
    tracker.recordResult('Accio', true);
    assert.equal(tracker.getStatus('Accio').label, '1/3');
    tracker.reset('Accio');
    assert.equal(tracker.getStatus('Accio').label, 'Não calibrado');
});

test('QA regressão: feitiço errado na calibração nunca incrementa contador do alvo via payload real do client', async () => {
    let clock = 10000;
    const emitted = [];
    const srv = createVoiceServer({
        now: () => clock,
        config: { speechCastEnabled: true, cast: true, minPttHoldMs: 120 },
        viccsSpells: {
            getState: async () => ({
                learned: ['Lumos', 'Accio'],
                slots: [
                    { slotIndex: 0, spellId: 'Lumos', name: 'Lumos', manaCost: 10 },
                    { slotIndex: 1, spellId: 'Accio', name: 'Accio', manaCost: 10 },
                ],
            }),
        },
        needs: {
            getNeeds: async () => ({ mana: 80 }),
            consumeMana: async () => ({ ok: true, remaining: 70 }),
            refundMana: async () => ({ ok: true, remaining: 80 }),
        },
    });
    const player = { id: 77, emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }) };

    const client = createVoiceClient({
        now: () => clock,
        speech: { isAvailable: () => true, incantations: () => ['Lumos', 'Accio'], listen() {}, stop() {} },
        localPlayer: { wand: { isEquipped: () => true } },
        events: { emitServer: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }) },
    });
    client.applyServerState({
        source: 'viccs-spells',
        slots: [
            { slotIndex: 0, spellId: 'Lumos', speechId: 'Lumos', learned: true, manaCost: 10 },
            { slotIndex: 1, spellId: 'Accio', speechId: 'Accio', learned: true, manaCost: 10 },
        ],
        config: srv.getClientConfig(),
    });

    client.startCalibration('Lumos', 'Lumos');
    clock += 400;
    client.handleNativeIncantation({ id: 'Accio' });
    const sent = emitted.filter((e) => e.ev === 'viccs:voice:incantation').at(-1);
    assert.ok(sent, 'client deveria emitir viccs:voice:incantation');
    assert.equal(sent.data.targetSpeechId, 'Lumos');

    const ack = await srv.handleIncantation(player, JSON.stringify(sent.data));
    assert.equal(ack.recognized, false, 'falar Accio durante calibração de Lumos deve ser falso');
    assert.equal(ack.accepted, false);
    assert.equal(ack.cast, false);
    assert.equal(ack.calibration.bySpeechId.Lumos.hits, 0, 'Lumos NÃO pode ganhar acerto quando jogador disse Accio');
});

test('QA regressão: pttHoldMs omitido no server é recusado, corrida paralela não duplica débito e forgetPlayer/stop reembolsam', async () => {
    let clock = 20000;
    let mana = 100;
    let debits = 0;
    let refunds = 0;
    const srv = createVoiceServer({
        now: () => clock,
        config: { speechCastEnabled: true, cast: true, minPttHoldMs: 120, globalCooldownMs: 1200 },
        core: { sessions: { isReady: () => true } },
        viccsSpells: {
            getState: async () => ({
                learned: ['Lumos', 'Accio'],
                slots: [
                    { slotIndex: 0, spellId: 'Lumos', name: 'Lumos', manaCost: 15 },
                    { slotIndex: 1, spellId: 'Accio', name: 'Accio', manaCost: 20 },
                ],
            }),
        },
        needs: {
            consumeMana: async (_p, amt) => {
                await new Promise((r) => setTimeout(r, 15));
                debits += 1;
                mana -= amt;
                return { ok: true, remaining: mana };
            },
            refundMana: async (_p, amt) => {
                refunds += 1;
                mana += amt;
                return { ok: true, remaining: mana };
            },
        },
    });
    const player = { id: 88, emit() {} };

    // 1) pttHoldMs omitido deve ser recusado em modo cast
    const missingPtt = await srv.handleIncantation(player, JSON.stringify({
        id: 'Lumos',
        practice: false,
        pttHeld: true,
        wandEquipped: true,
    }));
    assert.equal(missingPtt.ok, false);
    assert.equal(missingPtt.reason, 'ptt_hold_too_short');
    assert.equal(debits, 0);

    // 2) Dois encantamentos distintos em paralelo: apenas 1 passa o lock/GCD e debita mana
    const [r1, r2] = await Promise.all([
        srv.handleIncantation(player, JSON.stringify({ id: 'Lumos', practice: false, pttHeld: true, pttHoldMs: 250, wandEquipped: true })),
        srv.handleIncantation(player, JSON.stringify({ id: 'Accio', practice: false, pttHeld: true, pttHoldMs: 250, wandEquipped: true })),
    ]);
    const okCount = [r1, r2].filter((r) => r.ok === true).length;
    assert.equal(okCount, 1, 'corrida paralela não pode debitar 2 vezes');
    assert.equal(debits, 1);
    assert.equal(mana, 85);
    const winning = r1.ok ? r1 : r2;
    assert.equal(winning.manaDebited, 15);
    assert.equal(winning.debitedMana, 15);

    // 3) forgetPlayer reembolsa cast pendente sem perder mana
    srv.forgetPlayer(player);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(refunds, 1);
    assert.equal(mana, 100);
});

test('QA regressão: handleServerAck preserva refund/fizzled e atualiza creditBalance e manaDebited', () => {
    let clock = 30000;
    const client = createVoiceClient({
        now: () => clock,
        speech: { isAvailable: () => true, incantations: () => ['Lumos'], listen() {}, stop() {} },
        localPlayer: { wand: { isEquipped: () => true } },
    });
    client.handleCastExecute(JSON.stringify({ requestId: 'r-bad', slotIndex: 9 })); // slot inválido não deve crashar
    client.handleFizzle(JSON.stringify({
        speechId: 'Lumos',
        spellId: 'Lumos',
        reason: 'client_cast_failed',
        refund: { refunded: 15, method: 'voice_credit_ledger_fallback', creditBalance: 15 },
    }));
    client.handleServerAck(JSON.stringify({
        ok: false,
        accepted: false,
        speechId: 'Lumos',
        spellId: 'Lumos',
        mode: 'cast',
        cast: false,
        fizzled: true,
        reason: 'client_cast_failed',
        refund: { refunded: 15, method: 'voice_credit_ledger_fallback', creditBalance: 15 },
        creditBalance: 15,
    }));
    let snap = client.buildDiagnosticSnapshot();
    assert.equal(snap.pendingRefundCredit, 15);
    assert.equal(snap.lastHeard.fizzled, true);
    assert.equal(snap.lastHeard.refund.refunded, 15);

    // Ack posterior de cast que consumiu crédito decrementa saldo
    client.handleServerAck(JSON.stringify({
        ok: true,
        accepted: true,
        speechId: 'Lumos',
        spellId: 'Lumos',
        mode: 'cast',
        cast: true,
        debitedMana: 5,
        creditUsed: 10,
        creditBalance: 5,
    }));
    snap = client.buildDiagnosticSnapshot();
    assert.equal(snap.pendingRefundCredit, 5);
    assert.equal(snap.lastHeard.manaDebited, 5);
    assert.equal(snap.lastHeard.debitedMana, 5);
});

test('regressão logs/59: PTT único V -> escuta -> reconhecimento -> cast (alinha mouse4 nativo, V solto e mouse4 sozinho não conjuram)', async () => {
    let clock = 50000;
    let mana = 100;
    let nativePtt = 'mouse4';
    const setPttCalls = [];
    const listenCalls = [];
    const serverEmits = [];
    const logs = [];
    const core = makeCoreMock({ ready: true });
    const player = makePlayer(59);

    const server = createVoiceServer({
        now: () => clock,
        core,
        config: { ...voiceConfig, speechCastEnabled: true, cast: true, minPttHoldMs: 120, globalCooldownMs: 800 },
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos'], slots: ['Lumos', null, null, null, null] }),
        needs: {
            async getNeeds() { return { mana, manaMax: 100 }; },
            async consumeMana(_p, amt) {
                if (mana < amt) return { ok: false, reason: 'insufficient_mana' };
                mana -= amt;
                return { ok: true, remaining: mana };
            },
            async refundMana(_p, amt) { mana += amt; return { ok: true, remaining: mana }; },
        },
        castDispatcher: async () => ({ ok: true }),
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m), debug() {}, error() {} },
    });

    const client = createVoiceClient({
        now: () => clock,
        speech: {
            isAvailable: () => true,
            incantations: () => ['Lumos', 'Accio'],
            listen: (ids) => listenCalls.push([...ids]),
            stop: () => {},
        },
        voice: {
            getPushToTalkKey: () => nativePtt,
            setPushToTalkKey: (k) => {
                setPttCalls.push(k);
                nativePtt = k;
            },
            getTransmitMode: () => 'pushToTalk',
            isTalking: () => false,
            getInputLevel: () => 0,
        },
        localPlayer: { wand: { isEquipped: () => true } },
        events: { emitServer: (ev, raw) => serverEmits.push({ ev, data: JSON.parse(raw || '{}') }) },
    });

    const synced = await server.syncSlotsToPlayer(player);
    assert.equal(synced.savedPttKey, 'v');
    client.applyServerState(synced);

    // 1) Preferences vinha em mouse4 -> alinhado para v (uma tecla só!)
    assert.equal(nativePtt, 'v', 'PTT nativo deve ser alinhado para v quando Preferences estava em mouse4');
    assert.ok(setPttCalls.includes('v'));
    assert.equal(client.getPttKey(), 'v');

    // 2) mouse4 sozinho (ou V solto): sem pttHeld não escuta nem conjura
    assert.equal(client.status().isListening, false);
    const notHeld = client.handleNativeIncantation({ id: 'Lumos' });
    assert.equal(notHeld.forwarded, false);
    assert.equal(notHeld.reason, 'ptt_not_held');

    // 3) Só V segurado -> escuta -> reconhecimento -> cast server-authoritative -> log [viccs-voice][cast]
    client.setPttState(true);
    assert.equal(client.status().isListening, true);
    assert.deepEqual(listenCalls.at(-1), ['Lumos']);

    clock += 250;
    const sent = client.handleNativeIncantation({ id: 'Lumos' });
    assert.equal(sent.forwarded, true);
    const incEv = serverEmits.filter((e) => e.ev === 'viccs:voice:incantation').at(-1);
    assert.ok(incEv);

    const ack = await server.handleIncantation(player, JSON.stringify(incEv.data));
    assert.equal(ack.ok, true);
    assert.equal(ack.cast, true);
    assert.equal(mana, 97, 'Lumos custa 3 de mana no catálogo real do Accio');
    assert.ok(
        logs.some((l) => l.includes('[viccs-voice][cast]') && l.includes('speech=Lumos') && l.includes('accepted=true') && l.includes('manaCost=3')),
        'Cast aceito deve emitir log estruturado [viccs-voice][cast]',
    );

    // 4) Rejeição fora de calibração também emite [viccs-voice][cast]
    clock += 1200;
    const rejNoPtt = await server.handleIncantation(player, JSON.stringify({ id: 'Lumos', practice: false, pttHeld: false, pttHoldMs: 0, wandEquipped: true }));
    assert.equal(rejNoPtt.ok, false);
    assert.equal(rejNoPtt.reason, 'ptt_not_held');
    assert.ok(
        logs.some((l) => l.includes('[viccs-voice][cast]') && l.includes('accepted=false') && l.includes('reason=ptt_not_held')),
        'Cast recusado deve emitir log estruturado [viccs-voice][cast]',
    );
});

test('PTT configurável: persistência per-player (mouse5 / g), detecção de conflito e rollback em pttAck', async () => {
    const core = makeCoreMock({ ready: true });
    const player = makePlayer(60);
    const server = createVoiceServer({
        core,
        config: { ...voiceConfig, speechCastEnabled: true, cast: true },
        viccsSpells: makeViccsSpellsMock({ learned: ['Lumos'], slots: ['Lumos', null, null, null, null] }),
    });

    const conflicts = ['f5', 'f8', 'escape', 'mouse1', 'mouse2', 'k', 'm', 'i', 'alt', 'tab'];
    for (const badKey of conflicts) {
        const res = await server.savePttKey(player, { pttKey: badKey });
        assert.equal(res.ok, false, `Conflito esperado para ${badKey}`);
        assert.ok(res.error && res.error.length > 0);
    }

    // Salva mouse5 e confirma persistência após syncSlotsToPlayer (simula relog)
    const saved = await server.savePttKey(player, { pttKey: 'mouse5' });
    assert.equal(saved.ok, true);
    assert.equal(saved.pttKey, 'mouse5');
    assert.equal(await server.loadSavedPttKey(player), 'mouse5');

    let nativeKey = 'v';
    const emittedEvents = [];
    const client = createVoiceClient({
        voice: {
            getPushToTalkKey: () => nativeKey,
            setPushToTalkKey: (k) => { nativeKey = k; },
        },
        events: {
            emit: (ev, raw) => emittedEvents.push({ ev, data: JSON.parse(raw || '{}') }),
            emitServer: (ev, raw) => emittedEvents.push({ ev, data: JSON.parse(raw || '{}') }),
        },
    });

    client.applyServerState(await server.syncSlotsToPlayer(player));
    assert.equal(client.getPttKey(), 'mouse5');
    assert.equal(nativeKey, 'mouse5');
    assert.equal(client.buildDiagnosticSnapshot().mic.pttLabel, 'Mouse 5');

    // Conflito no client: todos os 10 atalhos reservados rejeitam sem alterar mouse5 em silêncio
    for (const badKey of conflicts) {
        const badClient = client.setPttKey(badKey);
        assert.equal(badClient.ok, false, `Client deve rejeitar conflito ${badKey}`);
        assert.equal(client.getPttKey(), 'mouse5');
        assert.equal(nativeKey, 'mouse5');
        assert.ok(client.buildDiagnosticSnapshot().mic.pttError);
    }

    // Clear error e altera para tecla g
    client.clearPttError();
    assert.equal(client.buildDiagnosticSnapshot().mic.pttError, null);
    const okG = client.setPttKey('g');
    assert.equal(okG.ok, true);
    assert.equal(okG.key, 'g');
    assert.equal(nativeKey, 'g');
    assert.ok(emittedEvents.some((e) => e.ev === 'viccs:voice:pttChanged' && e.data.key === 'g'));

    // pttAck com erro reverte para a tecla do servidor E emite viccs:voice:pttChanged para sincronizar viccs-ui
    const countBeforeAck = emittedEvents.filter((e) => e.ev === 'viccs:voice:pttChanged').length;
    client.handlePttAck({ ok: false, pttKey: 'mouse5', error: 'Tecla reservada.' });
    assert.equal(client.getPttKey(), 'mouse5');
    assert.equal(nativeKey, 'mouse5');
    assert.equal(client.buildDiagnosticSnapshot().mic.pttError, 'Tecla reservada.');
    const pttChangedAfterAck = emittedEvents.filter((e) => e.ev === 'viccs:voice:pttChanged');
    assert.equal(pttChangedAfterAck.length, countBeforeAck + 1, 'Rollback em handlePttAck deve notificar viccs-ui');
    assert.equal(pttChangedAfterAck.at(-1).data.key, 'mouse5');
});

test('log estruturado [viccs-voice][cast] emitido para todas as recusas server-authoritative', async () => {
    let clock = 80000;
    let mana = 5;
    const logs = [];
    const player = makePlayer(61);
    const server = createVoiceServer({
        now: () => clock,
        core: makeCoreMock({ ready: true }),
        config: { ...voiceConfig, speechCastEnabled: true, cast: true, minPttHoldMs: 120, globalCooldownMs: 1200 },
        viccsSpells: makeViccsSpellsMock({
            learned: ['Lumos', 'Accio'],
            slots: ['Lumos', 'Accio', null, null, null],
            cooldowns: { Accio: clock + 5000 },
        }),
        needs: {
            async consumeMana() { return { ok: false, reason: 'insufficient_mana' }; },
            async refundMana() { return { ok: true, remaining: mana }; },
        },
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m), debug() {}, error() {} },
    });

    await server.handleIncantation(player, { id: 'Lumos', pttHeld: true, pttHoldMs: 20, wandEquipped: true });
    clock += 600;
    await server.handleIncantation(player, { id: 'Lumos', pttHeld: true, pttHoldMs: 250, wandEquipped: false });
    clock += 600;
    await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    clock += 600;
    await server.handleIncantation(player, { id: 'Lumos', pttHeld: true, pttHoldMs: 250, wandEquipped: true });

    const castLogs = logs.filter((l) => l.includes('[viccs-voice][cast]'));
    assert.ok(castLogs.some((l) => l.includes('reason=ptt_hold_too_short')));
    assert.ok(castLogs.some((l) => l.includes('reason=wand_not_equipped')));
    assert.ok(castLogs.some((l) => l.includes('reason=spell_cooldown')));
    assert.ok(castLogs.some((l) => l.includes('reason=insufficient_mana')));
});

test('regressão logs/60 #1: namespace { spells, status } de viccs-spells debita Lumos 3 / Accio 10 / Incendio 14, reembolsa recusa e bloqueia fallback sem catálogo', async () => {
    let clock = 90000;
    let mana = 30;
    const logs = [];
    const core = makeCoreMock({ ready: true });
    const player = makePlayer(62);

    const rawViccsSpells = makeViccsSpellsMock({
        learned: ['Lumos', 'Accio', 'Incendio'],
        slots: ['Lumos', 'Accio', 'Incendio', null, null],
    });
    // Formato REAL entregue por viccs-core.ecosystem.getApi('viccs-spells')!
    const wrappedViccsSpells = {
        spells: {
            ...rawViccsSpells,
            getCatalog: () => accioCatalog.map((s) => ({ ...s })),
        },
        status: () => ({ ready: true }),
    };

    const server = createVoiceServer({
        now: () => clock,
        core,
        config: { ...voiceConfig, speechCastEnabled: true, cast: true, minPttHoldMs: 120, globalCooldownMs: 600 },
        viccsSpells: wrappedViccsSpells,
        needs: {
            needs: {
                async getNeeds() { return { mana, manaMax: 100 }; },
                async consumeMana(_p, amt) {
                    if (mana < amt) return { ok: false, reason: 'insufficient_mana' };
                    mana -= amt;
                    return { ok: true, remaining: mana };
                },
                async refundMana(_p, amt) { mana += amt; return { ok: true, refunded: amt, remaining: mana }; },
            },
            status: () => ({ ready: true }),
        },
        castDispatcher: async ({ speechId }) => (
            speechId === 'Incendio' ? { ok: false, reason: 'cast_aborted' } : { ok: true }
        ),
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m), debug() {}, error() {} },
    });

    // Lumos debita 3 uma vez
    const rLumos = await server.handleIncantation(player, { id: 'Lumos', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(rLumos.ok, true);
    assert.equal(rLumos.debitedMana, 3);
    assert.equal(mana, 27);
    assert.ok(logs.some((l) => l.includes('[viccs-voice][mana] action=debit') && l.includes('spell=Lumos') && l.includes('amount=3')));

    // Accio debita 10
    clock += 1000;
    const rAccio = await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(rAccio.ok, true);
    assert.equal(rAccio.debitedMana, 10);
    assert.equal(mana, 17);

    // Incendio (14) falha pós-débito -> reembolsa 14 integralmente
    clock += 1000;
    const rInc = await server.handleIncantation(player, { id: 'Incendio', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(rInc.ok, false);
    assert.equal(rInc.fizzled, true);
    assert.equal(mana, 17);
    assert.ok(logs.some((l) => l.includes('[viccs-voice][mana] action=refund') && l.includes('spell=Incendio') && l.includes('amount=14')));

    // Segunda Accio (10 -> sobra 7) e depois Incendio (14 > 7) -> recusado por insufficient_mana
    clock += 3100;
    assert.equal((await server.handleIncantation(player, { id: 'Accio', pttHeld: true, pttHoldMs: 250, wandEquipped: true })).ok, true);
    assert.equal(mana, 7);
    clock += 1000;
    const rNoMana = await server.handleIncantation(player, { id: 'Incendio', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(rNoMana.ok, false);
    assert.equal(rNoMana.reason, 'insufficient_mana');
    assert.equal(mana, 7);

    // Fallback degradado (sem viccs-spells) NUNCA conjura de graça em modo cast
    const degradedServer = createVoiceServer({
        now: () => clock,
        core,
        config: { ...voiceConfig, speechCastEnabled: true, cast: true, minPttHoldMs: 120 },
        hmpSpells: {
            policy: { async resolve() { return { policy: { unlockSpells: ['Lumos'] }, assignments: [['Lumos']] }; } },
            catalog: { resolve: (id) => id },
        },
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m), debug() {}, error() {} },
    });
    const rDeg = await degradedServer.handleIncantation(player, { id: 'Lumos', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(rDeg.ok, false);
    assert.equal(rDeg.reason, 'spell_catalog_unavailable');
});

test('regressão logs/60 #3: 10 cliques seguidos de calibração sem clique morto, logs [cal-flow], dedup de poll e transporte Bombarda', () => {
    let clock = 1000;
    let timeoutCb = null;
    let talking = false;
    let level = 0;
    const calLogs = [];
    const uiSnapshots = [];
    const listenCalls = [];

    const client = createVoiceClient({
        now: () => clock,
        setTimeout: (fn) => { timeoutCb = fn; return 1; },
        clearTimeout: () => { timeoutCb = null; },
        speech: {
            isAvailable: () => true,
            incantations: () => ['Lumos', 'Accio', 'Incendio', 'Expulso', 'Protego', 'Revelio', 'Oppugno'],
            listen: (ids) => listenCalls.push([...ids]),
            stop: () => {},
        },
        voice: {
            getTransmitMode: () => 'pushToTalk',
            getPushToTalkKey: () => 'v',
            isTalking: () => talking,
            getInputLevel: () => level,
        },
        localPlayer: { wand: { isEquipped: () => true } },
        uiEmit: (snap) => uiSnapshots.push(snap),
        logger: { info: (m) => calLogs.push(m), warn: (m) => calLogs.push(m), debug() {} },
    });

    client.applyServerState({
        source: 'viccs-spells',
        slots: [
            { slotIndex: 0, spellId: 'Lumos', speechId: 'Lumos', learned: true, nativeCastable: true },
            { slotIndex: 1, spellId: 'Accio', speechId: 'Accio', learned: true, nativeCastable: true },
            { slotIndex: 2, spellId: 'Bombarda', speechId: 'Bombarda', learned: true, nativeCastable: true },
            { slotIndex: 3, spellId: 'Protego', speechId: null, learned: true, nativeCastable: false },
        ],
    });

    // Lista pública exclui Protego/Revelio/Oppugno/Expulso e expõe Bombarda
    const pubSupported = client.buildDiagnosticSnapshot().supportedIncantations;
    assert.ok(pubSupported.includes('Bombarda'));
    for (const bad of ['Expulso', 'Protego', 'Revelio', 'Oppugno']) {
        assert.equal(pubSupported.includes(bad), false, `UI não pode receber ${bad}`);
    }

    // Sem Bombarda equipado/calibrando, { id: 'Expulso' } é descartado
    assert.equal(client.handleNativeIncantation({ id: 'Expulso' }).forwarded, false);

    // Dedup de poll: 5 chamadas sem mudança não emitem snapshots extras
    const countBeforePoll = uiSnapshots.length;
    for (let i = 0; i < 5; i++) client.reconcileListening();
    assert.equal(uiSnapshots.length, countBeforePoll, 'Polling sem mudança de estado não deve disparar re-render');

    // 10 cliques seguidos de calibração (alternando heard / timeout / cancel / Bombarda transporte)
    const targets = ['Lumos', 'Accio', 'Bombarda', 'Lumos', 'Accio', 'Bombarda', 'Lumos', 'Accio', 'Lumos', 'Accio'];
    for (let i = 0; i < 10; i++) {
        clock += 1000;
        const t = targets[i];
        talking = false;
        level = 0;
        const started = client.startCalibration(t, t);
        assert.equal(started.ok, true, `Clique ${i + 1} em ${t} deve entrar`);
        assert.equal(client.status().practiceActive, true);
        assert.equal(client.buildDiagnosticSnapshot().calibration.state, 'listening');

        if (i % 3 === 0) {
            talking = true;
            level = 0.4;
            client.reconcileListening();
            clock += 300;
            const rawId = t === 'Bombarda' ? 'Expulso' : t;
            const h = client.handleNativeIncantation({ id: rawId });
            assert.equal(h.forwarded, true);
            assert.equal(h.recognized, true, `Clique ${i + 1} (${t}) deve reconhecer`);
        } else if (i % 3 === 1) {
            assert.ok(timeoutCb);
            timeoutCb();
            assert.equal(client.status().practiceActive, false);
            assert.equal(client.buildDiagnosticSnapshot().calibration.state, 'not_heard');
        } else {
            client.stopCalibration();
            assert.equal(client.status().practiceActive, false);
        }
    }

    assert.equal(calLogs.filter((l) => l.includes('[viccs-voice][cal-flow] stage=enter_practice')).length, 10);
    assert.ok(calLogs.some((l) => l.includes('stage=listen_open')));
    assert.ok(calLogs.some((l) => l.includes('stage=first_audio')));
    assert.ok(calLogs.some((l) => l.includes('stage=heard')));
    assert.ok(calLogs.some((l) => l.includes('stage=timeout')));
    assert.ok(calLogs.some((l) => l.includes('stage=cancel')));
    // Quando calibra Bombarda, Speech.listen recebe o transporte interno ['Expulso']
    assert.ok(listenCalls.some((ids) => ids.length === 1 && ids[0] === 'Expulso'));
});

test('aprendido fora dos 4 slots conjura por voz com débito real e log equipped=false slot=-; não aprendido recusa com not_learned e mana intacta', async () => {
    let clock = 120_000;
    let mana = 100;
    let learnedList = ['Lumos', 'Incendio', 'Bombarda'];
    const slots = ['Lumos', null, null, null]; // Incendio e Bombarda APRENDIDOS, mas FORA dos 4 slots!
    const logs = [];
    const castCalls = [];
    const core = makeCoreMock({ ready: true });
    const player = makePlayer(105);

    const server = createVoiceServer({
        now: () => clock,
        core,
        config: { ...voiceConfig, speechCastEnabled: true, cast: true, minPttHoldMs: 120, globalCooldownMs: 600 },
        viccsSpells: {
            spells: {
                async getState() {
                    return {
                        learned: learnedList.map((id) => ({ id })),
                        slots: slots.map((s, i) => {
                            if (!s) return { slot: i + 1, spellId: null, empty: true };
                            const meta = accioCatalog.find((c) => c.id.toLowerCase() === s.toLowerCase());
                            return { slot: i + 1, spellId: meta.id, name: meta.name, manaCost: meta.manaCost, nativeCastable: true, empty: false };
                        }),
                    };
                },
                getCatalog: () => accioCatalog.map((s) => ({ ...s })),
            },
        },
        needs: {
            needs: {
                async getNeeds() { return { mana, manaMax: 100 }; },
                async consumeMana(_p, amt) {
                    if (mana < amt) return { ok: false, reason: 'insufficient_mana' };
                    mana -= amt;
                    return { ok: true, remaining: mana };
                },
                async refundMana(_p, amt) { mana += amt; return { ok: true, refunded: amt, remaining: mana }; },
            },
        },
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m), debug() {}, error() {} },
    });

    const synced = await server.syncSlotsToPlayer(player);
    assert.equal(synced.voiceSpells.length, 18, 'Servidor deve expor os 18 feitiços públicos de voz');
    assert.equal(synced.slots.length, 4, 'Os 4 slots rápidos permanecem intactos');

    const incEntry = synced.voiceSpells.find((v) => v.speechId === 'Incendio');
    const bomEntry = synced.voiceSpells.find((v) => v.speechId === 'Bombarda');
    const glaEntry = synced.voiceSpells.find((v) => v.speechId === 'Glacius');
    assert.equal(incEntry.learned, true);
    assert.equal(incEntry.equipped, false);
    assert.equal(incEntry.slotIndex, null);
    assert.equal(incEntry.manaCost, 14);
    assert.equal(bomEntry.learned, true);
    assert.equal(bomEntry.equipped, false);
    assert.equal(bomEntry.nativeTransportId, 'Expulso');
    assert.equal(bomEntry.manaCost, 22);
    assert.equal(glaEntry.learned, false);
    assert.equal(glaEntry.equipped, false);

    // Client com Spells.cast e Spells.castRecord
    const clientEmitted = [];
    const listenCalls = [];
    const client = createVoiceClient({
        now: () => clock,
        speech: {
            isAvailable: () => true,
            incantations: () => [...SPEECH_INCANTATIONS_1_20_0, 'Expulso', 'Protego', 'Revelio', 'Oppugno'],
            listen: (ids) => listenCalls.push([...ids]),
            stop: () => {},
        },
        localPlayer: { wand: { isEquipped: () => true } },
        spells: {
            cast: (slotIdx) => { castCalls.push({ kind: 'cast', slotIdx }); return { accepted: true }; },
            castRecord: (name, aimMode) => { castCalls.push({ kind: 'castRecord', name, aimMode }); return { accepted: true }; },
        },
        events: { emitServer: (ev, raw) => clientEmitted.push({ ev, data: JSON.parse(raw || '{}') }) },
    });

    client.applyServerState(synced);
    client.setPttState(true);
    assert.equal(client.status().isListening, true);
    assert.deepEqual(client.status().activeListenIds, ['Bombarda', 'Incendio', 'Lumos']);
    assert.deepEqual(listenCalls.at(-1), ['Expulso', 'Incendio', 'Lumos'], 'Transporte interno Expulso só para Bombarda aprendido');

    // 1) Feitiço aprendido FORA dos 4 slots (Incendio): conjura via castRecord, debita 14 e loga equipped=false slot=-
    clock += 250;
    const fwdInc = client.handleNativeIncantation({ id: 'Incendio' });
    assert.equal(fwdInc.forwarded, true);
    const pendingInc = await server.handleIncantation(player, JSON.stringify({ id: 'Incendio', pttHeld: true, pttHoldMs: 250, wandEquipped: true }));
    assert.equal(pendingInc.ok, true);
    assert.equal(pendingInc.pending, true);
    assert.equal(pendingInc.equipped, false);
    assert.equal(pendingInc.slotIndex, null);
    assert.equal(pendingInc.debitedMana, 14);
    assert.equal(mana, 86);
    assert.ok(
        logs.some((l) => l.includes('[viccs-voice][cast]') && l.includes('speech=Incendio') && l.includes('equipped=false') && l.includes('slot=-') && l.includes('accepted=true') && l.includes('manaCost=14')),
        'Log deve registrar equipped=false slot=- para Incendio fora dos slots',
    );
    const execInc = player.emitted.filter((e) => e.event === 'viccs:voice:castExecute').at(-1).payload;
    assert.equal(execInc.slotIndex, null);
    assert.equal(execInc.nativeSpellId, 'Incendio');
    client.handleCastExecute(execInc);
    assert.deepEqual(castCalls.at(-1), { kind: 'castRecord', name: 'Incendio', aimMode: 0 });
    await server.settleCastResult(player, clientEmitted.filter((e) => e.ev === 'viccs:voice:castResult').at(-1).data);

    // 2) Bombarda aprendido FORA dos 4 slots: usa transporte interno Expulso em castRecord e debita 22
    clock += 1000;
    const pendingBom = await server.handleIncantation(player, JSON.stringify({ id: 'Expulso', pttHeld: true, pttHoldMs: 250, wandEquipped: true }));
    assert.equal(pendingBom.ok, true);
    assert.equal(pendingBom.speechId, 'Bombarda');
    assert.equal(pendingBom.spellId, 'Bombarda');
    assert.equal(pendingBom.equipped, false);
    assert.equal(pendingBom.debitedMana, 22);
    assert.equal(mana, 64);
    const execBom = player.emitted.filter((e) => e.event === 'viccs:voice:castExecute').at(-1).payload;
    assert.equal(execBom.spellId, 'Bombarda');
    assert.equal(execBom.nativeSpellId, 'Expulso');
    client.handleCastExecute(execBom);
    assert.deepEqual(castCalls.at(-1), { kind: 'castRecord', name: 'Expulso', aimMode: 0 });
    await server.settleCastResult(player, clientEmitted.filter((e) => e.ev === 'viccs:voice:castResult').at(-1).data);

    // 3) Equipado no slot 1 (Lumos): continua usando Spells.cast(0) e loga equipped=true slot=1 (sem regressão)
    clock += 1000;
    const pendingLum = await server.handleIncantation(player, JSON.stringify({ id: 'Lumos', pttHeld: true, pttHoldMs: 250, wandEquipped: true }));
    assert.equal(pendingLum.ok, true);
    assert.equal(pendingLum.equipped, true);
    assert.equal(pendingLum.slotIndex, 0);
    assert.equal(pendingLum.debitedMana, 3);
    assert.equal(mana, 61);
    assert.ok(
        logs.some((l) => l.includes('[viccs-voice][cast]') && l.includes('speech=Lumos') && l.includes('equipped=true') && l.includes('slot=1') && l.includes('accepted=true') && l.includes('manaCost=3')),
        'Log deve registrar equipped=true slot=1 para Lumos equipado',
    );
    const execLum = player.emitted.filter((e) => e.event === 'viccs:voice:castExecute').at(-1).payload;
    client.handleCastExecute(execLum);
    assert.deepEqual(castCalls.at(-1), { kind: 'cast', slotIdx: 0 });
    await server.settleCastResult(player, clientEmitted.filter((e) => e.ev === 'viccs:voice:castResult').at(-1).data);

    // 4) Mesmo feitiço (Incendio) agora NÃO aprendido -> recusado com not_learned e mana intacta
    learnedList = ['Lumos']; // Incendio e Bombarda removidos/desaprendidos
    clock += 3100;
    const unlearnedRes = await server.handleIncantation(player, JSON.stringify({ id: 'Incendio', pttHeld: true, pttHoldMs: 250, wandEquipped: true }));
    assert.equal(unlearnedRes.ok, false);
    assert.equal(unlearnedRes.reason, 'not_learned');
    assert.equal(unlearnedRes.equipped, false);
    assert.equal(mana, 61, 'Feitiço não aprendido nunca debita mana');
    assert.ok(
        logs.some((l) => l.includes('[viccs-voice][cast]') && l.includes('speech=Incendio') && l.includes('reason=not_learned') && l.includes('equipped=false') && l.includes('slot=-')),
    );

    // Bombarda não aprendido também retorna not_learned mesmo quando binário emite Expulso
    clock += 600;
    const unlearnedBom = await server.handleIncantation(player, JSON.stringify({ id: 'Expulso', pttHeld: true, pttHoldMs: 250, wandEquipped: true }));
    assert.equal(unlearnedBom.ok, false);
    assert.equal(unlearnedBom.reason, 'not_learned');
    assert.equal(mana, 61);

    // Protego / Revelio / Oppugno continuam fora da voz
    clock += 600;
    const protRes = await server.handleIncantation(player, JSON.stringify({ id: 'Protego', pttHeld: true, pttHoldMs: 250, wandEquipped: true }));
    assert.equal(protRes.ok, false);
    assert.equal(protRes.reason, 'unsupported_incantation');
});

test('calibração fora dos 4 slots persiste no relog; não aprendido não calibra; desaprender não apaga calibração e bloqueia cast', async () => {
    const core = makeCoreMock({ ready: true });
    const player = makePlayer(106);
    let learnedList = ['Lumos', 'Glacius'];
    const slots = ['Lumos', null, null, null]; // Glacius aprendido FORA dos slots
    let mana = 90;

    const server = createVoiceServer({
        core,
        config: { ...voiceConfig, speechCastEnabled: true, cast: true, minPttHoldMs: 120 },
        viccsSpells: {
            spells: {
                async getState() {
                    return {
                        learned: learnedList.map((id) => ({ id })),
                        slots: slots.map((s, i) => (s
                            ? { slot: i + 1, spellId: s, name: s, manaCost: 3, nativeCastable: true, empty: false }
                            : { slot: i + 1, spellId: null, empty: true })),
                    };
                },
                getCatalog: () => accioCatalog.map((s) => ({ ...s })),
            },
        },
        needs: {
            needs: {
                async getNeeds() { return { mana, manaMax: 100 }; },
                async consumeMana(_p, amt) { mana -= amt; return { ok: true, remaining: mana }; },
                async refundMana(_p, amt) { mana += amt; return { ok: true, refunded: amt, remaining: mana }; },
            },
        },
        castDispatcher: async () => ({ ok: true }),
    });

    // 1) Calibra Glacius (aprendido fora dos slots) 3x
    for (let i = 0; i < 3; i++) {
        const res = await server.handleIncantation(player, { id: 'Glacius', practice: true, targetSpeechId: 'Glacius' });
        assert.equal(res.ok, true);
        assert.equal(res.recognized, true);
        assert.equal(res.equipped, false);
        assert.equal(res.cast, false);
    }
    assert.equal(mana, 90, 'Calibração fora dos slots nunca debita mana');

    // 2) Tentar calibrar feitiço NÃO aprendido (Incendio) falha no servidor e no cliente
    const badCalSrv = await server.handleIncantation(player, { id: 'Incendio', practice: true, targetSpeechId: 'Incendio' });
    assert.equal(badCalSrv.ok, false);
    assert.equal(badCalSrv.reason, 'not_learned');
    const badAttempt = await server.handleCalibrationAttempt(player, { speechId: 'Incendio', heard: 'Incendio', recognized: true });
    assert.equal(badAttempt.ok, false);
    assert.equal(badAttempt.reason, 'not_learned');
    assert.equal(core.charMeta.get(`${player.characterId}:${METADATA_KEY_CALIBRATION}`).bySpeechId.Incendio, undefined);

    // 3) Relog: calibração de Glacius fora dos slots sobrevive; client recusa calibrar Incendio
    const reloaded = await server.syncSlotsToPlayer(player);
    const clientAfterRelog = createVoiceClient({
        speech: { isAvailable: () => true, incantations: () => [...SPEECH_INCANTATIONS_1_20_0], listen() {}, stop() {} },
    });
    clientAfterRelog.applyServerState(reloaded);
    const snap = clientAfterRelog.buildDiagnosticSnapshot();
    const glaciusSnap = snap.voiceSpells.find((v) => v.speechId === 'Glacius');
    assert.equal(glaciusSnap.equipped, false);
    assert.equal(glaciusSnap.calibrationLabel, 'Calibrado');
    assert.equal(glaciusSnap.calibrated, true);
    assert.equal(clientAfterRelog.startCalibration('Incendio', 'Incendio').ok, false);
    assert.equal(clientAfterRelog.startCalibration('Incendio', 'Incendio').reason, 'not_learned');

    // 4) Desaprender Glacius: NÃO conjura (not_learned), mas calibração persistida NÃO é apagada!
    learnedList = ['Lumos'];
    const afterUnlearnCast = await server.handleIncantation(player, { id: 'Glacius', pttHeld: true, pttHoldMs: 250, wandEquipped: true });
    assert.equal(afterUnlearnCast.ok, false);
    assert.equal(afterUnlearnCast.reason, 'not_learned');
    assert.equal(mana, 90);
    const storedAfterUnlearn = core.charMeta.get(`${player.characterId}:${METADATA_KEY_CALIBRATION}`);
    assert.equal(storedAfterUnlearn.bySpeechId.Glacius.hits, 3, 'Calibração de feitiço desaprendido deve ser preservada');
    assert.equal(storedAfterUnlearn.bySpeechId.Glacius.calibrated, true);
});
