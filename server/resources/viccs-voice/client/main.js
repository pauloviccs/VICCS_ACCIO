// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Voice Casting — Client
// Arquivo: client/main.js
//
// Usa SOMENTE as APIs nativas locais do ArcaneMP 1.20.0 (FW 46.0.0):
//   - Speech.isAvailable()
//   - Speech.incantations()
//   - Speech.listen(ids)
//   - Speech.stop() (com fallback para Speech.listen([]))
//   - Evento 'incantation' ({ id: string })
//   - Voice.isTalking(), Voice.getInputLevel(), Voice.getInputDevice(), Voice.getInputDevices(),
//     Voice.setInputDevice(), Voice.getTransmitMode(), Voice.getPushToTalkKey()
//   - LocalPlayer.wand.isEquipped()
//   - LocalPlayer.playClip(clip, { upperBody, blendIn, blendOut }) (opcional/seguro)
//   - Spells.cast(slotIndex) / Spells.fizzle()
// ZERO reconhecimento próprio, ZERO CEF Web Speech!
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-voice';
const DEFAULT_RUNTIME_VERSION = '1.20.3';
const MAX_NATIVE_SLOTS = 4;
const CALIBRATION_TARGET_HITS = 3;
const DEFAULT_OPEN_READY_TIMEOUT_MS = 3000;
const DEFAULT_PRACTICE_TIMEOUT_MS = 8000;

// IDs excluídos da calibração/equipagem (nativeCastable: false no catálogo do Accio).
const EXCLUDED_NON_EQUIPPABLE_SET = new Set(['expulso', 'protego', 'revelio', 'oppugno']);

// Transporte interno do binário ArcaneMP 1.20.0:
// Ao ouvir "bombarda", o keyword spotter emite `{ id: "Expulso" }`.
// Mantemos `Expulso` estritamente oculto na camada de transporte — `Bombarda` é o ID público.
const NATIVE_SPEECH_TRANSPORT_BY_SPELL = Object.freeze({
    Bombarda: 'Expulso',
});
const NATIVE_EVENT_TO_PUBLIC_SPELL = Object.freeze({
    expulso: 'Bombarda',
});

function toNativeTransportId(publicId) {
    const clean = String(publicId || '').trim();
    if (!clean) return '';
    return NATIVE_SPEECH_TRANSPORT_BY_SPELL[clean] || clean;
}

function fromNativeTransportId(nativeId, { allowBombarda = false } = {}) {
    const clean = String(nativeId || '').trim();
    if (!clean) return '';
    const lower = clean.toLowerCase();
    if (lower === 'expulso') {
        return allowBombarda ? 'Bombarda' : '';
    }
    if (EXCLUDED_NON_EQUIPPABLE_SET.has(lower)) return '';
    return clean;
}

