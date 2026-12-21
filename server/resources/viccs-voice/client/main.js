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
const CALIBRATION_TARGET_HITS = 3;
const DEFAULT_OPEN_READY_TIMEOUT_MS = 3000;
const DEFAULT_PRACTICE_TIMEOUT_MS = 6000;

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
    practice: {
        enabled: true,
        allowWithoutWand: true,
        timeoutMs: DEFAULT_PRACTICE_TIMEOUT_MS,
    },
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

function calibrationLabelForHits(hits, target = CALIBRATION_TARGET_HITS) {
    const safeTarget = Math.max(1, Number(target) || CALIBRATION_TARGET_HITS);
    const n = Math.max(0, Math.min(safeTarget, Math.trunc(Number(hits) || 0)));
    if (n <= 0) return 'Não calibrado';
    if (n >= safeTarget) return 'Calibrado';
    return `${n}/${safeTarget}`;
}

function createCalibrationTracker(targetHits = CALIBRATION_TARGET_HITS) {
    const target = Math.max(1, Math.trunc(Number(targetHits) || CALIBRATION_TARGET_HITS));
    const hitsBySpeechId = new Map();
    let lastVerdict = null;

    function normalizeKey(speechId) {
        return String(speechId || '').trim();
    }

    function getStatus(speechId) {
        const key = normalizeKey(speechId);
        const hits = key ? (hitsBySpeechId.get(key) || 0) : 0;
        const clamped = Math.max(0, Math.min(target, hits));
        return {
            speechId: key || null,
            hits: clamped,
            target,
            calibrated: clamped >= target,
            label: calibrationLabelForHits(clamped, target),
        };
    }

    function recordResult(speechId, recognized, at = Date.now()) {
        const key = normalizeKey(speechId);
        const ok = Boolean(recognized);
        let hits = key ? (hitsBySpeechId.get(key) || 0) : 0;
        if (key && ok && hits < target) {
            hits += 1;
            hitsBySpeechId.set(key, hits);
        }
        const status = getStatus(key);
        lastVerdict = {
            speechId: key || null,
            recognized: ok,
            verdict: ok ? 'Reconhecido' : 'Não reconhecido',
            hits: status.hits,
            target,
            label: status.label,
            calibrated: status.calibrated,
            at,
        };
        return { ...lastVerdict };
    }

    function reset(speechId = null) {
        if (speechId) {
            const key = normalizeKey(speechId);
            hitsBySpeechId.delete(key);
            if (lastVerdict && lastVerdict.speechId === key) lastVerdict = null;
            return;
        }
        hitsBySpeechId.clear();
        lastVerdict = null;
    }

    function snapshot() {
        const bySpeechId = {};
        for (const [key, value] of hitsBySpeechId.entries()) {
            const clamped = Math.max(0, Math.min(target, value));
            bySpeechId[key] = {
                hits: clamped,
                target,
                calibrated: clamped >= target,
                label: calibrationLabelForHits(clamped, target),
            };
        }
        return {
            target,
            bySpeechId,
            lastVerdict: lastVerdict ? { ...lastVerdict } : null,
        };
    }

    return Object.freeze({
        target,
        getStatus,
        recordResult,
        reset,
        snapshot,
    });
}

