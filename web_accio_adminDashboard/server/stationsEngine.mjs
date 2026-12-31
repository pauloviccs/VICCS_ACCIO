import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { EngineError, atomicWriteJson } from './manifestEngine.mjs';

export const STATIONS_OVERRIDE_FILENAME = 'viccs-lifeskills-stations.json';
export const STATIONS_OVERRIDE_SCHEMA = 'viccs-lifeskills-stations-override';
export const STATIONS_HISTORY_NAMESPACE = 'viccs-lifeskills-stations';
export const STATIONS_HOT_RELOAD_SECONDS = 5;

export const STATION_AREA_GROUPS = Object.freeze(['Hogwarts', 'Hogsmeade', 'Outros']);

const COORD_MIN = -2_000_000;
const COORD_MAX = 2_000_000;
const STATION_ID_RE = /^[a-z0-9][a-z0-9:_-]{0,63}$/;
const MAP_ID_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const HISTORY_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const HTML_TAG_OR_ANGLE_RE = /[<>]/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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

function roundCoord(value) {
  if (Math.abs(value) < 1e-12) return 0;
  return Number(value.toFixed(4));
}

export function normalizeAreaGroup(...candidates) {
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const lower = raw.trim().toLowerCase();
    if (!lower) continue;
    if (lower.includes('hogwarts')) return 'Hogwarts';
    if (lower.includes('hogsmeade')) return 'Hogsmeade';
  }
  return 'Outros';
}

export function validateStationId(rawId) {
  if (typeof rawId !== 'string') {
    throw new EngineError(400, 'INVALID_STATION_ID', 'ID da estação deve ser texto.');
  }
  const id = rawId.trim();
  if (!STATION_ID_RE.test(id) || id.includes('..') || UNSAFE_OBJECT_KEYS.has(id)) {
    throw new EngineError(
      400,
      'INVALID_STATION_ID',
      'ID de estação inválido. Use apenas letras minúsculas, números, ":", "_" ou "-" (1 a 64 caracteres).',
    );
  }
  return id;
}