const DEFAULT_CLIENT_CONFIG = Object.freeze({
    runtimeVersion: DEFAULT_RUNTIME_VERSION,
    speechCastEnabled: true,
    cast: true,
    pttKey: 'v',
    diagnosticShortcutKey: 'f11',
    globalCooldownMs: 1200,
    minPttHoldMs: 120,
    clientDebounceMs: 650,
    allowDuplicateWindowMs: 450,
    maxSlots: MAX_NATIVE_SLOTS,
    requirePtt: true,
    requireWandEquipped: true,
    diagnosticPollMs: 120,
    minConfidence: null,
    castAnimation: {
        clip: null,
        upperBody: true,
        blendIn: 0.12,
        blendOut: 0.18,
    },
    practice: {
        enabled: true,
        allowWithoutWand: true,
        timeoutMs: DEFAULT_PRACTICE_TIMEOUT_MS,
        targetHits: CALIBRATION_TARGET_HITS,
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

/**
 * Normaliza nomes dinâmicos de endpoints de microfone do Windows.
 * Ex.: "Microfone (3- Fifine Microphone)" -> "microfone (fifine microphone)"
 */
const DEFAULT_PTT_KEY = 'v';
const SPELL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/spells';
const SPELL_ICON_FILE_MAP = Object.freeze({
    arrestomomentum: 'arresto_momentum.png',
    expectopatronum: 'expectopatronum.png',
});

function resolveSpellIconUrl(spellId, speechId = null) {
    const raw = String(spellId || speechId || '').trim().toLowerCase();
    if (!raw) return null;
    if (SPELL_ICON_FILE_MAP[raw]) return `${SPELL_ICON_BASE}/${SPELL_ICON_FILE_MAP[raw]}`;
    const safe = raw.replace(/[^a-z0-9_]/g, '');
    return safe ? `${SPELL_ICON_BASE}/${safe}.png` : null;
}

const RESERVED_PTT_CONFLICTS = Object.freeze({
    f5: 'Empunhar / guardar a varinha',
    f8: 'Mutar / desmutar microfone',
    f9: 'Menu nativo do ArcaneMP',
    f11: 'Abrir / fechar o painel de Sintonia Vocal',
    escape: 'Fechar menus e painéis',
    esc: 'Fechar menus e painéis',
    f3: 'Alternar alcance de voz (Sussurro / Normal / Grito)',
    f4: 'Abrir painel administrativo',
    f10: 'Alternar menu nativo',
    k: 'Abrir Grimório de Feitiços',
    m: 'Abrir Atlas / Mapa',
    i: 'Abrir Inventário / Baú',
    alt: 'Olho Mágico',
    lalt: 'Olho Mágico',
    ralt: 'Olho Mágico',
    mouse1: 'Ataque básico / interação',
    mouse2: 'Mirar / foco',
    tab: 'Acesso rápido',
});

function normalizePttKey(raw) {
    const k = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
    if (!k) return '';
    if (k === 'esc') return 'escape';
    if (k === 'wheelup' || k === 'wheeldown' || k === 'f9') return '';
    if (k === 'equal') return 'equals';
    if (k === 'bracketleft') return 'leftbracket';
    if (k === 'bracketright') return 'rightbracket';
    if (k === 'grave') return 'backquote';
    if (k === 'mouseleft' || k === 'leftmousebutton') return 'mouse1';
    if (k === 'mouseright' || k === 'rightmousebutton') return 'mouse2';
    if (k === 'mousemiddle' || k === 'middlemousebutton') return 'mouse3';
    if (k === 'thumbmousebutton' || k === 'xbutton1' || k === 'mouseback') return 'mouse4';
    if (k === 'thumbmousebutton2' || k === 'xbutton2' || k === 'mouseforward') return 'mouse5';
    if (k === ' ') return 'space';
    if (/^[a-z0-9]$/.test(k)) return k;
    if (/^f([1-8]|1[0-1])$/.test(k)) return k;
    if (/^mouse[1-5]$/.test(k)) return k;
    if (/^(numpad|num)[0-9]$/.test(k)) return k;
    if (['capslock', 'space', 'tab', 'escape', 'enter', 'backspace', 'shift', 'lshift', 'rshift', 'ctrl', 'lctrl', 'rctrl', 'alt', 'lalt', 'ralt', 'insert', 'delete', 'home', 'end', 'pageup', 'pagedown', 'minus', 'equals', 'comma', 'period', 'slash', 'semicolon', 'quote', 'backslash', 'intlbackslash', 'leftbracket', 'rightbracket', 'backquote', 'numpadadd', 'numpadsubtract', 'numpadmultiply', 'numpaddivide', 'numpaddecimal', 'numpadenter'].includes(k)) {
        return k;
    }
    return '';
}

function formatPttLabel(raw) {
    const k = normalizePttKey(raw) || DEFAULT_PTT_KEY;
    if (k === 'mouse4') return 'Mouse 4';
    if (k === 'mouse5') return 'Mouse 5';
    if (k === 'mouse3') return 'Mouse 3';
    if (k === 'capslock') return 'Caps Lock';
    if (k === 'space') return 'Espaço';
    return k.toUpperCase();
}

function checkPttConflict(rawKey) {
    const key = normalizePttKey(rawKey);
    if (!key) {
        return { ok: false, key: '', conflict: null, error: 'Tecla ou botão de mouse inválido.' };
    }
    const reason = RESERVED_PTT_CONFLICTS[key] || null;
    if (reason) {
        return {
            ok: false,
            key,
            conflict: reason,
            error: `Conflito: ${formatPttLabel(key)} já está em uso para "${reason}". Escolha outra tecla ou botão.`,
        };
    }
    return { ok: true, key, conflict: null, error: null };
}

function normalizeDeviceKey(name) {
    return String(name || '')
        .trim()
        .replace(/\b\d+\s*-\s*/g, '')
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

function resolveClientRuntimeVersion(cfg = {}, explicit = null, serverVersion = null) {
    const fromExplicit = explicit !== null && explicit !== undefined ? String(explicit).trim() : '';
    if (fromExplicit) return fromExplicit;
    try {
        if (typeof Client !== 'undefined' && Client?.version) {
            const v = String(Client.version).trim();
            if (v) return v;
        }
    } catch (_) {}
    const fromServer = serverVersion !== null && serverVersion !== undefined ? String(serverVersion).trim() : '';
    if (fromServer) return fromServer;
    const fromCfg = cfg && cfg.runtimeVersion ? String(cfg.runtimeVersion).trim() : '';
    if (fromCfg) return fromCfg;
    return DEFAULT_RUNTIME_VERSION;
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

function computeListenableIds({ voiceSpells = null, slots = [], availableIncantations = [], aliasMap = {} } = {}) {
    const supportedSet = new Set(Array.isArray(availableIncantations) ? availableIncantations : []);
    const supportedLower = new Map();
    for (const sid of supportedSet) supportedLower.set(String(sid).toLowerCase(), String(sid));

    const result = [];
    const seen = new Set();

    const useVoiceList = Array.isArray(voiceSpells) && voiceSpells.length > 0;
    const list = useVoiceList
        ? voiceSpells
        : (Array.isArray(slots) ? slots.slice(0, MAX_NATIVE_SLOTS) : []);
    for (const slot of list) {
        if (!slot || slot.learned === false || slot.nativeCastable === false) continue;
        if (useVoiceList && slot.learned !== true) continue;
        const rawCandidate = slot.speechId || (() => {
            const slug = extractSpellSlug(slot.spellId || slot.id);
            if (!slug) return null;
            const lower = slug.toLowerCase();
            if (EXCLUDED_NON_EQUIPPABLE_SET.has(lower)) return null;
            if (lower === 'bombarda') return 'Bombarda';
            if (supportedLower.has(lower)) return supportedLower.get(lower);
            for (const [k, v] of Object.entries(aliasMap || {})) {
                const targetLower = String(v).toLowerCase();
                if (EXCLUDED_NON_EQUIPPABLE_SET.has(targetLower)) continue;
                if (String(k).toLowerCase() === lower && supportedLower.has(targetLower)) {
                    return supportedLower.get(targetLower);
                }
            }
            return null;
        })();

        if (!rawCandidate || EXCLUDED_NON_EQUIPPABLE_SET.has(String(rawCandidate).toLowerCase())) continue;
        const nativeCandidate = toNativeTransportId(rawCandidate);
        const usable = supportedSet.has(rawCandidate) || supportedSet.has(nativeCandidate);
        if (!usable || seen.has(rawCandidate)) continue;
        seen.add(rawCandidate);
        result.push(rawCandidate);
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
    let state = 'idle'; // 'idle' | 'listening' | 'recognized' | 'not_heard' | 'error'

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

    function setState(nextState) {
        const valid = new Set(['idle', 'listening', 'recognized', 'not_heard', 'error']);
        state = valid.has(nextState) ? nextState : 'idle';
        return state;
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
        state = ok ? 'recognized' : 'not_heard';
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

    function hydrate(rawCalibration) {
        if (!rawCalibration || typeof rawCalibration !== 'object') return false;
        const bySpeechId = rawCalibration.bySpeechId;
        if (!bySpeechId || typeof bySpeechId !== 'object') return false;
        hitsBySpeechId.clear();
        for (const [k, entry] of Object.entries(bySpeechId)) {
            const key = normalizeKey(k);
            if (!key || !entry || typeof entry !== 'object') continue;
            const hits = Math.max(0, Math.min(target, Math.trunc(Number(entry.hits) || 0)));
            if (hits > 0) hitsBySpeechId.set(key, hits);
        }
        return true;
    }

    function reset(speechId = null) {
        if (speechId) {
            const key = normalizeKey(speechId);
            hitsBySpeechId.delete(key);
            if (lastVerdict && lastVerdict.speechId === key) lastVerdict = null;
            state = 'idle';
            return;
        }
        hitsBySpeechId.clear();
        lastVerdict = null;
        state = 'idle';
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
            state,
            bySpeechId,
            lastVerdict: lastVerdict ? { ...lastVerdict } : null,
        };
    }

    return Object.freeze({
        target,
        getStatus,
        getState: () => state,
        setState,
        recordResult,
        hydrate,
        reset,
        snapshot,
    });
}

/**
 * Executa `LocalPlayer.playClip` com `upperBody: true`, `blendIn`, `blendOut`
 * tolerando `unsupported_option` do ArcaneMP 1.20.0 (FW 46.0.0) sem bloquear o cast.
 */
function tryPlayCastClip(localPlayer, clipPath, animCfg = {}, logger = null) {
    if (!clipPath || !localPlayer || typeof localPlayer.playClip !== 'function') {
        return { attempted: false, ok: false, reason: 'no_clip_or_api' };
    }
    const opts = {
        loop: false,
        hold: false,
        upperBody: animCfg.upperBody !== false,
        blendIn: Number.isFinite(Number(animCfg.blendIn)) ? Number(animCfg.blendIn) : 0.12,
        blendOut: Number.isFinite(Number(animCfg.blendOut)) ? Number(animCfg.blendOut) : 0.18,
    };
    try {
        const res = localPlayer.playClip(clipPath, opts);
        if (res === false || res === 'unsupported_option' || res?.reason === 'unsupported_option') {
            const reason = String(res?.reason || res || 'unsupported_option');
            logger?.debug?.(`[viccs-voice] playClip ignorado com segurança (${reason}).`);
            return { attempted: true, ok: false, reason, ignored: true };
        }
        return { attempted: true, ok: true };
    } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        logger?.debug?.(`[viccs-voice] playClip falhou sem bloquear cast (${msg}).`);
        return { attempted: true, ok: false, reason: /unsupported_option/i.test(msg) ? 'unsupported_option' : msg, ignored: true };
    }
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
    const onPttKeyChange = typeof deps.onPttKeyChange === 'function' ? deps.onPttKeyChange : () => {};
    const logger = deps.logger || { info() {}, warn() {}, debug() {} };
    const nowFn = typeof deps.now === 'function' ? deps.now : () => Date.now();
    const setTimer = typeof deps.setTimeout === 'function' ? deps.setTimeout : setTimeout;
    const clearTimer = typeof deps.clearTimeout === 'function' ? deps.clearTimeout : clearTimeout;

    const calibration = createCalibrationTracker(CALIBRATION_TARGET_HITS);

    let cfg = {
        ...DEFAULT_CLIENT_CONFIG,
        castAnimation: { ...DEFAULT_CLIENT_CONFIG.castAnimation },
        practice: { ...DEFAULT_CLIENT_CONFIG.practice },
    };
    let serverRuntimeVersion = null;
    let slots = [];
    let voiceSpells = [];
    let slotSource = 'unavailable';
    let pendingRefundCredit = 0;
    let pttHeld = false;
    let pttOpenedAt = 0;
    let practiceActive = false;
    let practiceOpenedAt = 0;
    let practiceTargetSpeechId = null;
    let practiceTargetSpellId = null;
    let practiceTimer = null;
    let practiceSawAudio = false;
    let practiceMaxLevel = 0;
    let lastSnapshotSig = '';
    let micTestActive = false;
    let lastTalking = false;
    let lastMicError = null;
    let lastPttError = null;
    let pttKey = normalizePttKey(DEFAULT_CLIENT_CONFIG.pttKey) || DEFAULT_PTT_KEY;
    let pttHydratedOnce = false;
    let nativePttSyncedKey = null;
    let savedDevice = null;
    let deviceFallback = false;
    let deviceFallbackMessage = null;
    let lastConvergedSavedDevice = null;
    let savedDeviceReconciledOnce = false;
    let panelOpen = false;
    let activeListenIds = [];
    let isListening = false;
    let lastEventAt = 0;
    let lastEventAtById = new Map();
    let lastHeard = null;
    let lastEmitAtByReq = new Map();
    let stopped = false;

    function getRuntimeVersion() {
        return resolveClientRuntimeVersion(cfg, deps.runtimeVersion, serverRuntimeVersion);
    }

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

    function readVoiceTelemetry(forceZero = false) {
        let device = '';
        let devices = [];
        let transmitMode = 'unknown';
        let talking = false;
        let level = 0;
        let nativePttKey = pttKey;

        if (voice) {
            try { if (typeof voice.getInputDevice === 'function') device = String(voice.getInputDevice() || ''); } catch (_) {}
            try {
                if (typeof voice.getInputDevices === 'function') {
                    const rawList = voice.getInputDevices();
                    devices = Array.isArray(rawList) ? rawList.map((d) => String(d || '')).filter(Boolean) : [];
                }
            } catch (_) {}
            try { if (typeof voice.getTransmitMode === 'function') transmitMode = String(voice.getTransmitMode() || 'unknown'); } catch (_) {}
            if (!forceZero) {
                try { if (typeof voice.isTalking === 'function') talking = Boolean(voice.isTalking()); } catch (_) {}
                try {
                    if (talking && typeof voice.getInputLevel === 'function') {
                        const rawLevel = Number(voice.getInputLevel()) || 0;
                        level = Math.max(0, Math.min(1, rawLevel));
                    } else {
                        level = 0;
                    }
                } catch (_) {
                    level = 0;
                }
            }
            try { if (typeof voice.getPushToTalkKey === 'function') nativePttKey = normalizePttKey(voice.getPushToTalkKey()) || pttKey; } catch (_) {}
        }

        // Garantia estrita: sem transmissão ativa, nível é SEMPRE 0.
        if (!talking) level = 0;

        return {
            device: device || '',
            deviceLabel: device || 'Padrão do sistema',
            devices,
            savedDevice,
            savedDeviceKey: savedDevice ? normalizeDeviceKey(savedDevice) : null,
            deviceFallback,
            deviceFallbackMessage,
            transmitMode,
            talking,
            level,
            pttKey,
            pttLabel: formatPttLabel(pttKey),
            nativePttKey,
            pttError: lastPttError,
            testActive: micTestActive,
            levelNote: talking
                ? 'Transmitindo — nível ao vivo.'
                : 'Em silêncio — o nível aparece enquanto o microfone transmite.',
            lastError: lastMicError,
            canSelectDevice: Boolean(voice && typeof voice.setInputDevice === 'function'),
            canChangePtt: Boolean(voice && typeof voice.setPushToTalkKey === 'function'),
        };
    }

    function reconcileSavedDevice() {
        if (stopped || !voice) return;
        const cleanSaved = typeof savedDevice === 'string' ? savedDevice.trim() : '';
        if (!cleanSaved) {
            deviceFallback = false;
            deviceFallbackMessage = null;
            savedDeviceReconciledOnce = true;
            return;
        }

        let devices = [];
        let activeDevice = '';
        try {
            if (typeof voice.getInputDevices === 'function') {
                const rawList = voice.getInputDevices();
                devices = Array.isArray(rawList) ? rawList.map((d) => String(d || '')).filter(Boolean) : [];
            }
        } catch (_) {}
        try {
            if (typeof voice.getInputDevice === 'function') {
                activeDevice = String(voice.getInputDevice() || '').trim();
            }
        } catch (_) {}

        const savedKey = normalizeDeviceKey(cleanSaved);
        const exactMatch = devices.find((d) => d === cleanSaved) || null;
        const normMatch = !exactMatch
            ? (devices.find((d) => normalizeDeviceKey(d) === savedKey) || null)
            : null;

        if (exactMatch) {
            if (activeDevice !== exactMatch && typeof voice.setInputDevice === 'function') {
                try {
                    voice.setInputDevice(exactMatch);
                    activeDevice = exactMatch;
                } catch (error) {
                    lastMicError = error instanceof Error ? error.message : String(error);
                }
            }
            if (lastConvergedSavedDevice !== exactMatch) {
                deviceFallback = false;
                deviceFallbackMessage = null;
            }
            savedDeviceReconciledOnce = true;
            return;
        }

        // Endpoint salvo divergiu (ex.: numeração dinâmica do Windows "3- ").
        if (normMatch) {
            let applied = normMatch;
            if (activeDevice !== normMatch && typeof voice.setInputDevice === 'function') {
                try {
                    voice.setInputDevice(normMatch);
                    applied = String(voice.getInputDevice() || normMatch).trim() || normMatch;
                } catch (error) {
                    lastMicError = error instanceof Error ? error.message : String(error);
                    applied = activeDevice || normMatch;
                }
            }
            deviceFallback = true;
            deviceFallbackMessage = `Microfone salvo não encontrado; usando '${applied}'.`;
            savedDeviceReconciledOnce = true;
            if (lastConvergedSavedDevice !== applied) {
                lastConvergedSavedDevice = applied;
                events.emitServer('viccs:voice:saveDevice', JSON.stringify({
                    device: applied,
                    previousDevice: cleanSaved,
                    normalizedKey: normalizeDeviceKey(applied),
                    reason: 'normalized_match_converged',
                }));
            }
            return;
        }

        // Sem lista de devices e ativo bate exatamente com salvo
        if (devices.length === 0 && activeDevice === cleanSaved) {
            savedDeviceReconciledOnce = true;
            return;
        }

        // Ativo existe e bate via chave normalizada mesmo sem estar em getInputDevices()
        if (activeDevice && normalizeDeviceKey(activeDevice) === savedKey) {
            if (activeDevice !== cleanSaved) {
                deviceFallback = true;
                deviceFallbackMessage = `Microfone salvo não encontrado; usando '${activeDevice}'.`;
                if (lastConvergedSavedDevice !== activeDevice) {
                    lastConvergedSavedDevice = activeDevice;
                    events.emitServer('viccs:voice:saveDevice', JSON.stringify({
                        device: activeDevice,
                        previousDevice: cleanSaved,
                        normalizedKey: normalizeDeviceKey(activeDevice),
                        reason: 'normalized_active_converged',
                    }));
                }
            }
            savedDeviceReconciledOnce = true;
            return;
        }

        // Não encontrado de forma alguma -> fallback visível (sem fallback silencioso!)
        if (devices.length > 0 || (activeDevice && activeDevice !== cleanSaved)) {
            const effectiveLabel = activeDevice || 'Padrão do sistema';
            deviceFallback = true;
            deviceFallbackMessage = `Microfone salvo não encontrado; usando '${effectiveLabel}'.`;
            savedDeviceReconciledOnce = true;
            if (activeDevice && lastConvergedSavedDevice !== activeDevice) {
                lastConvergedSavedDevice = activeDevice;
                events.emitServer('viccs:voice:saveDevice', JSON.stringify({
                    device: activeDevice,
                    previousDevice: cleanSaved,
                    normalizedKey: normalizeDeviceKey(activeDevice),
                    reason: 'fallback_active_device',
                }));
            }
        }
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
                equipped: Boolean(safeSlot.spellId),
                iconUrl: safeSlot.iconUrl || resolveSpellIconUrl(safeSlot.spellId, speechId),
                calibrationHits: cal.hits,
                calibrationTarget: cal.target,
                calibrationLabel: cal.label,
                calibrated: cal.calibrated,
            };
        });
    }

    function enrichVoiceSpellsWithCalibration(rawVoiceSpells, effectiveSlots) {
        const list = Array.isArray(rawVoiceSpells) ? rawVoiceSpells : [];
        const slotIdxByLower = new Map();
        for (const s of (Array.isArray(effectiveSlots) ? effectiveSlots : [])) {
            const key = String(s?.speechId || s?.spellId || '').toLowerCase();
            if (key && Number.isInteger(Number(s?.slotIndex)) && !slotIdxByLower.has(key)) {
                slotIdxByLower.set(key, Number(s.slotIndex));
            }
        }
        return list.map((entry) => {
            const speechId = String(entry?.speechId || entry?.spellId || '').trim();
            const cal = speechId ? calibration.getStatus(speechId) : {
                speechId: null,
                hits: 0,
                target: CALIBRATION_TARGET_HITS,
                calibrated: false,
                label: 'Não calibrado',
            };
            const eqIdx = entry?.slotIndex !== null && entry?.slotIndex !== undefined && entry?.slotIndex !== '' && Number.isInteger(Number(entry.slotIndex)) && Number(entry.slotIndex) >= 0
                ? Number(entry.slotIndex)
                : (slotIdxByLower.has(speechId.toLowerCase()) ? slotIdxByLower.get(speechId.toLowerCase()) : null);
            return {
                ...entry,
                speechId: speechId || null,
                equipped: eqIdx !== null,
                slotIndex: eqIdx,
                iconUrl: entry?.iconUrl || resolveSpellIconUrl(entry?.spellId, speechId),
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

    function logCalFlow(stage, details = {}) {
        const parts = [`stage=${stage}`];
        for (const [k, v] of Object.entries(details)) {
            if (v === undefined) continue;
            parts.push(`${k}=${Array.isArray(v) ? `[${v.join(',')}]` : String(v)}`);
        }
        logger.info?.(`[viccs-voice][cal-flow] ${parts.join(' ')}`);
    }

    function readPublicSupportedIncantations() {
        const raw = readSupportedIncantations();
        const out = [];
        const seen = new Set();
        for (const id of raw) {
            const lower = String(id).toLowerCase();
            if (lower === 'expulso') {
                if (!seen.has('Bombarda')) {
                    seen.add('Bombarda');
                    out.push('Bombarda');
                }
                continue;
            }
            if (EXCLUDED_NON_EQUIPPABLE_SET.has(lower)) continue;
            if (!seen.has(id)) {
                seen.add(id);
                out.push(id);
            }
        }
        return out;
    }

    function buildSnapshotSignature(snap) {
        const m = snap.mic || {};
        const c = snap.calibration || {};
        const sKey = (snap.slots || [])
            .map((s) => `${s.slotIndex}:${s.spellId || ''}:${s.speechId || ''}:${s.nativeCastable !== false ? 1 : 0}:${s.calibrationHits || 0}:${s.calibrated ? 1 : 0}`)
            .join('|');
        const vKey = (snap.voiceSpells || [])
            .map((v) => `${v.speechId || ''}:${v.learned ? 1 : 0}:${v.equipped ? 1 : 0}:${v.slotIndex ?? '-'}:${v.calibrationHits || 0}:${v.calibrated ? 1 : 0}`)
            .join('|');
        const h = snap.lastHeard || {};
        return [
            snap.open ? 1 : 0,
            snap.runtimeVersion || '',
            snap.mode || '',
            snap.speechAvailable ? 1 : 0,
            snap.supportedCount || 0,
            snap.pttHeld ? 1 : 0,
            snap.wandEquipped ? 1 : 0,
            snap.isListening ? 1 : 0,
            snap.practiceActive ? 1 : 0,
            snap.practiceTargetSpeechId || '',
            snap.pendingRefundCredit || 0,
            m.device || '',
            m.deviceFallback ? 1 : 0,
            m.talking ? 1 : 0,
            Math.round((Number(m.level) || 0) * 100),
            m.pttKey || '',
            m.pttError || '',
            m.testActive ? 1 : 0,
            m.lastError || '',
            c.state || '',
            c.activeTarget || '',
            c.attemptActive ? 1 : 0,
            c.lastVerdict?.recognized ?? '',
            h.id || '',
            h.at || 0,
            h.reason || '',
            h.serverRttMs ?? '',
            sKey,
            vKey,
        ].join('~');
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

        const nativeIds = [];
        const nativeSeen = new Set();
        for (const pubId of targetIds) {
            const nat = toNativeTransportId(pubId);
            if (nat && !nativeSeen.has(nat)) {
                nativeSeen.add(nat);
                nativeIds.push(nat);
            }
        }

        try {
            speech.listen(nativeIds);
            activeListenIds = [...targetIds];
            isListening = targetIds.length > 0;
            if (practiceActive) {
                logCalFlow('listen_open', { ok: true, target: practiceTargetSpeechId || '-', nativeIds, speechAvailable: isSpeechAvailable() });
            }
            return true;
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.warn?.(`[viccs-voice] Speech.listen recusado: ${msg}`);
            stopSpeechListening();
            if (practiceActive) {
                calibration.setState('error');
                logCalFlow('error', { target: practiceTargetSpeechId || '-', reason: msg });
            }
            return false;
        }
    }

    function buildDiagnosticSnapshot(options = {}) {
        const forceZeroMic = Boolean(options?.forceZeroMic);
        const available = isSpeechAvailable();
        const wandEquipped = isWandEquipped();
        const telemetry = readVoiceTelemetry(forceZeroMic);
        const supported = readPublicSupportedIncantations();
        const effectiveSlots = enrichSlotsWithCalibration(slots.length ? slots : readFallbackNativeSlots());
        const effectiveVoiceSpells = enrichVoiceSpellsWithCalibration(voiceSpells, effectiveSlots);
        const listenableFromSlots = computeListenableIds({
            voiceSpells: effectiveVoiceSpells,
            slots: effectiveSlots,
            availableIncantations: readSupportedIncantations(),
            aliasMap: cfg.spellIdToSpeechId,
        });

        let unavailableReason = null;
        if (!speech) unavailableReason = 'Sintonia vocal local indisponível neste ambiente.';
        else if (!available) unavailableReason = 'Sintonia vocal em repouso (sem sessão ativa, microfone ausente ou recurso desativado).';
        else if (!supported.length) unavailableReason = 'Nenhum encantamento vocal disponível no momento.';

        const calSnap = calibration.snapshot();

        return {
            open: panelOpen,
            runtimeVersion: getRuntimeVersion(),
            mode: (cfg.speechCastEnabled || cfg.cast) ? 'cast' : 'shadow',
            speechCastEnabled: Boolean(cfg.speechCastEnabled || cfg.cast),
            cast: Boolean(cfg.speechCastEnabled || cfg.cast),
            speechAvailable: available,
            unavailableReason,
            supportedCount: supported.length,
            supportedIncantations: supported,
            savedDevice,
            mic: telemetry,
            pttHeld,
            wandEquipped,
            practiceActive,
            practiceTargetSpeechId,
            practiceTargetSpellId,
            isListening,
            activeListenIds: [...activeListenIds],
            listenableFromSlots,
            listenableSpells: listenableFromSlots,
            slotSource,
            slots: effectiveSlots,
            voiceSpells: effectiveVoiceSpells,
            calibration: {
                target: calSnap.target,
                state: calSnap.state,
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

    function pushSnapshot(options = {}) {
        if (stopped) return;
        const snap = buildDiagnosticSnapshot(options);
        lastTalking = Boolean(snap.mic?.talking);
        const sig = buildSnapshotSignature(snap);
        if (!options?.force && !options?.forceZeroMic && sig === lastSnapshotSig) {
            return;
        }
        lastSnapshotSig = sig;
        uiEmit(snap);
    }

    function syncNativePttKey(targetKey) {
        const clean = normalizePttKey(targetKey) || DEFAULT_PTT_KEY;
        if (!voice || typeof voice.setPushToTalkKey !== 'function') return false;
        try {
            const currentNative = typeof voice.getPushToTalkKey === 'function'
                ? normalizePttKey(voice.getPushToTalkKey())
                : '';
            if (currentNative !== clean || nativePttSyncedKey !== clean) {
                voice.setPushToTalkKey(clean);
                nativePttSyncedKey = clean;
                logger.info?.(`[viccs-voice][ptt] PTT nativo alinhado para '${clean}' (antes='${currentNative || '-'}')`);
            }
            return true;
        } catch (error) {
            logger.warn?.(`[viccs-voice][ptt] Falha ao alinhar Voice.setPushToTalkKey('${clean}'): ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    function setPttKey(rawKey, options = {}) {
        if (stopped) return { ok: false, error: 'stopped' };
        const persist = options.persist !== false;
        const check = checkPttConflict(rawKey);
        if (!check.ok) {
            lastPttError = check.error;
            pushSnapshot();
            return check;
        }
        lastPttError = null;
        pttKey = check.key;
        cfg = { ...cfg, pttKey: check.key };
        pttHeld = false;
        pttOpenedAt = 0;
        syncNativePttKey(check.key);
        try { onPttKeyChange(check.key); } catch (_) {}
        try { events.emit?.('viccs:voice:pttChanged', JSON.stringify({ key: check.key, label: formatPttLabel(check.key) })); } catch (_) {}
        if (persist) {
            try {
                events.emitServer('viccs:voice:savePttKey', JSON.stringify({ pttKey: check.key }));
            } catch (_) {}
        }
        reconcileListening();
        return { ok: true, key: check.key, label: formatPttLabel(check.key), conflict: null, error: null };
    }

    function clearPttError() {
        if (!lastPttError) return;
        lastPttError = null;
        pushSnapshot();
    }

    function handlePttAck(raw) {
        const data = parseJsonSafe(raw, {});
        if (data.ok === false && data.error) {
            lastPttError = String(data.error);
            if (data.pttKey) {
                const safe = normalizePttKey(data.pttKey);
                if (safe && safe !== pttKey) {
                    pttKey = safe;
                    cfg = { ...cfg, pttKey: safe };
                    nativePttSyncedKey = null;
                    syncNativePttKey(safe);
                    try { onPttKeyChange(safe); } catch (_) {}
                    try { events.emit?.('viccs:voice:pttChanged', JSON.stringify({ key: safe, label: formatPttLabel(safe) })); } catch (_) {}
                }
            }
            pushSnapshot();
        } else if (data.ok === true && data.pttKey) {
            lastPttError = null;
            pushSnapshot();
        }
    }

    function reconcileListening() {
        if (stopped) {
            stopSpeechListening();
            return;
        }
        if (savedDevice && !savedDeviceReconciledOnce) {
            reconcileSavedDevice();
        }
        syncNativePttKey(pttKey);
        let talkingNow = false;
        let levelNow = 0;
        if (voice && typeof voice.isTalking === 'function') {
            try { talkingNow = Boolean(voice.isTalking()); } catch (_) {}
        }
        if (talkingNow && voice && typeof voice.getInputLevel === 'function') {
            try { levelNow = Math.max(0, Math.min(1, Number(voice.getInputLevel()) || 0)); } catch (_) {}
        }
        if (practiceActive && practiceTargetSpeechId) {
            if (levelNow > practiceMaxLevel) practiceMaxLevel = levelNow;
            if (!practiceSawAudio && (talkingNow || levelNow > 0)) {
                practiceSawAudio = true;
                logCalFlow('first_audio', {
                    target: practiceTargetSpeechId,
                    elapsedMs: practiceOpenedAt > 0 ? Math.max(0, nowFn() - practiceOpenedAt) : 0,
                    talking: talkingNow,
                    level: Math.round(levelNow * 100) / 100,
                });
            }
        }
        const talkingDropped = lastTalking && !talkingNow;
        lastTalking = talkingNow;

        const available = isSpeechAvailable();
        if (!available) {
            stopSpeechListening();
            pushSnapshot(talkingDropped ? { forceZeroMic: true } : undefined);
            return;
        }

        const supported = readSupportedIncantations();
        if (!supported.length) {
            stopSpeechListening();
            pushSnapshot(talkingDropped ? { forceZeroMic: true } : undefined);
            return;
        }

        if (practiceActive) {
            const targetPub = practiceTargetSpeechId && !EXCLUDED_NON_EQUIPPABLE_SET.has(practiceTargetSpeechId.toLowerCase())
                ? practiceTargetSpeechId
                : null;
            const targetNat = targetPub ? toNativeTransportId(targetPub) : null;
            const target = targetPub && (supported.includes(targetPub) || supported.includes(targetNat))
                ? [targetPub]
                : readPublicSupportedIncantations();
            applySpeechListen(target);
            pushSnapshot(talkingDropped ? { forceZeroMic: true } : undefined);
            return;
        }

        const wandOk = cfg.requireWandEquipped === false || isWandEquipped();
        const pttOk = cfg.requirePtt === false || pttHeld;
        if (!wandOk || !pttOk) {
            stopSpeechListening();
            pushSnapshot(talkingDropped ? { forceZeroMic: true } : undefined);
            return;
        }

        const effectiveSlots = slots.length ? slots : readFallbackNativeSlots();
        const listenIds = computeListenableIds({
            voiceSpells,
            slots: effectiveSlots,
            availableIncantations: supported,
            aliasMap: cfg.spellIdToSpeechId,
        });
        if (!listenIds.length) {
            stopSpeechListening();
        } else {
            applySpeechListen(listenIds);
        }
        pushSnapshot(talkingDropped ? { forceZeroMic: true } : undefined);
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
            deviceFallback = false;
            deviceFallbackMessage = null;
            savedDevice = clean || null;
            lastConvergedSavedDevice = clean || null;
            savedDeviceReconciledOnce = true;
            events.emitServer('viccs:voice:saveDevice', JSON.stringify({
                device: clean,
                normalizedKey: normalizeDeviceKey(clean),
                reason: 'manual_select',
            }));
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
        const next = Boolean(active);
        micTestActive = next;
        if (!next) {
            lastTalking = false;
            pushSnapshot({ forceZeroMic: true });
            return;
        }
        pushSnapshot();
    }

    function resolveSlotIndexForSpeech(speechId, spellId = null) {
        const list = slots.length ? slots : readFallbackNativeSlots();
        const hit = list.find((s) => s && (
            (speechId && s.speechId === speechId)
            || (spellId && String(s.spellId || '').toLowerCase() === String(spellId).toLowerCase())
        ));
        return hit && Number.isInteger(Number(hit.slotIndex)) ? Number(hit.slotIndex) : null;
    }

    function stopCalibrationInternal(emitUpdate = true) {
        if (practiceActive && practiceTargetSpeechId) {
            logCalFlow('cancel', {
                target: practiceTargetSpeechId,
                elapsedMs: practiceOpenedAt > 0 ? Math.max(0, nowFn() - practiceOpenedAt) : 0,
                sawAudio: practiceSawAudio,
                maxLevel: Math.round(practiceMaxLevel * 100) / 100,
            });
        }
        clearPracticeTimer();
        practiceActive = false;
        practiceTargetSpeechId = null;
        practiceTargetSpellId = null;
        practiceSawAudio = false;
        practiceMaxLevel = 0;
        if (calibration.getState() === 'listening') {
            calibration.setState('idle');
        }
        if (emitUpdate) reconcileListening();
    }

    function markCalibrationMiss(explicitSpeechId = null, reason = 'timeout') {
        if (stopped) return null;
        const target = String(explicitSpeechId || practiceTargetSpeechId || '').trim();
        const spellId = practiceTargetSpellId || null;
        const now = nowFn();
        const clientLatencyMs = practiceOpenedAt > 0 ? Math.max(0, now - practiceOpenedAt) : null;
        const slotIndex = resolveSlotIndexForSpeech(target, spellId);
        if (target) {
            logCalFlow(reason, {
                target,
                slot: slotIndex !== null ? slotIndex + 1 : '-',
                elapsedMs: clientLatencyMs ?? 0,
                sawAudio: practiceSawAudio,
                maxLevel: Math.round(practiceMaxLevel * 100) / 100,
            });
        }
        clearPracticeTimer();
        const verdict = calibration.recordResult(target || null, false, now);
        practiceActive = false;
        practiceTargetSpeechId = null;
        practiceTargetSpellId = null;
        practiceSawAudio = false;
        practiceMaxLevel = 0;
        lastHeard = {
            id: target || null,
            spellId,
            slotIndex,
            at: now,
            mode: 'practice',
            cast: false,
            practice: true,
            recognized: false,
            accepted: false,
            reason: 'not_recognized',
            clientLatencyMs,
            serverRttMs: null,
        };
        if (target) {
            lastEmitAtByReq.set(target, now);
            events.emitServer('viccs:voice:calibrationAttempt', JSON.stringify({
                slotIndex,
                speechId: target,
                spellId,
                heard: null,
                recognized: false,
                confidence: null,
                clientLatencyMs,
            }));
        }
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
        const rawClean = targetSpeechId ? String(targetSpeechId).trim() : null;
        if (EXCLUDED_NON_EQUIPPABLE_SET.has(rawClean.toLowerCase())) {
            logCalFlow('error', { target: rawClean, reason: 'non_equippable_spell' });
            return;
        }
        if (voiceSpells.length > 0) {
            const found = voiceSpells.find((v) => v && String(v.speechId || '').toLowerCase() === rawClean.toLowerCase());
            if (!found || found.learned !== true) {
                logCalFlow('error', { target: rawClean, reason: 'not_learned' });
                return;
            }
        }
        const cleanSpeechId = rawClean;
        practiceActive = true;
        practiceTargetSpeechId = cleanSpeechId || null;
        practiceTargetSpellId = targetSpellId ? String(targetSpellId).trim() : null;
        practiceOpenedAt = nowFn();
        practiceSawAudio = false;
        practiceMaxLevel = 0;
        calibration.setState('listening');
        const timeoutMs = Math.max(1500, Number(cfg.practice?.timeoutMs) || DEFAULT_PRACTICE_TIMEOUT_MS);
        const tel = readVoiceTelemetry();
        logCalFlow('enter_practice', {
            target: practiceTargetSpeechId || '-',
            nativeTarget: practiceTargetSpeechId ? toNativeTransportId(practiceTargetSpeechId) : '-',
            timeoutMs,
            pttKey,
            micTalking: tel.talking,
            micLevel: Math.round((Number(tel.level) || 0) * 100) / 100,
        });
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
        if (EXCLUDED_NON_EQUIPPABLE_SET.has(cleanSpeechId.toLowerCase())) {
            logCalFlow('error', { target: cleanSpeechId, reason: 'non_equippable_spell' });
            return { ok: false, reason: 'non_equippable_spell' };
        }
        if (voiceSpells.length > 0) {
            const found = voiceSpells.find((v) => v && String(v.speechId || '').toLowerCase() === cleanSpeechId.toLowerCase());
            if (!found || found.learned !== true) {
                logCalFlow('error', { target: cleanSpeechId, reason: 'not_learned' });
                return { ok: false, reason: 'not_learned' };
            }
        }
        setPracticeMode(true, cleanSpeechId, targetSpellId || cleanSpeechId);
        return { ok: true, speechId: cleanSpeechId, cast: false };
    }

    function resetCalibration(speechId = null) {
        if (stopped) return;
        const clean = speechId ? String(speechId).trim() : null;
        calibration.reset(clean);
        events.emitServer('viccs:voice:calibrationReset', JSON.stringify({ speechId: clean }));
        if (!clean || practiceTargetSpeechId === clean) {
            stopCalibrationInternal(true);
            return;
        }
        pushSnapshot();
    }

    function setPanelOpen(open) {
        panelOpen = Boolean(open);
        if (!panelOpen) {
            micTestActive = false;
            lastTalking = false;
            const wasPractice = practiceActive;
            if (wasPractice) {
                stopCalibrationInternal(false);
                stopSpeechListening();
            }
            pushSnapshot({ forceZeroMic: true });
            return;
        }
        pushSnapshot();
    }

    function applyServerState(raw) {
        const payload = parseJsonSafe(raw, {});
        if (payload.runtimeVersion) {
            serverRuntimeVersion = String(payload.runtimeVersion).trim();
        }
        if (payload.config && typeof payload.config === 'object') {
            cfg = {
                ...cfg,
                ...payload.config,
                castAnimation: { ...cfg.castAnimation, ...(payload.config.castAnimation || {}) },
                practice: { ...cfg.practice, ...(payload.config.practice || {}) },
            };
        }
        const incomingPtt = payload.savedPttKey ?? payload.config?.pttKey;
        if (incomingPtt) {
            const check = checkPttConflict(incomingPtt);
            if (check.ok && (check.key !== pttKey || !pttHydratedOnce)) {
                pttHydratedOnce = true;
                pttKey = check.key;
                cfg = { ...cfg, pttKey: check.key };
                nativePttSyncedKey = null;
                syncNativePttKey(check.key);
                try { onPttKeyChange(check.key); } catch (_) {}
                try { events.emit?.('viccs:voice:pttChanged', JSON.stringify({ key: check.key, label: formatPttLabel(check.key) })); } catch (_) {}
            } else if (check.ok) {
                syncNativePttKey(check.key);
            }
        }
        if (Array.isArray(payload.slots)) {
            slots = payload.slots.slice(0, MAX_NATIVE_SLOTS);
            slotSource = String(payload.source || 'viccs-spells');
        }
        if (Array.isArray(payload.voiceSpells)) {
            voiceSpells = payload.voiceSpells;
            if (!payload.slots) slotSource = String(payload.source || 'viccs-spells');
        }
        if (Number.isFinite(Number(payload.pendingRefundCredit))) {
            pendingRefundCredit = Number(payload.pendingRefundCredit);
        }
        if (payload.calibration && typeof payload.calibration === 'object') {
            calibration.hydrate(payload.calibration);
        }
        if ('savedDevice' in payload) {
            const incoming = payload.savedDevice ? String(payload.savedDevice).trim() : null;
            if (incoming !== lastConvergedSavedDevice) {
                savedDevice = incoming;
                savedDeviceReconciledOnce = false;
            }
            reconcileSavedDevice();
        }
        reconcileListening();
    }

    function handleNativeIncantation(rawEvent) {
        if (stopped) return { forwarded: false, reason: 'stopped' };
        const event = parseJsonSafe(rawEvent, {});
        const rawId = String(event.id || '').trim();
        const allowBombarda = Boolean(
            (practiceActive && practiceTargetSpeechId === 'Bombarda')
            || activeListenIds.includes('Bombarda')
        );
        const id = fromNativeTransportId(rawId, { allowBombarda });
        const now = nowFn();
        if (!id) return { forwarded: false, reason: rawId ? 'excluded_non_equippable' : 'empty_id' };

        const dupWindowMs = Math.max(0, Number(cfg.allowDuplicateWindowMs ?? 450));
        const lastSameAt = Number(lastEventAtById.get(id) || 0);
        if (!practiceActive && dupWindowMs > 0 && lastSameAt > 0 && (now - lastSameAt) < dupWindowMs) {
            return { forwarded: false, reason: 'duplicate_window' };
        }

        const debounceMs = Math.max(150, Number(cfg.clientDebounceMs) || 650);
        if (lastEventAt > 0 && (now - lastEventAt) < debounceMs) {
            return { forwarded: false, reason: 'debounced' };
        }

        const wandEquipped = isWandEquipped();
        const pttHoldMs = (!practiceActive && pttOpenedAt > 0) ? Math.max(0, now - pttOpenedAt) : 0;

        if (!practiceActive) {
            if (cfg.requirePtt !== false && !pttHeld) {
                return { forwarded: false, reason: 'ptt_not_held' };
            }
            const minPttHoldMs = Math.max(0, Number(cfg.minPttHoldMs ?? 120));
            if (minPttHoldMs > 0 && pttHoldMs < minPttHoldMs) {
                return { forwarded: false, reason: 'ptt_hold_too_short' };
            }
            if (cfg.requireWandEquipped !== false && !wandEquipped) {
                return { forwarded: false, reason: 'wand_not_equipped' };
            }
            if (!isListening || !activeListenIds.includes(id)) {
                return { forwarded: false, reason: 'not_in_listen_list' };
            }
        }

        lastEventAt = now;
        lastEventAtById.set(id, now);
        const originAt = practiceActive ? practiceOpenedAt : pttOpenedAt;
        const clientLatencyMs = originAt > 0 ? Math.max(0, now - originAt) : null;

        const wasPractice = practiceActive;
        let practiceRecognized = true;
        let practiceTarget = null;
        let practiceSpell = null;
        let slotIndex = null;
        if (wasPractice) {
            clearPracticeTimer();
            const expected = practiceTargetSpeechId;
            practiceTarget = expected || id;
            practiceSpell = practiceTargetSpellId || null;
            slotIndex = resolveSlotIndexForSpeech(practiceTarget, practiceSpell);
            practiceRecognized = !expected || expected.toLowerCase() === id.toLowerCase();
            if (expected) {
                logCalFlow('heard', {
                    target: expected,
                    rawId,
                    translatedId: id,
                    recognized: practiceRecognized,
                    elapsedMs: clientLatencyMs ?? 0,
                    sawAudio: practiceSawAudio,
                    maxLevel: Math.round(practiceMaxLevel * 100) / 100,
                });
                calibration.recordResult(expected, practiceRecognized, now);
                practiceActive = false;
                practiceTargetSpeechId = null;
                practiceTargetSpellId = null;
                practiceSawAudio = false;
                practiceMaxLevel = 0;
                stopSpeechListening();
            } else {
                calibration.recordResult(id, true, now);
            }
        } else {
            slotIndex = resolveSlotIndexForSpeech(id, null);
        }

        lastHeard = {
            id,
            slotIndex,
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
            pttHoldMs,
            wandEquipped,
            slotIndex,
            speechId: wasPractice ? practiceTarget : id,
            targetSpeechId: wasPractice ? (practiceTarget || null) : null,
            spellId: wasPractice ? practiceSpell : null,
            heard: id,
            recognized: wasPractice ? practiceRecognized : undefined,
            confidence: null,
            clientLatencyMs,
        }));
        return { forwarded: true, id, practice: wasPractice, recognized: wasPractice ? practiceRecognized : true, clientLatencyMs, pttHoldMs };
    }

    function handleServerAck(raw) {
        const data = parseJsonSafe(raw, {});
        const now = nowFn();
        const key = String(data.speechId || data.id || '');
        const sentAt = (data.requestId && lastEmitAtByReq.get(data.requestId))
            || lastEmitAtByReq.get(key)
            || 0;
        const serverRttMs = sentAt > 0 ? Math.max(0, now - sentAt) : null;
        if (data.calibration && typeof data.calibration === 'object') {
            calibration.hydrate(data.calibration);
        }
        if (Number.isFinite(Number(data.creditBalance))) {
            pendingRefundCredit = Number(data.creditBalance);
        } else if (data.refund && Number.isFinite(Number(data.refund.creditBalance))) {
            pendingRefundCredit = Number(data.refund.creditBalance);
        }
        const resolvedManaDebited = data.manaDebited ?? data.debitedMana ?? null;
        const resolvedRefund = data.refund ?? (lastHeard?.fizzled && lastHeard?.id === key ? lastHeard.refund : null);
        const resolvedFizzled = data.fizzled === true || (lastHeard?.fizzled === true && lastHeard?.id === key && data.ok !== true);
        lastHeard = {
            id: key || lastHeard?.id || null,
            spellId: data.spellId || null,
            slotIndex: data.slotIndex !== null && data.slotIndex !== undefined && data.slotIndex !== '' && Number.isInteger(Number(data.slotIndex)) && Number(data.slotIndex) >= 0 ? Number(data.slotIndex) : null,
            at: now,
            mode: data.mode || null,
            cast: data.cast === true,
            practice: data.practice === true,
            recognized: data.recognized !== undefined ? Boolean(data.recognized) : Boolean(data.ok),
            accepted: data.accepted !== undefined ? Boolean(data.accepted) : Boolean(data.ok),
            reason: data.reason || null,
            manaDebited: Number.isFinite(Number(resolvedManaDebited)) ? Number(resolvedManaDebited) : null,
            debitedMana: Number.isFinite(Number(resolvedManaDebited)) ? Number(resolvedManaDebited) : null,
            refund: resolvedRefund,
            fizzled: Boolean(resolvedFizzled),
            clientLatencyMs: data.clientLatencyMs ?? lastHeard?.clientLatencyMs ?? null,
            serverProcessedMs: data.serverProcessedMs ?? null,
            serverRttMs,
        };
        pushSnapshot();
    }

    function handleCastExecute(raw) {
        if (stopped) return;
        const data = parseJsonSafe(raw, {});
        const requestId = String(data.requestId || '');
        if (!requestId) return;
        const hasSlotIndex = data.slotIndex !== null && data.slotIndex !== undefined && data.slotIndex !== '';
        const slotIndex = hasSlotIndex ? Number(data.slotIndex) : null;
        const useSlotCast = hasSlotIndex && Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < MAX_NATIVE_SLOTS;

        if (hasSlotIndex && !useSlotCast) {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: 'invalid_slot_index',
            }));
            return;
        }

        if (cfg.requireWandEquipped !== false && !isWandEquipped()) {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: 'wand_stowed_before_cast',
            }));
            return;
        }

        if (!spellsApi) {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: 'spells_api_unavailable',
            }));
            return;
        }

        const animCfg = {
            ...(cfg.castAnimation || {}),
            ...(data.castAnimation || {}),
        };
        const clipPath = data.clipPath || animCfg.clip || null;
        const clipResult = tryPlayCastClip(localPlayer, clipPath, animCfg, logger);

        if (useSlotCast) {
            if (typeof spellsApi.cast !== 'function') {
                events.emitServer('viccs:voice:castResult', JSON.stringify({
                    requestId,
                    ok: false,
                    reason: 'spells_api_unavailable',
                    clipResult,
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
                    clipResult,
                }));
            } catch (error) {
                events.emitServer('viccs:voice:castResult', JSON.stringify({
                    requestId,
                    ok: false,
                    reason: error instanceof Error ? error.message : 'native_cast_exception',
                    clipResult,
                }));
            }
            return;
        }

        // Feitiço aprendido FORA dos 4 slots rápidos -> usa Spells.castRecord(nativeSpellId, 0) sem tocar nos slots!
        const rawTarget = String(data.nativeSpellId || toNativeTransportId(data.speechId || data.spellId || '')).trim();
        const lowerTarget = rawTarget.toLowerCase();
        if (!rawTarget || (lowerTarget === 'expulso' && String(data.speechId || data.spellId || '').toLowerCase() !== 'bombarda') || ['protego', 'revelio', 'oppugno'].includes(lowerTarget)) {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: 'invalid_spell_record',
                clipResult,
            }));
            return;
        }
        if (typeof spellsApi.castRecord !== 'function') {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: 'cast_record_unavailable',
                clipResult,
            }));
            return;
        }
        try {
            const res = spellsApi.castRecord(rawTarget, 0);
            const accepted = res === true || res?.accepted === true;
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: accepted,
                reason: accepted ? null : String(res?.reason || 'native_cast_refused'),
                clipResult,
            }));
        } catch (error) {
            events.emitServer('viccs:voice:castResult', JSON.stringify({
                requestId,
                ok: false,
                reason: error instanceof Error ? error.message : 'native_cast_exception',
                clipResult,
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
            cast: false,
            fizzled: true,
            reason: data.reason || 'fizzle',
            refund: data.refund || null,
            clientLatencyMs: data.clientLatencyMs ?? lastHeard?.clientLatencyMs ?? null,
            serverProcessedMs: data.serverProcessedMs ?? lastHeard?.serverProcessedMs ?? null,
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
        lastTalking = false;
        stopSpeechListening();
        lastEmitAtByReq.clear();
        lastEventAtById.clear();
    }

    return Object.freeze({
        reconcileListening,
        reconcileSavedDevice,
        setPttState,
        setPttKey,
        clearPttError,
        handlePttAck,
        getPttKey: () => pttKey,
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
            runtimeVersion: getRuntimeVersion(),
            isListening,
            activeListenIds: [...activeListenIds],
            pttHeld,
            practiceActive,
            practiceTargetSpeechId,
            micTestActive,
            savedDevice,
            deviceFallback,
            deviceFallbackMessage,
            wandEquipped: isWandEquipped(),
            speechAvailable: isSpeechAvailable(),
            calibration: calibration.snapshot(),
        }),
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        RESOURCE_NAME,
        DEFAULT_RUNTIME_VERSION,
        MAX_NATIVE_SLOTS,
        CALIBRATION_TARGET_HITS,
        DEFAULT_CLIENT_CONFIG,
        normalizeDeviceKey,
        normalizePttKey,
        formatPttLabel,
        checkPttConflict,
        resolveSpellIconUrl,
        RESERVED_PTT_CONFLICTS,
        resolveClientRuntimeVersion,
        extractSpellSlug,
        computeListenableIds,
        calibrationLabelForHits,
        createCalibrationTracker,
        tryPlayCastClip,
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
    let panelWasOpen = false;
    let bookVoiceTabOpen = false;
    let pttCapturing = false;
    let pollTimer = null;
    const shortcutDisposers = [];

    const panel = createVoicePanelController({
        resourceName: RESOURCE_NAME,
        web: Web,
        controls: Hmp?.input?.controls || null,
        logger,
        readyTimeoutMs: DEFAULT_OPEN_READY_TIMEOUT_MS,
        onVisibilityChange: (open) => {
            if (!open) pttCapturing = false;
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
        onPttKeyChange: () => {
            registerShortcuts();
        },
        uiEmit: (snapshot) => {
            const isOpen = panel.isOpen();
            if (panelView >= 0 && panel.isReady() && (isOpen || panelWasOpen)) {
                try { Web.emit(panelView, 'viccs:voice:ui:state', snapshot); } catch (_) {}
            }
            panelWasOpen = isOpen;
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
                client.markCalibrationMiss(payload.targetSpeechId || null, 'manual_miss');
                return;
            }
            logger.info?.(`[viccs-voice][cal-flow] stage=ui_click surface=panel active=${Boolean(payload.active)} target=${payload.targetSpeechId || '-'}`);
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
        Web.on(panelView, 'viccs:voice:ui:setPttKey', (raw) => {
            pttCapturing = false;
            const payload = parseJsonSafe(raw, {});
            client.setPttKey(payload.pttKey ?? payload.key ?? '');
        });
        Web.on(panelView, 'viccs:voice:ui:pttCapturing', (raw) => {
            const payload = parseJsonSafe(raw, {});
            pttCapturing = Boolean(payload.active);
        });
        Web.on(panelView, 'viccs:voice:ui:clearPttError', () => {
            client.clearPttError();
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

        const pttKey = client.getPttKey();

        try {
            const toggleHandle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'toggle-voice-diagnostic',
                key: DEFAULT_CLIENT_CONFIG.diagnosticShortcutKey,
                state: 'down',
                priority: 34,
                when: () => !pttCapturing && (!Hmp.input?.controls?.held?.() || panel.isOpen() || panel.isPendingOpen()),
                handler: () => togglePanel(),
            });
            if (toggleHandle) shortcutDisposers.push(toggleHandle);

            const escCloseHandle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'voice-escape-close',
                key: 'escape',
                state: 'down',
                priority: 76,
                when: () => !pttCapturing && (panel.isOpen() || panel.isPendingOpen()),
                handler: () => closePanel('escape_shortcut'),
            });
            if (escCloseHandle) shortcutDisposers.push(escCloseHandle);

            const pttDown = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'voice-ptt-down',
                key: pttKey,
                state: 'down',
                priority: 30,
                when: () => !pttCapturing && (!Hmp.input?.controls?.held?.() || bookVoiceTabOpen || panel.isOpen()),
                handler: () => client.setPttState(true),
            });
            if (pttDown) shortcutDisposers.push(pttDown);

            const pttUp = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'voice-ptt-up',
                key: pttKey,
                state: 'up',
                priority: 30,
                when: () => !pttCapturing,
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
    Events.on('viccs:voice:pttAck', (raw) => client.handlePttAck(raw));
    Events.on('viccs:voice:calibrationAck', (raw) => client.handleServerAck(raw));
    Events.on('viccs:voice:castExecute', (raw) => client.handleCastExecute(raw));
    Events.on('viccs:voice:fizzle', (raw) => client.handleFizzle(raw));
    Events.on('viccs:voice:toggle', () => togglePanel());
    Events.on('viccs:ui:nativeMenu:closeCustom', () => closePanel('native_menu'));

    // Bridge para a aba Voz dentro de Configurações (viccs-ui/ui/book)
    Events.on('viccs:voice:tab:visibility', (raw) => {
        const payload = parseJsonSafe(raw, {});
        const nextOpen = Boolean(payload.open);
        if (!nextOpen) {
            client.stopCalibration();
            client.setMicTest(false);
            try {
                Events.emit('viccs:ui:book:voice:state', JSON.stringify(client.buildDiagnosticSnapshot({ forceZeroMic: true })));
            } catch (_) {}
            bookVoiceTabOpen = false;
            return;
        }
        bookVoiceTabOpen = true;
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
    Events.on('viccs:voice:tab:setPttKey', (raw) => {
        pttCapturing = false;
        const payload = parseJsonSafe(raw, {});
        client.setPttKey(payload.pttKey ?? payload.key ?? '');
    });
    Events.on('viccs:voice:tab:pttCapturing', (raw) => {
        const payload = parseJsonSafe(raw, {});
        pttCapturing = Boolean(payload.active);
    });
    Events.on('viccs:voice:tab:clearPttError', () => {
        client.clearPttError();
    });
    Events.on('viccs:voice:tab:micTest', (raw) => {
        const payload = parseJsonSafe(raw, {});
        client.setMicTest(Boolean(payload.active));
    });
    Events.on('viccs:voice:tab:calibrateStart', (raw) => {
        const payload = parseJsonSafe(raw, {});
        logger.info?.(`[viccs-voice][cal-flow] stage=ui_click surface=book target=${payload.speechId || '-'}`);
        client.startCalibration(payload.speechId, payload.spellId || null);
    });
    Events.on('viccs:voice:tab:calibrateStop', (raw) => {
        const payload = parseJsonSafe(raw, {});
        if (payload.miss === true) {
            client.markCalibrationMiss(payload.speechId || null, 'manual_miss');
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
            pttCapturing = false;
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
    const st = client.status();
    logger.info?.(`[viccs-voice] cliente pronto | runtime=${st.runtimeVersion} | PTT=${client.getPttKey()} | painel=${DEFAULT_CLIENT_CONFIG.diagnosticShortcutKey}`);
}