function createVoicePanelController(deps = {}) {
    const resourceName = String(deps.resourceName || RESOURCE_NAME);
    const web = deps.web || null;
    const controls = deps.controls || null;
    const logger = deps.logger || { info() {}, warn() {}, debug() {} };
    const setTimer = typeof deps.setTimeout === 'function' ? deps.setTimeout : setTimeout;
    const clearTimer = typeof deps.clearTimeout === 'function' ? deps.clearTimeout : clearTimeout;
    const readyTimeoutMs = Math.max(250, Number(deps.readyTimeoutMs) || DEFAULT_OPEN_READY_TIMEOUT_MS);
    const onVisibilityChange = typeof deps.onVisibilityChange === 'function' ? deps.onVisibilityChange : () => {};
    const onReadyOpen = typeof deps.onReadyOpen === 'function' ? deps.onReadyOpen : () => {};

    let viewId = -1;
    let ready = false;
    let open = false;
    let pendingOpen = false;
    let readyTimer = null;
    let keyLease = null;

    function clearPendingTimer() {
        if (readyTimer !== null) {
            try { clearTimer(readyTimer); } catch (_) {}
            readyTimer = null;
        }
    }

    function releaseLeaseSafe() {
        const lease = keyLease;
        keyLease = null;
        if (lease && typeof lease.release === 'function') {
            try { lease.release(); } catch (error) {
                logger.warn?.(`[viccs-voice] Falha ao liberar control lease: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        if (controls && typeof controls.release === 'function') {
            try { controls.release({ resource: resourceName, id: 'voice-diagnostic' }); } catch (_) {}
        }
    }

    function releaseViewSafe() {
        if (viewId < 0 || !web) return;
        try { web.focusView?.(viewId, false); } catch (_) {}
        try { web.hideView?.(viewId); } catch (_) {}
    }

    function setViewId(id) {
        viewId = Number.isInteger(Number(id)) ? Number(id) : -1;
        if (viewId < 0) {
            ready = false;
            close({ force: true, reason: 'invalid_view' });
        }
    }

    function close(options = {}) {
        const force = Boolean(options?.force);
        const reason = String(options?.reason || 'close');
        clearPendingTimer();
        pendingOpen = false;

        if (!open && !force && !keyLease) return false;
        const wasOpen = open;
        open = false;

        try {
            releaseViewSafe();
        } finally {
            releaseLeaseSafe();
            try { onVisibilityChange(false, reason); } catch (_) {}
        }
        return wasOpen || force;
    }

    function openPanel() {
        if (open) return { ok: true, state: 'already_open' };
        if (viewId < 0 || !web) {
            return { ok: false, state: 'no_view' };
        }
        if (!ready) {
            pendingOpen = true;
            clearPendingTimer();
            readyTimer = setTimer(() => {
                readyTimer = null;
                if (!ready && pendingOpen) {
                    pendingOpen = false;
                    releaseViewSafe();
                    releaseLeaseSafe();
                    logger.warn?.('[viccs-voice] Timeout aguardando UI ficar pronta; controles mantidos livres.');
                }
            }, readyTimeoutMs);
            return { ok: true, state: 'pending_ready' };
        }

        clearPendingTimer();
        pendingOpen = false;
        open = true;
        try {
            if (!keyLease && controls && typeof controls.acquire === 'function') {
                keyLease = controls.acquire({ resource: resourceName, id: 'voice-diagnostic' });
            }
            web.showView?.(viewId);
            web.focusView?.(viewId, true);
            onVisibilityChange(true, 'open');
            return { ok: true, state: 'open' };
        } catch (error) {
            logger.warn?.(`[viccs-voice] Erro ao abrir painel (rollback aplicado): ${error instanceof Error ? error.message : String(error)}`);
            close({ force: true, reason: 'open_error' });
            return { ok: false, state: 'rolled_back', error: error instanceof Error ? error.message : String(error) };
        }
    }

    function markReady() {
        ready = true;
        clearPendingTimer();
        if (pendingOpen) {
            pendingOpen = false;
            const res = openPanel();
            if (res.ok && res.state === 'open') {
                try { onReadyOpen(); } catch (_) {}
            }
            return res;
        }
        return { ok: true, state: 'ready' };
    }

    function toggle() {
        if (open || pendingOpen) {
            close({ force: true, reason: 'toggle' });
            return { ok: true, state: 'closed' };
        }
        return openPanel();
    }

    function resetOnBoot() {
        ready = false;
        open = false;
        pendingOpen = false;
        clearPendingTimer();
        releaseViewSafe();
        releaseLeaseSafe();
    }

    function stop() {
        close({ force: true, reason: 'resourceStop' });
        ready = false;
        viewId = -1;
    }

    return Object.freeze({
        setViewId,
        markReady,
        open: openPanel,
        close,
        toggle,
        resetOnBoot,
        stop,
        isOpen: () => open,
        isReady: () => ready,
        isPendingOpen: () => pendingOpen,
        hasLease: () => Boolean(keyLease),
    });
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
    const setTimer = typeof deps.setTimeout === 'function' ? deps.setTimeout : setTimeout;
    const clearTimer = typeof deps.clearTimeout === 'function' ? deps.clearTimeout : clearTimeout;

    const calibration = createCalibrationTracker(CALIBRATION_TARGET_HITS);

    let cfg = { ...DEFAULT_CLIENT_CONFIG };
    let slots = [];
    let slotSource = 'unavailable';
    let pendingRefundCredit = 0;
    let pttHeld = false;
    let pttOpenedAt = 0;
    let practiceActive = false;
    let practiceOpenedAt = 0;
    let practiceTargetSpeechId = null;
    let practiceTargetSpellId = null;
    let practiceTimer = null;
    let micTestActive = false;
    let lastMicError = null;
    let panelOpen = false;
    let activeListenIds = [];
    let isListening = false;
    let lastEventAt = 0;
    let lastHeard = null;
    let lastEmitAtByReq = new Map();
    let stopped = false;

    function clearPracticeTimer() {
        if (practiceTimer !== null) {
            try { clearTimer(practiceTimer); } catch (_) {}
            practiceTimer = null;
        }
    }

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
        if (!localPlayer?.wand) return false;
        try {
            if (typeof localPlayer.wand.isEquipped === 'function') {
                // ArcaneMP retorna boolean | null (null = sem pawn). Exigimos true estrito.
                return localPlayer.wand.isEquipped() === true;
            }
            if (typeof localPlayer.wand.equipped === 'function') {
                return localPlayer.wand.equipped() === true;
            }
            return localPlayer.wand.equipped === true;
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
            try {
                if (typeof voice.getInputDevices === 'function') {
                    const rawList = voice.getInputDevices();
                    devices = Array.isArray(rawList) ? rawList.map((d) => String(d || '')).filter(Boolean) : [];
                }
            } catch (_) {}
            try { if (typeof voice.getTransmitMode === 'function') transmitMode = String(voice.getTransmitMode() || 'unknown'); } catch (_) {}
            try { if (typeof voice.isTalking === 'function') talking = Boolean(voice.isTalking()); } catch (_) {}
            try {
                if (typeof voice.getInputLevel === 'function') {
                    const rawLevel = Number(voice.getInputLevel()) || 0;
                    level = talking ? Math.max(0, Math.min(1, rawLevel)) : 0;
                }
            } catch (_) {}
            try { if (typeof voice.getPushToTalkKey === 'function') pttKey = String(voice.getPushToTalkKey() || pttKey); } catch (_) {}
        }

        return {
            device: device || '',
            deviceLabel: device || 'Padrão do sistema',
            devices,
            transmitMode,
            talking,
            level,
            pttKey,
            testActive: micTestActive,
            levelNote: talking
                ? 'Transmitindo — nível ao vivo.'
                : 'Em silêncio — o ArcaneMP só reporta nível durante transmissão ativa.',
            lastError: lastMicError,
            canSelectDevice: Boolean(voice && typeof voice.setInputDevice === 'function'),
        };
    }

    function readFallbackNativeSlots() {
        if (!spellsApi || typeof spellsApi.loadout !== 'function') return [];
        try {
            const idx = typeof spellsApi.currentLoadout === 'function' ? Number(spellsApi.currentLoadout()) : 0;
            const state = spellsApi.loadout(Number.isInteger(idx) ? idx : 0);
            const rawSlots = Array.isArray(state?.slots) ? state.slots : [];
            return rawSlots.slice(0, MAX_NATIVE_SLOTS).map((raw, i) => {
                const slug = extractSpellSlug(raw);
                const speechId = slug ? computeListenableIds({
                    slots: [{ slotIndex: i, spellId: slug, learned: true }],
                    availableIncantations: readSupportedIncantations(),
                    aliasMap: cfg.spellIdToSpeechId,
                })[0] || null : null;
                return {
                    slotIndex: i,
                    spellId: slug || null,
                    name: slug || null,
                    learned: Boolean(slug),
                    speechId,
                    spokenPhrases: speechId ? [...(cfg.spokenPhrases?.[speechId] || [speechId.toLowerCase()])] : [],
                    nativeCastable: true,
                };
            });
        } catch (_) {
            return [];
        }
    }

    function enrichSlotsWithCalibration(rawSlots) {
        const list = Array.isArray(rawSlots) ? rawSlots.slice(0, MAX_NATIVE_SLOTS) : [];
        return list.map((slot, i) => {
            const safeSlot = slot && typeof slot === 'object' ? slot : { slotIndex: i, spellId: null };
            const speechId = safeSlot.speechId || null;
            const cal = speechId ? calibration.getStatus(speechId) : {
                speechId: null,
                hits: 0,
                target: CALIBRATION_TARGET_HITS,
                calibrated: false,
                label: 'Não calibrado',
            };
            return {
                ...safeSlot,
                slotIndex: Number.isInteger(Number(safeSlot.slotIndex)) ? Number(safeSlot.slotIndex) : i,
                calibrationHits: cal.hits,
                calibrationTarget: cal.target,
                calibrationLabel: cal.label,
                calibrated: cal.calibrated,
            };
        });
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
        const effectiveSlots = enrichSlotsWithCalibration(slots.length ? slots : readFallbackNativeSlots());
        const listenableFromSlots = computeListenableIds({
            slots: effectiveSlots,
            availableIncantations: supported,
            aliasMap: cfg.spellIdToSpeechId,
        });

        let unavailableReason = null;
        if (!speech) unavailableReason = 'API nativa Speech indisponível neste ambiente.';
        else if (!available) unavailableReason = 'Speech.isAvailable() = false (fora de sessão, voz desligada, sem microfone ou modelo ausente).';
        else if (!supported.length) unavailableReason = 'Speech.incantations() retornou vazio.';

        const calSnap = calibration.snapshot();

        return {
            open: panelOpen,
            mode: (cfg.speechCastEnabled || cfg.cast) ? 'cast' : 'shadow',
            speechCastEnabled: Boolean(cfg.speechCastEnabled || cfg.cast),
            cast: Boolean(cfg.speechCastEnabled || cfg.cast),
            speechAvailable: available,
            unavailableReason,
            supportedCount: supported.length,
            supportedIncantations: supported,
            mic: telemetry,
            pttHeld,
            wandEquipped,
            practiceActive,
            practiceTargetSpeechId,
            practiceTargetSpellId,
            isListening,
            activeListenIds: [...activeListenIds],
            listenableFromSlots,
            slotSource,
            slots: effectiveSlots,
            calibration: {
                target: calSnap.target,
                bySpeechId: calSnap.bySpeechId,
                lastVerdict: calSnap.lastVerdict,
                activeTarget: practiceActive ? practiceTargetSpeechId : null,
                activeSpellId: practiceActive ? practiceTargetSpellId : null,
                attemptActive: Boolean(practiceActive && practiceTargetSpeechId),
            },
            pendingRefundCredit,
            minConfidence: null,
            lastHeard,
            privacy: 'Reconhecimento local no seu computador. Nada é gravado. Quem está perto ouve pelo proximity.',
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

    function setInputDevice(deviceName) {
        if (stopped) return { ok: false, error: 'stopped' };
        const clean = String(deviceName ?? '').trim();
        lastMicError = null;
        if (!voice || typeof voice.setInputDevice !== 'function') {
            lastMicError = 'Seleção de microfone indisponível nesta versão do cliente.';
            pushSnapshot();
            return { ok: false, error: lastMicError };
        }
        try {
            voice.setInputDevice(clean);
            pushSnapshot();
            return { ok: true, device: clean };
        } catch (error) {
            lastMicError = error instanceof Error ? error.message : String(error);
            pushSnapshot();
            return { ok: false, error: lastMicError };
        }
    }

    function setMicTest(active) {
        if (stopped) return;
        micTestActive = Boolean(active);
        pushSnapshot();
    }

    function stopCalibrationInternal(emitUpdate = true) {
        clearPracticeTimer();
        practiceActive = false;
        practiceTargetSpeechId = null;
        practiceTargetSpellId = null;
        if (emitUpdate) reconcileListening();
    }

    function markCalibrationMiss(explicitSpeechId = null) {
        if (stopped) return null;
        const target = String(explicitSpeechId || practiceTargetSpeechId || '').trim();
        clearPracticeTimer();
        const verdict = calibration.recordResult(target || null, false, nowFn());
        practiceActive = false;
        practiceTargetSpeechId = null;
        practiceTargetSpellId = null;
        lastHeard = {
            id: target || null,
            spellId: null,
            at: nowFn(),
            mode: 'shadow',
            cast: false,
            practice: true,
            recognized: false,
            accepted: false,
            reason: 'not_recognized',
            clientLatencyMs: null,
            serverRttMs: null,
        };
        reconcileListening();
        return verdict;
    }

    function schedulePracticeTimeout(speechId) {
        clearPracticeTimer();
        const timeoutMs = Math.max(1500, Number(cfg.practice?.timeoutMs) || DEFAULT_PRACTICE_TIMEOUT_MS);
        practiceTimer = setTimer(() => {
            practiceTimer = null;
            if (!stopped && practiceActive && practiceTargetSpeechId === speechId) {
                markCalibrationMiss(speechId);
            }
        }, timeoutMs);
    }

    function setPracticeMode(active, targetSpeechId = null, targetSpellId = null) {
        if (stopped) return;
        const next = Boolean(active);
        if (!next) {
            stopCalibrationInternal(true);
            return;
        }
        const cleanSpeechId = targetSpeechId ? String(targetSpeechId).trim() : null;
        practiceActive = true;
        practiceTargetSpeechId = cleanSpeechId || null;
        practiceTargetSpellId = targetSpellId ? String(targetSpellId).trim() : null;
        practiceOpenedAt = nowFn();
        if (practiceTargetSpeechId) {
            schedulePracticeTimeout(practiceTargetSpeechId);
        } else {
            clearPracticeTimer();
        }
        reconcileListening();
    }

    function startCalibration(targetSpeechId, targetSpellId = null) {
        const cleanSpeechId = String(targetSpeechId || '').trim();
        if (!cleanSpeechId) return { ok: false, reason: 'missing_speech_id' };
        setPracticeMode(true, cleanSpeechId, targetSpellId || cleanSpeechId);
        return { ok: true, speechId: cleanSpeechId, cast: false };
    }

    function resetCalibration(speechId = null) {
        if (stopped) return;
        calibration.reset(speechId ? String(speechId).trim() : null);
        if (!speechId || practiceTargetSpeechId === String(speechId).trim()) {
            stopCalibrationInternal(true);
            return;
        }
        pushSnapshot();
    }

    function setPanelOpen(open) {
        panelOpen = Boolean(open);
        if (!panelOpen && practiceActive) {
            stopCalibrationInternal(true);
            return;
        }
        if (!panelOpen && micTestActive) {
            micTestActive = false;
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

        let wasPractice = practiceActive;
        let practiceRecognized = true;
        if (wasPractice) {
            clearPracticeTimer();
            const expected = practiceTargetSpeechId;
            practiceRecognized = !expected || expected.toLowerCase() === id.toLowerCase();
            if (expected) {
                calibration.recordResult(expected, practiceRecognized, now);
                practiceActive = false;
                practiceTargetSpeechId = null;
                practiceTargetSpellId = null;
                stopSpeechListening();
            } else {
                calibration.recordResult(id, true, now);
            }
        }

        lastHeard = {
            id,
            at: now,
            practice: wasPractice,
            cast: false,
            recognized: wasPractice ? practiceRecognized : true,
            status: wasPractice
                ? (practiceRecognized ? 'recognized' : 'not_recognized')
                : 'awaiting_server',
            clientLatencyMs,
            serverRttMs: null,
        };
        lastEmitAtByReq.set(id, now);
        pushSnapshot();

        events.emitServer('viccs:voice:incantation', JSON.stringify({
            id,
            practice: wasPractice,
            pttHeld,
            wandEquipped,
            clientLatencyMs,
        }));
        return { forwarded: true, id, practice: wasPractice, recognized: wasPractice ? practiceRecognized : true, clientLatencyMs };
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
        clearPracticeTimer();
        pttHeld = false;
        practiceActive = false;
        practiceTargetSpeechId = null;
        practiceTargetSpellId = null;
        micTestActive = false;
        stopSpeechListening();
        lastEmitAtByReq.clear();
    }

    return Object.freeze({
        reconcileListening,
        setPttState,
        setInputDevice,
        setMicTest,
        setPracticeMode,
        startCalibration,
        stopCalibration: () => stopCalibrationInternal(true),
        resetCalibration,
        markCalibrationMiss,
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
            practiceTargetSpeechId,
            micTestActive,
            wandEquipped: isWandEquipped(),
            speechAvailable: isSpeechAvailable(),
            calibration: calibration.snapshot(),
        }),
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        RESOURCE_NAME,
        MAX_NATIVE_SLOTS,
        CALIBRATION_TARGET_HITS,
        DEFAULT_CLIENT_CONFIG,
        extractSpellSlug,
        computeListenableIds,
        calibrationLabelForHits,
        createCalibrationTracker,
        createVoicePanelController,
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
    let bookVoiceTabOpen = false;
    let pollTimer = null;
    const shortcutDisposers = [];

    const panel = createVoicePanelController({
        resourceName: RESOURCE_NAME,
        web: Web,
        controls: Hmp?.input?.controls || null,
        logger,
        readyTimeoutMs: DEFAULT_OPEN_READY_TIMEOUT_MS,
        onVisibilityChange: (open) => {
            client.setPanelOpen(open);
            if (open) {
                Events.emitServer('viccs:voice:refresh');
            }
        },
        onReadyOpen: () => {
            Events.emitServer('viccs:voice:refresh');
        },
    });

    const client = createVoiceClient({
        speech: nativeSpeech,
        voice: nativeVoice,
        localPlayer: nativeLocalPlayer,
        spells: nativeSpells,
        events: Events,
        logger,
        uiEmit: (snapshot) => {
            if (panelView >= 0 && panel.isReady() && panel.isOpen()) {
                try { Web.emit(panelView, 'viccs:voice:ui:state', snapshot); } catch (_) {}
            }
            if (bookVoiceTabOpen) {
                try { Events.emit('viccs:ui:book:voice:state', JSON.stringify(snapshot)); } catch (_) {}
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
        panel.setViewId(panelView);
        if (panelView < 0) return false;

        // Boot defensivo: view inicia escondida e sem foco.
        panel.resetOnBoot();

        Web.on(panelView, 'viccs:voice:ui:ready', () => {
            panel.markReady();
            Events.emitServer('viccs:voice:refresh');
            client.reconcileListening();
        });
        Web.on(panelView, 'viccs:voice:ui:close', () => closePanel('ui_close'));
        Web.on(panelView, 'viccs:voice:ui:practice', (raw) => {
            const payload = parseJsonSafe(raw, {});
            if (payload.miss === true) {
                client.markCalibrationMiss(payload.targetSpeechId || null);
                return;
            }
            client.setPracticeMode(Boolean(payload.active), payload.targetSpeechId || null, payload.targetSpellId || null);
        });
        Web.on(panelView, 'viccs:voice:ui:calibrateReset', (raw) => {
            const payload = parseJsonSafe(raw, {});
            client.resetCalibration(payload.speechId || null);
        });
        Web.on(panelView, 'viccs:voice:ui:setDevice', (raw) => {
            const payload = parseJsonSafe(raw, {});
            client.setInputDevice(payload.device ?? '');
        });
        Web.on(panelView, 'viccs:voice:ui:micTest', (raw) => {
            const payload = parseJsonSafe(raw, {});
            client.setMicTest(Boolean(payload.active));
        });
        Web.on(panelView, 'viccs:voice:ui:refresh', () => {
            Events.emitServer('viccs:voice:refresh');
            client.reconcileListening();
        });
        return true;
    }

    function openPanel() {
        if (!ensureWebView()) return;
        panel.open();
    }

    function closePanel(reason = 'close') {
        panel.close({ force: true, reason });
    }

    function togglePanel() {
        if (!ensureWebView()) return;
        panel.toggle();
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
                when: () => !Hmp.input?.controls?.held?.() || panel.isOpen() || panel.isPendingOpen(),
                handler: () => togglePanel(),
            });
            if (toggleHandle) shortcutDisposers.push(toggleHandle);

            const escCloseHandle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'voice-escape-close',
                key: 'escape',
                state: 'down',
                priority: 76,
                when: () => panel.isOpen() || panel.isPendingOpen(),
                handler: () => closePanel('escape_shortcut'),
            });
            if (escCloseHandle) shortcutDisposers.push(escCloseHandle);

            const pttDown = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'voice-ptt-down',
                key: pttKey,
                state: 'down',
                priority: 30,
                when: () => !Hmp.input?.controls?.held?.() || bookVoiceTabOpen || panel.isOpen(),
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
    Events.on('viccs:ui:nativeMenu:closeCustom', () => closePanel('native_menu'));

    // Bridge para a aba Voz dentro de Configurações (viccs-ui/ui/book)
    Events.on('viccs:voice:tab:visibility', (raw) => {
        const payload = parseJsonSafe(raw, {});
        bookVoiceTabOpen = Boolean(payload.open);
        if (!bookVoiceTabOpen) {
            client.stopCalibration();
            client.setMicTest(false);
            return;
        }
        Events.emitServer('viccs:voice:refresh');
        try { Events.emit('viccs:ui:book:voice:state', JSON.stringify(client.buildDiagnosticSnapshot())); } catch (_) {}
    });
    Events.on('viccs:voice:tab:request', () => {
        Events.emitServer('viccs:voice:refresh');
        client.reconcileListening();
        try { Events.emit('viccs:ui:book:voice:state', JSON.stringify(client.buildDiagnosticSnapshot())); } catch (_) {}
    });
    Events.on('viccs:voice:tab:setDevice', (raw) => {
        const payload = parseJsonSafe(raw, {});
        client.setInputDevice(payload.device ?? '');
    });
    Events.on('viccs:voice:tab:micTest', (raw) => {
        const payload = parseJsonSafe(raw, {});
        client.setMicTest(Boolean(payload.active));
    });
    Events.on('viccs:voice:tab:calibrateStart', (raw) => {
        const payload = parseJsonSafe(raw, {});
        client.startCalibration(payload.speechId, payload.spellId || null);
    });
    Events.on('viccs:voice:tab:calibrateStop', (raw) => {
        const payload = parseJsonSafe(raw, {});
        if (payload.miss === true) {
            client.markCalibrationMiss(payload.speechId || null);
            return;
        }
        client.stopCalibration();
    });
    Events.on('viccs:voice:tab:calibrateReset', (raw) => {
        const payload = parseJsonSafe(raw, {});
        client.resetCalibration(payload.speechId || null);
    });

    Events.on('resourceStop', (name) => {
        if (name && name !== RESOURCE_NAME) return;
        try {
            if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
            }
            bookVoiceTabOpen = false;
            panel.stop();
            while (shortcutDisposers.length > 0) {
                const d = shortcutDisposers.pop();
                try { if (typeof d === 'function') d(); else d?.dispose?.(); } catch (_) {}
            }
            try { Hmp?.input?.cleanup?.(RESOURCE_NAME); } catch (_) {}
            client.stop();
        } finally {
            if (panelView >= 0) {
                try { Web.focusView(panelView, false); } catch (_) {}
                try { Web.hideView(panelView); } catch (_) {}
                try { Web.destroyView(panelView); } catch (_) {}
                panelView = -1;
            }
        }
    });

    // Reset seguro no boot contra eventual lease órfão deste resource.
    try { Hmp?.input?.controls?.release?.({ resource: RESOURCE_NAME, id: 'voice-diagnostic' }); } catch (_) {}
    ensureWebView();
    registerShortcuts();
    pollTimer = setInterval(() => client.reconcileListening(), DEFAULT_CLIENT_CONFIG.diagnosticPollMs);
    Events.emitServer('viccs:voice:ready');
    logger.info?.(`[viccs-voice] cliente pronto (PTT=${DEFAULT_CLIENT_CONFIG.pttKey}, painel=${DEFAULT_CLIENT_CONFIG.diagnosticShortcutKey})`);
}
