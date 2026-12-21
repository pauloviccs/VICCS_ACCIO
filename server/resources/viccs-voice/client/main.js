// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Voice Casting PoC (Disposável) — Client
// Arquivo: client/main.js
//
// Usa SOMENTE as APIs nativas locais do ArcaneMP 1.19.3:
//   - Speech.isAvailable()
//   - Speech.incantations()
//   - Speech.listen(ids)
//   - Speech.stop() (com fallback para Speech.listen([]))
//   - Evento 'incantation' ({ id: string })
//   - Voice.isTalking(), Voice.getInputLevel(), Voice.getInputDevice(), Voice.getTransmitMode(), Voice.getPushToTalkKey()
//   - LocalPlayer.wand.isEquipped()
//   - Spells.cast(slotIndex) / Spells.fizzle()
// ZERO reconhecimento próprio, ZERO CEF Web Speech!
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-voice';
const MAX_NATIVE_SLOTS = 4;

const DEFAULT_CLIENT_CONFIG = Object.freeze({
    speechCastEnabled: false,
    cast: false,
    pttKey: 'v',
    diagnosticShortcutKey: 'f8',
    globalCooldownMs: 1200,
    clientDebounceMs: 650,
    maxSlots: MAX_NATIVE_SLOTS,
    requirePtt: true,
    requireWandEquipped: true,
    diagnosticPollMs: 120,
    minConfidence: null,
    spellIdToSpeechId: { Bombarda: 'Expulso' },
    supportedIncantations: [
        'Accio', 'ArrestoMomentum', 'AvadaKedavra', 'Confringo', 'Crucio',
        'Depulso', 'Descendo', 'Diffindo', 'Expelliarmus', 'Expulso',
        'Flipendo', 'Glacius', 'Imperius', 'Incendio', 'Levioso',
        'Lumos', 'Oppugno', 'Protego', 'Reparo', 'Revelio', 'Wingardium',
    ],
    spokenPhrases: {
        Expulso: ['bombarda', 'expulso'],
        Imperius: ['imperio', 'imperius'],
        Wingardium: ['wingardium leviosa'],
    },
});

function parseJsonSafe(raw, fallback = {}) {
    if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (_) { return fallback; }
    }
    return raw && typeof raw === 'object' ? raw : fallback;
}

function extractSpellSlug(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    const colon = str.indexOf(':');
    const tail = colon >= 0 ? str.slice(colon + 1).trim() : str;
    const match = /\/Spells\/([^/]+)\//i.exec(tail);
    if (match && match[1]) return match[1].trim();
    if (/^Spell_/i.test(tail)) return tail.slice('Spell_'.length).trim();
    return tail;
}

function computeListenableIds({ slots = [], availableIncantations = [], aliasMap = {} } = {}) {
    const supportedSet = new Set(Array.isArray(availableIncantations) ? availableIncantations : []);
    const supportedLower = new Map();
    for (const sid of supportedSet) supportedLower.set(String(sid).toLowerCase(), String(sid));

    const result = [];
    const seen = new Set();

    const list = Array.isArray(slots) ? slots.slice(0, MAX_NATIVE_SLOTS) : [];
    for (const slot of list) {
        if (!slot || slot.learned === false) continue;
        const candidate = slot.speechId || (() => {
            const slug = extractSpellSlug(slot.spellId || slot.id);
            if (!slug) return null;
            const lower = slug.toLowerCase();
            if (supportedLower.has(lower)) return supportedLower.get(lower);
            for (const [k, v] of Object.entries(aliasMap || {})) {
                if (String(k).toLowerCase() === lower && supportedLower.has(String(v).toLowerCase())) {
                    return supportedLower.get(String(v).toLowerCase());
                }
            }
            return null;
        })();

        if (!candidate || !supportedSet.has(candidate) || seen.has(candidate)) continue;
        seen.add(candidate);
        result.push(candidate);
    }

    return result;
}

