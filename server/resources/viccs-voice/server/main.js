// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Voice Casting PoC (Disposável) — Server
// Arquivo: server/main.js
//
// Usa EXCLUSIVAMENTE os IDs reais de Speech.incantations() do
// ArcaneMP 1.19.3 (21 IDs, reconhecimento local via sherpa-onnx).
// Desligado por padrão (`speechCastEnabled: false` / `cast: false`):
// opera em modo sombra (log/diagnóstico) até ser ligado explicitamente.
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');

const RESOURCE_NAME = 'viccs-voice';
const RESOURCE_VERSION = '0.1.0';
const MAX_NATIVE_SLOTS = 4;

// Lista exata extraída do binário client/ArcaneMPClient.dll (1.19.3) @ 0x21360f0..0x2136240
const SPEECH_INCANTATIONS_1_19_3 = Object.freeze([
    'Accio',
    'ArrestoMomentum',
    'AvadaKedavra',
    'Confringo',
    'Crucio',
    'Depulso',
    'Descendo',
    'Diffindo',
    'Expelliarmus',
    'Expulso',
    'Flipendo',
    'Glacius',
    'Imperius',
    'Incendio',
    'Levioso',
    'Lumos',
    'Oppugno',
    'Protego',
    'Reparo',
    'Revelio',
    'Wingardium',
]);

const SPEECH_INCANTATIONS_SET = new Set(SPEECH_INCANTATIONS_1_19_3);
const SPEECH_INCANTATIONS_LOWER = new Map(SPEECH_INCANTATIONS_1_19_3.map((id) => [id.toLowerCase(), id]));

// Frases faladas exatas do binário client/ArcaneMPClient.dll (1.19.3) @ 0x2138190..0x2138468
const SPEECH_SPOKEN_PHRASES_1_19_3 = Object.freeze({
    Accio: Object.freeze(['accio']),
    ArrestoMomentum: Object.freeze(['arresto momentum']),
    AvadaKedavra: Object.freeze(['avada kedavra']),
    Confringo: Object.freeze(['confringo']),
    Crucio: Object.freeze(['crucio']),
    Depulso: Object.freeze(['depulso']),
    Descendo: Object.freeze(['descendo']),
    Diffindo: Object.freeze(['diffindo']),
    Expelliarmus: Object.freeze(['expelliarmus']),
    Expulso: Object.freeze(['bombarda', 'expulso']),
    Flipendo: Object.freeze(['flipendo']),
    Glacius: Object.freeze(['glacius']),
    Imperius: Object.freeze(['imperio', 'imperius']),
    Incendio: Object.freeze(['incendio']),
    Levioso: Object.freeze(['levioso']),
    Lumos: Object.freeze(['lumos']),
    Oppugno: Object.freeze(['oppugno']),
    Protego: Object.freeze(['protego']),
    Reparo: Object.freeze(['reparo']),
    Revelio: Object.freeze(['revelio']),
    Wingardium: Object.freeze(['wingardium leviosa']),
});

// Aliases reais entre catálogo Accio e Speech.incantations()
// (hmp-spells mapeia Bombarda -> Spell_Expulso; ArcaneMP diz "Bombarda" -> { id: "Expulso" }).
const ACCIO_TO_SPEECH_ALIAS = Object.freeze({
    bombarda: 'Expulso',
});

function parseJsonSafe(raw, fallback = {}) {
    if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (_) { return fallback; }
    }
    return raw && typeof raw === 'object' ? raw : fallback;
}

