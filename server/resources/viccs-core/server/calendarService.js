// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Calendário Autoritativo do Servidor
// Arquivo: server/calendarService.js
// Descrição: Fonte única de verdade para data, estação (AutoSeason),
//            decoração sazonal, clima, fase do dia, eventos e
//            multiplicadores sazonais. 100% server-authoritative.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { resolveOverridesDir } = require('./balanceManifest');

const WORLDSTATE_SYSTEM = 'viccs_calendar';
const OVERRIDE_FILENAME = 'viccs-calendar.json';
const OVERRIDE_POLL_MS = 5000;
const TICK_INTERVAL_MS = 5000;

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SEASON_TO_INDEX = Object.freeze({
    spring: 0,
    summer: 1,
    autumn: 2,
    winter: 3,
});

const INDEX_TO_SEASON = Object.freeze(['spring', 'summer', 'autumn', 'winter']);

const SEASON_ALIASES = Object.freeze({
    spring: 'spring',
    primavera: 'spring',
    summer: 'summer',
    verao: 'summer',
    'verão': 'summer',
    autumn: 'autumn',
    fall: 'autumn',
    outono: 'autumn',
    winter: 'winter',
    inverno: 'winter',
});

const SEASON_LABELS = Object.freeze({
    spring: 'Primavera',
    summer: 'Verão',
    autumn: 'Outono',
    winter: 'Inverno',
});

const MONTH_LABELS = Object.freeze([
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
]);

const SEASON_MONTHS = Object.freeze({
    spring: Object.freeze([3, 4, 5]),
    summer: Object.freeze([6, 7, 8]),
    autumn: Object.freeze([9, 10, 11]),
    winter: Object.freeze([12, 1, 2]),
});

const MULTIPLIER_KEYS = Object.freeze([
    'herbologyYield',
    'miningYield',
    'woodcuttingYield',
    'shopPriceMult',
    'classXpMult',
    'questXpMult',
]);

const BONUS_KEY = 'rareDropChanceBonus';
const MULT_MIN = 0.5;
const MULT_MAX = 2.5;
const BONUS_MIN = 0;
const BONUS_MAX = 0.5;

const DEFAULT_MULTIPLIERS = Object.freeze({
    herbologyYield: 1,
    miningYield: 1,
    woodcuttingYield: 1,
    shopPriceMult: 1,
    classXpMult: 1,
    questXpMult: 1,
    rareDropChanceBonus: 0,
});

const DEFAULT_CALENDAR_CONFIG = Object.freeze({
    start: Object.freeze({
        seasonNumber: 1,
        year: 2000,
        month: 12,
        day: 1,
        hour: 9,
        minute: 0,
        second: 0,
    }),
    daysPerMonth: 30,
    timeScale: 1,
    crystalAllowed: false,
    events: Object.freeze([
        Object.freeze({
            id: 'halloween',
            name: 'Halloween',
            label: 'Halloween',
            month: 10,
            startDay: 1,
            endDay: 31,
            decor: 'halloween',
            weather: null,
            enabled: true,
        }),
        Object.freeze({
            id: 'christmas',
            name: 'Natal',
            label: 'Natal',
            month: 12,
            startDay: 1,
            endDay: 31,
            decor: 'christmas',
            weather: null,
            enabled: true,
        }),
    ]),
    weatherBySeason: Object.freeze({
        spring: Object.freeze(['Clear', 'PartlyCloudy', 'Rainy']),
        summer: Object.freeze(['Clear', 'Sunny']),
        autumn: Object.freeze(['Overcast', 'Foggy', 'Rainy']),
        winter: Object.freeze(['Snowy', 'Overcast', 'Clear']),
    }),
    multipliers: Object.freeze({
        spring: Object.freeze({
            herbologyYield: 1.2,
            miningYield: 1.0,
            woodcuttingYield: 1.05,
            shopPriceMult: 1.0,
            classXpMult: 1.05,
            questXpMult: 1.0,
            rareDropChanceBonus: 0.02,
        }),
        summer: Object.freeze({
            herbologyYield: 1.1,
            miningYield: 1.1,
            woodcuttingYield: 1.1,
            shopPriceMult: 1.0,
            classXpMult: 1.0,
            questXpMult: 1.05,
            rareDropChanceBonus: 0.02,
        }),
        autumn: Object.freeze({
            herbologyYield: 1.15,
            miningYield: 1.0,
            woodcuttingYield: 1.05,
            shopPriceMult: 0.95,
            classXpMult: 1.1,
            questXpMult: 1.05,
            rareDropChanceBonus: 0.05,
        }),
        winter: Object.freeze({
            herbologyYield: 0.9,
            miningYield: 1.15,
            woodcuttingYield: 1.0,
            shopPriceMult: 1.05,
            classXpMult: 1.1,
            questXpMult: 1.1,
            rareDropChanceBonus: 0.05,
        }),
    }),
});

function createNoopLogger() {
    return {
        debug() {},
        info() {},
        warn() {},
        error() {},
    };
}

function isPlainObject(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function clampInt(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.trunc(clamp(Math.trunc(n), min, max));
}

function safeDeepClone(value) {
    if (Array.isArray(value)) return value.map(safeDeepClone);
    if (!isPlainObject(value)) return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
        if (UNSAFE_KEYS.has(k)) continue;
        out[k] = safeDeepClone(v);
    }
    return out;
}

function safeMergePlain(target, source) {
    const out = safeDeepClone(isPlainObject(target) ? target : {});
    if (!isPlainObject(source)) return out;
    for (const [k, v] of Object.entries(source)) {
        if (UNSAFE_KEYS.has(k)) continue;
        if (isPlainObject(v) && isPlainObject(out[k])) {
            out[k] = safeMergePlain(out[k], v);
        } else if (Array.isArray(v)) {
            out[k] = v.map(safeDeepClone);
        } else {
            out[k] = v;
        }
    }
    return out;
}