function createVoiceClient(deps = {}) {
    const speech = deps.speech || null;
    const voice = deps.voice || null;
    const localPlayer = deps.localPlayer || null;
    const spellsApi = deps.spells || null;
    const events = deps.events || { emitServer() {} };
    const uiEmit = typeof deps.uiEmit === 'function' ? deps.uiEmit : () => {};
    const logger = deps.logger || { info() {}, warn() {}, debug() {} };
    const nowFn = typeof deps.now === 'function' ? deps.now : () => Date.now();

    let cfg = { ...DEFAULT_CLIENT_CONFIG };
    let slots = [];
    let slotSource = 'unavailable';
    let pendingRefundCredit = 0;
    let pttHeld = false;
    let pttOpenedAt = 0;
    let practiceActive = false;
    let practiceOpenedAt = 0;
    let practiceTargetSpeechId = null;
    let panelOpen = false;
    let activeListenIds = [];
    let isListening = false;
    let lastEventAt = 0;
    let lastHeard = null;
    let lastEmitAtByReq = new Map();
    let stopped = false;

    function readSupportedIncantations() {
        if (!speech || typeof speech.incantations !== 'function') {
            return [];
        }
        try {
            const list = speech.incantations();
            return Array.isArray(list) ? list.filter((x) => typeof x === 'string' && x.length > 0) : [];
        } catch (_) {
            return [];
        }
    }

    function isSpeechAvailable() {
        if (!speech || typeof speech.isAvailable !== 'function') return false;
        try { return Boolean(speech.isAvailable()); } catch (_) { return false; }
    }

    function isWandEquipped() {
        if (!localPlayer?.wand || typeof localPlayer.wand.isEquipped !== 'function') return false;
        try {
            // ArcaneMP retorna boolean | null (null = sem pawn). Exigimos true estrito.
            return localPlayer.wand.isEquipped() === true;
        } catch (_) {
            return false;
        }
    }

    function readVoiceTelemetry() {
        let device = '';
        let devices = [];
        let transmitMode = 'unknown';
        let talking = false;
        let level = 0;
        let pttKey = String(cfg.pttKey || 'v');

        if (voice) {
            try { if (typeof voice.getInputDevice === 'function') device = String(voice.getInputDevice() || ''); } catch (_) {}
            try { if (typeof voice.getInputDevices === 'function') devices = voice.getInputDevices() || []; } catch (_) {}
            try { if (typeof voice.getTransmitMode === 'function') transmitMode = String(voice.getTransmitMode() || 'unknown'); } catch (_) {}
            try { if (typeof voice.isTalking === 'function') talking = Boolean(voice.isTalking()); } catch (_) {}
            try { if (typeof voice.getInputLevel === 'function') level = Math.max(0, Math.min(1, Number(voice.getInputLevel()) || 0)); } catch (_) {}
            try { if (typeof voice.getPushToTalkKey === 'function') pttKey = String(voice.getPushToTalkKey() || pttKey); } catch (_) {}
        }

        return { device: device || 'Padrão do sistema', devices, transmitMode, talking, level, pttKey };
    }

    function readFallbackNativeSlots() {
        if (!spellsApi || typeof spellsApi.loadout !== 'function') return [];
        try {
            const idx = typeof spellsApi.currentLoadout === 'function' ? Number(spellsApi.currentLoadout()) : 0;
            const state = spellsApi.loadout(Number.isInteger(idx) ? idx : 0);
            const rawSlots = Array.isArray(state?.slots) ? state.slots : [];
            return rawSlots.slice(0, MAX_NATIVE_SLOTS).map((raw, i) => {
                const slug = extractSpellSlug(raw);
                return { slotIndex: i, spellId: slug || null, name: slug || null, learned: Boolean(slug), speechId: null, nativeCastable: true };
            });
        } catch (_) {
            return [];
        }
    }

    function stopSpeechListening() {
        if (!isListening && activeListenIds.length === 0) return;
        isListening = false;
        activeListenIds = [];
        if (!speech) return;
        try {
            if (typeof speech.stop === 'function') speech.stop();
            else if (typeof speech.listen === 'function') speech.listen([]);
        } catch (error) {
            logger.warn?.(`[viccs-voice] Falha ao parar Speech: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    function applySpeechListen(targetIds) {
        if (!speech || typeof speech.listen !== 'function') {
            stopSpeechListening();
            return false;
        }
        const same = isListening
            && targetIds.length === activeListenIds.length
            && targetIds.every((id, i) => id === activeListenIds[i]);
        if (same) return true;

        try {
            speech.listen(targetIds);
            activeListenIds = [...targetIds];
            isListening = targetIds.length > 0;
            return true;
        } catch (error) {
            logger.warn?.(`[viccs-voice] Speech.listen recusado: ${error instanceof Error ? error.message : String(error)}`);
            stopSpeechListening();
            return false;
        }
    }

    function buildDiagnosticSnapshot() {
        const available = isSpeechAvailable();
        const wandEquipped = isWandEquipped();
        const telemetry = readVoiceTelemetry();
        const supported = readSupportedIncantations();
        const effectiveSlots = slots.length ? slots : readFallbackNativeSlots();
        const listenableFromSlots = computeListenableIds({
            slots: effectiveSlots,
            availableIncantations: supported,
            aliasMap: cfg.spellIdToSpeechId,
        });

        let unavailableReason = null;
        if (!speech) unavailableReason = 'API nativa Speech indisponível neste ambiente.';
        else if (!available) unavailableReason = 'Speech.isAvailable() = false (fora de sessão, voz desligada, sem microfone ou modelo ausente).';
        else if (!supported.length) unavailableReason = 'Speech.incantations() retornou vazio.';

        return {
            open: panelOpen,
            mode: (cfg.speechCastEnabled || cfg.cast) ? 'cast' : 'shadow',
            speechCastEnabled: Boolean(cfg.speechCastEnabled || cfg.cast),
            speechAvailable: available,
            unavailableReason,
            supportedCount: supported.length,
            supportedIncantations: supported,
            mic: telemetry,
            pttHeld,
            wandEquipped,
            practiceActive,
            practiceTargetSpeechId,
            isListening,
            activeListenIds: [...activeListenIds],
            listenableFromSlots,
            slotSource,
            slots: effectiveSlots,
            pendingRefundCredit,
            minConfidence: null,
            lastHeard,
        };
    }

    function pushSnapshot() {
        if (stopped) return;
        uiEmit(buildDiagnosticSnapshot());
    }

    function reconcileListening() {
        if (stopped) {
            stopSpeechListening();
            return;
        }
        const available = isSpeechAvailable();
        if (!available) {
            stopSpeechListening();
            pushSnapshot();
            return;
        }

        const supported = readSupportedIncantations();
        if (!supported.length) {
            stopSpeechListening();
            pushSnapshot();
            return;
        }

        if (practiceActive) {
            const target = practiceTargetSpeechId && supported.includes(practiceTargetSpeechId)
                ? [practiceTargetSpeechId]
                : supported;
            applySpeechListen(target);
            pushSnapshot();
            return;
        }

        const wandOk = cfg.requireWandEquipped === false || isWandEquipped();
        const pttOk = cfg.requirePtt === false || pttHeld;
        if (!wandOk || !pttOk) {
            stopSpeechListening();
            pushSnapshot();
            return;
        }

        const effectiveSlots = slots.length ? slots : readFallbackNativeSlots();
        const listenIds = computeListenableIds({
            slots: effectiveSlots,
            availableIncantations: supported,
            aliasMap: cfg.spellIdToSpeechId,
        });
        if (!listenIds.length) {
            stopSpeechListening();
        } else {
            applySpeechListen(listenIds);
        }
        pushSnapshot();
    }

    function setPttState(held) {
        if (stopped) return;
        const next = Boolean(held);
        if (next === pttHeld) return;
        pttHeld = next;
        if (pttHeld) pttOpenedAt = nowFn();
        reconcileListening();
    }

    function setPracticeMode(active, targetSpeechId = null) {
        if (stopped) return;
        practiceActive = Boolean(active);
        practiceTargetSpeechId = practiceActive && targetSpeechId ? String(targetSpeechId) : null;
        if (practiceActive) practiceOpenedAt = nowFn();
        reconcileListening();
    }

    function setPanelOpen(open) {
        panelOpen = Boolean(open);
        if (!panelOpen && practiceActive) {
            practiceActive = false;
            practiceTargetSpeechId = null;
            reconcileListening();
            return;
        }
        pushSnapshot();
    }

    function applyServerState(raw) {
        const payload = parseJsonSafe(raw, {});
        if (payload.config && typeof payload.config === 'object') {
            cfg = { ...cfg, ...payload.config };
        }
        if (Array.isArray(payload.slots)) {
            slots = payload.slots.slice(0, MAX_NATIVE_SLOTS);
            slotSource = String(payload.source || 'viccs-spells');
        }
        if (Number.isFinite(Number(payload.pendingRefundCredit))) {
            pendingRefundCredit = Number(payload.pendingRefundCredit);
        }
        reconcileListening();
    }

    function handleNativeIncantation(rawEvent) {
        if (stopped) return { forwarded: false, reason: 'stopped' };
        const event = parseJsonSafe(rawEvent, {});
        const id = String(event.id || '').trim();
        const now = nowFn();
        if (!id) return { forwarded: false, reason: 'empty_id' };

        const debounceMs = Math.max(150, Number(cfg.clientDebounceMs) || 650);
        if (lastEventAt > 0 && (now - lastEventAt) < debounceMs) {
            return { forwarded: false, reason: 'debounced' };
        }

        const wandEquipped = isWandEquipped();
        if (!practiceActive) {
            if (cfg.requirePtt !== false && !pttHeld) {
                return { forwarded: false, reason: 'ptt_not_held' };
            }
            if (cfg.requireWandEquipped !== false && !wandEquipped) {
                return { forwarded: false, reason: 'wand_not_equipped' };
            }
            if (!isListening || !activeListenIds.includes(id)) {
                return { forwarded: false, reason: 'not_in_listen_list' };
            }
        }

        lastEventAt = now;
        const originAt = practiceActive ? practiceOpenedAt : pttOpenedAt;
        const clientLatencyMs = originAt > 0 ? Math.max(0, now - originAt) : null;

        lastHeard = {
            id,
            at: now,
            practice: practiceActive,
            recognized: true,
            status: practiceActive ? 'practice_pending' : 'awaiting_server',
            clientLatencyMs,
            serverRttMs: null,
        };
        lastEmitAtByReq.set(id, now);
        pushSnapshot();

        events.emitServer('viccs:voice:incantation', JSON.stringify({
            id,
            practice: practiceActive,
            pttHeld,
            wandEquipped,
            clientLatencyMs,
        }));
        return { forwarded: true, id, practice: practiceActive, clientLatencyMs };
    }

    function handleServerAck(raw) {
        const data = parseJsonSafe(raw, {});
        const now = nowFn();
        const key = String(data.speechId || data.id || '');
        const sentAt = lastEmitAtByReq.get(key) || 0;
        const serverRttMs = sentAt > 0 ? Math.max(0, now - sentAt) : null;
        lastHeard = {
            id: key || lastHeard?.id || null,
            spellId: data.spellId || null,
            slotIndex: Number.isInteger(Number(data.slotIndex)) ? Number(data.slotIndex) : null,
            at: now,
            mode: data.mode || null,
            cast: data.cast === true,
            practice: data.practice === true,
            recognized: data.recognized !== undefined ? Boolean(data.recognized) : Boolean(data.ok),
            accepted: Boolean(data.accepted),
            reason: data.reason || null,
            clientLatencyMs: data.clientLatencyMs ?? lastHeard?.clientLatencyMs ?? null,
            serverRttMs,
        };
        pushSnapshot();
    }

    function handleCastExecute(raw) {
        if (stopped) return;
        const data = parseJsonSafe(raw, {});
        const requestId = String(data.requestId || '');
        const slotIndex = Number(data.slotIndex);
        if (!requestId) return;

        if (cfg.requireWandEquipped !== false && !isWandEquipped()) {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: 'wand_stowed_before_cast',
            }));
            return;
        }

        if (!spellsApi || typeof spellsApi.cast !== 'function') {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: 'spells_api_unavailable',
            }));
            return;
        }

        try {
            const res = spellsApi.cast(slotIndex);
            const accepted = res === true || res?.accepted === true;
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: accepted,
                reason: accepted ? null : String(res?.reason || 'native_cast_refused'),
            }));
        } catch (error) {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: error instanceof Error ? error.message : 'native_cast_exception',
            }));
        }
    }

    function handleFizzle(raw) {
        const data = parseJsonSafe(raw, {});
        try {
            if (spellsApi && typeof spellsApi.fizzle === 'function') {
                spellsApi.fizzle();
            }
        } catch (_) {}
        if (data.refund && Number.isFinite(Number(data.refund.creditBalance))) {
            pendingRefundCredit = Number(data.refund.creditBalance);
        }
        lastHeard = {
            ...(lastHeard || {}),
            id: data.speechId || lastHeard?.id || null,
            spellId: data.spellId || lastHeard?.spellId || null,
            fizzled: true,
            reason: data.reason || 'fizzle',
            refund: data.refund || null,
        };
        pushSnapshot();
    }

    function stop() {
        if (stopped) return;
        stopped = true;
        pttHeld = false;
        practiceActive = false;
        practiceTargetSpeechId = null;
        stopSpeechListening();
        lastEmitAtByReq.clear();
    }

    return Object.freeze({
        reconcileListening,
        setPttState,
        setPracticeMode,
        setPanelOpen,
        applyServerState,
        handleNativeIncantation,
        handleServerAck,
        handleCastExecute,
        handleFizzle,
        buildDiagnosticSnapshot,
        stop,
        status: () => ({
            stopped,
            isListening,
            activeListenIds: [...activeListenIds],
            pttHeld,
            practiceActive,
            wandEquipped: isWandEquipped(),
            speechAvailable: isSpeechAvailable(),
        }),
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        RESOURCE_NAME,
        MAX_NATIVE_SLOTS,
        DEFAULT_CLIENT_CONFIG,
        extractSpellSlug,
        computeListenableIds,
        createVoiceClient,
    };
}

// ── Runtime ArcaneMP (executado apenas no cliente do jogo) ─────────────
if (typeof Events !== 'undefined' && typeof Web !== 'undefined') {
    const safeImport = (name) => {
        try { return typeof Imports !== 'undefined' ? Imports.get(name) : null; } catch (_) { return null; }
    };

    const Hmp = safeImport('hmp-lib');
    const logger = Hmp?.logger?.create ? Hmp.logger.create(RESOURCE_NAME) : console;
    const nativeSpeech = typeof Speech !== 'undefined' ? Speech : null;
    const nativeVoice = typeof Voice !== 'undefined' ? Voice : null;
    const nativeLocalPlayer = typeof LocalPlayer !== 'undefined' ? LocalPlayer : null;
    const nativeSpells = typeof Spells !== 'undefined' ? Spells : null;

    let panelView = -1;
    let panelReady = false;
    let panelOpen = false;
    let keyLease = null;
    let pollTimer = null;
    const shortcutDisposers = [];

    const client = createVoiceClient({
        speech: nativeSpeech,
        voice: nativeVoice,
        localPlayer: nativeLocalPlayer,
        spells: nativeSpells,
        events: Events,
        logger,
        uiEmit: (snapshot) => {
            if (panelView >= 0 && panelReady) {
                try { Web.emit(panelView, 'viccs:voice:ui:state', snapshot); } catch (_) {}
            }
        },
    });

    function ensureWebView() {
        if (panelView >= 0) return true;
        panelView = Web.createView('fw://resources/viccs-voice/ui/index.html', {
            visible: false,
            focus: false,
            zIndex: 230,
        });
        if (panelView < 0) return false;

        Web.on(panelView, 'viccs:voice:ui:ready', () => {
            panelReady = true;
            client.setPanelOpen(panelOpen);
            Events.emitServer('viccs:voice:refresh');
        });
        Web.on(panelView, 'viccs:voice:ui:close', () => closePanel());
        Web.on(panelView, 'viccs:voice:ui:practice', (raw) => {
            const payload = parseJsonSafe(raw, {});
            client.setPracticeMode(Boolean(payload.active), payload.targetSpeechId || null);
        });
        Web.on(panelView, 'viccs:voice:ui:refresh', () => {
            Events.emitServer('viccs:voice:refresh');
            client.reconcileListening();
        });
        return true;
    }

    function openPanel() {
        if (panelOpen) return;
        if (!ensureWebView()) return;
        panelOpen = true;
        try {
            if (!keyLease && Hmp?.input?.controls?.acquire) {
                keyLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'voice-diagnostic' });
            }
            Web.showView(panelView);
            Web.focusView(panelView, true);
        } catch (error) {
            logger.warn?.(`[viccs-voice] Erro ao abrir painel: ${error instanceof Error ? error.message : String(error)}`);
        }
        client.setPanelOpen(true);
        Events.emitServer('viccs:voice:refresh');
    }

    function closePanel() {
        if (!panelOpen) return;
        panelOpen = false;
        try {
            if (panelView >= 0) {
                Web.focusView(panelView, false);
                Web.hideView(panelView);
            }
        } catch (_) {}
        if (keyLease) {
            try { keyLease.release(); } catch (_) {}
            keyLease = null;
        }
        client.setPanelOpen(false);
    }

    function togglePanel() {
        if (panelOpen) closePanel();
        else openPanel();
    }

    function registerShortcuts() {
        while (shortcutDisposers.length > 0) {
            const d = shortcutDisposers.pop();
            try { if (typeof d === 'function') d(); else d?.dispose?.(); } catch (_) {}
        }
        if (!Hmp?.input?.shortcuts?.register) return;

        let pttKey = DEFAULT_CLIENT_CONFIG.pttKey;
        try {
            if (nativeVoice?.getPushToTalkKey) {
                const live = String(nativeVoice.getPushToTalkKey() || '').trim().toLowerCase();
                if (live) pttKey = live;
            }
        } catch (_) {}

        try {
            const toggleHandle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'toggle-voice-diagnostic',
                key: DEFAULT_CLIENT_CONFIG.diagnosticShortcutKey,
                state: 'down',
                priority: 34,
                when: () => !Hmp.input?.controls?.held?.() || panelOpen,
                handler: () => togglePanel(),
            });
            if (toggleHandle) shortcutDisposers.push(toggleHandle);

            const pttDown = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'voice-ptt-down',
                key: pttKey,
                state: 'down',
                priority: 30,
                when: () => !Hmp.input?.controls?.held?.(),
                handler: () => client.setPttState(true),
            });
            if (pttDown) shortcutDisposers.push(pttDown);

            const pttUp = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'voice-ptt-up',
                key: pttKey,
                state: 'up',
                priority: 30,
                handler: () => client.setPttState(false),
            });
            if (pttUp) shortcutDisposers.push(pttUp);
        } catch (error) {
            logger.warn?.(`[viccs-voice] Falha ao registrar atalhos: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    Events.on('incantation', (event) => client.handleNativeIncantation(event));
    Events.on('voiceStart', () => client.reconcileListening());
    Events.on('voiceStop', () => {
        client.setPttState(false);
        client.reconcileListening();
    });
    Events.on('spellLoadoutChanged', () => {
        Events.emitServer('viccs:voice:refresh');
        client.reconcileListening();
    });
    Events.on('viccs:voice:state', (raw) => client.applyServerState(raw));
    Events.on('viccs:voice:ack', (raw) => client.handleServerAck(raw));
    Events.on('viccs:voice:castExecute', (raw) => client.handleCastExecute(raw));
    Events.on('viccs:voice:fizzle', (raw) => client.handleFizzle(raw));
    Events.on('viccs:voice:toggle', () => togglePanel());
    Events.on('viccs:ui:nativeMenu:closeCustom', () => closePanel());

    Events.on('resourceStop', (name) => {
        if (name && name !== RESOURCE_NAME) return;
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
        closePanel();
        while (shortcutDisposers.length > 0) {
            const d = shortcutDisposers.pop();
            try { if (typeof d === 'function') d(); else d?.dispose?.(); } catch (_) {}
        }
        client.stop();
        if (panelView >= 0) {
            try { Web.destroyView(panelView); } catch (_) {}
            panelView = -1;
        }
        panelReady = false;
    });

    ensureWebView();
    registerShortcuts();
    pollTimer = setInterval(() => client.reconcileListening(), DEFAULT_CLIENT_CONFIG.diagnosticPollMs);
    Events.emitServer('viccs:voice:ready');
    logger.info?.(`[viccs-voice] cliente pronto (PTT=${DEFAULT_CLIENT_CONFIG.pttKey}, painel=${DEFAULT_CLIENT_CONFIG.diagnosticShortcutKey})`);
}
