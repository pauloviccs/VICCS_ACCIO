import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { EngineError, atomicWriteJson } from './manifestEngine.mjs';

export const CALENDAR_OVERRIDE_FILENAME = 'viccs-calendar.json';
export const CALENDAR_OVERRIDE_SCHEMA = 'viccs-calendar-override';
export const CALENDAR_HISTORY_NAMESPACE = 'viccs-calendar';
export const CALENDAR_HOT_RELOAD_SECONDS = 5;

export const CALENDAR_SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
export const CALENDAR_DECORS = Object.freeze(['game', 'none', 'halloween', 'christmas']);

const SEASON_WITH_AUTO = new Set(['auto', ...CALENDAR_SEASONS]);
const DECOR_WITH_AUTO = new Set(['auto', ...CALENDAR_DECORS]);
const VALID_DECORS = new Set(CALENDAR_DECORS);
const MULTIPLIER_KEYS = Object.freeze([
  'herbology',
  'mining',
  'woodcutting',
  'shopPrice',
  'classXp',
  'questXp',
]);
const ALLOWED_TOP_LEVEL_KEYS = new Set([
  'seasonLabel',
  'startYear',
  'startMonth',
  'endYear',
  'endMonth',
  'daysPerMonth',
  'timeScale',
  'season',
  'decor',
  'events',
  'weatherBySeason',
  'multipliers',
]);
const ALLOWED_MULTIPLIER_FIELDS = new Set([...MULTIPLIER_KEYS, 'rareDropChanceBonus']);
const ALLOWED_EVENT_FIELDS = new Set(['id', 'name', 'enabled', 'month', 'decor', 'xpBonus']);

const EVENT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const WEATHER_RE = /^[A-Za-z0-9_-]{1,40}$/;
const HISTORY_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const CRYSTAL_KEY_RE = /^crystal/i;
const HTML_TAG_OR_ANGLE_RE = /[<>]/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const DEFAULT_FALLBACK_CALENDAR = Object.freeze({
  seasonLabel: 'Season 1',
  startYear: 2000,
  startMonth: 12,
  endYear: 2001,
  endMonth: 2,
  daysPerMonth: 30,
  timeScale: 1,
  season: 'auto',
  decor: 'auto',
  crystalAllowed: false,
  weatherBySeason: {
    spring: 'clear',
    summer: 'sunny',
    autumn: 'overcast',
    winter: 'snow',
  },
  multipliers: {
    spring: {
      herbology: 1.15,
      mining: 1.0,
      woodcutting: 1.0,
      shopPrice: 1.0,
      classXp: 1.05,
      questXp: 1.0,
      rareDropChanceBonus: 0.05,
    },
    summer: {
      herbology: 1.1,
      mining: 1.05,
      woodcutting: 1.1,
      shopPrice: 1.0,
      classXp: 1.0,
      questXp: 1.05,
      rareDropChanceBonus: 0.05,
    },
    autumn: {
      herbology: 1.05,
      mining: 1.1,
      woodcutting: 1.05,
      shopPrice: 0.95,
      classXp: 1.1,
      questXp: 1.1,
      rareDropChanceBonus: 0.08,
    },
    winter: {
      herbology: 0.9,
      mining: 1.15,
      woodcutting: 1.15,
      shopPrice: 1.05,
      classXp: 1.15,
      questXp: 1.1,
      rareDropChanceBonus: 0.1,
    },
  },
  events: [
    {
      id: 'halloween',
      name: 'Halloween',
      enabled: true,
      month: 10,
      decor: 'halloween',
      xpBonus: 1.15,
    },
    {
      id: 'christmas',
      name: 'Natal',
      enabled: true,
      month: 12,
      decor: 'christmas',
      xpBonus: 1.2,
    },
  ],
});