function normalizeSeasonKey(input) {
    if (typeof input === 'number' && Number.isInteger(input) && input >= 0 && input <= 3) {
        return INDEX_TO_SEASON[input];
    }
    if (typeof input === 'string') {
        const clean = input.trim().toLowerCase();
        if (/^[0-3]$/.test(clean)) {
            return INDEX_TO_SEASON[Number(clean)];
        }
        return SEASON_ALIASES[clean] || null;
    }
    return null;
}

function normalizeDecor(input, fallback = 'none') {
    if (typeof input !== 'string') return fallback;
    const clean = input.trim().toLowerCase();
    if (!clean || clean.length > 32) return fallback;
    if (!/^[a-z0-9_-]+$/.test(clean)) return fallback;
    return clean;
}

function normalizeWeather(input, fallback = 'Clear') {
    if (typeof input !== 'string') return fallback;
    const clean = input.trim();
    if (!clean || clean.length > 64) return fallback;
    return clean;
}

function normalizeMonth(input, fallback = 1) {
    return clampInt(input, 1, 12, fallback);
}

function resolveSeasonForMonth(month) {
    const m = normalizeMonth(month, 1);
    if (m === 12 || m === 1 || m === 2) return 'winter';
    if (m >= 3 && m <= 5) return 'spring';
    if (m >= 6 && m <= 8) return 'summer';
    return 'autumn';
}

function getSeasonLabel(season) {
    const key = normalizeSeasonKey(season);
    return key ? SEASON_LABELS[key] : SEASON_LABELS.winter;
}

function normalizeEvent(raw, fallbackIndex = 0) {
    if (!isPlainObject(raw)) return null;
    const month = Number(raw.month);
    const months = Array.isArray(raw.months)
        ? raw.months.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v >= 1 && v <= 12)
        : (Number.isInteger(month) && month >= 1 && month <= 12 ? [month] : []);

    if (months.length === 0) return null;

    const idRaw = typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().toLowerCase()
        : `event_${months[0]}_${fallbackIndex}`;
    const decor = normalizeDecor(raw.decor, 'none');
    const name = typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 64)
        : (typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 64) : idRaw);
    const label = typeof raw.label === 'string' && raw.label.trim()
        ? raw.label.trim().slice(0, 64)
        : name;
    const startDay = clampInt(raw.startDay, 1, 31, 1);
    const endDay = clampInt(raw.endDay, startDay, 31, 31);
    const weather = typeof raw.weather === 'string' && raw.weather.trim()
        ? normalizeWeather(raw.weather, null)
        : null;
    const enabled = raw.enabled !== false;

    return {
        id: idRaw.slice(0, 48),
        name,
        label,
        month: months[0],
        months,
        startDay,
        endDay,
        decor,
        weather,
        enabled,
    };
}

function normalizeEventsList(rawEvents, fallbackEvents) {
    const source = Array.isArray(rawEvents) ? rawEvents : fallbackEvents;
    const out = [];
    for (let i = 0; i < source.length; i++) {
        const normalized = normalizeEvent(source[i], i);
        if (normalized) out.push(normalized);
    }
    return out;
}

function resolveActiveEvent(month, day, events = DEFAULT_CALENDAR_CONFIG.events) {
    const m = normalizeMonth(month, 1);
    const d = clampInt(day, 1, 31, 1);
    const list = Array.isArray(events) ? events : [];
    for (const ev of list) {
        if (!ev || ev.enabled === false) continue;
        const months = Array.isArray(ev.months)
            ? ev.months
            : (Number.isInteger(ev.month) ? [ev.month] : []);
        if (!months.includes(m)) continue;
        const startDay = clampInt(ev.startDay, 1, 31, 1);
        const endDay = clampInt(ev.endDay, startDay, 31, 31);
        if (d < startDay || d > endDay) continue;
        return {
            id: String(ev.id || ev.decor || `event_${m}`),
            name: String(ev.name || ev.label || ev.id || 'Evento'),
            label: String(ev.label || ev.name || ev.id || 'Evento'),
            month: m,
            startDay,
            endDay,
            decor: normalizeDecor(ev.decor, 'none'),
            weather: typeof ev.weather === 'string' && ev.weather.trim() ? normalizeWeather(ev.weather, null) : null,
        };
    }
    return null;
}

function resolveDecorForMonth(month, events = DEFAULT_CALENDAR_CONFIG.events, day = 1) {
    const m = normalizeMonth(month, 1);
    if (Array.isArray(events)) {
        const active = resolveActiveEvent(m, day, events);
        if (active && active.decor && active.decor !== 'none') {
            return active.decor;
        }
        return 'none';
    }
    if (m === 10) return 'halloween';
    if (m === 12) return 'christmas';
    return 'none';
}

function normalizeMultipliers(raw, fallback = DEFAULT_MULTIPLIERS) {
    const src = isPlainObject(raw) ? raw : {};
    const out = {};
    for (const key of MULTIPLIER_KEYS) {
        const fb = Number.isFinite(Number(fallback[key])) ? clamp(Number(fallback[key]), MULT_MIN, MULT_MAX) : 1;
        const rawVal = src[key];
        const num = Number(rawVal);
        out[key] = rawVal !== undefined && Number.isFinite(num)
            ? Number(clamp(num, MULT_MIN, MULT_MAX).toFixed(4))
            : Number(fb.toFixed(4));
    }
    const bonusFb = Number.isFinite(Number(fallback[BONUS_KEY])) ? clamp(Number(fallback[BONUS_KEY]), BONUS_MIN, BONUS_MAX) : 0;
    const rawBonus = src[BONUS_KEY];
    const bonusNum = Number(rawBonus);
    out[BONUS_KEY] = rawBonus !== undefined && Number.isFinite(bonusNum)
        ? Number(clamp(bonusNum, BONUS_MIN, BONUS_MAX).toFixed(4))
        : Number(bonusFb.toFixed(4));
    return out;
}