function round2(n) {
    const num = Number(n);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function isCastModeEnabled(cfg = {}) {
    return cfg.speechCastEnabled === true || cfg.cast === true;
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

function mapSpellIdToSpeechId(spellId, aliasMap = ACCIO_TO_SPEECH_ALIAS) {
    const slug = extractSpellSlug(spellId);
    if (!slug) return null;
    const lower = slug.toLowerCase();
    const direct = SPEECH_INCANTATIONS_LOWER.get(lower);
    if (direct) return direct;

    const entries = aliasMap && typeof aliasMap === 'object' ? aliasMap : ACCIO_TO_SPEECH_ALIAS;
    for (const [key, target] of Object.entries(entries)) {
        if (String(key).trim().toLowerCase() === lower) {
            const canonical = SPEECH_INCANTATIONS_LOWER.get(String(target).trim().toLowerCase());
            if (canonical) return canonical;
        }
    }
    return null;
}

/**
 * Cruza a lista real de `Speech.incantations()` (1.19.3) com um catálogo Accio
 * (ex.: `viccs-spells/config/default.json`).
 */
function crossReferenceCatalog(catalog = [], aliasMap = ACCIO_TO_SPEECH_ALIAS) {
    const list = Array.isArray(catalog) ? catalog : [];
    const matched = [];
    const unsupported = [];
    const coveredSpeechIds = new Set();

    for (const entry of list) {
        const id = String(entry?.id || '').trim();
        if (!id) continue;
        const speechId = mapSpellIdToSpeechId(id, aliasMap);
        if (speechId) {
            coveredSpeechIds.add(speechId);
            matched.push({
                accioId: id,
                name: entry?.name || id,
                accioIncantation: entry?.incantation ?? null,
                speechId,
                spokenPhrases: [...(SPEECH_SPOKEN_PHRASES_1_19_3[speechId] || [])],
                viaAlias: speechId.toLowerCase() !== id.toLowerCase(),
                nativeCastable: entry?.nativeCastable !== false,
                manaCost: Number(entry?.manaCost) || 0,
                cooldownSeconds: Number(entry?.cooldownSeconds) || 0,
                note: id === 'Bombarda'
                    ? 'ArcaneMP emite { id: "Expulso" } ao ouvir "bombarda" ou "expulso".'
                    : (id === 'Expulso'
                        ? 'Compartilha { id: "Expulso" } com Bombarda; no Accio Expulso tem nativeCastable: false.'
                        : (id === 'Imperius'
                            ? 'Reconhecido como "imperio" ou "imperius".'
                            : (id === 'Wingardium'
                                ? 'Reconhecido como "wingardium leviosa".'
                                : null))),
            });
        } else {
            const note = id === 'Firestorm'
                ? 'Sem ID próprio em Speech.incantations(); no catálogo Accio compartilha incantation="Incendio" (colisão intencionalmente não mapeada por padrão).'
                : (String(entry?.incantation || '').toLowerCase() === 'none'
                    ? 'Sem encantamento falado no catálogo Accio (incantation: "none") e ausente em Speech 1.19.3.'
                    : 'Ausente em Speech.incantations() do binário ArcaneMP 1.19.3.');
            unsupported.push({
                accioId: id,
                name: entry?.name || id,
                accioIncantation: entry?.incantation ?? null,
                nativeCastable: entry?.nativeCastable !== false,
                note,
            });
        }
    }

    const speechOnly = SPEECH_INCANTATIONS_1_19_3.filter((sid) => !coveredSpeechIds.has(sid));
    return {
        speechTotal: SPEECH_INCANTATIONS_1_19_3.length,
        catalogTotal: list.length,
        matched,
        unsupported,
        speechOnly,
    };
}

/**
 * Resolve o estado de feitiços aprendidos e 4 slots equipados (0..3) a partir do contrato real
 * de `viccs-spells` (`getState(player)`) ou degradação graciosa para `hmp-spells`.
 */
async function resolvePlayerSpellSlots(player, deps = {}, maxSlots = MAX_NATIVE_SLOTS) {
    const cap = Math.max(1, Math.min(MAX_NATIVE_SLOTS, Number(maxSlots) || MAX_NATIVE_SLOTS));
    const aliasMap = deps.aliasMap || ACCIO_TO_SPEECH_ALIAS;

    const viccsSpells = deps.viccsSpells || null;
    if (viccsSpells && typeof viccsSpells.getState === 'function') {
        try {
            const state = await viccsSpells.getState(player);
            if (state && Array.isArray(state.slots)) {
                const learnedSet = new Set(
                    (Array.isArray(state.learned) ? state.learned : [])
                        .map((s) => extractSpellSlug(typeof s === 'string' ? s : s?.id).toLowerCase())
                        .filter(Boolean),
                );
                const slots = [];
                for (let i = 0; i < cap; i++) {
                    const slot = state.slots[i];
                    const spellId = slot && !slot.empty ? extractSpellSlug(slot.spellId || slot.id) : null;
                    if (!spellId) {
                        slots.push({ slotIndex: i, spellId: null, name: null, speechId: null, learned: false, nativeCastable: false, manaCost: 0 });
                        continue;
                    }
                    const learned = learnedSet.size === 0 ? true : learnedSet.has(spellId.toLowerCase());
                    const speechId = learned ? mapSpellIdToSpeechId(spellId, aliasMap) : null;
                    slots.push({
                        slotIndex: i,
                        spellId,
                        name: slot.name || spellId,
                        speechId,
                        spokenPhrases: speechId ? [...(SPEECH_SPOKEN_PHRASES_1_19_3[speechId] || [])] : [],
                        learned,
                        nativeCastable: slot.nativeCastable !== false,
                        manaCost: Number(slot.manaCost) || 0,
                        cooldownEndsAt: Number(slot.cooldownEndsAt) || 0,
                    });
                }
                return { source: 'viccs-spells', degraded: false, slots };
            }
        } catch (error) {
            deps.logger?.warn?.(`[viccs-voice] Falha ao ler viccs-spells: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    const hmpSpells = deps.hmpSpells || null;
    if (hmpSpells?.policy?.resolve) {
        try {
            const res = await hmpSpells.policy.resolve(player);
            const unlockSet = new Set(
                (Array.isArray(res?.policy?.unlockSpells) ? res.policy.unlockSpells : [])
                    .map((lock) => extractSpellSlug(lock).toLowerCase())
                    .filter(Boolean),
            );
            const loadout0 = Array.isArray(res?.assignments?.[0]) ? res.assignments[0] : [];
            const slots = [];
            for (let i = 0; i < cap; i++) {
                const rawRef = loadout0[i] || null;
                const spellId = rawRef ? extractSpellSlug(rawRef) : null;
                if (!spellId) {
                    slots.push({ slotIndex: i, spellId: null, name: null, speechId: null, learned: false, nativeCastable: false, manaCost: 0 });
                    continue;
                }
                const resolvedLock = hmpSpells.catalog?.resolve ? extractSpellSlug(hmpSpells.catalog.resolve(spellId)) : spellId;
                const learned = unlockSet.has(spellId.toLowerCase()) || unlockSet.has(String(resolvedLock).toLowerCase());
                const speechId = learned ? mapSpellIdToSpeechId(spellId, aliasMap) : null;
                slots.push({
                    slotIndex: i,
                    spellId,
                    name: spellId,
                    speechId,
                    spokenPhrases: speechId ? [...(SPEECH_SPOKEN_PHRASES_1_19_3[speechId] || [])] : [],
                    learned,
                    nativeCastable: true,
                    manaCost: 0,
                    cooldownEndsAt: 0,
                });
            }
            return { source: 'hmp-spells', degraded: true, slots };
        } catch (error) {
            deps.logger?.warn?.(`[viccs-voice] Falha ao ler hmp-spells: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    return {
        source: 'unavailable',
        degraded: true,
        slots: Array.from({ length: cap }, (_, i) => ({
            slotIndex: i,
            spellId: null,
            name: null,
            speechId: null,
            spokenPhrases: [],
            learned: false,
            nativeCastable: false,
            manaCost: 0,
        })),
    };
}

/**
 * Resolve qual dos 4 slots aprendidos corresponde ao `speechId` ouvido.
 */
function resolveIncantationMatch(speechId, slots = [], preferencesMap = defaultConfig.speechIdToAccioPreferences) {
    const cleanSpeech = SPEECH_INCANTATIONS_LOWER.get(String(speechId || '').trim().toLowerCase());
    if (!cleanSpeech) {
        return { matched: false, reason: 'unsupported_incantation', speechId: String(speechId || '') };
    }

    const candidates = (Array.isArray(slots) ? slots : []).filter(
        (s) => s && s.slotIndex >= 0 && s.slotIndex < MAX_NATIVE_SLOTS && s.learned === true && s.speechId === cleanSpeech,
    );
    if (!candidates.length) {
        return { matched: false, reason: 'not_equipped_or_unlearned', speechId: cleanSpeech };
    }

    if (candidates.length === 1) {
        return { matched: true, speechId: cleanSpeech, slot: candidates[0] };
    }

    const prefs = Array.isArray(preferencesMap?.[cleanSpeech]) ? preferencesMap[cleanSpeech] : [];
    for (const pref of prefs) {
        const hit = candidates.find((c) => String(c.spellId || '').toLowerCase() === String(pref).toLowerCase());
        if (hit) return { matched: true, speechId: cleanSpeech, slot: hit };
    }
    const nativeFirst = candidates.find((c) => c.nativeCastable !== false);
    return { matched: true, speechId: cleanSpeech, slot: nativeFirst || candidates[0] };
}

function createVoiceServer(deps = {}) {
    const cfg = {
        ...defaultConfig,
        ...(deps.config || {}),
        filters: { ...(defaultConfig.filters || {}), ...(deps.config?.filters || {}) },
        practice: { ...(defaultConfig.practice || {}), ...(deps.config?.practice || {}) },
    };
    const nowFn = typeof deps.now === 'function' ? deps.now : () => Date.now();
    const logger = deps.logger || { info() {}, warn() {}, debug() {}, error() {} };
    const startedAt = nowFn();

    const globalCooldownByPlayer = new Map();
    const windowByPlayer = new Map();
    const pendingCasts = new Map();
    const refundCreditLedger = new Map();
    const shadowLog = [];
    const MAX_SHADOW_LOG = 50;
    let castSeq = 1;
    let stopped = false;

    function playerKey(player) {
        return Number(player?.id ?? 0);
    }

    function getNeedsApi() {
        const raw = deps.needs;
        if (!raw || typeof raw !== 'object') return null;
        return raw.needs && typeof raw.needs === 'object' ? raw.needs : raw;
    }

    function getSpellsDeps() {
        return {
            viccsSpells: deps.viccsSpells || null,
            hmpSpells: deps.hmpSpells || null,
            aliasMap: cfg.spellIdToSpeechId || ACCIO_TO_SPEECH_ALIAS,
            logger,
        };
    }

    function getClientConfig() {
        return {
            speechCastEnabled: isCastModeEnabled(cfg),
            cast: isCastModeEnabled(cfg),
            pttKey: String(cfg.pttKey || 'v').toLowerCase(),
            diagnosticShortcutKey: String(cfg.diagnosticShortcutKey || 'f8').toLowerCase(),
            globalCooldownMs: Math.max(0, Number(cfg.globalCooldownMs) || 1200),
            clientDebounceMs: Math.max(150, Number(cfg.clientDebounceMs) || 650),
            maxSlots: MAX_NATIVE_SLOTS,
            requirePtt: cfg.requirePtt !== false,
            requireWandEquipped: cfg.requireWandEquipped !== false,
            diagnosticPollMs: Math.max(80, Number(cfg.diagnosticPollMs) || 120),
            minConfidence: null,
            practice: { ...cfg.practice },
            spellIdToSpeechId: { ...(cfg.spellIdToSpeechId || ACCIO_TO_SPEECH_ALIAS) },
            supportedIncantations: [...SPEECH_INCANTATIONS_1_19_3],
            spokenPhrases: SPEECH_SPOKEN_PHRASES_1_19_3,
        };
    }

    function checkRateLimit(pid, now) {
        const winMs = Math.max(500, Number(cfg.filters?.windowMs) || 3000);
        const maxEvents = Math.max(1, Number(cfg.filters?.maxEventsPerWindow) || 4);
        const cur = windowByPlayer.get(pid);
        const next = !cur || (now - cur.startedAt) >= winMs ? { startedAt: now, count: 0 } : cur;
        next.count++;
        windowByPlayer.set(pid, next);
        return next.count <= maxEvents;
    }

    function recordShadow(entry) {
        shadowLog.push(entry);
        if (shadowLog.length > MAX_SHADOW_LOG) shadowLog.shift();
        logger.info(`[viccs-voice][shadow] player=#${entry.playerId} speech=${entry.speechId} spell=${entry.spellId || '-'} slot=${entry.slotIndex ?? '-'} accepted=${entry.accepted} reason=${entry.reason}`);
    }

    async function debitMana(player, rawCost) {
        const cost = round2(Math.max(0, Number(rawCost) || 0));
        if (cost <= 0) return { ok: true, debited: 0, creditUsed: 0, remaining: null };

        const pid = playerKey(player);
        const existingCredit = round2(Math.max(0, refundCreditLedger.get(pid) || 0));
        const creditUsed = round2(Math.min(existingCredit, cost));
        const effectiveCost = round2(cost - creditUsed);

        const needsApi = getNeedsApi();
        if (effectiveCost > 0 && needsApi?.consumeMana) {
            const res = await needsApi.consumeMana(player, effectiveCost);
            if (!res?.ok) {
                return { ok: false, reason: res?.reason || 'insufficient_mana', debited: 0, creditUsed: 0, required: cost };
            }
            if (creditUsed > 0) {
                const leftover = round2(existingCredit - creditUsed);
                if (leftover > 0) refundCreditLedger.set(pid, leftover);
                else refundCreditLedger.delete(pid);
            }
            return { ok: true, debited: effectiveCost, creditUsed, remaining: res.remaining ?? null };
        }

        if (creditUsed > 0) {
            const leftover = round2(existingCredit - creditUsed);
            if (leftover > 0) refundCreditLedger.set(pid, leftover);
            else refundCreditLedger.delete(pid);
        }
        return { ok: true, debited: 0, creditUsed, remaining: null, manaApiUnavailable: !needsApi?.consumeMana };
    }

    async function refundMana(player, amount, reason = 'cast_failed') {
        const refundAmt = round2(Math.max(0, Number(amount) || 0));
        if (refundAmt <= 0) return { refunded: 0, method: 'none' };

        const needsApi = getNeedsApi();
        if (needsApi?.refundMana) {
            try {
                const res = await needsApi.refundMana(player, refundAmt, reason);
                if (res !== false && res?.ok !== false) {
                    return { refunded: refundAmt, method: 'viccs-needs:refundMana', needsNativeRefundApi: true };
                }
            } catch (error) {
                logger.warn(`[viccs-voice] refundMana nativo falhou para #${playerKey(player)}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }

        // Fallback SOMENTE se viccs-needs estiver indisponível ou refundMana nativo falhar:
        // guarda crédito local para abater do próximo débito sem perder mana do jogador.
        const pid = playerKey(player);
        const current = round2(refundCreditLedger.get(pid) || 0);
        const nextCredit = round2(current + refundAmt);
        refundCreditLedger.set(pid, nextCredit);
        return {
            refunded: refundAmt,
            creditBalance: nextCredit,
            method: 'voice_credit_ledger_fallback',
            needsNativeRefundApi: false,
        };
    }

    async function fizzleAndRefund(pending, reason) {
        if (!pending || pending.settled) return null;
        pending.settled = true;
        if (pending.timer) {
            clearTimeout(pending.timer);
            pending.timer = null;
        }
        pendingCasts.delete(pending.requestId);

        const totalToRefund = round2((pending.debitedMana || 0) + (pending.creditUsed || 0));
        const refund = await refundMana(pending.player, totalToRefund, reason);
        const payload = {
            requestId: pending.requestId,
            spellId: pending.spellId,
            speechId: pending.speechId,
            slotIndex: pending.slotIndex,
            reason,
            fizzled: true,
            refund,
        };
        try { pending.player.emit?.('viccs:voice:fizzle', JSON.stringify(payload)); } catch (_) {}
        try { pending.player.emit?.('viccs:voice:manaRefunded', JSON.stringify(payload)); } catch (_) {}
        logger.warn(`[viccs-voice] Fizzle + reembolso player=#${playerKey(pending.player)} spell=${pending.spellId} reason=${reason} refund=${refund.refunded} (${refund.method})`);
        return payload;
    }

    async function settleCastResult(player, rawPayload) {
        if (stopped) return { ok: false, reason: 'stopped' };
        const data = parseJsonSafe(rawPayload, {});
        const requestId = String(data.requestId || '');
        const pending = pendingCasts.get(requestId);
        if (!pending || playerKey(pending.player) !== playerKey(player)) {
            return { ok: false, reason: 'unknown_request' };
        }
        if (data.ok === true) {
            pending.settled = true;
            if (pending.timer) {
                clearTimeout(pending.timer);
                pending.timer = null;
            }
            pendingCasts.delete(requestId);
            const okPayload = {
                requestId,
                ok: true,
                mode: 'cast',
                cast: true,
                spellId: pending.spellId,
                speechId: pending.speechId,
                slotIndex: pending.slotIndex,
                debitedMana: pending.debitedMana,
                creditUsed: pending.creditUsed,
                latencyMs: Number(data.latencyMs) || null,
            };
            try { pending.player.emit?.('viccs:voice:ack', JSON.stringify(okPayload)); } catch (_) {}
            return okPayload;
        }
        const fizzleResult = await fizzleAndRefund(pending, String(data.reason || 'client_cast_failed'));
        return { ok: false, fizzled: true, reason: fizzleResult?.reason || 'client_cast_failed', refund: fizzleResult?.refund };
    }

    async function syncSlotsToPlayer(player) {
        const snapshot = await resolvePlayerSpellSlots(player, getSpellsDeps(), MAX_NATIVE_SLOTS);
        const payload = {
            ...snapshot,
            config: getClientConfig(),
            pendingRefundCredit: round2(refundCreditLedger.get(playerKey(player)) || 0),
        };
        try { player.emit?.('viccs:voice:state', JSON.stringify(payload)); } catch (_) {}
        return payload;
    }

    async function handleIncantation(player, rawPayload) {
        if (stopped) return { ok: false, reason: 'stopped', cast: false };
        const pid = playerKey(player);
        const now = nowFn();
        const data = parseJsonSafe(rawPayload, {});
        const rawSpeechId = String(data.id || '').trim();
        const isPractice = data.practice === true;
        const pttHeld = data.pttHeld === true;
        const wandEquipped = data.wandEquipped === true;
        const clientLatencyMs = Number.isFinite(Number(data.clientLatencyMs)) ? Math.max(0, Math.round(Number(data.clientLatencyMs))) : null;
        const castEnabled = isCastModeEnabled(cfg);

        const respond = (payload) => {
            try { player.emit?.('viccs:voice:ack', JSON.stringify(payload)); } catch (_) {}
            return payload;
        };

        if (!rawSpeechId || !SPEECH_INCANTATIONS_SET.has(rawSpeechId)) {
            return respond({
                ok: false,
                accepted: false,
                practice: isPractice,
                recognized: false,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId || null,
                reason: 'unsupported_incantation',
                clientLatencyMs,
                serverProcessedMs: nowFn() - now,
            });
        }

        if (!checkRateLimit(pid, now)) {
            return respond({
                ok: false,
                accepted: false,
                practice: isPractice,
                recognized: true,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId,
                reason: 'rate_limited',
                clientLatencyMs,
                serverProcessedMs: nowFn() - now,
            });
        }

        if (!isPractice) {
            if (cfg.requirePtt !== false && !pttHeld) {
                return respond({
                    ok: false,
                    accepted: false,
                    cast: false,
                    mode: castEnabled ? 'cast' : 'shadow',
                    speechId: rawSpeechId,
                    reason: 'ptt_not_held',
                    clientLatencyMs,
                    serverProcessedMs: nowFn() - now,
                });
            }
            if (cfg.requireWandEquipped !== false && !wandEquipped) {
                return respond({
                    ok: false,
                    accepted: false,
                    cast: false,
                    mode: castEnabled ? 'cast' : 'shadow',
                    speechId: rawSpeechId,
                    reason: 'wand_not_equipped',
                    clientLatencyMs,
                    serverProcessedMs: nowFn() - now,
                });
            }
        }

        const slotSnapshot = await resolvePlayerSpellSlots(player, getSpellsDeps(), MAX_NATIVE_SLOTS);
        const match = resolveIncantationMatch(rawSpeechId, slotSnapshot.slots, cfg.speechIdToAccioPreferences);

        // Modo prática: feedback estritamente binário (Reconhecido / Não reconhecido), sem conjurar nem gastar mana.
        if (isPractice) {
            const recognized = SPEECH_INCANTATIONS_SET.has(rawSpeechId);
            return respond({
                ok: recognized,
                accepted: recognized,
                practice: true,
                recognized,
                inEquippedSlots: match.matched,
                cast: false,
                mode: 'practice',
                speechId: rawSpeechId,
                spellId: match.matched ? match.slot.spellId : null,
                slotIndex: match.matched ? match.slot.slotIndex : null,
                reason: recognized ? (match.matched ? 'practice_recognized_equipped' : 'practice_recognized_unequipped') : 'practice_unrecognized',
                clientLatencyMs,
                serverProcessedMs: nowFn() - now,
            });
        }

        if (!match.matched) {
            const res = {
                ok: false,
                accepted: false,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId,
                spellId: null,
                slotIndex: null,
                slotSource: slotSnapshot.source,
                reason: match.reason,
                clientLatencyMs,
                serverProcessedMs: nowFn() - now,
            };
            recordShadow({ playerId: pid, ...res, at: now });
            return respond(res);
        }

        // Modo sombra padrão (`speechCastEnabled: false`): APENAS loga e responde, nunca conjura nem debita mana.
        if (!castEnabled) {
            const res = {
                ok: true,
                accepted: true,
                cast: false,
                mode: 'shadow',
                speechId: match.speechId,
                spellId: match.slot.spellId,
                spellName: match.slot.name,
                slotIndex: match.slot.slotIndex,
                slotSource: slotSnapshot.source,
                reason: 'shadow_log_only',
                clientLatencyMs,
                serverProcessedMs: nowFn() - now,
            };
            recordShadow({ playerId: pid, ...res, at: now });
            return respond(res);
        }

        // Modo conjuração ativa: checar cooldown global curto.
        const gcdMs = Math.max(0, Number(cfg.globalCooldownMs) || 1200);
        const gcdUntil = Number(globalCooldownByPlayer.get(pid) || 0);
        if (gcdMs > 0 && gcdUntil > now) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: 'cast',
                speechId: match.speechId,
                spellId: match.slot.spellId,
                slotIndex: match.slot.slotIndex,
                reason: 'global_cooldown',
                retryAfterMs: gcdUntil - now,
                clientLatencyMs,
                serverProcessedMs: nowFn() - now,
            });
        }

        // Debitar mana no servidor antes de disparar o cast nativo no client.
        const manaCost = Math.max(0, Number(match.slot.manaCost) || 0);
        const debit = await debitMana(player, manaCost);
        if (!debit.ok) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: 'cast',
                speechId: match.speechId,
                spellId: match.slot.spellId,
                slotIndex: match.slot.slotIndex,
                reason: debit.reason || 'insufficient_mana',
                clientLatencyMs,
                serverProcessedMs: nowFn() - now,
            });
        }

        if (gcdMs > 0) {
            globalCooldownByPlayer.set(pid, now + gcdMs);
        }

        const requestId = `vcast-${pid}-${castSeq++}`;
        const pending = {
            requestId,
            player,
            speechId: match.speechId,
            spellId: match.slot.spellId,
            slotIndex: match.slot.slotIndex,
            debitedMana: debit.debited,
            creditUsed: debit.creditUsed,
            createdAt: now,
            settled: false,
            timer: null,
        };
        pendingCasts.set(requestId, pending);

        // Permite injeção de executor de cast em testes ou delegação normal ao client (`Spells.cast`).
        if (typeof deps.castDispatcher === 'function') {
            try {
                const dispatchOutcome = await deps.castDispatcher({
                    requestId,
                    player,
                    speechId: match.speechId,
                    spellId: match.slot.spellId,
                    slotIndex: match.slot.slotIndex,
                });
                if (!dispatchOutcome || dispatchOutcome.ok !== true) {
                    const fizzle = await fizzleAndRefund(pending, String(dispatchOutcome?.reason || 'dispatch_failed'));
                    return respond({
                        ok: false,
                        accepted: false,
                        cast: false,
                        fizzled: true,
                        mode: 'cast',
                        requestId,
                        speechId: match.speechId,
                        spellId: match.slot.spellId,
                        slotIndex: match.slot.slotIndex,
                        reason: fizzle?.reason || 'dispatch_failed',
                        refund: fizzle?.refund || null,
                        clientLatencyMs,
                        serverProcessedMs: nowFn() - now,
                    });
                }
                pending.settled = true;
                pendingCasts.delete(requestId);
                return respond({
                    ok: true,
                    accepted: true,
                    cast: true,
                    mode: 'cast',
                    requestId,
                    speechId: match.speechId,
                    spellId: match.slot.spellId,
                    spellName: match.slot.name,
                    slotIndex: match.slot.slotIndex,
                    debitedMana: debit.debited,
                    creditUsed: debit.creditUsed,
                    manaRemaining: debit.remaining,
                    clientLatencyMs,
                    serverProcessedMs: nowFn() - now,
                });
            } catch (error) {
                const fizzle = await fizzleAndRefund(pending, error instanceof Error ? error.message : 'dispatch_exception');
                return respond({
                    ok: false,
                    accepted: false,
                    cast: false,
                    fizzled: true,
                    mode: 'cast',
                    requestId,
                    speechId: match.speechId,
                    spellId: match.slot.spellId,
                    slotIndex: match.slot.slotIndex,
                    reason: fizzle?.reason || 'dispatch_exception',
                    refund: fizzle?.refund || null,
                    clientLatencyMs,
                    serverProcessedMs: nowFn() - now,
                });
            }
        }

        const ackTimeoutMs = Math.max(400, Number(cfg.castAckTimeoutMs) || 2500);
        pending.timer = setTimeout(() => {
            void fizzleAndRefund(pending, 'cast_ack_timeout');
        }, ackTimeoutMs);
        pending.timer.unref?.();

        try {
            player.emit?.('viccs:voice:castExecute', JSON.stringify({
                requestId,
                speechId: match.speechId,
                spellId: match.slot.spellId,
                spellName: match.slot.name,
                slotIndex: match.slot.slotIndex,
                debitedMana: debit.debited,
            }));
        } catch (error) {
            const fizzle = await fizzleAndRefund(pending, error instanceof Error ? error.message : 'emit_failed');
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                fizzled: true,
                mode: 'cast',
                requestId,
                reason: fizzle?.reason || 'emit_failed',
                refund: fizzle?.refund || null,
            });
        }

        return {
            ok: true,
            accepted: true,
            pending: true,
            cast: true,
            mode: 'cast',
            requestId,
            speechId: match.speechId,
            spellId: match.slot.spellId,
            slotIndex: match.slot.slotIndex,
            debitedMana: debit.debited,
            creditUsed: debit.creditUsed,
        };
    }

    function forgetPlayer(player) {
        const pid = playerKey(player);
        globalCooldownByPlayer.delete(pid);
        windowByPlayer.delete(pid);
        refundCreditLedger.delete(pid);
        for (const [reqId, pending] of pendingCasts.entries()) {
            if (playerKey(pending.player) === pid) {
                if (pending.timer) clearTimeout(pending.timer);
                pendingCasts.delete(reqId);
            }
        }
    }

    function stop() {
        if (stopped) return;
        stopped = true;
        for (const pending of pendingCasts.values()) {
            if (pending.timer) clearTimeout(pending.timer);
        }
        pendingCasts.clear();
        globalCooldownByPlayer.clear();
        windowByPlayer.clear();
        refundCreditLedger.clear();
    }

    return Object.freeze({
        handleIncantation,
        settleCastResult,
        syncSlotsToPlayer,
        forgetPlayer,
        stop,
        getClientConfig,
        getShadowLog: () => [...shadowLog],
        getRefundCredit: (player) => round2(refundCreditLedger.get(playerKey(player)) || 0),
        status: () => ({
            resource: RESOURCE_NAME,
            version: RESOURCE_VERSION,
            stopped,
            speechCastEnabled: isCastModeEnabled(cfg),
            mode: isCastModeEnabled(cfg) ? 'cast' : 'shadow',
            supportedIncantations: SPEECH_INCANTATIONS_1_19_3.length,
            pendingCasts: pendingCasts.size,
            shadowLogCount: shadowLog.length,
            uptimeMs: nowFn() - startedAt,
        }),
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        RESOURCE_NAME,
        RESOURCE_VERSION,
        MAX_NATIVE_SLOTS,
        SPEECH_INCANTATIONS_1_19_3,
        SPEECH_SPOKEN_PHRASES_1_19_3,
        ACCIO_TO_SPEECH_ALIAS,
        isCastModeEnabled,
        extractSpellSlug,
        mapSpellIdToSpeechId,
        crossReferenceCatalog,
        resolvePlayerSpellSlots,
        resolveIncantationMatch,
        createVoiceServer,
    };
}

// ── Runtime ArcaneMP (executado apenas pelo host do servidor) ──────────
if (typeof Events !== 'undefined' && typeof Exports !== 'undefined' && typeof Imports !== 'undefined') {
    const safeImport = (name) => {
        try { return Imports.get(name); } catch (_) { return null; }
    };

    const Hmp = safeImport('hmp-lib');
    const HmpSpells = safeImport('hmp-spells');
    const ViccsCore = safeImport('viccs-core');
    const logger = Hmp?.logger?.create ? Hmp.logger.create(RESOURCE_NAME) : console;

    let runtimeConfig = defaultConfig;
    try {
        if (ViccsCore?.config?.load) {
            runtimeConfig = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
        }
    } catch (error) {
        logger.warn?.(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    }

    const getDynamicApi = (name) => {
        try {
            if (ViccsCore?.ecosystem?.getApi) return ViccsCore.ecosystem.getApi(name) || safeImport(name);
            if (ViccsCore?.safeImport) return ViccsCore.safeImport(name) || safeImport(name);
        } catch (_) {}
        return safeImport(name);
    };

    const service = createVoiceServer({
        config: runtimeConfig,
        logger,
        get viccsSpells() { return getDynamicApi('viccs-spells'); },
        get hmpSpells() { return HmpSpells || getDynamicApi('hmp-spells'); },
        get needs() { return getDynamicApi('viccs-needs'); },
    });

    Exports.register('status', service.status);
    Exports.register('voice', service);

    Events.onClient('viccs:voice:ready', (player) => {
        void service.syncSlotsToPlayer(player);
    });
    Events.onClient('viccs:voice:refresh', (player) => {
        void service.syncSlotsToPlayer(player);
    });
    Events.onClient('viccs:voice:incantation', (player, raw) => {
        void service.handleIncantation(player, raw);
    });
    Events.onClient('viccs:voice:castResult', (player, raw) => {
        void service.settleCastResult(player, raw);
    });

    Events.on('viccs:spells:updated', (payload) => {
        const pid = Number(payload?.playerId);
        if (!Number.isSafeInteger(pid) || typeof PlayerManager === 'undefined') return;
        const player = PlayerManager.getById?.(pid) || PlayerManager.getAll?.()?.find((p) => Number(p?.id) === pid);
        if (player) void service.syncSlotsToPlayer(player);
    });
    Events.on('hmp:character:loaded', (payload) => {
        const player = payload?.session?.player;
        if (player) void service.syncSlotsToPlayer(player);
    });
    Events.on('playerDisconnect', (player) => {
        if (player) service.forgetPlayer(player);
    });
    Events.on('chatCommand', (player, _msg, rawCmd, rawArgs) => {
        if (String(rawCmd || '').toLowerCase() !== 'voice') return;
        const sub = String(Array.isArray(rawArgs) ? (rawArgs[0] || 'panel') : 'panel').toLowerCase();
        if (sub === 'status') {
            const st = service.status();
            player.sendChat?.(`[Voz] modo=${st.mode} | speechCastEnabled=${st.speechCastEnabled} | incantations=${st.supportedIncantations}`);
            return;
        }
        player.emit?.('viccs:voice:toggle', JSON.stringify({ practice: sub === 'practice' }));
    });
    Events.on('resourceStop', (name) => {
        if (!name || name === RESOURCE_NAME) service.stop();
    });

    const st = service.status();
    logger.info?.(`[viccs-voice] PoC pronta | modo=${st.mode} | cast=${st.speechCastEnabled} | incantations=${st.supportedIncantations}`);
}