function makeTimestampSlug(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function readJsonSafe(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function hasUnsafeText(value) {
  return HTML_TAG_OR_ANGLE_RE.test(value) || CONTROL_CHAR_RE.test(value);
}

function roundDecimal(value, digits = 4) {
  if (Math.abs(value) < 1e-12) return 0;
  return Number(value.toFixed(digits));
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function assertPlainObject(value, fieldName) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new EngineError(400, 'INVALID_PAYLOAD', `Campo "${fieldName}" deve ser um objeto JSON.`);
  }
}

function scanObjectSafety(value, currentPath = 'patch', seen = new Set()) {
  if (value === null || value === undefined || typeof value !== 'object') {
    if (typeof value === 'string' && hasUnsafeText(value)) {
      throw new EngineError(
        400,
        'VALIDATION_ERROR',
        `Campo "${currentPath}" contém tags HTML ou caracteres de controle não permitidos.`,
      );
    }
    return;
  }

  if (seen.has(value)) {
    throw new EngineError(400, 'VALIDATION_ERROR', 'Estrutura circular detectada no payload.');
  }
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      scanObjectSafety(value[i], `${currentPath}[${i}]`, seen);
    }
    return;
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    if (UNSAFE_OBJECT_KEYS.has(key)) {
      throw new EngineError(
        400,
        'UNSAFE_KEY',
        `Chave de objeto proibida detectada em "${currentPath}.${key}".`,
      );
    }
    if (CRYSTAL_KEY_RE.test(key)) {
      throw new EngineError(
        400,
        'CRYSTALS_FORBIDDEN',
        `Campo "${currentPath}.${key}" bloqueado: cristais são proibidos no calendário e estações.`,
      );
    }
    scanObjectSafety(value[key], `${currentPath}.${key}`, seen);
  }
}

function validateSafeText(value, fieldName, { maxLength = 120, fallback = '', allowEmpty = true } = {}) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'string') {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" deve ser texto.`);
  }
  const clean = value.trim();
  if (!allowEmpty && !clean) {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" não pode ficar vazio.`);
  }
  if (clean.length > maxLength) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Campo "${fieldName}" excede o limite de ${maxLength} caracteres.`,
    );
  }
  if (hasUnsafeText(clean)) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Campo "${fieldName}" contém caracteres inválidos ou HTML não permitido.`,
    );
  }
  return clean;
}

function validateIntegerRange(value, fieldName, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Campo "${fieldName}" deve ser um número inteiro entre ${min} e ${max}.`,
    );
  }
  if (value < min || value > max) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Campo "${fieldName}" fora do intervalo permitido (${min} a ${max}).`,
    );
  }
  return value;
}

function validateNumberRange(value, fieldName, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Campo "${fieldName}" deve ser um número finito entre ${min} e ${max}.`,
    );
  }
  if (value < min || value > max) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Campo "${fieldName}" fora do intervalo permitido (${min} a ${max}).`,
    );
  }
  return roundDecimal(value, 4);
}

function sanitizeActor(actor) {
  if (!actor || typeof actor !== 'object') {
    return {
      discordId: 'unknown',
      username: 'staff',
      role: 'unknown',
    };
  }
  const discordId =
    typeof actor.discordId === 'string' && actor.discordId.trim() && !hasUnsafeText(actor.discordId)
      ? actor.discordId.trim().slice(0, 80)
      : (typeof actor.email === 'string' && actor.email.trim() && !hasUnsafeText(actor.email)
          ? actor.email.trim().slice(0, 120)
          : 'unknown');
  const username =
    typeof actor.username === 'string' && actor.username.trim() && !hasUnsafeText(actor.username)
      ? actor.username.trim().slice(0, 80)
      : (typeof actor.name === 'string' && actor.name.trim() && !hasUnsafeText(actor.name)
          ? actor.name.trim().slice(0, 80)
          : discordId);
  const role =
    typeof actor.role === 'string' && actor.role.trim() && !hasUnsafeText(actor.role)
      ? actor.role.trim().slice(0, 40)
      : 'unknown';

  return { discordId, username, role };
}

