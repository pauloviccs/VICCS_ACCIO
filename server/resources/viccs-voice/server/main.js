// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Voice Casting (Server-Authoritative) — Server
// Arquivo: server/main.js
//
// Usa EXCLUSIVAMENTE os IDs reais de Speech.incantations() do
// ArcaneMP 1.20.0 (21 IDs, reconhecimento local via sherpa-onnx).
// `speechCastEnabled` / `cast` controlam o modo ativo vs. sombra.
// Rollback rápido: defina ambos como `false` em config/default.json.
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');

const RESOURCE_NAME = 'viccs-voice';
const RESOURCE_VERSION = '0.1.0';
const DEFAULT_RUNTIME_VERSION = '1.20.3';
const MAX_NATIVE_SLOTS = 4;
const DEFAULT_CALIBRATION_TARGET_HITS = 3;
const METADATA_KEY_DEVICE = 'viccs.voice.device';
const METADATA_KEY_CALIBRATION = 'viccs.voice.calibration';
const METADATA_KEY_PTT_KEY = 'viccs.voice.pttKey';
const DEFAULT_PTT_KEY = 'v';

// Conflitos reservados no ecossistema VICCS Accio — nunca aplicar em silêncio.
const RESERVED_PTT_CONFLICTS = Object.freeze({
    f5: 'Empunhar / guardar a varinha',
    f8: 'Silenciar / ativar microfone (Mute)',
    f9: 'Tecla reservada do ArcaneMP (1.20.3)',
    f11: 'Abrir / fechar o painel de diagnóstico de voz',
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

// Nomes de tecla aceitos pela ArcaneMPClient.dll 1.20.3 (exclui wheelup/wheeldown e f9).
const SUPPORTED_NAMED_KEYS_1_20_3 = new Set([
    'minus', 'equals', 'leftbracket', 'rightbracket', 'backslash',
    'semicolon', 'quote', 'backquote', 'comma', 'period', 'slash', 'intlbackslash',
    'numpadadd', 'numpadsubtract', 'numpadmultiply', 'numpaddivide', 'numpaddecimal', 'numpadenter',
    'capslock', 'space', 'tab', 'escape', 'enter', 'backspace',
    'shift', 'lshift', 'rshift', 'ctrl', 'lctrl', 'rctrl', 'alt', 'lalt', 'ralt',
    'insert', 'delete', 'home', 'end', 'pageup', 'pagedown',
    'up', 'down', 'left', 'right',
]);

const KEY_ALIASES_1_20_3 = Object.freeze({
    esc: 'escape',
    ' ': 'space',
    mouseleft: 'mouse1',
    leftmousebutton: 'mouse1',
    mouseright: 'mouse2',
    rightmousebutton: 'mouse2',
    mousemiddle: 'mouse3',
    middlemousebutton: 'mouse3',
    thumbmousebutton: 'mouse4',
    xbutton1: 'mouse4',
    mouseback: 'mouse4',
    thumbmousebutton2: 'mouse5',
    xbutton2: 'mouse5',
    mouseforward: 'mouse5',
    equal: 'equals',
    bracketleft: 'leftbracket',
    bracketright: 'rightbracket',
    grave: 'backquote',
    control: 'ctrl',
    lcontrol: 'lctrl',
    rcontrol: 'rctrl',
    leftctrl: 'lctrl',
    rightctrl: 'rctrl',
    leftshift: 'lshift',
    rightshift: 'rshift',
    leftalt: 'lalt',
    rightalt: 'ralt',
    add: 'numpadadd',
    subtract: 'numpadsubtract',
    multiply: 'numpadmultiply',
    divide: 'numpaddivide',
    decimal: 'numpaddecimal',
    return: 'enter',
    del: 'delete',
    ins: 'insert',
    pgup: 'pageup',
    pgdn: 'pagedown',
});

function normalizePttKey(raw) {
    const k = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
    if (!k) return '';
    // Rejeita explicitamente rolagem do mouse e F9 na ArcaneMP 1.20.3
    if (k === 'wheelup' || k === 'wheeldown' || k === 'mousewheelup' || k === 'mousewheeldown' || k === 'f9') {
        return '';
    }
    const mapped = KEY_ALIASES_1_20_3[k] || k;
    if (mapped === 'f9' || mapped === 'wheelup' || mapped === 'wheeldown') return '';
    if (/^[a-z0-9]$/.test(mapped)) return mapped;
    if (/^f([1-8]|1[0-2])$/.test(mapped)) return mapped;
    if (/^mouse[1-5]$/.test(mapped)) return mapped;
    if (/^numpad[0-9]$/.test(mapped)) return mapped;
    if (/^num[0-9]$/.test(mapped)) return mapped;
    if (SUPPORTED_NAMED_KEYS_1_20_3.has(mapped)) return mapped;
    return '';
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
            error: `Conflito: ${key.toUpperCase()} já está em uso para "${reason}". Escolha outra tecla ou botão.`,
        };
    }
    return { ok: true, key, conflict: null, error: null };
}

// Lista pública de feitiços CALIBRÁVEIS e CONJURÁVEIS por voz (18 feitiços, todos nativeCastable: true).
// Regra fechada do Accio: calibrável/conjurável por voz = APRENDIDO (equipado nos 4 slots ou não).
// Os 4 slots rápidos (1–4) são atalhos, não porteira.
// Excluídos (nativeCastable: false — usados de forma convencional): Expulso, Protego, Revelio, Oppugno.
// Equipáveis fora da voz por design (sem inventar fala):
//   - Disillusionment (incantation: "none")
//   - Transformation  (incantation: "none")
//   - Firestorm       (incantation: "Incendio" — colide com Incendio, sem ID próprio no keyword spotter 1.20.0)
const SPEECH_INCANTATIONS_1_20_0 = Object.freeze([
    'Accio',
    'ArrestoMomentum',
    'AvadaKedavra',
    'Bombarda',
    'Confringo',
    'Crucio',
    'Depulso',
    'Descendo',
    'Diffindo',
    'Expelliarmus',
    'Flipendo',
    'Glacius',
    'Imperius',
    'Incendio',
    'Levioso',
    'Lumos',
    'Reparo',
    'Wingardium',
]);

// IDs nativos do binário ArcaneMP 1.20.0 excluídos da calibração/equipagem (nativeCastable: false no Accio).
const EXCLUDED_NON_EQUIPPABLE_SPEECH_IDS = Object.freeze([
    'Expulso',
    'Protego',
    'Revelio',
    'Oppugno',
]);
const EXCLUDED_NON_EQUIPPABLE_SET = new Set(EXCLUDED_NON_EQUIPPABLE_SPEECH_IDS.map((id) => id.toLowerCase()));

// Transporte interno do binário ArcaneMP 1.20.0 (fronteira de baixo nível):
// Ao ouvir "bombarda", o keyword spotter 1.20.0 emite `{ id: "Expulso" }`.
// Traduzimos estritamente para o feitiço equipável `Bombarda` — `Expulso` nunca é exposto nem calibrável.
const NATIVE_SPEECH_TRANSPORT_BY_SPELL = Object.freeze({
    Bombarda: 'Expulso',
});
const NATIVE_EVENT_TO_EQUIPPABLE_SPELL = Object.freeze({
    expulso: 'Bombarda',
});

const SPEECH_INCANTATIONS_SET = new Set(SPEECH_INCANTATIONS_1_20_0);
const SPEECH_INCANTATIONS_LOWER = new Map(SPEECH_INCANTATIONS_1_20_0.map((id) => [id.toLowerCase(), id]));

// Frases faladas públicas (sem expor IDs excluídos como "expulso").
const SPEECH_SPOKEN_PHRASES_1_20_0 = Object.freeze({
    Accio: Object.freeze(['accio']),
    ArrestoMomentum: Object.freeze(['arresto momentum']),
    AvadaKedavra: Object.freeze(['avada kedavra']),
    Bombarda: Object.freeze(['bombarda']),
    Confringo: Object.freeze(['confringo']),
    Crucio: Object.freeze(['crucio']),
    Depulso: Object.freeze(['depulso']),
    Descendo: Object.freeze(['descendo']),
    Diffindo: Object.freeze(['diffindo']),
    Expelliarmus: Object.freeze(['expelliarmus']),
    Flipendo: Object.freeze(['flipendo']),
    Glacius: Object.freeze(['glacius']),
    Imperius: Object.freeze(['imperio', 'imperius']),
    Incendio: Object.freeze(['incendio']),
    Levioso: Object.freeze(['levioso']),
    Lumos: Object.freeze(['lumos']),
    Reparo: Object.freeze(['reparo']),
    Wingardium: Object.freeze(['wingardium leviosa']),
});

// Aliases públicos (vazio: Bombarda agora é o próprio ID público calibrável, sem apontar para Expulso).
const ACCIO_TO_SPEECH_ALIAS = Object.freeze({});

function unwrapSpellsApi(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.getState === 'function') return raw;
    if (raw.spells && typeof raw.spells === 'object' && typeof raw.spells.getState === 'function') return raw.spells;
    return null;
}

function normalizeIncomingSpeechId(rawId) {
    const clean = String(rawId || '').trim();
    if (!clean) return '';
    const lower = clean.toLowerCase();
    const mapped = NATIVE_EVENT_TO_EQUIPPABLE_SPELL[lower];
    if (mapped) return mapped;
    return SPEECH_INCANTATIONS_LOWER.get(lower) || clean;
}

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

function isSessionNotReadyError(error) {
    const msg = error instanceof Error ? error.message : String(error || '');
    return /does not have a ready hmp-core session|ready hmp-core session|session.*not.*ready/i.test(msg);
}

/**
 * Normaliza nomes dinâmicos de endpoints de microfone do Windows.
 * Ex.: "Microfone (3- Fifine Microphone)" -> "microfone (fifine microphone)"
 */