export function validateCoord(value, axis) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new EngineError(
      400,
      'INVALID_COORDINATE',
      `Coordenada "${axis}" deve ser um número finito válido.`,
    );
  }
  if (value < COORD_MIN || value > COORD_MAX) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Coordenada "${axis}" fora do intervalo permitido (${COORD_MIN} a ${COORD_MAX}).`,
    );
  }
  return roundCoord(value);
}

export function validateMapId(value) {
  if (typeof value !== 'string') {
    throw new EngineError(400, 'INVALID_MAP_ID', 'Campo "mapId" deve ser texto.');
  }
  const clean = value.trim();
  if (!clean || !MAP_ID_RE.test(clean) || clean.includes('..') || hasUnsafeText(clean)) {
    throw new EngineError(
      400,
      'INVALID_MAP_ID',
      'Campo "mapId" inválido. Use apenas letras, números, "_", "." ou "-" (1 a 64 caracteres, sem "..").',
    );
  }
  return clean;
}

function validateSafeText(value, fieldName, { maxLength = 120, fallback = '' } = {}) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'string') {
    throw new EngineError(400, 'VALIDATION_ERROR', `Campo "${fieldName}" deve ser texto.`);
  }
  const clean = value.trim();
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

function sanitizeActor(actor) {
  return {
    discordId: typeof actor?.discordId === 'string' && actor.discordId.trim() ? actor.discordId.trim() : 'unknown',
    username: typeof actor?.username === 'string' && actor.username.trim()
      ? actor.username.trim()
      : (typeof actor?.discordId === 'string' && actor.discordId.trim() ? actor.discordId.trim() : 'staff'),
    role: typeof actor?.role === 'string' && actor.role.trim() ? actor.role.trim() : 'unknown',
  };
}

function formatDiffSummary(entry) {
  if (!entry) return 'padrão';
  return `${entry.x}, ${entry.y}, ${entry.z} (${entry.mapId})`;
}

function normalizeSeedStation(rawStation, chainFile, chainId) {
  if (!rawStation || typeof rawStation !== 'object' || Array.isArray(rawStation)) return null;
  const id = typeof rawStation.id === 'string' ? rawStation.id.trim() : '';
  if (!id || !STATION_ID_RE.test(id) || UNSAFE_OBJECT_KEYS.has(id)) return null;

  const pos = rawStation.position && typeof rawStation.position === 'object' ? rawStation.position : {};
  const x = typeof pos.x === 'number' && Number.isFinite(pos.x) ? roundCoord(pos.x) : 0;
  const y = typeof pos.y === 'number' && Number.isFinite(pos.y) ? roundCoord(pos.y) : 0;
  const z = typeof pos.z === 'number' && Number.isFinite(pos.z) ? roundCoord(pos.z) : 0;
  const rawMapId = typeof rawStation.mapId === 'string' && MAP_ID_RE.test(rawStation.mapId.trim()) && !rawStation.mapId.includes('..')
    ? rawStation.mapId.trim()
    : 'Overland';

  const rawLocation = [rawStation.location, rawStation.area, rawStation.zone, rawStation.hub, rawStation.region]
    .find((v) => typeof v === 'string' && v.trim()) || '';
  const areaGroup = normalizeAreaGroup(rawStation.zone, rawStation.area, rawStation.location, rawStation.hub, rawStation.region, id);
  const skillId = String(rawStation.skillId || rawStation.skill || '').trim().toLowerCase();
  const minTier = Number.isFinite(Number(rawStation.minTier ?? rawStation.tierMin))
    ? Math.max(1, Math.trunc(Number(rawStation.minTier ?? rawStation.tierMin)))
    : 1;
  const maxTier = Number.isFinite(Number(rawStation.maxTier ?? rawStation.tierMax))
    ? Math.max(minTier, Math.trunc(Number(rawStation.maxTier ?? rawStation.tierMax)))
    : minTier;
  const feeGalleons = Number.isFinite(Number(rawStation.feeGalleons ?? rawStation.fee))
    ? Math.max(0, Math.trunc(Number(rawStation.feeGalleons ?? rawStation.fee)))
    : 0;
  const icon = typeof rawStation.icon === 'string' && !hasUnsafeText(rawStation.icon) && !rawStation.icon.includes('..')
    ? rawStation.icon.trim()
    : '';
  const mapIcon = typeof rawStation.mapIcon === 'string' && !hasUnsafeText(rawStation.mapIcon) && !rawStation.mapIcon.includes('..')
    ? rawStation.mapIcon.trim()
    : '';

  return {
    id,
    label: typeof rawStation.label === 'string' && rawStation.label.trim() ? rawStation.label.trim() : id,
    chainId: chainId || path.basename(chainFile, '.json'),
    chainFile,
    skillId,
    kind: String(rawStation.action || rawStation.subtype || rawStation.kind || 'station').trim().toLowerCase(),
    locationLabel: rawLocation || areaGroup,
    area: areaGroup,
    areaGroup,
    mapId: rawMapId,
    x,
    y,
    z,
    minTier,
    maxTier,
    feeGalleons,
    icon,
    mapIcon,
    defaultPosition: { x, y, z },
    defaultMapId: rawMapId,
    defaultArea: areaGroup,
  };
}

function normalizeOverrideRecord(rawRecord, fallbackArea = 'Outros') {
  if (!rawRecord || typeof rawRecord !== 'object' || Array.isArray(rawRecord)) return null;
  if (typeof rawRecord.x !== 'number' || !Number.isFinite(rawRecord.x)) return null;
  if (typeof rawRecord.y !== 'number' || !Number.isFinite(rawRecord.y)) return null;
  if (typeof rawRecord.z !== 'number' || !Number.isFinite(rawRecord.z)) return null;
  if (rawRecord.x < COORD_MIN || rawRecord.x > COORD_MAX) return null;
  if (rawRecord.y < COORD_MIN || rawRecord.y > COORD_MAX) return null;
  if (rawRecord.z < COORD_MIN || rawRecord.z > COORD_MAX) return null;

  const mapId = typeof rawRecord.mapId === 'string' ? rawRecord.mapId.trim() : 'Overland';
  if (!MAP_ID_RE.test(mapId) || mapId.includes('..') || hasUnsafeText(mapId)) return null;

  const rawArea = typeof rawRecord.area === 'string' && !hasUnsafeText(rawRecord.area)
    ? rawRecord.area.trim().slice(0, 80)
    : '';
  const area = normalizeAreaGroup(rawArea, fallbackArea);

  return {
    x: roundCoord(rawRecord.x),
    y: roundCoord(rawRecord.y),
    z: roundCoord(rawRecord.z),
    mapId,
    area,
    updatedAt: typeof rawRecord.updatedAt === 'string' ? rawRecord.updatedAt : null,
    updatedBy: rawRecord.updatedBy && typeof rawRecord.updatedBy === 'object'
      ? sanitizeActor(rawRecord.updatedBy)
      : null,
  };
}

export function validateStationOverridePayload(rawPayload, { baseStation } = {}) {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    throw new EngineError(400, 'INVALID_PAYLOAD', 'Corpo da requisição deve ser um objeto JSON.');
  }

  const posSource = rawPayload.position && typeof rawPayload.position === 'object' && !Array.isArray(rawPayload.position)
    ? rawPayload.position
    : rawPayload;

  const x = validateCoord(posSource.x, 'x');
  const y = validateCoord(posSource.y, 'y');
  const z = validateCoord(posSource.z, 'z');
  const mapId = validateMapId(
    rawPayload.mapId !== undefined ? rawPayload.mapId : (baseStation?.defaultMapId || 'Overland'),
  );

  const rawArea = rawPayload.area !== undefined
    ? validateSafeText(rawPayload.area, 'area', { maxLength: 80, fallback: baseStation?.defaultArea || 'Outros' })
    : (baseStation?.defaultArea || 'Outros');
  const area = normalizeAreaGroup(rawArea, baseStation?.defaultArea || 'Outros');

  return { x, y, z, mapId, area };
}

function sameOverrideCoords(a, b) {
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.z === b.z && a.mapId === b.mapId && a.area === b.area;
}

export function createStationsEngine({ serverRoot, overridesDir } = {}) {
  const resolvedServerRoot = path.resolve(serverRoot);
  const resolvedOverridesDir = path.resolve(overridesDir || path.join(resolvedServerRoot, 'data', 'overrides'));
  const chainsDir = path.join(resolvedServerRoot, 'resources', 'viccs-lifeskills', 'config', 'chains');
  const overlayPath = path.join(resolvedOverridesDir, STATIONS_OVERRIDE_FILENAME);
  const historyDir = path.join(resolvedOverridesDir, 'history', STATIONS_HISTORY_NAMESPACE);

  function loadSeedStations() {
    const map = new Map();
    if (!fs.existsSync(chainsDir)) {
      return { map, available: false };
    }
    try {
      const files = fs
        .readdirSync(chainsDir)
        .filter((f) => f.endsWith('.json') && !f.includes('..'))
        .sort();
      for (const file of files) {
        const parsed = readJsonSafe(path.join(chainsDir, file));
        const chainId = typeof parsed?.chainId === 'string' ? parsed.chainId.trim() : path.basename(file, '.json');
        const list = Array.isArray(parsed?.stations) ? parsed.stations : [];
        for (const rawStation of list) {
          const norm = normalizeSeedStation(rawStation, file, chainId);
          if (norm) map.set(norm.id, norm);
        }
      }
      return { map, available: true };
    } catch {
      return { map, available: false };
    }
  }

  function loadOverlayDoc(seedMap = null) {
    if (!fs.existsSync(overlayPath)) {
      return {
        $schema: STATIONS_OVERRIDE_SCHEMA,
        updatedAt: null,
        stations: {},
      };
    }
    try {
      const parsed = readJsonSafe(overlayPath);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { $schema: STATIONS_OVERRIDE_SCHEMA, updatedAt: null, stations: {} };
      }
      const sourceMap = parsed.stations && typeof parsed.stations === 'object' && !Array.isArray(parsed.stations)
        ? parsed.stations
        : parsed;
      const stations = {};
      for (const [key, val] of Object.entries(sourceMap)) {
        if (key.startsWith('$') || key === 'updatedAt' || UNSAFE_OBJECT_KEYS.has(key)) continue;
        if (!STATION_ID_RE.test(key) || key.includes('..')) continue;
        const fallbackArea = seedMap?.get(key)?.defaultArea || 'Outros';
        const norm = normalizeOverrideRecord(val, fallbackArea);
        if (norm) stations[key] = norm;
      }
      return {
        $schema: STATIONS_OVERRIDE_SCHEMA,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
        stations,
      };
    } catch {
      return { $schema: STATIONS_OVERRIDE_SCHEMA, updatedAt: null, stations: {} };
    }
  }

  function saveOverlayDoc(stationsMap) {
    const now = new Date().toISOString();
    const sorted = {};
    for (const id of Object.keys(stationsMap).sort()) {
      const rec = stationsMap[id];
      sorted[id] = {
        x: rec.x,
        y: rec.y,
        z: rec.z,
        mapId: rec.mapId,
        area: rec.area,
        updatedAt: rec.updatedAt || now,
        updatedBy: rec.updatedBy ? sanitizeActor(rec.updatedBy) : null,
      };
    }
    const doc = {
      $schema: STATIONS_OVERRIDE_SCHEMA,
      updatedAt: now,
      stations: sorted,
    };
    atomicWriteJson(overlayPath, doc);
    return doc;
  }

  function appendHistory({ stationId, label, action, actor, reason = '', before = null, after = null, undoneHistoryId = null }) {
    const now = new Date();
    const id = `${makeTimestampSlug(now)}_${crypto.randomBytes(4).toString('hex')}`;
    const entry = {
      id,
      timestamp: now.toISOString(),
      resource: STATIONS_HISTORY_NAMESPACE,
      path: stationId,
      label: label || stationId,
      action,
      actor: sanitizeActor(actor),
      reason: validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' }),
      before: before ? { ...before } : null,
      after: after ? { ...after } : null,
      diff: {
        valueChanged: !sameOverrideCoords(before, after),
        defaultSnapshotChanged: false,
        from: formatDiffSummary(before),
        to: formatDiffSummary(after),
      },
      ...(undoneHistoryId ? { undoneHistoryId } : {}),
    };
    atomicWriteJson(path.join(historyDir, `${id}.json`), entry);
    return entry;
  }

  function buildMergedStations() {
    const seed = loadSeedStations();
    const overlay = loadOverlayDoc(seed.map);
    const merged = new Map();

    for (const [id, base] of seed.map.entries()) {
      const ov = overlay.stations[id] || null;
      if (ov) {
        merged.set(id, {
          ...base,
          x: ov.x,
          y: ov.y,
          z: ov.z,
          position: { x: ov.x, y: ov.y, z: ov.z },
          mapId: ov.mapId,
          area: ov.area,
          areaGroup: normalizeAreaGroup(ov.area, base.defaultArea),
          hasOverride: true,
          source: 'override',
          updatedAt: ov.updatedAt,
          updatedBy: ov.updatedBy,
        });
      } else {
        merged.set(id, {
          ...base,
          position: { x: base.x, y: base.y, z: base.z },
          hasOverride: false,
          source: 'default',
          updatedAt: null,
          updatedBy: null,
        });
      }
    }

    return { seed, overlay, merged };
  }

  function listStations(filters = {}) {
    const { seed, overlay, merged } = buildMergedStations();
    const all = Array.from(merged.values());
    const q = typeof filters.q === 'string' ? filters.q.trim().toLowerCase() : '';
    const areaFilter = typeof filters.area === 'string' ? filters.area.trim() : '';

    const areaOrder = { Hogwarts: 0, Hogsmeade: 1, Outros: 2 };

    const filtered = all
      .filter((st) => {
        if (areaFilter && areaFilter !== 'Todas' && st.areaGroup !== areaFilter) return false;
        if (q) {
          const hay = [
            st.id,
            st.label,
            st.skillId,
            st.locationLabel,
            st.areaGroup,
            st.mapId,
            st.chainId,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ao = areaOrder[a.areaGroup] ?? 99;
        const bo = areaOrder[b.areaGroup] ?? 99;
        if (ao !== bo) return ao - bo;
        return a.label.localeCompare(b.label, 'pt-BR');
      });

    const grouped = {
      Hogwarts: [],
      Hogsmeade: [],
      Outros: [],
    };
    for (const st of filtered) {
      const bucket = grouped[st.areaGroup] ? st.areaGroup : 'Outros';
      grouped[bucket].push(st);
    }

    return {
      stations: filtered,
      grouped,
      areas: [...STATION_AREA_GROUPS],
      total: all.length,
      filteredTotal: filtered.length,
      seedCount: seed.map.size,
      overrideCount: Object.keys(overlay.stations).filter((id) => seed.map.has(id)).length,
      seedAvailable: seed.available,
      updatedAt: overlay.updatedAt,
      overrideFile: STATIONS_OVERRIDE_FILENAME,
      hotReloadSeconds: STATIONS_HOT_RELOAD_SECONDS,
    };
  }

  function getStation(rawId) {
    const id = validateStationId(rawId);
    const { merged } = buildMergedStations();
    const st = merged.get(id);
    if (!st) {
      throw new EngineError(404, 'STATION_NOT_FOUND', `Estação "${id}" não encontrada.`);
    }
    return st;
  }

  function updateStation({ id: rawId, payload, reason = '', actor }) {
    const id = validateStationId(rawId);
    const { seed, overlay, merged } = buildMergedStations();
    const base = seed.map.get(id);
    if (!base) {
      throw new EngineError(404, 'STATION_NOT_FOUND', `Estação "${id}" não encontrada nas cadeias de ofícios.`);
    }

    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const validated = validateStationOverridePayload(payload, { baseStation: base });
    const beforeOverride = overlay.stations[id] ? { ...overlay.stations[id] } : null;
    const effectiveNow = merged.get(id);

    const currentComparable = {
      x: effectiveNow.x,
      y: effectiveNow.y,
      z: effectiveNow.z,
      mapId: effectiveNow.mapId,
      area: effectiveNow.areaGroup,
    };

    if (sameOverrideCoords(currentComparable, validated)) {
      return {
        station: effectiveNow,
        updatedAt: overlay.updatedAt,
        historyEntry: null,
        unchanged: true,
      };
    }

    const matchesDefault =
      validated.x === base.defaultPosition.x &&
      validated.y === base.defaultPosition.y &&
      validated.z === base.defaultPosition.z &&
      validated.mapId === base.defaultMapId &&
      validated.area === base.defaultArea;

    if (matchesDefault) {
      delete overlay.stations[id];
      const savedDoc = saveOverlayDoc(overlay.stations);
      const historyEntry = appendHistory({
        stationId: id,
        label: base.label,
        action: 'reset',
        actor,
        reason: cleanReason || `Coordenadas restauradas ao padrão: ${base.label}`,
        before: beforeOverride,
        after: null,
      });
      return {
        station: {
          ...base,
          position: { ...base.defaultPosition },
          hasOverride: false,
          source: 'default',
          updatedAt: null,
          updatedBy: null,
        },
        updatedAt: savedDoc.updatedAt,
        historyEntry,
        unchanged: false,
      };
    }

    const nowIso = new Date().toISOString();
    const record = {
      ...validated,
      updatedAt: nowIso,
      updatedBy: sanitizeActor(actor),
    };
    overlay.stations[id] = record;
    const savedDoc = saveOverlayDoc(overlay.stations);

    const historyEntry = appendHistory({
      stationId: id,
      label: base.label,
      action: 'update',
      actor,
      reason: cleanReason || `Coordenadas atualizadas: ${base.label}`,
      before: beforeOverride,
      after: record,
    });

    return {
      station: {
        ...base,
        x: record.x,
        y: record.y,
        z: record.z,
        position: { x: record.x, y: record.y, z: record.z },
        mapId: record.mapId,
        area: record.area,
        areaGroup: normalizeAreaGroup(record.area, base.defaultArea),
        hasOverride: true,
        source: 'override',
        updatedAt: record.updatedAt,
        updatedBy: record.updatedBy,
      },
      updatedAt: savedDoc.updatedAt,
      historyEntry,
      unchanged: false,
    };
  }

  function resetStation({ id: rawId, reason = '', actor }) {
    const id = validateStationId(rawId);
    const { seed, overlay, merged } = buildMergedStations();
    const base = seed.map.get(id);
    if (!base) {
      throw new EngineError(404, 'STATION_NOT_FOUND', `Estação "${id}" não encontrada.`);
    }
    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const beforeOverride = overlay.stations[id] ? { ...overlay.stations[id] } : null;

    if (!beforeOverride) {
      return {
        station: merged.get(id),
        updatedAt: overlay.updatedAt,
        historyEntry: null,
        unchanged: true,
      };
    }

    delete overlay.stations[id];
    const savedDoc = saveOverlayDoc(overlay.stations);
    const historyEntry = appendHistory({
      stationId: id,
      label: base.label,
      action: 'reset',
      actor,
      reason: cleanReason || `Restaurado ao padrão: ${base.label}`,
      before: beforeOverride,
      after: null,
    });

    return {
      station: {
        ...base,
        position: { ...base.defaultPosition },
        hasOverride: false,
        source: 'default',
        updatedAt: null,
        updatedBy: null,
      },
      updatedAt: savedDoc.updatedAt,
      historyEntry,
      unchanged: false,
    };
  }

  function listHistory(limit = 100) {
    if (!fs.existsSync(historyDir)) return [];
    const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));
    const files = fs
      .readdirSync(historyDir)
      .filter((f) => f.endsWith('.json'))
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

  function undoHistory({ historyId, reason = '', actor }) {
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
    const stationId = validateStationId(targetEntry.path);
    const { seed, overlay } = buildMergedStations();
    const base = seed.map.get(stationId);
    if (!base) {
      throw new EngineError(404, 'STATION_NOT_FOUND', `Estação "${stationId}" não existe mais nas cadeias.`);
    }

    const currentOverride = overlay.stations[stationId] ? { ...overlay.stations[stationId] } : null;
    let restoredOverride = null;

    if (targetEntry.before && typeof targetEntry.before === 'object') {
      const validated = validateStationOverridePayload(targetEntry.before, { baseStation: base });
      restoredOverride = {
        ...validated,
        updatedAt: new Date().toISOString(),
        updatedBy: sanitizeActor(actor),
      };
      overlay.stations[stationId] = restoredOverride;
    } else {
      delete overlay.stations[stationId];
    }

    const savedDoc = saveOverlayDoc(overlay.stations);
    const undoEntry = appendHistory({
      stationId,
      label: targetEntry.label || base.label,
      action: 'undo',
      actor,
      reason: cleanReason || `Desfeito snapshot ${historyId}`,
      before: currentOverride,
      after: restoredOverride,
      undoneHistoryId: historyId,
    });

    const refreshed = listStations();
    const station = refreshed.stations.find((s) => s.id === stationId) || null;

    return {
      station,
      updatedAt: savedDoc.updatedAt,
      historyEntry: undoEntry,
      catalog: refreshed,
    };
  }

  return {
    serverRoot: resolvedServerRoot,
    overridesDir: resolvedOverridesDir,
    chainsDir,
    overlayPath,
    historyDir,
    listStations,
    getStation,
    updateStation,
    resetStation,
    listHistory,
    undoHistory,
  };
}