function normalizeWeather(rawValue, fieldName, fallback) {
  if (typeof rawValue !== 'string') {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" deve ser texto.`);
  }
  const clean = rawValue.trim().toLowerCase();
  if (!clean || !WEATHER_RE.test(clean) || hasUnsafeText(clean)) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Clima inválido em "${fieldName}". Use letras minúsculas, números, "_" ou "-" (1 a 40 caracteres).`,
    );
  }
  return clean || fallback;
}

function normalizeEvent(rawEvent, index) {
  assertPlainObject(rawEvent, `events[${index}]`);
  for (const key of Object.keys(rawEvent)) {
    if (!ALLOWED_EVENT_FIELDS.has(key)) {
      throw new EngineError(
        400,
        'UNKNOWN_FIELD',
        `Campo desconhecido "events[${index}].${key}".`,
      );
    }
  }

  const rawId = typeof rawEvent.id === 'string' ? rawEvent.id.trim().toLowerCase() : '';
  if (!EVENT_ID_RE.test(rawId) || UNSAFE_OBJECT_KEYS.has(rawId)) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `ID inválido em "events[${index}].id". Use letras minúsculas, números, "_" ou "-" (1 a 48 caracteres).`,
    );
  }

  const name = validateSafeText(rawEvent.name, `events[${index}].name`, {
    maxLength: 60,
    allowEmpty: false,
  });

  if (typeof rawEvent.enabled !== 'boolean') {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Campo "events[${index}].enabled" deve ser booleano (true/false).`,
    );
  }

  const month = validateIntegerRange(rawEvent.month, `events[${index}].month`, 1, 12);

  const decor = typeof rawEvent.decor === 'string' ? rawEvent.decor.trim().toLowerCase() : '';
  if (!VALID_DECORS.has(decor)) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Decoração inválida em "events[${index}].decor". Opções: ${CALENDAR_DECORS.join(', ')}.`,
    );
  }

  const xpBonus = validateNumberRange(rawEvent.xpBonus, `events[${index}].xpBonus`, 0.5, 2.5);

  return { id: rawId, name, enabled: rawEvent.enabled, month, decor, xpBonus };
}

function normalizeCalendarSafeFromDisk(raw, fallback) {
  const base = cloneJson(fallback);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

  if (typeof raw.seasonLabel === 'string' && raw.seasonLabel.trim() && !hasUnsafeText(raw.seasonLabel)) {
    base.seasonLabel = raw.seasonLabel.trim().slice(0, 64);
  }
  if (Number.isInteger(raw.startYear) && raw.startYear >= 1900 && raw.startYear <= 2200) {
    base.startYear = raw.startYear;
  }
  if (Number.isInteger(raw.startMonth) && raw.startMonth >= 1 && raw.startMonth <= 12) {
    base.startMonth = raw.startMonth;
  }
  if (Number.isInteger(raw.endYear) && raw.endYear >= 1900 && raw.endYear <= 2200) {
    base.endYear = raw.endYear;
  }
  if (Number.isInteger(raw.endMonth) && raw.endMonth >= 1 && raw.endMonth <= 12) {
    base.endMonth = raw.endMonth;
  }
  if (Number.isInteger(raw.daysPerMonth) && raw.daysPerMonth >= 1 && raw.daysPerMonth <= 31) {
    base.daysPerMonth = raw.daysPerMonth;
  }
  if (typeof raw.timeScale === 'number' && Number.isFinite(raw.timeScale) && raw.timeScale >= 0 && raw.timeScale <= 60) {
    base.timeScale = roundDecimal(raw.timeScale, 4);
  }
  if (typeof raw.season === 'string' && SEASON_WITH_AUTO.has(raw.season.trim().toLowerCase())) {
    base.season = raw.season.trim().toLowerCase();
  }
  if (typeof raw.decor === 'string' && DECOR_WITH_AUTO.has(raw.decor.trim().toLowerCase())) {
    base.decor = raw.decor.trim().toLowerCase();
  }

  if (raw.weatherBySeason && typeof raw.weatherBySeason === 'object' && !Array.isArray(raw.weatherBySeason)) {
    for (const season of CALENDAR_SEASONS) {
      const val = raw.weatherBySeason[season];
      if (typeof val === 'string' && WEATHER_RE.test(val.trim().toLowerCase()) && !hasUnsafeText(val)) {
        base.weatherBySeason[season] = val.trim().toLowerCase();
      }
    }
  }

  if (raw.multipliers && typeof raw.multipliers === 'object' && !Array.isArray(raw.multipliers)) {
    for (const season of CALENDAR_SEASONS) {
      const src = raw.multipliers[season];
      if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
      for (const key of MULTIPLIER_KEYS) {
        const val = src[key];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0.5 && val <= 2.5) {
          base.multipliers[season][key] = roundDecimal(val, 4);
        }
      }
      const rare = src.rareDropChanceBonus;
      if (typeof rare === 'number' && Number.isFinite(rare) && rare >= 0 && rare <= 0.5) {
        base.multipliers[season].rareDropChanceBonus = roundDecimal(rare, 4);
      }
    }
  }

  if (Array.isArray(raw.events)) {
    const validEvents = [];
    const seenIds = new Set();
    for (let i = 0; i < raw.events.length && validEvents.length < 32; i += 1) {
      try {
        const ev = normalizeEvent(raw.events[i], i);
        if (!seenIds.has(ev.id)) {
          seenIds.add(ev.id);
          validEvents.push(ev);
        }
      } catch {
        // Ignore malformed disk event entry when loading baseline/override
      }
    }
    if (validEvents.length > 0 || raw.events.length === 0) {
      base.events = validEvents;
    }
  }

  base.crystalAllowed = false;
  return base;
}

function validateAndMergePatch(currentConfig, rawPatch) {
  assertPlainObject(rawPatch, 'patch');
  scanObjectSafety(rawPatch, 'patch');

  const next = cloneJson(currentConfig);

  for (const key of Object.keys(rawPatch)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
      throw new EngineError(
        400,
        'UNKNOWN_FIELD',
        `Campo "${key}" não é permitido na configuração do calendário.`,
      );
    }

    const value = rawPatch[key];

    if (key === 'seasonLabel') {
      next.seasonLabel = validateSafeText(value, 'seasonLabel', {
        maxLength: 64,
        allowEmpty: false,
      });
    } else if (key === 'startYear' || key === 'endYear') {
      next[key] = validateIntegerRange(value, key, 1900, 2200);
    } else if (key === 'startMonth' || key === 'endMonth') {
      next[key] = validateIntegerRange(value, key, 1, 12);
    } else if (key === 'daysPerMonth') {
      next.daysPerMonth = validateIntegerRange(value, 'daysPerMonth', 1, 31);
    } else if (key === 'timeScale') {
      next.timeScale = validateNumberRange(value, 'timeScale', 0, 60);
    } else if (key === 'season') {
      if (typeof value !== 'string' || !SEASON_WITH_AUTO.has(value.trim().toLowerCase())) {
        throw new EngineError(
          400,
          'VALIDATION_ERROR',
          `Campo "season" inválido. Opções: auto, ${CALENDAR_SEASONS.join(', ')}.`,
        );
      }
      next.season = value.trim().toLowerCase();
    } else if (key === 'decor') {
      if (typeof value !== 'string' || !DECOR_WITH_AUTO.has(value.trim().toLowerCase())) {
        throw new EngineError(
          400,
          'VALIDATION_ERROR',
          `Campo "decor" inválido. Opções: auto, ${CALENDAR_DECORS.join(', ')}.`,
        );
      }
      next.decor = value.trim().toLowerCase();
    } else if (key === 'weatherBySeason') {
      assertPlainObject(value, 'weatherBySeason');
      for (const seasonKey of Object.keys(value)) {
        if (!CALENDAR_SEASONS.includes(seasonKey)) {
          throw new EngineError(
            400,
            'UNKNOWN_FIELD',
            `Estação desconhecida em "weatherBySeason.${seasonKey}".`,
          );
        }
        next.weatherBySeason[seasonKey] = normalizeWeather(
          value[seasonKey],
          `weatherBySeason.${seasonKey}`,
          next.weatherBySeason[seasonKey],
        );
      }
    } else if (key === 'multipliers') {
      assertPlainObject(value, 'multipliers');
      for (const seasonKey of Object.keys(value)) {
        if (!CALENDAR_SEASONS.includes(seasonKey)) {
          throw new EngineError(
            400,
            'UNKNOWN_FIELD',
            `Estação desconhecida em "multipliers.${seasonKey}".`,
          );
        }
        const seasonPatch = value[seasonKey];
        assertPlainObject(seasonPatch, `multipliers.${seasonKey}`);
        for (const multKey of Object.keys(seasonPatch)) {
          if (!ALLOWED_MULTIPLIER_FIELDS.has(multKey)) {
            throw new EngineError(
              400,
              'UNKNOWN_FIELD',
              `Multiplicador desconhecido "multipliers.${seasonKey}.${multKey}".`,
            );
          }
          if (multKey === 'rareDropChanceBonus') {
            next.multipliers[seasonKey].rareDropChanceBonus = validateNumberRange(
              seasonPatch[multKey],
              `multipliers.${seasonKey}.rareDropChanceBonus`,
              0,
              0.5,
            );
          } else {
            next.multipliers[seasonKey][multKey] = validateNumberRange(
              seasonPatch[multKey],
              `multipliers.${seasonKey}.${multKey}`,
              0.5,
              2.5,
            );
          }
        }
      }
    } else if (key === 'events') {
      if (!Array.isArray(value)) {
        throw new EngineError(400, 'VALIDATION_ERROR', 'Campo "events" deve ser uma lista.');
      }
      if (value.length > 32) {
        throw new EngineError(400, 'OUT_OF_BOUNDS', 'Lista "events" excede o máximo de 32 eventos.');
      }
      const seenIds = new Set();
      next.events = value.map((ev, idx) => {
        const normalized = normalizeEvent(ev, idx);
        if (seenIds.has(normalized.id)) {
          throw new EngineError(
            400,
            'DUPLICATE_EVENT_ID',
            `ID de evento duplicado: "${normalized.id}".`,
          );
        }
        seenIds.add(normalized.id);
        return normalized;
      });
    }
  }

  next.crystalAllowed = false;
  return next;
}

function stableEquals(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function summarizeCalendarChanges(before, after) {
  if (!before && !after) return { from: 'padrão', to: 'padrão', changedCount: 0, fields: [] };
  if (!before) return { from: 'padrão', to: 'override', changedCount: 1, fields: ['calendário'] };
  if (!after) return { from: 'override', to: 'padrão', changedCount: 1, fields: ['calendário'] };

  const fields = [];
  if (before.daysPerMonth !== after.daysPerMonth) fields.push(`daysPerMonth (${before.daysPerMonth} → ${after.daysPerMonth})`);
  if (before.timeScale !== after.timeScale) fields.push(`timeScale (${before.timeScale} → ${after.timeScale})`);
  if (before.season !== after.season) fields.push(`season (${before.season} → ${after.season})`);
  if (before.decor !== after.decor) fields.push(`decor (${before.decor} → ${after.decor})`);
  if (before.seasonLabel !== after.seasonLabel) fields.push('seasonLabel');
  if (
    before.startYear !== after.startYear ||
    before.startMonth !== after.startMonth ||
    before.endYear !== after.endYear ||
    before.endMonth !== after.endMonth
  ) {
    fields.push('período Season');
  }
  if (!stableEquals(before.weatherBySeason, after.weatherBySeason)) fields.push('clima por estação');
  if (!stableEquals(before.multipliers, after.multipliers)) fields.push('multiplicadores');
  if (!stableEquals(before.events, after.events)) fields.push('eventos sazonais');

  const fromParts = `${before.daysPerMonth}d · ${before.timeScale}x · ${before.season}/${before.decor}`;
  const toParts = `${after.daysPerMonth}d · ${after.timeScale}x · ${after.season}/${after.decor}`;
  return {
    from: fromParts,
    to: toParts,
    changedCount: fields.length,
    fields,
  };
}

export function createCalendarEngine({ serverRoot, overridesDir } = {}) {
  const resolvedServerRoot = path.resolve(serverRoot || process.cwd());
  const resolvedOverridesDir = path.resolve(overridesDir || path.join(resolvedServerRoot, 'data', 'overrides'));
  const baselinePath = path.join(resolvedServerRoot, 'data', 'viccs-calendar.example.json');
  const overlayPath = path.join(resolvedOverridesDir, CALENDAR_OVERRIDE_FILENAME);
  const historyDir = path.join(resolvedOverridesDir, 'history', CALENDAR_HISTORY_NAMESPACE);

  function loadBaseline() {
    if (!fs.existsSync(baselinePath)) {
      return cloneJson(DEFAULT_FALLBACK_CALENDAR);
    }
    try {
      const parsed = readJsonSafe(baselinePath);
      return normalizeCalendarSafeFromDisk(parsed, DEFAULT_FALLBACK_CALENDAR);
    } catch {
      return cloneJson(DEFAULT_FALLBACK_CALENDAR);
    }
  }

  function loadOverrideDoc(baseline) {
    if (!fs.existsSync(overlayPath)) {
      return { exists: false, updatedAt: null, updatedBy: null, data: null };
    }
    try {
      const parsed = readJsonSafe(overlayPath);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { exists: false, updatedAt: null, updatedBy: null, data: null };
      }
      const source =
        parsed.calendar && typeof parsed.calendar === 'object' && !Array.isArray(parsed.calendar)
          ? parsed.calendar
          : parsed;
      const data = normalizeCalendarSafeFromDisk(source, baseline);
      return {
        exists: true,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
        updatedBy: parsed.updatedBy && typeof parsed.updatedBy === 'object' ? sanitizeActor(parsed.updatedBy) : null,
        data,
      };
    } catch {
      return { exists: false, updatedAt: null, updatedBy: null, data: null };
    }
  }

  function saveOverrideDoc(calendarData, actor) {
    const now = new Date().toISOString();
    const cleanActor = sanitizeActor(actor);
    const doc = {
      $schema: CALENDAR_OVERRIDE_SCHEMA,
      updatedAt: now,
      updatedBy: cleanActor,
      calendar: {
        ...cloneJson(calendarData),
        crystalAllowed: false,
      },
    };
    atomicWriteJson(overlayPath, doc);
    return doc;
  }

  function removeOverrideFile() {
    if (fs.existsSync(overlayPath)) {
      fs.unlinkSync(overlayPath);
    }
  }

  function appendHistory({ action, actor, reason = '', before = null, after = null, undoneHistoryId = null }) {
    const now = new Date();
    const id = `${makeTimestampSlug(now)}_${crypto.randomBytes(4).toString('hex')}`;
    const summary = summarizeCalendarChanges(before, after);
    const entry = {
      id,
      timestamp: now.toISOString(),
      resource: CALENDAR_HISTORY_NAMESPACE,
      path: CALENDAR_OVERRIDE_FILENAME,
      label: summary.fields.length > 0 ? `Calendário: ${summary.fields.join(', ')}` : 'Calendário & Estações',
      action,
      actor: sanitizeActor(actor),
      reason: validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' }),
      before: before ? cloneJson(before) : null,
      after: after ? cloneJson(after) : null,
      diff: {
        valueChanged: !stableEquals(before, after),
        defaultSnapshotChanged: false,
        from: summary.from,
        to: summary.to,
        fields: summary.fields,
      },
      ...(undoneHistoryId ? { undoneHistoryId } : {}),
    };
    atomicWriteJson(path.join(historyDir, `${id}.json`), entry);
    return entry;
  }

  function getCalendar() {
    const baseline = loadBaseline();
    const override = loadOverrideDoc(baseline);
    const current = override.exists && override.data ? override.data : cloneJson(baseline);
    return {
      baseline,
      current,
      overrideExists: override.exists,
      hotReloadSeconds: CALENDAR_HOT_RELOAD_SECONDS,
      seasons: [...CALENDAR_SEASONS],
      decors: [...CALENDAR_DECORS],
      crystalAllowed: false,
      updatedAt: override.updatedAt,
      updatedBy: override.updatedBy,
      overrideFile: CALENDAR_OVERRIDE_FILENAME,
    };
  }

  function updateCalendar({ patch, actor, reason = '' } = {}) {
    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const baseline = loadBaseline();
    const override = loadOverrideDoc(baseline);
    const currentEffective = override.exists && override.data ? override.data : cloneJson(baseline);
    const nextCalendar = validateAndMergePatch(currentEffective, patch);

    if (stableEquals(currentEffective, nextCalendar)) {
      return {
        ...getCalendar(),
        historyEntry: null,
        unchanged: true,
      };
    }

    const beforeSnapshot = override.exists && override.data ? cloneJson(override.data) : null;

    if (stableEquals(nextCalendar, baseline)) {
      removeOverrideFile();
      const historyEntry = appendHistory({
        action: 'reset',
        actor,
        reason: cleanReason || 'Calendário restaurado ao padrão',
        before: beforeSnapshot,
        after: null,
      });
      return {
        ...getCalendar(),
        historyEntry,
        unchanged: false,
      };
    }

    saveOverrideDoc(nextCalendar, actor);
    const historyEntry = appendHistory({
      action: 'update',
      actor,
      reason: cleanReason || 'Configuração de calendário atualizada',
      before: beforeSnapshot,
      after: nextCalendar,
    });

    return {
      ...getCalendar(),
      historyEntry,
      unchanged: false,
    };
  }

  function resetCalendar({ actor, reason = '' } = {}) {
    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const baseline = loadBaseline();
    const override = loadOverrideDoc(baseline);

    if (!override.exists) {
      return {
        ...getCalendar(),
        historyEntry: null,
        unchanged: true,
      };
    }

    const beforeSnapshot = override.data ? cloneJson(override.data) : null;
    removeOverrideFile();

    const historyEntry = appendHistory({
      action: 'reset',
      actor,
      reason: cleanReason || 'Calendário restaurado ao padrão',
      before: beforeSnapshot,
      after: null,
    });

    return {
      ...getCalendar(),
      historyEntry,
      unchanged: false,
    };
  }

  function listHistory(limit = 100) {
    if (!fs.existsSync(historyDir)) return [];
    const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));
    const files = fs
      .readdirSync(historyDir)
      .filter((f) => f.endsWith('.json') && !f.includes('..'))
      .sort()
      .reverse()
      .slice(0, safeLimit);

    return files
      .map((f) => {
        try {
          return readJsonSafe(path.join(historyDir, f));
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }

  function undoHistory({ historyId, actor, reason = '' } = {}) {
    if (typeof historyId !== 'string' || !HISTORY_ID_RE.test(historyId) || historyId.includes('..')) {
      throw new EngineError(400, 'INVALID_HISTORY_ID', 'Identificador de histórico inválido.');
    }

    const targetPath = path.resolve(historyDir, `${historyId}.json`);
    const resolvedHistoryDir = path.resolve(historyDir);
    if (!targetPath.startsWith(`${resolvedHistoryDir}${path.sep}`) || !fs.existsSync(targetPath)) {
      throw new EngineError(404, 'HISTORY_NOT_FOUND', `Entrada de histórico "${historyId}" não encontrada.`);
    }

    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const targetEntry = readJsonSafe(targetPath);
    const baseline = loadBaseline();
    const override = loadOverrideDoc(baseline);
    const currentSnapshot = override.exists && override.data ? cloneJson(override.data) : null;

    let restoredSnapshot = null;
    if (targetEntry.before && typeof targetEntry.before === 'object' && !Array.isArray(targetEntry.before)) {
      const snapshotCopy = cloneJson(targetEntry.before);
      if (Object.prototype.hasOwnProperty.call(snapshotCopy, 'crystalAllowed')) {
        if (snapshotCopy.crystalAllowed !== false) {
          throw new EngineError(
            400,
            'CRYSTALS_FORBIDDEN',
            'Snapshot de histórico inválido: cristais são proibidos no calendário e estações.',
          );
        }
        delete snapshotCopy.crystalAllowed;
      }
      const normalized = validateAndMergePatch(baseline, snapshotCopy);
      if (stableEquals(normalized, baseline)) {
        removeOverrideFile();
      } else {
        saveOverrideDoc(normalized, actor);
        restoredSnapshot = normalized;
      }
    } else {
      removeOverrideFile();
    }

    const undoEntry = appendHistory({
      action: 'undo',
      actor,
      reason: cleanReason || `Desfeito snapshot ${historyId}`,
      before: currentSnapshot,
      after: restoredSnapshot,
      undoneHistoryId: historyId,
    });

    return {
      ...getCalendar(),
      historyEntry: undoEntry,
    };
  }

  return {
    serverRoot: resolvedServerRoot,
    overridesDir: resolvedOverridesDir,
    baselinePath,
    overlayPath,
    historyDir,
    getCalendar,
    updateCalendar,
    resetCalendar,
    listHistory,
    undoHistory,
  };
}