function normalizeDeviceKey(name) {
    return String(name || '')
        .trim()
        .replace(/\b\d+\s*-\s*/g, '')
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

function resolveRuntimeVersion(cfg = {}, explicit = null) {
    const fromExplicit = explicit !== null && explicit !== undefined ? String(explicit).trim() : '';
    if (fromExplicit) return fromExplicit;
    try {
        if (typeof Server !== 'undefined' && Server?.version) {
            const v = String(Server.version).trim();
            if (v) return v;
        }
    } catch (_) {}
    try {
        if (typeof Client !== 'undefined' && Client?.version) {
            const v = String(Client.version).trim();
            if (v) return v;
        }
    } catch (_) {}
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

function mapSpellIdToSpeechId(spellId, aliasMap = ACCIO_TO_SPEECH_ALIAS) {
    const slug = extractSpellSlug(spellId);
    if (!slug) return null;
    const lower = slug.toLowerCase();
    if (EXCLUDED_NON_EQUIPPABLE_SET.has(lower)) return null;
    const direct = SPEECH_INCANTATIONS_LOWER.get(lower);
    if (direct) return direct;

    const entries = aliasMap && typeof aliasMap === 'object' ? aliasMap : ACCIO_TO_SPEECH_ALIAS;
    for (const [key, target] of Object.entries(entries)) {
        if (String(key).trim().toLowerCase() === lower) {
            const targetLower = String(target).trim().toLowerCase();
            if (EXCLUDED_NON_EQUIPPABLE_SET.has(targetLower)) continue;
            const canonical = SPEECH_INCANTATIONS_LOWER.get(targetLower);
            if (canonical) return canonical;
        }
    }
    return null;
}

function calibrationLabelForHits(hits, target = DEFAULT_CALIBRATION_TARGET_HITS) {
    const safeTarget = Math.max(1, Number(target) || DEFAULT_CALIBRATION_TARGET_HITS);
    const n = Math.max(0, Math.min(safeTarget, Math.trunc(Number(hits) || 0)));
    if (n <= 0) return 'Não calibrado';
    if (n >= safeTarget) return 'Calibrado';
    return `${n}/${safeTarget}`;
}

/**
 * Cruza a lista real de `Speech.incantations()` (1.20.0) com um catálogo Accio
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
        const isNative = entry?.nativeCastable !== false;
        const speechId = isNative ? mapSpellIdToSpeechId(id, aliasMap) : null;
        if (speechId) {
            coveredSpeechIds.add(speechId);
            matched.push({
                accioId: id,
                name: entry?.name || id,
                accioIncantation: entry?.incantation ?? null,
                speechId,
                nativeTransportId: NATIVE_SPEECH_TRANSPORT_BY_SPELL[speechId] || speechId,
                spokenPhrases: [...(SPEECH_SPOKEN_PHRASES_1_20_0[speechId] || [])],
                viaAlias: false,
                nativeCastable: true,
                manaCost: Number(entry?.manaCost) || 0,
                cooldownSeconds: Number(entry?.cooldownSeconds) || 0,
                note: id === 'Bombarda'
                    ? 'Equipável e calibrável como Bombarda; transporte interno 1.20.0 oculto.'
                    : (id === 'Imperius'
                        ? 'Reconhecido como "imperio" ou "imperius".'
                        : (id === 'Wingardium'
                            ? 'Reconhecido como "wingardium leviosa".'
                            : null)),
            });
        } else {
            const note = !isNative
                ? 'Não equipável nos 4 slots (nativeCastable: false) — usado de forma convencional, fora da voz.'
                : (id === 'Firestorm'
                    ? 'Equipável sem ID próprio em Speech.incantations(); compartilha incantation="Incendio" (fora da voz por design).'
                    : (String(entry?.incantation || '').toLowerCase() === 'none'
                        ? 'Equipável sem encantamento falado definido (incantation: "none") — fora da voz por design.'
                        : 'Ausente em Speech.incantations() do binário ArcaneMP 1.20.0.'));
            unsupported.push({
                accioId: id,
                name: entry?.name || id,
                accioIncantation: entry?.incantation ?? null,
                nativeCastable: isNative,
                note,
            });
        }
    }

    const speechOnly = SPEECH_INCANTATIONS_1_20_0.filter((sid) => !coveredSpeechIds.has(sid));
    return {
        speechTotal: SPEECH_INCANTATIONS_1_20_0.length,
        catalogTotal: list.length,
        matched,
        unsupported,
        speechOnly,
    };
}

function emptySlotList(cap) {
    return Array.from({ length: cap }, (_, i) => ({
        slotIndex: i,
        spellId: null,
        name: null,
        speechId: null,
        spokenPhrases: [],
        learned: false,
        equipped: false,
        nativeCastable: false,
        manaCost: 0,
        cooldownEndsAt: 0,
    }));
}

function buildEmptyVoiceSpellList(catalogByLower = new Map()) {
    return SPEECH_INCANTATIONS_1_20_0.map((speechId) => {
        const lower = speechId.toLowerCase();
        const cat = catalogByLower.get(lower) || null;
        return {
            spellId: cat?.id || speechId,
            name: cat?.name || speechId,
            speechId,
            nativeTransportId: NATIVE_SPEECH_TRANSPORT_BY_SPELL[speechId] || speechId,
            spokenPhrases: [...(SPEECH_SPOKEN_PHRASES_1_20_0[speechId] || [])],
            learned: false,
            equipped: false,
            slotIndex: null,
            nativeCastable: true,
            manaCost: cat ? Math.max(0, Number(cat.manaCost) || 0) : 0,
            cooldownEndsAt: 0,
        };
    });
}

function readCooldownEndsAt(state, spellId, spellLower) {
    if (!state || typeof state !== 'object') return 0;
    const cds = state.cooldowns;
    if (cds && typeof cds === 'object') {
        const raw = cds[spellId] ?? cds[spellLower];
        if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
        if (raw && typeof raw === 'object') {
            const val = Number(raw.endsAt ?? raw.cooldownEndsAt ?? raw.until ?? 0);
            if (Number.isFinite(val)) return val;
        }
    }
    if (Array.isArray(state.learned)) {
        const hit = state.learned.find((s) => s && typeof s === 'object' && extractSpellSlug(s.id).toLowerCase() === spellLower);
        if (hit) {
            const val = Number(hit.cooldownEndsAt ?? hit.until ?? 0);
            if (Number.isFinite(val) && val > 0) return val;
        }
    }
    return 0;
}

/**
 * Resolve o estado de feitiços aprendidos (lista pública `voiceSpells` dos 18 feitiços)
 * e os 4 slots rápidos equipados (0..3) a partir do contrato real de `viccs-spells`
 * (`getState(player)`) ou degradação graciosa para `hmp-spells`.
 */
async function resolvePlayerSpellSlots(player, deps = {}, maxSlots = MAX_NATIVE_SLOTS) {
    const cap = Math.max(1, Math.min(MAX_NATIVE_SLOTS, Number(maxSlots) || MAX_NATIVE_SLOTS));
    const aliasMap = deps.aliasMap || ACCIO_TO_SPEECH_ALIAS;
    const core = deps.core || null;
    const sessionReady = core?.sessions?.isReady ? Boolean(core.sessions.isReady(player)) : true;

    const viccsSpells = unwrapSpellsApi(deps.viccsSpells);
    if (viccsSpells) {
        try {
            const state = await viccsSpells.getState(player);
            if (state && (Array.isArray(state.slots) || Array.isArray(state.learned))) {
                const catalogByLower = new Map();
                const catalogManaById = new Map();
                const catalogNativeById = new Map();
                if (typeof viccsSpells.getCatalog === 'function') {
                    try {
                        const cat = viccsSpells.getCatalog();
                        if (Array.isArray(cat)) {
                            for (const c of cat) {
                                const cid = extractSpellSlug(c?.id).toLowerCase();
                                if (!cid) continue;
                                catalogByLower.set(cid, {
                                    id: extractSpellSlug(c.id),
                                    name: c.name || extractSpellSlug(c.id),
                                    manaCost: Math.max(0, Number(c?.manaCost) || 0),
                                    nativeCastable: c?.nativeCastable !== false,
                                });
                                catalogManaById.set(cid, Math.max(0, Number(c?.manaCost) || 0));
                                catalogNativeById.set(cid, c?.nativeCastable !== false);
                            }
                        }
                    } catch (_) {}
                }
                const learnedByLower = new Map();
                for (const s of (Array.isArray(state.learned) ? state.learned : [])) {
                    const slug = extractSpellSlug(typeof s === 'string' ? s : s?.id);
                    const lower = slug.toLowerCase();
                    if (!lower) continue;
                    learnedByLower.set(lower, typeof s === 'object' && s ? s : { id: slug });
                }
                const learnedSet = new Set(learnedByLower.keys());
                const rawSlots = Array.isArray(state.slots) ? state.slots : [];
                const slots = [];
                const equippedSlotByLower = new Map();
                for (let i = 0; i < cap; i++) {
                    const slot = rawSlots[i];
                    const spellId = slot && !slot.empty ? extractSpellSlug(slot.spellId || slot.id) : null;
                    if (!spellId) {
                        slots.push({ slotIndex: i, spellId: null, name: null, speechId: null, spokenPhrases: [], learned: false, equipped: false, nativeCastable: false, manaCost: 0, cooldownEndsAt: 0 });
                        continue;
                    }
                    const spellLower = spellId.toLowerCase();
                    const isNative = slot.nativeCastable !== undefined
                        ? slot.nativeCastable !== false
                        : (catalogNativeById.has(spellLower) ? catalogNativeById.get(spellLower) : true);
                    const learned = learnedSet.has(spellLower);
                    const speechId = (learned && isNative) ? mapSpellIdToSpeechId(spellId, aliasMap) : null;
                    const slotMana = Number(slot.manaCost);
                    const manaCost = Number.isFinite(slotMana) && slotMana > 0
                        ? slotMana
                        : (catalogManaById.get(spellLower) || 0);
                    const cdEndsAt = Number(slot.cooldownEndsAt) || 0;
                    if (!equippedSlotByLower.has(spellLower)) {
                        equippedSlotByLower.set(spellLower, { slotIndex: i, manaCost, cooldownEndsAt: cdEndsAt, name: slot.name || spellId });
                    }
                    slots.push({
                        slotIndex: i,
                        spellId,
                        name: slot.name || spellId,
                        speechId,
                        nativeTransportId: speechId ? (NATIVE_SPEECH_TRANSPORT_BY_SPELL[speechId] || speechId) : null,
                        spokenPhrases: speechId ? [...(SPEECH_SPOKEN_PHRASES_1_20_0[speechId] || [])] : [],
                        learned,
                        equipped: true,
                        nativeCastable: isNative,
                        manaCost,
                        cooldownEndsAt: cdEndsAt,
                    });
                }

                // Lista autoritativa dos 18 feitiços públicos de voz (aprendido = elegível, equipado ou não).
                const voiceSpells = SPEECH_INCANTATIONS_1_20_0.map((speechId) => {
                    const lower = speechId.toLowerCase();
                    const cat = catalogByLower.get(lower) || null;
                    const learnedObj = learnedByLower.get(lower) || null;
                    const eq = equippedSlotByLower.get(lower) || null;
                    const learnedMana = Number(learnedObj?.manaCost);
                    const manaCost = eq?.manaCost > 0
                        ? eq.manaCost
                        : (Number.isFinite(learnedMana) && learnedMana > 0
                            ? learnedMana
                            : (catalogManaById.get(lower) || 0));
                    const isNative = learnedObj?.nativeCastable !== undefined
                        ? learnedObj.nativeCastable !== false
                        : (cat ? cat.nativeCastable !== false : true);
                    const learned = learnedSet.has(lower);
                    const cooldownEndsAt = Math.max(
                        eq?.cooldownEndsAt || 0,
                        readCooldownEndsAt(state, cat?.id || speechId, lower),
                    );
                    return {
                        spellId: cat?.id || learnedObj?.id || speechId,
                        name: eq?.name || learnedObj?.name || cat?.name || speechId,
                        speechId,
                        nativeTransportId: NATIVE_SPEECH_TRANSPORT_BY_SPELL[speechId] || speechId,
                        spokenPhrases: [...(SPEECH_SPOKEN_PHRASES_1_20_0[speechId] || [])],
                        learned,
                        equipped: Boolean(eq),
                        slotIndex: eq ? eq.slotIndex : null,
                        nativeCastable: isNative,
                        manaCost,
                        cooldownEndsAt,
                    };
                });

                return { source: 'viccs-spells', degraded: false, slots, voiceSpells };
            }
        } catch (error) {
            if (isSessionNotReadyError(error)) {
                deps.logger?.debug?.(`[viccs-voice] Sessão hmp-core ainda não pronta ao ler viccs-spells.`);
            } else {
                deps.logger?.warn?.(`[viccs-voice] Falha ao ler viccs-spells: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
    }

    const hmpSpells = deps.hmpSpells || null;
    if (hmpSpells?.policy?.resolve) {
        if (!sessionReady) {
            deps.logger?.debug?.(`[viccs-voice] Sessão hmp-core ainda não pronta; adiando leitura de hmp-spells.`);
            return { source: 'pending_session', degraded: true, slots: emptySlotList(cap), voiceSpells: buildEmptyVoiceSpellList() };
        }
        try {
            const res = await hmpSpells.policy.resolve(player);
            const unlockSet = new Set(
                (Array.isArray(res?.policy?.unlockSpells) ? res.policy.unlockSpells : [])
                    .map((lock) => extractSpellSlug(lock).toLowerCase())
                    .filter(Boolean),
            );
            const loadout0 = Array.isArray(res?.assignments?.[0]) ? res.assignments[0] : [];
            const slots = [];
            const equippedIdxByLower = new Map();
            for (let i = 0; i < cap; i++) {
                const rawRef = loadout0[i] || null;
                const spellId = rawRef ? extractSpellSlug(rawRef) : null;
                if (!spellId) {
                    slots.push({ slotIndex: i, spellId: null, name: null, speechId: null, spokenPhrases: [], learned: false, equipped: false, nativeCastable: false, manaCost: 0, cooldownEndsAt: 0 });
                    continue;
                }
                const resolvedLock = hmpSpells.catalog?.resolve ? extractSpellSlug(hmpSpells.catalog.resolve(spellId)) : spellId;
                const learned = unlockSet.has(spellId.toLowerCase()) || unlockSet.has(String(resolvedLock).toLowerCase());
                const speechId = learned ? mapSpellIdToSpeechId(spellId, aliasMap) : null;
                if (!equippedIdxByLower.has(spellId.toLowerCase())) equippedIdxByLower.set(spellId.toLowerCase(), i);
                slots.push({
                    slotIndex: i,
                    spellId,
                    name: spellId,
                    speechId,
                    spokenPhrases: speechId ? [...(SPEECH_SPOKEN_PHRASES_1_20_0[speechId] || [])] : [],
                    learned,
                    equipped: true,
                    nativeCastable: true,
                    manaCost: 0,
                    cooldownEndsAt: 0,
                });
            }
            const voiceSpells = SPEECH_INCANTATIONS_1_20_0.map((speechId) => {
                const lower = speechId.toLowerCase();
                const resolvedLock = hmpSpells.catalog?.resolve ? extractSpellSlug(hmpSpells.catalog.resolve(speechId)) : speechId;
                const learned = unlockSet.has(lower) || unlockSet.has(String(resolvedLock).toLowerCase());
                const eqIdx = equippedIdxByLower.has(lower) ? equippedIdxByLower.get(lower) : null;
                return {
                    spellId: speechId,
                    name: speechId,
                    speechId,
                    nativeTransportId: NATIVE_SPEECH_TRANSPORT_BY_SPELL[speechId] || speechId,
                    spokenPhrases: [...(SPEECH_SPOKEN_PHRASES_1_20_0[speechId] || [])],
                    learned,
                    equipped: eqIdx !== null,
                    slotIndex: eqIdx,
                    nativeCastable: true,
                    manaCost: 0,
                    cooldownEndsAt: 0,
                };
            });
            return { source: 'hmp-spells', degraded: true, slots, voiceSpells };
        } catch (error) {
            if (isSessionNotReadyError(error)) {
                deps.logger?.debug?.(`[viccs-voice] Sessão hmp-core ainda não pronta ao ler hmp-spells.`);
                return { source: 'pending_session', degraded: true, slots: emptySlotList(cap), voiceSpells: buildEmptyVoiceSpellList() };
            }
            deps.logger?.warn?.(`[viccs-voice] Falha ao ler hmp-spells: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    return {
        source: 'unavailable',
        degraded: true,
        slots: emptySlotList(cap),
        voiceSpells: buildEmptyVoiceSpellList(),
    };
}

/**
 * Resolve qual feitiço público de voz (dentre os 18) corresponde ao `speechId` ouvido.
 * Regra fechada: calibrável/conjurável por voz = APRENDIDO (equipado nos 4 slots ou não).
 * Slots rápidos são atalho, não porteira.
 */
function resolveIncantationMatch(speechId, slots = [], preferencesMap = defaultConfig.speechIdToAccioPreferences, voiceSpells = null) {
    const normalized = normalizeIncomingSpeechId(speechId);
    const cleanSpeech = SPEECH_INCANTATIONS_LOWER.get(normalized.toLowerCase());
    if (!cleanSpeech) {
        return { matched: false, reason: 'unsupported_incantation', speechId: String(speechId || ''), equipped: false, slotIndex: null };
    }

    if (Array.isArray(voiceSpells) && voiceSpells.length > 0) {
        const entry = voiceSpells.find(
            (v) => v && String(v.speechId || '').toLowerCase() === cleanSpeech.toLowerCase(),
        );
        if (!entry || entry.nativeCastable === false) {
            return { matched: false, reason: 'unsupported_incantation', speechId: cleanSpeech, equipped: false, slotIndex: null };
        }
        if (entry.learned !== true) {
            return {
                matched: false,
                reason: 'not_learned',
                speechId: cleanSpeech,
                spellId: entry.spellId || cleanSpeech,
                equipped: false,
                slotIndex: null,
            };
        }
        const hasValidSlot = entry.slotIndex !== null
            && entry.slotIndex !== undefined
            && entry.slotIndex !== ''
            && Number.isInteger(Number(entry.slotIndex))
            && Number(entry.slotIndex) >= 0
            && Number(entry.slotIndex) < MAX_NATIVE_SLOTS;
        const eqIdx = hasValidSlot ? Number(entry.slotIndex) : null;
        return {
            matched: true,
            speechId: cleanSpeech,
            slot: { ...entry, slotIndex: eqIdx, equipped: eqIdx !== null },
            equipped: eqIdx !== null,
            slotIndex: eqIdx,
        };
    }

    // Compatibilidade caso um chamador legado passe apenas `slots`
    const candidates = (Array.isArray(slots) ? slots : []).filter(
        (s) => s
            && s.learned === true
            && s.nativeCastable !== false
            && s.speechId === cleanSpeech,
    );
    if (!candidates.length) {
        return { matched: false, reason: 'not_learned', speechId: cleanSpeech, equipped: false, slotIndex: null };
    }

    const pickSlot = (picked) => {
        const hasValidSlot = picked?.slotIndex !== null
            && picked?.slotIndex !== undefined
            && picked?.slotIndex !== ''
            && Number.isInteger(Number(picked.slotIndex))
            && Number(picked.slotIndex) >= 0
            && Number(picked.slotIndex) < MAX_NATIVE_SLOTS;
        const eqIdx = hasValidSlot ? Number(picked.slotIndex) : null;
        return {
            matched: true,
            speechId: cleanSpeech,
            slot: { ...picked, slotIndex: eqIdx, equipped: eqIdx !== null },
            equipped: eqIdx !== null,
            slotIndex: eqIdx,
        };
    };

    if (candidates.length === 1) {
        return pickSlot(candidates[0]);
    }

    const prefs = Array.isArray(preferencesMap?.[cleanSpeech]) ? preferencesMap[cleanSpeech] : [];
    for (const pref of prefs) {
        const hit = candidates.find((c) => String(c.spellId || '').toLowerCase() === String(pref).toLowerCase());
        if (hit) return pickSlot(hit);
    }
    const nativeFirst = candidates.find((c) => c.nativeCastable !== false);
    return pickSlot(nativeFirst || candidates[0]);
}

function createVoiceServer(deps = {}) {
    const cfg = {
        ...defaultConfig,
        ...(deps.config || {}),
        filters: { ...(defaultConfig.filters || {}), ...(deps.config?.filters || {}) },
        practice: { ...(defaultConfig.practice || {}), ...(deps.config?.practice || {}) },
        castAnimation: { ...(defaultConfig.castAnimation || {}), ...(deps.config?.castAnimation || {}) },
    };
    const nowFn = typeof deps.now === 'function' ? deps.now : () => Date.now();
    const logger = deps.logger || { info() {}, warn() {}, debug() {}, error() {} };
    const startedAt = nowFn();
    const calibrationTarget = Math.max(1, Math.trunc(Number(cfg.practice?.targetHits) || DEFAULT_CALIBRATION_TARGET_HITS));

    const globalCooldownByPlayer = new Map();
    const windowByPlayer = new Map();
    const lastSpeechAtByPlayer = new Map();
    const pendingCasts = new Map();
    const inFlightCastByPlayer = new Set();
    const refundCreditLedger = new Map();
    const memoryDeviceStore = new Map();
    const memoryCalibrationStore = new Map();
    const memoryPttKeyStore = new Map();
    const shadowLog = [];
    const MAX_SHADOW_LOG = 50;
    let castSeq = 1;
    let stopped = false;

    function getRuntimeVersion() {
        return resolveRuntimeVersion(cfg, deps.runtimeVersion);
    }

    function playerKey(player) {
        return Number(player?.id ?? 0);
    }

    function getNeedsApi() {
        const raw = deps.needs;
        if (!raw || typeof raw !== 'object') return null;
        return raw.needs && typeof raw.needs === 'object' ? raw.needs : raw;
    }

    function getCoreApi() {
        return deps.core || null;
    }

    function isCoreSessionReady(player) {
        const core = getCoreApi();
        if (!core?.sessions?.isReady) return true;
        try { return Boolean(core.sessions.isReady(player)); } catch (_) { return false; }
    }

    function getIdentityIds(player) {
        const core = getCoreApi();
        const pid = playerKey(player);
        let charId = null;
        let accountId = null;
        if (core) {
            const ready = !core.sessions?.isReady || isCoreSessionReady(player);
            if (ready) {
                try {
                    const session = core.sessions?.get?.(player);
                    if (session?.character?.id) charId = Number(session.character.id);
                    if (session?.account?.id) accountId = Number(session.account.id);
                } catch (_) {}
                try {
                    const activeChar = core.characters?.active?.(player);
                    if (activeChar?.id && !charId) charId = Number(activeChar.id);
                    if (activeChar?.accountId && !accountId) accountId = Number(activeChar.accountId);
                } catch (_) {}
            }
        }
        if (!charId && player?.characterId) charId = Number(player.characterId);
        if (!accountId && player?.accountId) accountId = Number(player.accountId);
        return { pid, charId: charId || null, accountId: accountId || null };
    }

    function deviceMemoryKey(player) {
        const { pid, charId, accountId } = getIdentityIds(player);
        if (accountId) return `account:${accountId}`;
        if (charId) return `char:${charId}`;
        return `player:${pid}`;
    }

    function calibrationMemoryKey(player) {
        const { pid, charId, accountId } = getIdentityIds(player);
        if (charId) return `char:${charId}`;
        if (accountId) return `account:${accountId}`;
        return `player:${pid}`;
    }

    async function readMetadata(player, key, prefer = 'character') {
        const core = getCoreApi();
        const meta = core?.metadata || null;
        const { charId, accountId } = getIdentityIds(player);
        if (meta) {
            try {
                if (prefer === 'account') {
                    if (accountId && typeof meta.getAccount === 'function') {
                        const val = await meta.getAccount(accountId, key);
                        if (val !== undefined) return val;
                    }
                    if (charId && typeof meta.getCharacter === 'function') {
                        const val = await meta.getCharacter(charId, key);
                        if (val !== undefined) return val;
                    }
                } else {
                    if (charId && typeof meta.getCharacter === 'function') {
                        const val = await meta.getCharacter(charId, key);
                        if (val !== undefined) return val;
                    }
                    if (accountId && typeof meta.getAccount === 'function') {
                        const val = await meta.getAccount(accountId, key);
                        if (val !== undefined) return val;
                    }
                }
                if (typeof meta.get === 'function') {
                    const val = await meta.get(player, key);
                    if (val !== undefined) return val;
                }
            } catch (error) {
                if (isSessionNotReadyError(error)) {
                    logger.debug?.(`[viccs-voice] Sessão hmp-core não pronta ao ler metadata ${key}.`);
                } else {
                    logger.debug?.(`[viccs-voice] Fallback em memória ao ler metadata ${key}: ${error instanceof Error ? error.message : String(error)}`);
                }
            }
        }
        const store = key === METADATA_KEY_DEVICE
            ? memoryDeviceStore
            : (key === METADATA_KEY_PTT_KEY ? memoryPttKeyStore : memoryCalibrationStore);
        const memKey = key === METADATA_KEY_DEVICE || key === METADATA_KEY_PTT_KEY
            ? deviceMemoryKey(player)
            : calibrationMemoryKey(player);
        return store.has(memKey) ? store.get(memKey) : undefined;
    }

    async function writeMetadata(player, key, value, prefer = 'character') {
        const core = getCoreApi();
        const meta = core?.metadata || null;
        const { charId, accountId } = getIdentityIds(player);
        const store = key === METADATA_KEY_DEVICE
            ? memoryDeviceStore
            : (key === METADATA_KEY_PTT_KEY ? memoryPttKeyStore : memoryCalibrationStore);
        const memKey = key === METADATA_KEY_DEVICE || key === METADATA_KEY_PTT_KEY
            ? deviceMemoryKey(player)
            : calibrationMemoryKey(player);
        store.set(memKey, value);

        if (meta) {
            try {
                if (prefer === 'account') {
                    if (accountId && typeof meta.setAccount === 'function') {
                        await meta.setAccount(accountId, key, value);
                        return 'hmp-core:account';
                    }
                    if (charId && typeof meta.setCharacter === 'function') {
                        await meta.setCharacter(charId, key, value);
                        return 'hmp-core:character';
                    }
                } else {
                    if (charId && typeof meta.setCharacter === 'function') {
                        await meta.setCharacter(charId, key, value);
                        return 'hmp-core:character';
                    }
                    if (accountId && typeof meta.setAccount === 'function') {
                        await meta.setAccount(accountId, key, value);
                        return 'hmp-core:account';
                    }
                }
                if (typeof meta.set === 'function') {
                    await meta.set(player, key, value);
                    return 'hmp-core:generic';
                }
            } catch (error) {
                if (isSessionNotReadyError(error)) {
                    logger.debug?.(`[viccs-voice] Sessão hmp-core não pronta ao salvar metadata ${key}.`);
                } else {
                    logger.debug?.(`[viccs-voice] Fallback em memória ao salvar metadata ${key}: ${error instanceof Error ? error.message : String(error)}`);
                }
            }
        }
        return 'memory';
    }

    async function loadSavedDevice(player) {
        const raw = await readMetadata(player, METADATA_KEY_DEVICE, 'account');
        if (typeof raw === 'string') {
            const clean = raw.trim();
            return clean || null;
        }
        if (raw && typeof raw === 'object' && typeof raw.device === 'string') {
            const clean = raw.device.trim();
            return clean || null;
        }
        return null;
    }

    async function saveDevice(player, rawPayload) {
        if (stopped) return { ok: false, reason: 'stopped' };
        const data = typeof rawPayload === 'string' ? (() => {
            const trimmed = rawPayload.trim();
            if (trimmed.startsWith('{')) return parseJsonSafe(trimmed, {});
            return { device: trimmed };
        })() : parseJsonSafe(rawPayload, {});

        const device = String(data.device ?? '').trim();
        const normalizedKey = normalizeDeviceKey(device);
        const record = {
            device,
            normalizedKey,
            updatedAt: nowFn(),
        };
        const storage = await writeMetadata(player, METADATA_KEY_DEVICE, record, 'account');
        logger.info?.(`[viccs-voice][device] player=#${playerKey(player)} saved=${device || '(default)'} key=${normalizedKey || '-'} storage=${storage}`);
        return {
            ok: true,
            savedDevice: device || null,
            savedDeviceKey: normalizedKey || null,
            storage,
        };
    }

    async function loadSavedPttKey(player) {
        const raw = await readMetadata(player, METADATA_KEY_PTT_KEY, 'account');
        const candidate = typeof raw === 'string'
            ? raw
            : (raw && typeof raw === 'object' ? raw.pttKey : '');
        const clean = normalizePttKey(candidate);
        if (clean && checkPttConflict(clean).ok) return clean;
        return normalizePttKey(cfg.pttKey) || DEFAULT_PTT_KEY;
    }

    async function savePttKey(player, rawPayload) {
        if (stopped) return { ok: false, reason: 'stopped' };
        const data = typeof rawPayload === 'string' ? (() => {
            const trimmed = rawPayload.trim();
            if (trimmed.startsWith('{')) return parseJsonSafe(trimmed, {});
            return { pttKey: trimmed };
        })() : parseJsonSafe(rawPayload, {});

        const check = checkPttConflict(data.pttKey ?? data.key ?? '');
        if (!check.ok) {
            const errPayload = {
                ok: false,
                pttKey: await loadSavedPttKey(player),
                conflict: check.conflict,
                error: check.error,
            };
            logger.info?.(`[viccs-voice][ptt] player=#${playerKey(player)} rejected=${String(data.pttKey ?? data.key ?? '')} conflict=${check.conflict || 'invalid'}`);
            try { player.emit?.('viccs:voice:pttAck', JSON.stringify(errPayload)); } catch (_) {}
            return errPayload;
        }
        const record = { pttKey: check.key, updatedAt: nowFn() };
        const storage = await writeMetadata(player, METADATA_KEY_PTT_KEY, record, 'account');
        logger.info?.(`[viccs-voice][ptt] player=#${playerKey(player)} saved=${check.key} storage=${storage}`);
        const okPayload = { ok: true, pttKey: check.key, storage };
        try { player.emit?.('viccs:voice:pttAck', JSON.stringify(okPayload)); } catch (_) {}
        return okPayload;
    }

    function logCastEvent({ player, speechId, spellId, equipped, slotIndex, accepted, reason, pttHeld, pttHoldMs, wandEquipped, manaCost, clientLatencyMs, serverProcessedMs }) {
        const pid = playerKey(player);
        const hasValidSlot = slotIndex !== null && slotIndex !== undefined && slotIndex !== '' && Number.isInteger(Number(slotIndex)) && Number(slotIndex) >= 0;
        const isEquipped = equipped !== undefined && equipped !== null ? Boolean(equipped) : hasValidSlot;
        const slotStr = isEquipped && hasValidSlot ? String(Number(slotIndex) + 1) : '-';
        const costStr = Number.isFinite(Number(manaCost)) ? round2(Number(manaCost)) : '-';
        const holdStr = pttHoldMs !== null && pttHoldMs !== undefined ? String(pttHoldMs) : '-';
        const cLat = clientLatencyMs !== null && clientLatencyMs !== undefined ? String(clientLatencyMs) : '-';
        const sLat = serverProcessedMs !== null && serverProcessedMs !== undefined ? String(serverProcessedMs) : '-';
        logger.info?.(
            `[viccs-voice][cast] player=#${pid} speech=${speechId || '-'} spell=${spellId || '-'} equipped=${isEquipped} slot=${slotStr} accepted=${Boolean(accepted)} reason=${reason || 'ok'} pttHeld=${Boolean(pttHeld)} pttHoldMs=${holdStr} wand=${Boolean(wandEquipped)} manaCost=${costStr} clientLatencyMs=${cLat} serverProcessedMs=${sLat}`,
        );
    }

    function normalizeCalibrationRecord(raw) {
        const bySpeechId = {};
        const src = raw && typeof raw === 'object' && raw.bySpeechId && typeof raw.bySpeechId === 'object'
            ? raw.bySpeechId
            : {};
        for (const [k, entry] of Object.entries(src)) {
            const cleanKey = String(k || '').trim();
            if (!cleanKey || !entry || typeof entry !== 'object') continue;
            if (EXCLUDED_NON_EQUIPPABLE_SET.has(cleanKey.toLowerCase())) continue;
            const target = Math.max(1, Math.trunc(Number(entry.target) || calibrationTarget));
            const hits = Math.max(0, Math.min(target, Math.trunc(Number(entry.hits) || 0)));
            bySpeechId[cleanKey] = {
                hits,
                target,
                calibrated: hits >= target,
                lastAt: Number(entry.lastAt) || null,
                label: calibrationLabelForHits(hits, target),
            };
        }
        return {
            target: calibrationTarget,
            bySpeechId,
        };
    }

    async function loadCalibration(player) {
        const raw = await readMetadata(player, METADATA_KEY_CALIBRATION, 'character');
        return normalizeCalibrationRecord(raw);
    }

    async function saveCalibration(player, record) {
        const normalized = normalizeCalibrationRecord(record);
        const persistable = {
            target: normalized.target,
            bySpeechId: {},
        };
        for (const [sid, entry] of Object.entries(normalized.bySpeechId)) {
            persistable.bySpeechId[sid] = {
                hits: entry.hits,
                target: entry.target,
                calibrated: entry.calibrated,
                lastAt: entry.lastAt,
            };
        }
        await writeMetadata(player, METADATA_KEY_CALIBRATION, persistable, 'character');
        return normalized;
    }

    async function readPlayerMana(player) {
        const needsApi = getNeedsApi();
        if (!needsApi) return null;
        try {
            let res = null;
            if (typeof needsApi.getNeeds === 'function') res = await needsApi.getNeeds(player);
            else if (typeof needsApi.getMana === 'function') res = await needsApi.getMana(player);
            else if (typeof needsApi.get === 'function') res = await needsApi.get(player);
            if (typeof res === 'number' && Number.isFinite(res)) return round2(res);
            if (res && typeof res === 'object') {
                const candidate = res.manaExact ?? res.mana ?? res.current;
                if (candidate !== undefined && candidate !== null && Number.isFinite(Number(candidate))) {
                    return round2(Number(candidate));
                }
            }
        } catch (_) {}
        return null;
    }

    function logManaEvent(action, player, requestId, spellId, amount, method, balance) {
        const pid = playerKey(player);
        const balStr = balance === null || balance === undefined ? 'n/a' : String(balance);
        logger.info?.(`[viccs-voice][mana] action=${action} player=#${pid} req=${requestId || '-'} spell=${spellId || '-'} amount=${round2(amount)} method=${method || 'none'} balance=${balStr}`);
    }

    function logCalibrationEvent({ player, equipped, slotNum, speechId, hits, target, heard, recognized, manaBefore, manaAfter, unchanged }) {
        const pid = playerKey(player);
        const heardStr = heard === null || heard === undefined || heard === '' ? 'none' : String(heard);
        const speechStr = speechId || 'unknown';
        const isEquipped = equipped !== undefined ? Boolean(equipped) : (slotNum !== '-' && slotNum !== null && slotNum !== undefined);
        logger.info?.(
            `[viccs-voice][calibration] player=#${pid} slot=${slotNum} speech=${speechStr} attempt=${hits}/${target} heard=${heardStr} recognized=${Boolean(recognized)} confidence=n/a cast=false manaBefore=${manaBefore} manaAfter=${manaAfter} unchanged=${unchanged} equipped=${isEquipped}`,
        );
    }

    async function recordCalibrationOutcome(player, {
        slotIndex = null,
        speechId = null,
        spellId = null,
        heard = null,
        recognized = false,
        clientLatencyMs = null,
        startedAtMs = nowFn(),
        slots = null,
        voiceSpells = null,
    } = {}) {
        const manaBefore = await readPlayerMana(player);
        const current = await loadCalibration(player);
        const normalizedTarget = normalizeIncomingSpeechId(speechId || heard || '');
        const cleanSpeechId = SPEECH_INCANTATIONS_LOWER.get(normalizedTarget.toLowerCase()) || String(speechId || heard || '').trim();
        const prev = cleanSpeechId && current.bySpeechId[cleanSpeechId]
            ? current.bySpeechId[cleanSpeechId]
            : { hits: 0, target: calibrationTarget, calibrated: false, lastAt: null };
        const nextHits = recognized
            ? Math.min(prev.target, prev.hits + 1)
            : prev.hits;
        const now = nowFn();

        if (cleanSpeechId) {
            current.bySpeechId[cleanSpeechId] = {
                hits: nextHits,
                target: prev.target,
                calibrated: nextHits >= prev.target,
                lastAt: now,
                label: calibrationLabelForHits(nextHits, prev.target),
            };
        }
        const saved = await saveCalibration(player, current);

        let slotNum = '-';
        if (slotIndex !== null && slotIndex !== undefined && slotIndex !== '' && Number.isInteger(Number(slotIndex)) && Number(slotIndex) >= 0) {
            slotNum = String(Number(slotIndex) + 1);
        } else if (Array.isArray(voiceSpells) && cleanSpeechId) {
            const foundVs = voiceSpells.find((v) => v && v.speechId === cleanSpeechId && v.slotIndex !== null && v.slotIndex !== undefined && v.slotIndex !== '' && Number.isInteger(Number(v.slotIndex)) && Number(v.slotIndex) >= 0);
            if (foundVs) slotNum = String(Number(foundVs.slotIndex) + 1);
        } else if (Array.isArray(slots) && cleanSpeechId) {
            const found = slots.find((s) => s && (s.speechId === cleanSpeechId || (spellId && s.spellId === spellId)));
            if (found && found.slotIndex !== null && found.slotIndex !== undefined && found.slotIndex !== '' && Number.isInteger(Number(found.slotIndex)) && Number(found.slotIndex) >= 0) {
                slotNum = String(Number(found.slotIndex) + 1);
            }
        }
        const isEquipped = slotNum !== '-';

        const manaAfter = await readPlayerMana(player);
        const unchanged = manaBefore === manaAfter;
        const entry = cleanSpeechId ? saved.bySpeechId[cleanSpeechId] : {
            hits: 0,
            target: calibrationTarget,
            calibrated: false,
            lastAt: now,
            label: calibrationLabelForHits(0, calibrationTarget),
        };

        logCalibrationEvent({
            player,
            equipped: isEquipped,
            slotNum,
            speechId: cleanSpeechId || null,
            hits: entry.hits,
            target: entry.target,
            heard,
            recognized,
            manaBefore,
            manaAfter,
            unchanged,
        });

        return {
            ok: true,
            accepted: Boolean(recognized),
            cast: false,
            practice: true,
            speechId: cleanSpeechId || null,
            spellId: spellId || null,
            equipped: isEquipped,
            slotIndex: slotNum === '-' ? null : Number(slotNum) - 1,
            heard: heard || null,
            recognized: Boolean(recognized),
            confidence: null,
            hits: entry.hits,
            target: entry.target,
            calibrated: entry.calibrated,
            label: entry.label,
            manaBefore,
            manaAfter,
            unchanged,
            calibration: saved,
            clientLatencyMs,
            serverProcessedMs: Math.max(0, nowFn() - startedAtMs),
        };
    }

    async function handleCalibrationAttempt(player, rawPayload) {
        if (stopped) return { ok: false, reason: 'stopped', cast: false };
        const startedAtMs = nowFn();
        const data = parseJsonSafe(rawPayload, {});
        const clientLatencyMs = Number.isFinite(Number(data.clientLatencyMs)) ? Math.max(0, Math.round(Number(data.clientLatencyMs))) : null;
        const slotSnapshot = await resolvePlayerSpellSlots(player, getSpellsDeps(), MAX_NATIVE_SLOTS);
        const targetSpeechRaw = normalizeIncomingSpeechId(data.speechId || data.targetSpeechId || data.heard || '');
        const match = targetSpeechRaw
            ? resolveIncantationMatch(targetSpeechRaw, slotSnapshot.slots, cfg.speechIdToAccioPreferences, slotSnapshot.voiceSpells)
            : { matched: false, reason: 'unsupported_incantation' };
        if (!match.matched) {
            const current = await loadCalibration(player);
            const rejected = {
                ok: false,
                accepted: false,
                cast: false,
                practice: true,
                recognized: false,
                speechId: match.speechId || targetSpeechRaw || null,
                spellId: match.spellId || data.spellId || null,
                equipped: false,
                slotIndex: null,
                reason: match.reason || 'not_learned',
                calibration: current,
                clientLatencyMs,
                serverProcessedMs: Math.max(0, nowFn() - startedAtMs),
            };
            try { player.emit?.('viccs:voice:calibrationAck', JSON.stringify(rejected)); } catch (_) {}
            return rejected;
        }
        const result = await recordCalibrationOutcome(player, {
            slotIndex: match.slotIndex,
            speechId: match.speechId,
            spellId: match.slot.spellId || data.spellId || null,
            heard: data.heard ?? null,
            recognized: data.recognized === true,
            clientLatencyMs,
            startedAtMs,
            slots: slotSnapshot.slots,
            voiceSpells: slotSnapshot.voiceSpells,
        });
        try { player.emit?.('viccs:voice:calibrationAck', JSON.stringify(result)); } catch (_) {}
        return result;
    }

    async function handleCalibrationReset(player, rawPayload) {
        if (stopped) return { ok: false, reason: 'stopped' };
        const data = parseJsonSafe(rawPayload, {});
        const speechId = String(data.speechId || '').trim();
        const current = await loadCalibration(player);
        if (speechId) {
            delete current.bySpeechId[speechId];
        } else {
            current.bySpeechId = {};
        }
        const saved = await saveCalibration(player, current);
        return { ok: true, speechId: speechId || null, calibration: saved };
    }

    function getSpellsDeps() {
        return {
            viccsSpells: unwrapSpellsApi(deps.viccsSpells),
            hmpSpells: deps.hmpSpells || null,
            core: getCoreApi(),
            aliasMap: cfg.spellIdToSpeechId || ACCIO_TO_SPEECH_ALIAS,
            logger,
        };
    }

    function getClientConfig() {
        return {
            runtimeVersion: getRuntimeVersion(),
            speechCastEnabled: isCastModeEnabled(cfg),
            cast: isCastModeEnabled(cfg),
            pttKey: String(cfg.pttKey || 'v').toLowerCase(),
            diagnosticShortcutKey: String(cfg.diagnosticShortcutKey || 'f11').toLowerCase(),
            globalCooldownMs: Math.max(0, Number(cfg.globalCooldownMs) || 1200),
            minPttHoldMs: Math.max(0, Number(cfg.minPttHoldMs ?? 120)),
            clientDebounceMs: Math.max(150, Number(cfg.clientDebounceMs) || 650),
            allowDuplicateWindowMs: Math.max(0, Number(cfg.filters?.allowDuplicateWindowMs ?? 450)),
            maxSlots: MAX_NATIVE_SLOTS,
            requirePtt: cfg.requirePtt !== false,
            requireWandEquipped: cfg.requireWandEquipped !== false,
            diagnosticPollMs: Math.max(80, Number(cfg.diagnosticPollMs) || 120),
            minConfidence: null,
            castAnimation: { ...cfg.castAnimation },
            practice: { ...cfg.practice, targetHits: calibrationTarget },
            filters: { ...cfg.filters },
            spellIdToSpeechId: { ...(cfg.spellIdToSpeechId || ACCIO_TO_SPEECH_ALIAS) },
            nativeSpeechTransportBySpell: { ...NATIVE_SPEECH_TRANSPORT_BY_SPELL, ...(cfg.nativeSpeechTransportBySpell || {}) },
            supportedIncantations: [...SPEECH_INCANTATIONS_1_20_0],
            spokenPhrases: SPEECH_SPOKEN_PHRASES_1_20_0,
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

    function checkDuplicateWindow(pid, speechId, now) {
        const dupMs = Math.max(0, Number(cfg.filters?.allowDuplicateWindowMs ?? 450));
        if (dupMs <= 0) return true;
        const key = `${pid}:${speechId}`;
        const prev = Number(lastSpeechAtByPlayer.get(key) || 0);
        if (prev > 0 && (now - prev) < dupMs) {
            return false;
        }
        lastSpeechAtByPlayer.set(key, now);
        return true;
    }

    function recordShadow(entry) {
        shadowLog.push(entry);
        if (shadowLog.length > MAX_SHADOW_LOG) shadowLog.shift();
        logger.info?.(`[viccs-voice][shadow] player=#${entry.playerId} speech=${entry.speechId} spell=${entry.spellId || '-'} slot=${entry.slotIndex ?? '-'} accepted=${entry.accepted} reason=${entry.reason}`);
    }

    async function debitMana(player, rawCost, requestId, spellId) {
        const cost = round2(Math.max(0, Number(rawCost) || 0));
        if (cost <= 0) return { ok: true, debited: 0, creditUsed: 0, remaining: null, method: 'none' };

        const pid = playerKey(player);
        const existingCredit = round2(Math.max(0, refundCreditLedger.get(pid) || 0));
        const creditUsed = round2(Math.min(existingCredit, cost));
        const effectiveCost = round2(cost - creditUsed);

        const needsApi = getNeedsApi();
        if (effectiveCost > 0 && needsApi?.consumeMana) {
            let res;
            try {
                res = await needsApi.consumeMana(player, effectiveCost);
            } catch (error) {
                logger.warn?.(`[viccs-voice] consumeMana lançou erro para #${pid}: ${error instanceof Error ? error.message : String(error)}`);
                return { ok: false, reason: 'mana_api_error', debited: 0, creditUsed: 0, required: cost };
            }
            if (!res?.ok) {
                return { ok: false, reason: res?.reason || 'insufficient_mana', debited: 0, creditUsed: 0, required: cost };
            }
            let creditBalance = existingCredit;
            if (creditUsed > 0) {
                const leftover = round2(existingCredit - creditUsed);
                creditBalance = leftover;
                if (leftover > 0) refundCreditLedger.set(pid, leftover);
                else refundCreditLedger.delete(pid);
            }
            const remaining = res.remaining ?? null;
            logManaEvent('debit', player, requestId, spellId, effectiveCost, 'viccs-needs:consumeMana', remaining);
            return { ok: true, debited: effectiveCost, creditUsed, remaining, creditBalance, method: 'viccs-needs:consumeMana' };
        }

        if (creditUsed > 0) {
            const leftover = round2(existingCredit - creditUsed);
            if (leftover > 0) refundCreditLedger.set(pid, leftover);
            else refundCreditLedger.delete(pid);
            logManaEvent('debit', player, requestId, spellId, 0, 'voice_credit_ledger', leftover);
            return { ok: true, debited: 0, creditUsed, remaining: leftover, creditBalance: leftover, method: 'voice_credit_ledger' };
        }
        return { ok: true, debited: 0, creditUsed: 0, remaining: null, creditBalance: existingCredit, method: 'unavailable', manaApiUnavailable: !needsApi?.consumeMana };
    }

    async function refundMana(player, amount, reason = 'cast_failed', requestId = null, spellId = null) {
        const refundAmt = round2(Math.max(0, Number(amount) || 0));
        if (refundAmt <= 0) return { refunded: 0, method: 'none', balance: null };

        const needsApi = getNeedsApi();
        if (needsApi?.refundMana) {
            try {
                const res = await needsApi.refundMana(player, refundAmt, reason);
                if (res !== false && res?.ok !== false) {
                    const balance = res && typeof res === 'object' && res.remaining !== undefined ? res.remaining : null;
                    logManaEvent('refund', player, requestId, spellId, refundAmt, 'viccs-needs:refundMana', balance);
                    return { refunded: refundAmt, method: 'viccs-needs:refundMana', needsNativeRefundApi: true, balance };
                }
            } catch (error) {
                logger.warn?.(`[viccs-voice] refundMana nativo falhou para #${playerKey(player)}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }

        // Fallback SOMENTE se viccs-needs estiver indisponível ou refundMana nativo falhar:
        // guarda crédito local para abater do próximo débito sem perder mana do jogador.
        const pid = playerKey(player);
        const current = round2(refundCreditLedger.get(pid) || 0);
        const nextCredit = round2(current + refundAmt);
        refundCreditLedger.set(pid, nextCredit);
        logManaEvent('refund', player, requestId, spellId, refundAmt, 'voice_credit_ledger_fallback', nextCredit);
        return {
            refunded: refundAmt,
            creditBalance: nextCredit,
            balance: nextCredit,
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
        const refund = await refundMana(pending.player, totalToRefund, reason, pending.requestId, pending.spellId);
        const payload = {
            requestId: pending.requestId,
            spellId: pending.spellId,
            speechId: pending.speechId,
            slotIndex: pending.slotIndex,
            reason,
            fizzled: true,
            refund,
            clientLatencyMs: pending.clientLatencyMs ?? null,
            serverProcessedMs: Math.max(0, nowFn() - pending.createdAt),
        };
        try { pending.player.emit?.('viccs:voice:fizzle', JSON.stringify(payload)); } catch (_) {}
        try { pending.player.emit?.('viccs:voice:manaRefunded', JSON.stringify(payload)); } catch (_) {}
        logger.warn?.(`[viccs-voice] Fizzle + reembolso player=#${playerKey(pending.player)} req=${pending.requestId} spell=${pending.spellId} reason=${reason} refund=${refund.refunded} (${refund.method})`);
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
                accepted: true,
                mode: 'cast',
                cast: true,
                spellId: pending.spellId,
                speechId: pending.speechId,
                slotIndex: pending.slotIndex,
                debitedMana: pending.debitedMana,
                manaDebited: pending.debitedMana,
                creditUsed: pending.creditUsed,
                creditBalance: round2(refundCreditLedger.get(playerKey(player)) || 0),
                latencyMs: Number.isFinite(Number(data.latencyMs)) ? Number(data.latencyMs) : null,
                clientLatencyMs: pending.clientLatencyMs ?? null,
                serverProcessedMs: Math.max(0, nowFn() - pending.createdAt),
                clipResult: data.clipResult || null,
            };
            try { pending.player.emit?.('viccs:voice:ack', JSON.stringify(okPayload)); } catch (_) {}
            return okPayload;
        }
        const fizzleResult = await fizzleAndRefund(pending, String(data.reason || 'client_cast_failed'));
        const failPayload = {
            ok: false,
            accepted: false,
            cast: false,
            fizzled: true,
            mode: 'cast',
            requestId,
            spellId: pending.spellId,
            speechId: pending.speechId,
            slotIndex: pending.slotIndex,
            reason: fizzleResult?.reason || 'client_cast_failed',
            refund: fizzleResult?.refund || null,
            creditBalance: round2(refundCreditLedger.get(playerKey(player)) || 0),
            clientLatencyMs: pending.clientLatencyMs ?? null,
            serverProcessedMs: Math.max(0, nowFn() - pending.createdAt),
        };
        try { pending.player.emit?.('viccs:voice:ack', JSON.stringify(failPayload)); } catch (_) {}
        return failPayload;
    }

    async function syncSlotsToPlayer(player) {
        const [snapshot, savedDevice, savedPttKey, calibration] = await Promise.all([
            resolvePlayerSpellSlots(player, getSpellsDeps(), MAX_NATIVE_SLOTS),
            loadSavedDevice(player),
            loadSavedPttKey(player),
            loadCalibration(player),
        ]);
        const payload = {
            ...snapshot,
            runtimeVersion: getRuntimeVersion(),
            savedDevice,
            savedDeviceKey: savedDevice ? normalizeDeviceKey(savedDevice) : null,
            savedPttKey,
            calibration,
            config: { ...getClientConfig(), pttKey: savedPttKey },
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
        const rawSpeechId = normalizeIncomingSpeechId(data.id || '');
        const isPractice = data.practice === true;
        const pttHeld = data.pttHeld === true;
        const wandEquipped = data.wandEquipped === true;
        const pttHoldMs = data.pttHoldMs !== undefined && data.pttHoldMs !== null && Number.isFinite(Number(data.pttHoldMs))
            ? Math.max(0, Math.round(Number(data.pttHoldMs)))
            : null;
        const clientLatencyMs = Number.isFinite(Number(data.clientLatencyMs)) ? Math.max(0, Math.round(Number(data.clientLatencyMs))) : null;
        const castEnabled = isCastModeEnabled(cfg);

        const respond = (payload) => {
            const enriched = {
                ...payload,
                clientLatencyMs: payload.clientLatencyMs !== undefined ? payload.clientLatencyMs : clientLatencyMs,
                serverProcessedMs: payload.serverProcessedMs !== undefined ? payload.serverProcessedMs : Math.max(0, nowFn() - now),
            };
            if (!isPractice) {
                logCastEvent({
                    player,
                    speechId: enriched.speechId || rawSpeechId || '-',
                    spellId: enriched.spellId || null,
                    equipped: enriched.equipped,
                    slotIndex: enriched.slotIndex ?? null,
                    accepted: Boolean(enriched.accepted),
                    reason: enriched.reason || (enriched.ok ? 'ok' : 'rejected'),
                    pttHeld,
                    pttHoldMs,
                    wandEquipped,
                    manaCost: enriched.manaDebited ?? enriched.debitedMana ?? null,
                    clientLatencyMs: enriched.clientLatencyMs,
                    serverProcessedMs: enriched.serverProcessedMs,
                });
            }
            try { player.emit?.('viccs:voice:ack', JSON.stringify(enriched)); } catch (_) {}
            return enriched;
        };

        // Rejeitar sessão inválida fora de prática
        if (!isPractice && !isCoreSessionReady(player)) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId || null,
                equipped: false,
                slotIndex: null,
                reason: 'session_not_ready',
            });
        }

        // Modo prática: feedback estritamente binário (Reconhecido / Não reconhecido),
        // exige feitiço aprendido (equipado ou não), persiste calibração e nunca conjura nem debita mana.
        if (isPractice) {
            const explicitTarget = normalizeIncomingSpeechId(data.targetSpeechId || '');
            const heardId = normalizeIncomingSpeechId(data.heard || rawSpeechId || '');
            const targetSpeech = (explicitTarget || normalizeIncomingSpeechId(data.speechId || heardId || '')) || null;
            const slotSnapshot = await resolvePlayerSpellSlots(player, getSpellsDeps(), MAX_NATIVE_SLOTS);
            const match = targetSpeech
                ? resolveIncantationMatch(targetSpeech, slotSnapshot.slots, cfg.speechIdToAccioPreferences, slotSnapshot.voiceSpells)
                : { matched: false, reason: 'unsupported_incantation' };
            if (!match.matched) {
                const current = await loadCalibration(player);
                return respond({
                    ok: false,
                    accepted: false,
                    practice: true,
                    recognized: false,
                    inEquippedSlots: false,
                    equipped: false,
                    cast: false,
                    mode: 'practice',
                    speechId: targetSpeech || rawSpeechId || null,
                    spellId: match.spellId || data.spellId || null,
                    slotIndex: null,
                    reason: match.reason || 'not_learned',
                    calibration: current,
                });
            }
            const recognized = Boolean(heardId) && SPEECH_INCANTATIONS_SET.has(heardId) && (
                !explicitTarget || explicitTarget.toLowerCase() === heardId.toLowerCase()
            );
            const calRes = await recordCalibrationOutcome(player, {
                slotIndex: match.slotIndex,
                speechId: match.speechId,
                spellId: match.slot.spellId || data.spellId || null,
                heard: heardId || null,
                recognized,
                clientLatencyMs,
                startedAtMs: now,
                slots: slotSnapshot.slots,
                voiceSpells: slotSnapshot.voiceSpells,
            });
            return respond({
                ok: recognized,
                accepted: recognized,
                practice: true,
                recognized,
                inEquippedSlots: match.equipped,
                equipped: match.equipped,
                cast: false,
                mode: 'practice',
                speechId: match.speechId,
                spellId: match.slot.spellId,
                slotIndex: match.slotIndex,
                reason: recognized
                    ? (match.equipped ? 'practice_recognized_equipped' : 'practice_recognized_unequipped')
                    : 'practice_unrecognized',
                manaBefore: calRes.manaBefore,
                manaAfter: calRes.manaAfter,
                unchanged: calRes.unchanged,
                calibration: calRes.calibration,
            });
        }

        if (!rawSpeechId || !SPEECH_INCANTATIONS_SET.has(rawSpeechId)) {
            return respond({
                ok: false,
                accepted: false,
                practice: false,
                recognized: false,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId || null,
                reason: 'unsupported_incantation',
            });
        }

        if (!checkRateLimit(pid, now)) {
            return respond({
                ok: false,
                accepted: false,
                practice: false,
                recognized: true,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId,
                reason: 'rate_limited',
            });
        }

        if (cfg.requirePtt !== false && !pttHeld) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId,
                reason: 'ptt_not_held',
            });
        }

        const minPttHoldMs = castEnabled ? Math.max(0, Number(cfg.minPttHoldMs ?? 120)) : 0;
        if (minPttHoldMs > 0 && cfg.requirePtt !== false && (pttHoldMs === null || pttHoldMs < minPttHoldMs)) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId,
                reason: 'ptt_hold_too_short',
                pttHoldMs,
                minPttHoldMs,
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
            });
        }

        if (!checkDuplicateWindow(pid, rawSpeechId, now)) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId,
                reason: 'duplicate_incantation',
            });
        }

        const slotSnapshot = await resolvePlayerSpellSlots(player, getSpellsDeps(), MAX_NATIVE_SLOTS);
        if (castEnabled && slotSnapshot.degraded) {
            logger.warn?.(`[viccs-voice][mana] player=#${pid} fonte degradada=${slotSnapshot.source} — bloqueando cast sem catálogo de custo real`);
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: 'cast',
                speechId: rawSpeechId,
                spellId: null,
                slotIndex: null,
                slotSource: slotSnapshot.source,
                reason: 'spell_catalog_unavailable',
            });
        }
        const match = resolveIncantationMatch(rawSpeechId, slotSnapshot.slots, cfg.speechIdToAccioPreferences, slotSnapshot.voiceSpells);

        if (!match.matched) {
            const res = {
                ok: false,
                accepted: false,
                cast: false,
                mode: castEnabled ? 'cast' : 'shadow',
                speechId: rawSpeechId,
                spellId: match.spellId || null,
                equipped: false,
                slotIndex: null,
                slotSource: slotSnapshot.source,
                reason: match.reason,
            };
            recordShadow({ playerId: pid, ...res, at: now });
            return respond(res);
        }

        // Modo sombra (`speechCastEnabled: false`): APENAS loga e responde, nunca conjura nem debita mana.
        if (!castEnabled) {
            const res = {
                ok: true,
                accepted: true,
                cast: false,
                mode: 'shadow',
                speechId: match.speechId,
                spellId: match.slot.spellId,
                spellName: match.slot.name,
                equipped: match.equipped,
                slotIndex: match.slotIndex,
                slotSource: slotSnapshot.source,
                reason: 'shadow_log_only',
            };
            recordShadow({ playerId: pid, ...res, at: now });
            return respond(res);
        }

        // 1) Cooldown do próprio feitiço
        const spellCdUntil = Number(match.slot.cooldownEndsAt || 0);
        if (spellCdUntil > now) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: 'cast',
                speechId: match.speechId,
                spellId: match.slot.spellId,
                equipped: match.equipped,
                slotIndex: match.slotIndex,
                reason: 'spell_cooldown',
                retryAfterMs: spellCdUntil - now,
            });
        }

        // 2) Cooldown global curto + trava síncrona contra corrida entre 2 encantamentos paralelos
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
                equipped: match.equipped,
                slotIndex: match.slotIndex,
                reason: 'global_cooldown',
                retryAfterMs: gcdUntil - now,
            });
        }

        if (inFlightCastByPlayer.has(pid)) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: 'cast',
                speechId: match.speechId,
                spellId: match.slot.spellId,
                equipped: match.equipped,
                slotIndex: match.slotIndex,
                reason: 'global_cooldown',
                retryAfterMs: gcdMs,
            });
        }
        inFlightCastByPlayer.add(pid);

        try {
        // 3) Validação de alvo/distância (quando hook disponível)
        const targetValidator = typeof deps.validateTarget === 'function'
            ? deps.validateTarget
            : (typeof deps.viccsSpells?.validateCast === 'function'
                ? (ctx) => deps.viccsSpells.validateCast(ctx.player, ctx.spellId, ctx)
                : null);
        if (targetValidator) {
            try {
                const targetCheck = await targetValidator({
                    player,
                    speechId: match.speechId,
                    spellId: match.slot.spellId,
                    equipped: match.equipped,
                    slotIndex: match.slotIndex,
                    target: data.target ?? null,
                });
                if (!targetCheck || targetCheck.ok === false) {
                    return respond({
                        ok: false,
                        accepted: false,
                        cast: false,
                        mode: 'cast',
                        speechId: match.speechId,
                        spellId: match.slot.spellId,
                        equipped: match.equipped,
                        slotIndex: match.slotIndex,
                        reason: String(targetCheck?.reason || 'invalid_target'),
                    });
                }
            } catch (error) {
                return respond({
                    ok: false,
                    accepted: false,
                    cast: false,
                    mode: 'cast',
                    speechId: match.speechId,
                    spellId: match.slot.spellId,
                    equipped: match.equipped,
                    slotIndex: match.slotIndex,
                    reason: error instanceof Error ? error.message : 'target_validation_error',
                });
            }
        }

        // 4) Debitar mana UMA vez no servidor antes de disparar o cast nativo no client.
        const requestId = `vcast-${pid}-${castSeq++}`;
        const manaCost = Math.max(0, Number(match.slot.manaCost) || 0);
        const debit = await debitMana(player, manaCost, requestId, match.slot.spellId);
        if (!debit.ok) {
            return respond({
                ok: false,
                accepted: false,
                cast: false,
                mode: 'cast',
                speechId: match.speechId,
                spellId: match.slot.spellId,
                equipped: match.equipped,
                slotIndex: match.slotIndex,
                reason: debit.reason || 'insufficient_mana',
            });
        }

        if (gcdMs > 0) {
            globalCooldownByPlayer.set(pid, now + gcdMs);
        }

        const nativeSpellId = NATIVE_SPEECH_TRANSPORT_BY_SPELL[match.speechId] || match.slot.nativeTransportId || match.slot.spellId;
        const pending = {
            requestId,
            player,
            speechId: match.speechId,
            spellId: match.slot.spellId,
            nativeSpellId,
            equipped: match.equipped,
            slotIndex: match.slotIndex,
            debitedMana: debit.debited,
            creditUsed: debit.creditUsed,
            clientLatencyMs,
            createdAt: now,
            settled: false,
            timer: null,
        };
        pendingCasts.set(requestId, pending);

        // Permite injeção de executor de cast em testes ou delegação normal ao client (`Spells.cast` / `Spells.castRecord`).
        if (typeof deps.castDispatcher === 'function') {
            try {
                const dispatchOutcome = await deps.castDispatcher({
                    requestId,
                    player,
                    speechId: match.speechId,
                    spellId: match.slot.spellId,
                    nativeSpellId,
                    equipped: match.equipped,
                    slotIndex: match.slotIndex,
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
                        equipped: match.equipped,
                        slotIndex: match.slotIndex,
                        reason: fizzle?.reason || 'dispatch_failed',
                        refund: fizzle?.refund || null,
                        creditBalance: round2(refundCreditLedger.get(pid) || 0),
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
                    equipped: match.equipped,
                    slotIndex: match.slotIndex,
                    debitedMana: debit.debited,
                    manaDebited: debit.debited,
                    creditUsed: debit.creditUsed,
                    creditBalance: round2(refundCreditLedger.get(pid) || 0),
                    manaRemaining: debit.remaining,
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
                    equipped: match.equipped,
                    slotIndex: match.slotIndex,
                    reason: fizzle?.reason || 'dispatch_exception',
                    refund: fizzle?.refund || null,
                    creditBalance: round2(refundCreditLedger.get(pid) || 0),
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
                nativeSpellId,
                spellName: match.slot.name,
                equipped: match.equipped,
                slotIndex: match.slotIndex,
                debitedMana: debit.debited,
                castAnimation: { ...cfg.castAnimation },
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
                equipped: match.equipped,
                slotIndex: match.slotIndex,
                reason: fizzle?.reason || 'emit_failed',
                refund: fizzle?.refund || null,
                creditBalance: round2(refundCreditLedger.get(pid) || 0),
            });
        }

        logCastEvent({
            player,
            speechId: match.speechId,
            spellId: match.slot.spellId,
            equipped: match.equipped,
            slotIndex: match.slotIndex,
            accepted: true,
            reason: 'accepted_pending',
            pttHeld,
            pttHoldMs,
            wandEquipped,
            manaCost: debit.debited,
            clientLatencyMs,
            serverProcessedMs: Math.max(0, nowFn() - now),
        });
        return {
            ok: true,
            accepted: true,
            pending: true,
            cast: true,
            mode: 'cast',
            requestId,
            speechId: match.speechId,
            spellId: match.slot.spellId,
            equipped: match.equipped,
            slotIndex: match.slotIndex,
            debitedMana: debit.debited,
            manaDebited: debit.debited,
            creditUsed: debit.creditUsed,
            creditBalance: round2(refundCreditLedger.get(pid) || 0),
            clientLatencyMs,
            serverProcessedMs: Math.max(0, nowFn() - now),
        };
        } finally {
            inFlightCastByPlayer.delete(pid);
        }
    }

    function forgetPlayer(player) {
        const pid = playerKey(player);
        globalCooldownByPlayer.delete(pid);
        windowByPlayer.delete(pid);
        inFlightCastByPlayer.delete(pid);
        for (const key of Array.from(lastSpeechAtByPlayer.keys())) {
            if (key.startsWith(`${pid}:`)) lastSpeechAtByPlayer.delete(key);
        }
        const toRefund = [];
        for (const [reqId, pending] of pendingCasts.entries()) {
            if (playerKey(pending.player) === pid) {
                toRefund.push(pending);
            }
        }
        for (const pending of toRefund) {
            void fizzleAndRefund(pending, 'disconnect');
        }
    }

    function stop() {
        if (stopped) return;
        stopped = true;
        const toRefund = Array.from(pendingCasts.values());
        for (const pending of toRefund) {
            void fizzleAndRefund(pending, 'resource_stop');
        }
        globalCooldownByPlayer.clear();
        windowByPlayer.clear();
        inFlightCastByPlayer.clear();
        lastSpeechAtByPlayer.clear();
    }

    return Object.freeze({
        handleIncantation,
        handleCalibrationAttempt,
        handleCalibrationReset,
        saveDevice,
        loadSavedDevice,
        savePttKey,
        loadSavedPttKey,
        loadCalibration,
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
            runtimeVersion: getRuntimeVersion(),
            stopped,
            speechCastEnabled: isCastModeEnabled(cfg),
            mode: isCastModeEnabled(cfg) ? 'cast' : 'shadow',
            supportedIncantations: SPEECH_INCANTATIONS_1_20_0.length,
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
        DEFAULT_RUNTIME_VERSION,
        MAX_NATIVE_SLOTS,
        METADATA_KEY_DEVICE,
        METADATA_KEY_CALIBRATION,
        METADATA_KEY_PTT_KEY,
        RESERVED_PTT_CONFLICTS,
        normalizePttKey,
        checkPttConflict,
        SPEECH_INCANTATIONS_1_20_0,
        SPEECH_SPOKEN_PHRASES_1_20_0,
        EXCLUDED_NON_EQUIPPABLE_SPEECH_IDS,
        NATIVE_SPEECH_TRANSPORT_BY_SPELL,
        ACCIO_TO_SPEECH_ALIAS,
        unwrapSpellsApi,
        normalizeIncomingSpeechId,
        isCastModeEnabled,
        isSessionNotReadyError,
        normalizeDeviceKey,
        resolveRuntimeVersion,
        extractSpellSlug,
        mapSpellIdToSpeechId,
        calibrationLabelForHits,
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
    const HmpCore = safeImport('hmp-core');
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
        get core() { return HmpCore || getDynamicApi('hmp-core'); },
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
    Events.onClient('viccs:voice:saveDevice', (player, raw) => {
        void service.saveDevice(player, raw);
    });
    Events.onClient('viccs:voice:savePttKey', (player, raw) => {
        void service.savePttKey(player, raw);
    });
    Events.onClient('viccs:voice:calibrationAttempt', (player, raw) => {
        void service.handleCalibrationAttempt(player, raw);
    });
    Events.onClient('viccs:voice:calibrationReset', (player, raw) => {
        void service.handleCalibrationReset(player, raw);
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
            player.sendChat?.(`[Voz] v=${st.runtimeVersion} | modo=${st.mode} | speechCastEnabled=${st.speechCastEnabled} | incantations=${st.supportedIncantations}`);
            return;
        }
        player.emit?.('viccs:voice:toggle', JSON.stringify({ practice: sub === 'practice' }));
    });
    Events.on('resourceStop', (name) => {
        if (!name || name === RESOURCE_NAME) service.stop();
    });

    const st = service.status();
    logger.info?.(`[viccs-voice] Pronto | runtime=${st.runtimeVersion} | modo=${st.mode} | cast=${st.speechCastEnabled} | incantations=${st.supportedIncantations}`);
}