function normalizeWeatherBySeason(raw, fallback = DEFAULT_CALENDAR_CONFIG.weatherBySeason) {
    const out = {};
    for (const season of INDEX_TO_SEASON) {
        const candidate = isPlainObject(raw) ? raw[season] : undefined;
        const fb = Array.isArray(fallback[season]) && fallback[season].length > 0
            ? fallback[season]
            : ['Clear'];
        if (typeof candidate === 'string' && candidate.trim()) {
            out[season] = [normalizeWeather(candidate, fb[0])];
        } else if (Array.isArray(candidate) && candidate.length > 0) {
            const valid = candidate
                .filter((entry) => typeof entry === 'string' && entry.trim())
                .map((entry) => normalizeWeather(entry, ''))
                .filter(Boolean);
            out[season] = valid.length > 0 ? valid : fb.slice();
        } else {
            out[season] = fb.slice();
        }
    }
    return out;
}

function normalizeEffectiveConfig(baseDefaults, overrideObj, logger) {
    const merged = safeMergePlain(DEFAULT_CALENDAR_CONFIG, baseDefaults);
    if (isPlainObject(overrideObj)) {
        if (overrideObj.crystalAllowed === true) {
            logger.warn('[calendar] Override tentou definir crystalAllowed=true; forçado para false (proibição global).');
        }
        // Mescla com cuidado sem permitir poluição ou crystalAllowed=true
        const cleaned = safeDeepClone(overrideObj);
        if (Array.isArray(overrideObj.events)) {
            cleaned.events = overrideObj.events;
        }
        if (isPlainObject(cleaned.multipliers)) {
            for (const key of Object.keys(cleaned.multipliers)) {
                if (key === 'crystalAllowed') delete cleaned.multipliers[key];
            }
        }
        delete cleaned.crystalAllowed;
        Object.assign(merged, safeMergePlain(merged, cleaned));
        if (Array.isArray(overrideObj.events)) {
            merged.events = overrideObj.events;
        }
    }

    const startRaw = isPlainObject(merged.start) ? merged.start : DEFAULT_CALENDAR_CONFIG.start;
    const daysPerMonth = clampInt(merged.daysPerMonth, 1, 31, DEFAULT_CALENDAR_CONFIG.daysPerMonth);
    const timeScaleNum = Number(merged.timeScale);
    const timeScale = Number.isFinite(timeScaleNum) ? clamp(timeScaleNum, 0, 600) : DEFAULT_CALENDAR_CONFIG.timeScale;

    const events = normalizeEventsList(merged.events, DEFAULT_CALENDAR_CONFIG.events);
    const weatherBySeason = normalizeWeatherBySeason(merged.weatherBySeason, DEFAULT_CALENDAR_CONFIG.weatherBySeason);

    const rawMults = isPlainObject(merged.multipliers) ? merged.multipliers : {};
    const multipliersBySeason = {};
    for (const season of INDEX_TO_SEASON) {
        const defaultSeasonMults = DEFAULT_CALENDAR_CONFIG.multipliers[season] || DEFAULT_MULTIPLIERS;
        const candidate = isPlainObject(rawMults[season]) ? rawMults[season] : {};
        multipliersBySeason[season] = normalizeMultipliers(candidate, defaultSeasonMults);
    }

    return {
        start: {
            seasonNumber: clampInt(startRaw.seasonNumber, 1, 9999, 1),
            year: clampInt(startRaw.year, 0, 9999, 2000),
            month: normalizeMonth(startRaw.month, 12),
            day: clampInt(startRaw.day, 1, daysPerMonth, 1),
            hour: clampInt(startRaw.hour, 0, 23, 9),
            minute: clampInt(startRaw.minute, 0, 59, 0),
            second: clampInt(startRaw.second, 0, 59, 0),
        },
        daysPerMonth,
        timeScale,
        crystalAllowed: false,
        events,
        weatherBySeason,
        multipliers: multipliersBySeason,
    };
}

function resolveDayPhase(hour) {
    const h = clampInt(hour, 0, 23, 0);
    if (h >= 5 && h <= 6) return 'dawn';
    if (h >= 7 && h <= 17) return 'day';
    if (h >= 18 && h <= 19) return 'dusk';
    return 'night';
}

function parseDateInput(input, daysPerMonth, current) {
    if (typeof input === 'string') {
        const match = /^(\d{1,4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/.exec(input.trim());
        if (!match) return null;
        return {
            year: clampInt(match[1], 0, 9999, current.year),
            month: clampInt(match[2], 1, 12, current.month),
            day: clampInt(match[3], 1, daysPerMonth, current.day),
            hour: match[4] !== undefined ? clampInt(match[4], 0, 23, current.hour) : current.hour,
            minute: match[5] !== undefined ? clampInt(match[5], 0, 59, current.minute) : current.minute,
            second: match[6] !== undefined ? clampInt(match[6], 0, 59, current.second) : current.second,
            seasonNumber: current.seasonNumber,
        };
    }

    if (!isPlainObject(input)) return null;

    const year = input.year !== undefined ? clampInt(input.year, 0, 9999, current.year) : current.year;
    const month = input.month !== undefined ? clampInt(input.month, 1, 12, current.month) : current.month;
    const day = input.day !== undefined ? clampInt(input.day, 1, daysPerMonth, current.day) : clamp(current.day, 1, daysPerMonth);
    const hour = input.hour !== undefined ? clampInt(input.hour, 0, 23, current.hour) : current.hour;
    const minute = input.minute !== undefined ? clampInt(input.minute, 0, 59, current.minute) : current.minute;
    const second = input.second !== undefined ? clampInt(input.second, 0, 59, current.second) : current.second;
    const seasonNumber = input.seasonNumber !== undefined
        ? clampInt(input.seasonNumber, 1, 9999, current.seasonNumber)
        : current.seasonNumber;

    return { year, month, day, hour, minute, second, seasonNumber };
}

function createCalendarService({
    world = null,
    nativeWorld = null,
    worldState = null,
    events = null,
    logger = null,
    overridesDir = null,
    defaults = null,
    now = Date.now,
    pollIntervalMs = OVERRIDE_POLL_MS,
    tickIntervalMs = TICK_INTERVAL_MS,
} = {}) {
    const log = logger && typeof logger === 'object' ? {
        debug: typeof logger.debug === 'function' ? logger.debug.bind(logger) : () => {},
        info: typeof logger.info === 'function' ? logger.info.bind(logger) : () => {},
        warn: typeof logger.warn === 'function' ? logger.warn.bind(logger) : () => {},
        error: typeof logger.error === 'function' ? logger.error.bind(logger) : () => {},
    } : createNoopLogger();

    const resolvedOverridesDir = overridesDir && typeof overridesDir === 'string' && overridesDir.trim()
        ? path.resolve(overridesDir.trim())
        : resolveOverridesDir();
    const overrideFilePath = path.join(resolvedOverridesDir, OVERRIDE_FILENAME);

    function getNowMs() {
        const val = Number(now());
        return Number.isFinite(val) ? val : Date.now();
    }

    let effectiveConfig = normalizeEffectiveConfig(defaults, null, log);
    let overrideRevision = 0;
    let lastOverrideMtimeMs = null;
    let lastOverrideRaw = null;
    let pollTimer = null;
    let tickTimer = null;
    let lastTickAtMs = getNowMs();
    let accumulatedSeconds = 0;
    let lastObservedWorldClock = null;
    let lastPushedWorldClock = null;
    let worldStateRegistered = false;
    let started = false;
    let transitionId = 0;

    // Estado interno autoritativo (fallback quando worldState/world não estão presentes)
    let state = {
        seasonNumber: effectiveConfig.start.seasonNumber,
        year: effectiveConfig.start.year,
        month: effectiveConfig.start.month,
        day: effectiveConfig.start.day,
        hour: effectiveConfig.start.hour,
        minute: effectiveConfig.start.minute,
        second: effectiveConfig.start.second,
        season: resolveSeasonForMonth(effectiveConfig.start.month),
        decor: resolveDecorForMonth(effectiveConfig.start.month, effectiveConfig.events, effectiveConfig.start.day),
        weather: pickWeatherForSeason(resolveSeasonForMonth(effectiveConfig.start.month), effectiveConfig.start.day),
        timeScale: effectiveConfig.timeScale,
        manualSeason: null,
        manualDecor: null,
        manualWeather: null,
        activeEvent: resolveActiveEvent(effectiveConfig.start.month, effectiveConfig.start.day, effectiveConfig.events),
    };

    const memoryStore = new Map();

    function pickWeatherForSeason(seasonKey, dayOfMonth = 1) {
        const list = effectiveConfig.weatherBySeason[seasonKey];
        if (!Array.isArray(list) || list.length === 0) return 'Clear';
        const idx = Math.max(0, (clampInt(dayOfMonth, 1, 31, 1) - 1) % list.length);
        return list[idx] || 'Clear';
    }

    function recomputeDerived({ clearManual = false } = {}) {
        if (clearManual) {
            state.manualSeason = null;
            state.manualDecor = null;
            state.manualWeather = null;
        }
        const autoSeason = resolveSeasonForMonth(state.month);
        const activeEvent = resolveActiveEvent(state.month, state.day, effectiveConfig.events);
        const autoDecor = activeEvent && activeEvent.decor && activeEvent.decor !== 'none'
            ? activeEvent.decor
            : 'none';

        state.season = state.manualSeason || autoSeason;
        state.activeEvent = activeEvent;
        state.decor = state.manualDecor !== null ? state.manualDecor : autoDecor;

        const eventWeather = activeEvent && activeEvent.weather ? activeEvent.weather : null;
        const autoWeather = eventWeather || pickWeatherForSeason(state.season, state.day);
        state.weather = state.manualWeather !== null ? state.manualWeather : autoWeather;
        state.timeScale = effectiveConfig.timeScale;
    }

    function getSeasonPosition(seasonKey, month, day, daysPerMonth) {
        const months = SEASON_MONTHS[seasonKey] || SEASON_MONTHS.winter;
        const pos = months.indexOf(month);
        const monthOffset = pos >= 0 ? pos : 0;
        const daysInSeason = months.length * daysPerMonth;
        const dayOfSeason = clamp(monthOffset * daysPerMonth + day, 1, daysInSeason);
        return { dayOfSeason, daysInSeason };
    }

    function buildSnapshot() {
        const daysInMonth = effectiveConfig.daysPerMonth;
        const clampedDay = clamp(state.day, 1, daysInMonth);
        const seasonKey = normalizeSeasonKey(state.season) || resolveSeasonForMonth(state.month);
        const seasonIndex = SEASON_TO_INDEX[seasonKey];
        const { dayOfSeason, daysInSeason } = getSeasonPosition(seasonKey, state.month, clampedDay, daysInMonth);
        const hour = clampInt(state.hour, 0, 23, 0);
        const minute = clampInt(state.minute, 0, 59, 0);
        const second = clampInt(state.second, 0, 59, 0);
        const isNight = hour >= 20 || hour < 5;
        const dayPhase = resolveDayPhase(hour);
        const multipliers = safeDeepClone(effectiveConfig.multipliers[seasonKey] || DEFAULT_MULTIPLIERS);

        return {
            seasonNumber: state.seasonNumber,
            season: seasonKey,
            seasonIndex,
            seasonLabel: SEASON_LABELS[seasonKey],
            year: state.year,
            month: state.month,
            monthLabel: MONTH_LABELS[state.month - 1] || String(state.month),
            day: clampedDay,
            hour,
            minute,
            second,
            dayOfSeason,
            daysInSeason,
            dayOfMonth: clampedDay,
            daysInMonth,
            isNight,
            dayPhase,
            decor: state.decor,
            activeEvent: state.activeEvent ? safeDeepClone(state.activeEvent) : null,
            weather: state.weather,
            timeScale: state.timeScale,
            multipliers,
            crystalAllowed: false,
            overrideRevision,
            transitionId,
        };
    }

    function changeSignature(snap) {
        return JSON.stringify({
            sn: snap.seasonNumber,
            y: snap.year,
            m: snap.month,
            d: snap.day,
            h: snap.hour,
            mi: snap.minute,
            dp: snap.dayPhase,
            s: snap.season,
            dc: snap.decor,
            w: snap.weather,
            ev: snap.activeEvent ? snap.activeEvent.id : null,
            ts: snap.timeScale,
            or: snap.overrideRevision,
        });
    }

    function getWorldEnv() {
        if (world && typeof world === 'object' && world.environment && typeof world.environment === 'object') {
            return world.environment;
        }
        return null;
    }

    function getNativeWorld() {
        if (nativeWorld && typeof nativeWorld === 'object') return nativeWorld;
        return null;
    }

    function callWorldSetter(methodName, args) {
        const env = getWorldEnv();
        const native = getNativeWorld();
        let called = false;

        if (env && typeof env[methodName] === 'function') {
            called = true;
            try {
                env[methodName](...args);
                return true;
            } catch (error) {
                log.warn(`[calendar] Falha em world.environment.${methodName}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }

        if (native && typeof native[methodName] === 'function') {
            called = true;
            try {
                native[methodName](...args);
                return true;
            } catch (error) {
                log.warn(`[calendar] Falha em nativeWorld.${methodName}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }

        if (!called) {
            log.debug(`[calendar] Setter '${methodName}' indisponível no ambiente atual.`);
        }
        return false;
    }

    function applyToWorld() {
        const seasonIndex = SEASON_TO_INDEX[state.season] ?? 3;
        callWorldSetter('setSeason', [seasonIndex]);
        callWorldSetter('setDecor', [state.decor]);
        callWorldSetter('setWeather', [state.weather]);
        callWorldSetter('setDate', [state.day, state.month, state.year]);
        callWorldSetter('setTime', [state.hour, state.minute, state.second]);
        callWorldSetter('setTimeScale', [state.timeScale]);
    }

    function readClockFromWorld() {
        const env = getWorldEnv();
        let src = null;
        if (env && typeof env.state === 'function') {
            try {
                src = env.state();
            } catch (_) {
                src = null;
            }
        }
        if (!src) {
            src = getNativeWorld();
        }
        if (!src || typeof src !== 'object') return null;

        const out = {};
        if (Number.isFinite(Number(src.hour))) out.hour = clampInt(src.hour, 0, 23, state.hour);
        if (Number.isFinite(Number(src.minute))) out.minute = clampInt(src.minute, 0, 59, state.minute);
        if (Number.isFinite(Number(src.second))) out.second = clampInt(src.second, 0, 59, state.second);
        return Object.keys(out).length > 0 ? out : null;
    }

    function ensureWorldStateRegistered() {
        if (worldStateRegistered) return true;
        if (!worldState || !worldState.systems || typeof worldState.systems.register !== 'function') {
            return false;
        }
        try {
            const already = typeof worldState.systems.has === 'function' && worldState.systems.has(WORLDSTATE_SYSTEM);
            if (!already) {
                worldState.systems.register(WORLDSTATE_SYSTEM, {
                    broadcast: true,
                    validateKey: (key) => (typeof key === 'string' && key.length >= 1 && key.length <= 64) ? true : 'invalid calendar key',
                    validateValue: (_key, value) => (typeof value === 'string' && value.length <= 256) ? true : 'invalid calendar value',
                });
            }
            worldStateRegistered = true;
            return true;
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            if (/already registered/i.test(msg)) {
                worldStateRegistered = true;
                return true;
            }
            log.warn(`[calendar] Não foi possível registrar '${WORLDSTATE_SYSTEM}' no worldState: ${msg}`);
            return false;
        }
    }

    function persistEntry(key, obj) {
        const raw = JSON.stringify(obj);
        if (raw.length > 256) {
            log.warn(`[calendar] Payload worldState '${key}' excedeu 256 chars (${raw.length}); mantendo apenas em memória.`);
            memoryStore.set(key, raw);
            return;
        }
        memoryStore.set(key, raw);
        if (!worldState || !worldState.state || typeof worldState.state.set !== 'function') return;
        if (!ensureWorldStateRegistered()) return;
        try {
            const result = worldState.state.set(WORLDSTATE_SYSTEM, key, raw);
            if (result && typeof result.catch === 'function') {
                result.catch((error) => {
                    log.warn(`[calendar] Falha ao persistir '${key}' no worldState: ${error instanceof Error ? error.message : String(error)}`);
                });
            }
        } catch (error) {
            log.warn(`[calendar] Erro síncrono ao persistir '${key}' no worldState: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    function persistState() {
        persistEntry('date', {
            y: state.year,
            m: state.month,
            d: state.day,
            sn: state.seasonNumber,
        });
        persistEntry('time', {
            h: state.hour,
            m: state.minute,
            s: state.second,
            ts: state.timeScale,
        });
        persistEntry('env', {
            s: state.season,
            dc: state.decor,
            w: state.weather,
            ms: state.manualSeason,
            md: state.manualDecor,
            mw: state.manualWeather,
        });
        persistEntry('meta', {
            tid: transitionId,
            or: overrideRevision,
            ev: state.activeEvent ? state.activeEvent.id : null,
            at: Number(now()) || 0,
        });
    }

    function readPersistedEntry(key) {
        let raw = null;
        if (worldState && worldState.state && typeof worldState.state.get === 'function') {
            try {
                raw = worldState.state.get(WORLDSTATE_SYSTEM, key);
            } catch (_) {
                raw = null;
            }
        }
        if (typeof raw !== 'string') {
            raw = memoryStore.get(key) || null;
        }
        if (typeof raw !== 'string' || !raw.trim()) return null;
        try {
            const parsed = JSON.parse(raw);
            return isPlainObject(parsed) ? parsed : null;
        } catch (_) {
            return null;
        }
    }

    function hydrateFromWorldState() {
        const dateRow = readPersistedEntry('date');
        const timeRow = readPersistedEntry('time');
        const envRow = readPersistedEntry('env');
        const metaRow = readPersistedEntry('meta');

        if (!dateRow && !timeRow && !envRow) return false;

        if (dateRow) {
            state.year = clampInt(dateRow.y, 0, 9999, state.year);
            state.month = normalizeMonth(dateRow.m, state.month);
            state.day = clampInt(dateRow.d, 1, effectiveConfig.daysPerMonth, state.day);
            state.seasonNumber = clampInt(dateRow.sn, 1, 9999, state.seasonNumber);
        }
        if (timeRow) {
            state.hour = clampInt(timeRow.h, 0, 23, state.hour);
            state.minute = clampInt(timeRow.m, 0, 59, state.minute);
            state.second = clampInt(timeRow.s, 0, 59, state.second);
        }
        if (envRow) {
            state.manualSeason = envRow.ms ? normalizeSeasonKey(envRow.ms) : null;
            state.manualDecor = typeof envRow.md === 'string' && envRow.md ? normalizeDecor(envRow.md, null) : null;
            state.manualWeather = typeof envRow.mw === 'string' && envRow.mw ? normalizeWeather(envRow.mw, null) : null;
        }
        if (metaRow && Number.isInteger(Number(metaRow.tid)) && Number(metaRow.tid) >= 0) {
            transitionId = Number(metaRow.tid);
        }
        resetClockTracking();
        recomputeDerived();
        return true;
    }

    function resetClockTracking() {
        accumulatedSeconds = 0;
        lastTickAtMs = getNowMs();
        lastObservedWorldClock = null;
        lastPushedWorldClock = null;
    }

    function worldClockChanged(prev, next) {
        if (!prev || !next) return false;
        if (next.hour !== undefined && next.hour !== prev.hour) return true;
        if (next.minute !== undefined && next.minute !== prev.minute) return true;
        if (next.second !== undefined && next.second !== prev.second) return true;
        return false;
    }

    function worldClockMatchesClock(wc, ref) {
        if (!wc || !ref) return false;
        if (wc.hour !== undefined && wc.hour !== ref.hour) return false;
        if (wc.minute !== undefined && wc.minute !== ref.minute) return false;
        if (wc.second !== undefined && wc.second !== ref.second) return false;
        return true;
    }

    function advanceClockSeconds(wholeSeconds) {
        if (!Number.isFinite(wholeSeconds) || wholeSeconds <= 0) {
            return { minuteChanged: false, dayOverflow: 0 };
        }
        const prevTotalMinutes = state.hour * 60 + state.minute;
        const totalSec = state.hour * 3600 + state.minute * 60 + state.second + wholeSeconds;
        const dayOverflow = Math.floor(totalSec / 86400);
        const daySec = totalSec % 86400;
        state.hour = Math.floor(daySec / 3600);
        state.minute = Math.floor((daySec % 3600) / 60);
        state.second = daySec % 60;
        const nextTotalMinutes = state.hour * 60 + state.minute;
        return {
            minuteChanged: dayOverflow > 0 || nextTotalMinutes !== prevTotalMinutes,
            dayOverflow,
        };
    }

    function emitChanged({ force = false, beforeSig = null } = {}) {
        const snap = buildSnapshot();
        const afterSig = changeSignature(snap);
        if (!force && beforeSig !== null && beforeSig === afterSig) {
            return false;
        }
        transitionId += 1;
        const payload = buildSnapshot();
        persistState();
        if (events && typeof events.emit === 'function') {
            try {
                events.emit('viccs:calendar:changed', payload);
            } catch (error) {
                log.warn(`[calendar] Listener de viccs:calendar:changed falhou: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        return true;
    }

    function reloadOverrides({ silent = false } = {}) {
        const beforeSig = changeSignature(buildSnapshot());
        let fileExists = false;
        let mtimeMs = null;

        try {
            if (fs.existsSync(overrideFilePath)) {
                const stat = fs.statSync(overrideFilePath);
                if (stat.isFile()) {
                    fileExists = true;
                    mtimeMs = stat.mtimeMs;
                }
            }
        } catch (error) {
            log.warn(`[calendar] Falha ao inspecionar override '${overrideFilePath}': ${error instanceof Error ? error.message : String(error)}`);
            return { reloaded: false, overrideRevision, error: 'stat_failed' };
        }

        if (!fileExists) {
            if (lastOverrideRaw !== null) {
                lastOverrideRaw = null;
                lastOverrideMtimeMs = null;
                overrideRevision += 1;
                effectiveConfig = normalizeEffectiveConfig(defaults, null, log);
                state.day = clamp(state.day, 1, effectiveConfig.daysPerMonth);
                recomputeDerived();
                applyToWorld();
                emitChanged({ force: false, beforeSig });
                if (!silent) log.info(`[calendar] Override removido; revertido para defaults (rev ${overrideRevision}).`);
                return { reloaded: true, overrideRevision, removed: true };
            }
            return { reloaded: false, overrideRevision };
        }

        if (lastOverrideMtimeMs !== null && mtimeMs === lastOverrideMtimeMs) {
            return { reloaded: false, overrideRevision };
        }

        let raw = '';
        let parsed = null;
        try {
            raw = fs.readFileSync(overrideFilePath, 'utf8');
            parsed = JSON.parse(raw);
            if (!isPlainObject(parsed)) {
                throw new TypeError('Override de calendário deve ser um objeto JSON.');
            }
        } catch (error) {
            lastOverrideMtimeMs = mtimeMs;
            log.warn(`[calendar] Override inválido em '${overrideFilePath}'; mantendo config anterior: ${error instanceof Error ? error.message : String(error)}`);
            return { reloaded: false, overrideRevision, error: 'invalid_json' };
        }

        lastOverrideMtimeMs = mtimeMs;
        if (raw === lastOverrideRaw) {
            return { reloaded: false, overrideRevision };
        }

        lastOverrideRaw = raw;
        overrideRevision += 1;
        effectiveConfig = normalizeEffectiveConfig(defaults, parsed, log);
        state.day = clamp(state.day, 1, effectiveConfig.daysPerMonth);
        recomputeDerived();
        applyToWorld();
        emitChanged({ force: false, beforeSig });
        if (!silent) {
            log.info(`[calendar] Override carregado (rev ${overrideRevision}): ${overrideFilePath}`);
        }
        return { reloaded: true, overrideRevision };
    }

    function setDate(input, opts = {}) {
        const beforeSig = changeSignature(buildSnapshot());
        const parsed = parseDateInput(input, effectiveConfig.daysPerMonth, state);
        if (!parsed) {
            throw new TypeError('[calendar] Data inválida fornecida para setDate.');
        }

        state.year = parsed.year;
        state.month = parsed.month;
        state.day = parsed.day;
        state.hour = parsed.hour;
        state.minute = parsed.minute;
        state.second = parsed.second;
        state.seasonNumber = parsed.seasonNumber;

        resetClockTracking();
        recomputeDerived({ clearManual: opts.keepManualOverrides !== true });
        applyToWorld();
        emitChanged({ force: opts.forceEmit === true, beforeSig });
        return buildSnapshot();
    }

    function setSeason(season, opts = {}) {
        const beforeSig = changeSignature(buildSnapshot());
        if (season === null || season === undefined || (typeof season === 'string' && season.trim().toLowerCase() === 'auto') || opts.auto === true) {
            state.manualSeason = null;
            recomputeDerived();
            applyToWorld();
            emitChanged({ force: opts.forceEmit === true, beforeSig });
            return buildSnapshot();
        }
        const key = normalizeSeasonKey(season);
        if (!key) {
            throw new TypeError(`[calendar] Estação inválida: '${String(season)}'.`);
        }
        state.manualSeason = key;
        if (opts.keepManualWeather !== true) {
            state.manualWeather = null;
        }
        recomputeDerived();
        applyToWorld();
        emitChanged({ force: opts.forceEmit === true, beforeSig });
        return buildSnapshot();
    }

    function setDecor(decor, opts = {}) {
        const beforeSig = changeSignature(buildSnapshot());
        if (decor === null || decor === undefined || (typeof decor === 'string' && decor.trim().toLowerCase() === 'auto') || opts.auto === true) {
            state.manualDecor = null;
            recomputeDerived();
            applyToWorld();
            emitChanged({ force: opts.forceEmit === true, beforeSig });
            return buildSnapshot();
        }
        const clean = normalizeDecor(decor, null);
        if (!clean) {
            throw new TypeError(`[calendar] Decoração inválida: '${String(decor)}'.`);
        }
        state.manualDecor = clean;
        recomputeDerived();
        applyToWorld();
        emitChanged({ force: opts.forceEmit === true, beforeSig });
        return buildSnapshot();
    }

    function setWeather(weather, opts = {}) {
        const beforeSig = changeSignature(buildSnapshot());
        if (weather === null || weather === undefined || (typeof weather === 'string' && weather.trim().toLowerCase() === 'auto') || opts.auto === true) {
            state.manualWeather = null;
            recomputeDerived();
            applyToWorld();
            emitChanged({ force: opts.forceEmit === true, beforeSig });
            return buildSnapshot();
        }
        const clean = normalizeWeather(weather, null);
        if (!clean) {
            throw new TypeError(`[calendar] Clima inválido: '${String(weather)}'.`);
        }
        state.manualWeather = clean;
        recomputeDerived();
        applyToWorld();
        emitChanged({ force: opts.forceEmit === true, beforeSig });
        return buildSnapshot();
    }

    function advanceDays(n = 1) {
        const delta = Math.trunc(Number(n));
        if (!Number.isFinite(delta) || delta === 0) {
            return buildSnapshot();
        }
        const beforeSig = changeSignature(buildSnapshot());
        const beforeMonth = state.month;
        const dpm = effectiveConfig.daysPerMonth;

        // Matemática segura em meses de tamanho `daysPerMonth`
        const totalMonths = state.year * 12 + (state.month - 1);
        const totalDays = totalMonths * dpm + (state.day - 1) + delta;
        const clampedDays = Math.max(0, totalDays);

        const nextTotalMonths = Math.floor(clampedDays / dpm);
        state.day = (clampedDays % dpm) + 1;
        state.month = (nextTotalMonths % 12) + 1;
        state.year = Math.floor(nextTotalMonths / 12);

        const monthChanged = state.month !== beforeMonth || Math.abs(delta) >= dpm;
        recomputeDerived({ clearManual: monthChanged });
        applyToWorld();
        emitChanged({ force: false, beforeSig });
        return buildSnapshot();
    }

    function tick() {
        const beforeSig = changeSignature(buildSnapshot());
        const prevHour = state.hour;
        const nowMs = getNowMs();
        const elapsedSec = Math.max(0, (nowMs - lastTickAtMs) / 1000);
        lastTickAtMs = nowMs;

        const worldClock = readClockFromWorld();
        let worldAdvanced = false;
        if (worldClock) {
            const matchesPushed = lastPushedWorldClock !== null && worldClockMatchesClock(worldClock, lastPushedWorldClock);
            if (matchesPushed) {
                lastObservedWorldClock = { ...worldClock };
                lastPushedWorldClock = null;
                worldAdvanced = false;
            } else if (lastObservedWorldClock === null) {
                worldAdvanced = !worldClockMatchesClock(worldClock, state);
                lastObservedWorldClock = { ...worldClock };
            } else {
                worldAdvanced = worldClockChanged(lastObservedWorldClock, worldClock);
                if (worldAdvanced) {
                    lastObservedWorldClock = { ...worldClock };
                    lastPushedWorldClock = null;
                }
            }
        }

        if (worldAdvanced && worldClock) {
            const nextHour = worldClock.hour !== undefined ? worldClock.hour : state.hour;
            const nextMinute = worldClock.minute !== undefined ? worldClock.minute : state.minute;
            const nextSecond = worldClock.second !== undefined ? worldClock.second : state.second;
            accumulatedSeconds = 0;

            // Detecta virada de meia-noite no relógio do mundo (ex.: 23 -> 0)
            if (prevHour >= 20 && nextHour < 5) {
                state.hour = nextHour;
                state.minute = nextMinute;
                state.second = nextSecond;
                return advanceDays(1);
            }

            state.hour = nextHour;
            state.minute = nextMinute;
            state.second = nextSecond;
        } else if (effectiveConfig.timeScale > 0 && elapsedSec > 0) {
            accumulatedSeconds += elapsedSec * effectiveConfig.timeScale;
            const wholeSeconds = Math.floor(accumulatedSeconds);
            if (wholeSeconds > 0) {
                accumulatedSeconds -= wholeSeconds;
                const { minuteChanged, dayOverflow } = advanceClockSeconds(wholeSeconds);
                if (dayOverflow > 0) {
                    lastPushedWorldClock = { hour: state.hour, minute: state.minute, second: state.second };
                    return advanceDays(dayOverflow);
                }
                if (minuteChanged) {
                    lastPushedWorldClock = { hour: state.hour, minute: state.minute, second: state.second };
                    callWorldSetter('setTime', [state.hour, state.minute, state.second]);
                }
            }
        }

        recomputeDerived();
        emitChanged({ force: false, beforeSig });
        return buildSnapshot();
    }

    function refresh() {
        recomputeDerived();
        applyToWorld();
        emitChanged({ force: true });
        return buildSnapshot();
    }

    function start() {
        if (started) return buildSnapshot();
        started = true;
        ensureWorldStateRegistered();
        reloadOverrides({ silent: true });
        const hydrated = hydrateFromWorldState();
        recomputeDerived();
        applyToWorld();
        if (!hydrated) {
            persistState();
        }
        resetClockTracking();

        const interval = Math.max(1000, Math.trunc(Number(pollIntervalMs) || OVERRIDE_POLL_MS));
        pollTimer = setInterval(() => {
            reloadOverrides();
        }, interval);
        if (pollTimer && typeof pollTimer.unref === 'function') {
            pollTimer.unref();
        }

        const tickInterval = Math.max(50, Math.trunc(Number(tickIntervalMs) || TICK_INTERVAL_MS));
        tickTimer = setInterval(() => {
            tick();
        }, tickInterval);
        if (tickTimer && typeof tickTimer.unref === 'function') {
            tickTimer.unref();
        }

        log.info(`[calendar] Iniciado: ${state.year}-${String(state.month).padStart(2, '0')}-${String(state.day).padStart(2, '0')} (${state.season}/${state.decor}, clima=${state.weather}).`);
        return buildSnapshot();
    }

    function stop() {
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
        if (tickTimer) {
            clearInterval(tickTimer);
            tickTimer = null;
        }
        started = false;
    }

    function getModifiers() {
        const snap = buildSnapshot();
        return {
            ...snap.multipliers,
            crystalAllowed: false,
            season: snap.season,
            seasonIndex: snap.seasonIndex,
            seasonLabel: snap.seasonLabel,
            decor: snap.decor,
            activeEvent: snap.activeEvent ? snap.activeEvent.id : null,
        };
    }

    return Object.freeze({
        getState: buildSnapshot,
        getModifiers,
        getSeasonLabel,
        resolveSeasonForMonth,
        resolveDecorForMonth: (month, customEvents) => resolveDecorForMonth(
            month,
            customEvents !== undefined ? customEvents : effectiveConfig.events,
            state.day
        ),
        setDate,
        setSeason,
        setDecor,
        setWeather,
        advanceDays,
        tick,
        refresh,
        reloadOverrides,
        start,
        stop,
    });
}

module.exports = {
    createCalendarService,
    DEFAULT_CALENDAR_CONFIG,
    WORLDSTATE_SYSTEM,
    OVERRIDE_FILENAME,
    SEASON_TO_INDEX,
    INDEX_TO_SEASON,
    SEASON_LABELS,
    MONTH_LABELS,
    getSeasonLabel,
    resolveSeasonForMonth,
    resolveDecorForMonth,
    resolveDayPhase,
};
