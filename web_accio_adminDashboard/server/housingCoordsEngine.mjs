import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { EngineError, atomicWriteJson } from './manifestEngine.mjs';

export const HOUSING_OVERRIDE_FILENAME = 'viccs-housing.json';
export const HOUSING_VILLAGES_FILENAME = 'viccs-housing-villages.json';
export const HOUSING_HISTORY_NAMESPACE = 'housing-coords';
export const HOUSING_HOT_RELOAD_SECONDS = 5;

export const OVERLAND_BOUNDS = Object.freeze({
  xMin: 197629,
  xMax: 633041,
  yMin: -638819,
  yMax: 4910,
});

const COORD_MIN = -2_000_000;
const COORD_MAX = 2_000_000;
const FLOOR_Z_MIN = -150_000;
const FLOOR_Z_MAX = 150_000;
const YAW_MIN = -360;
const YAW_MAX = 360;
const ORIGIN_MIN_DIST_CM = 10;

const DEFAULT_MAP_PATH = '/Game/Levels/Overland/Overland';
const HISTORY_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const VILLAGE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const LOT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,95}$/;
const VALID_INTERIOR_MODES = new Set(['sanctuary', 'legacy']);
const HTML_TAG_OR_ANGLE_RE = /[<>]/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

const FORBIDDEN_HOGWARTS_RE =
  /(hogwarts|hw_|dorm|common[_\s-]?room|hospital[_\s-]?wing|hospitalwing|great[_\s-]?hall|greathall|sanctuary_hw|grifin[oó]ria|sonserina|corvinal|lufa|gryffindor|slytherin|ravenclaw|hufflepuff)/i;

export const HOUSING_ANCHOR_SPECS = Object.freeze([
  Object.freeze({
    key: 'default',
    label: 'Âncora Padrão',
    description: 'Interior padrão utilizado quando o tier da moradia não possui âncora própria.',
    command: '/housinganchor default',
    configPath: 'instancing.interiorAnchor',
    scope: 'instancing',
    field: 'interiorAnchor',
  }),
  Object.freeze({
    key: 'exterior',
    label: 'Saída Exterior Padrão',
    description: 'Ponto de retorno no mundo aberto quando o jogador sai de uma moradia.',
    command: '/housinganchor exterior',
    configPath: 'instancing.exteriorDefault',
    scope: 'instancing',
    field: 'exteriorDefault',
  }),
  Object.freeze({
    key: 'cottage_entry',
    label: 'Casa de Entrada (60p)',
    description: 'Interior exclusivo do tier Cottage de entrada (limite de 60 móveis/props).',
    command: '/housinganchor cottage_entry',
    configPath: 'tiers.cottage_entry.interiorAnchor',
    scope: 'tier',
    tierKey: 'cottage_entry',
  }),
  Object.freeze({
    key: 'hogsmeade_home',
    label: 'Casa em Hogsmeade (120p)',
    description: 'Interior exclusivo do tier intermediário em Hogsmeade (limite de 120 props).',
    command: '/housinganchor hogsmeade_home',
    configPath: 'tiers.hogsmeade_home.interiorAnchor',
    scope: 'tier',
    tierKey: 'hogsmeade_home',
  }),
  Object.freeze({
    key: 'manor_prestige',
    label: 'Mansão de Prestígio (220p)',
    description: 'Interior exclusivo do tier nobre / mansão de prestígio (limite de 220 props).',
    command: '/housinganchor manor_prestige',
    configPath: 'tiers.manor_prestige.interiorAnchor',
    scope: 'tier',
    tierKey: 'manor_prestige',
  }),
]);

const ANCHOR_SPEC_MAP = new Map(HOUSING_ANCHOR_SPECS.map((spec) => [spec.key, spec]));

function makeTimestampSlug(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function roundCoord(value) {
  if (Math.abs(value) < 1e-12) return 0;
  return Number(value.toFixed(4));
}

function hasUnsafeText(value) {
  return HTML_TAG_OR_ANGLE_RE.test(value) || CONTROL_CHAR_RE.test(value);
}

function sanitizeActor(actor) {
  return {
    discordId:
      typeof actor?.discordId === 'string' && actor.discordId.trim()
        ? actor.discordId.trim()
        : 'unknown',
    username:
      typeof actor?.username === 'string' && actor.username.trim()
        ? actor.username.trim()
        : typeof actor?.discordId === 'string' && actor.discordId.trim()
          ? actor.discordId.trim()
          : 'staff',
    role: typeof actor?.role === 'string' && actor.role.trim() ? actor.role.trim() : 'unknown',
  };
}

function readJsonObject(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneJson(value) {
  if (value === undefined || value === null) return null;
  return JSON.parse(JSON.stringify(value));
}

function validateSafeText(value, fieldName, { maxLength = 120, fallback = '', allowSlash = false } = {}) {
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
  if (hasUnsafeText(clean) || clean.includes('..') || (!allowSlash && clean.includes('\\'))) {
    throw new EngineError(
      400,
      'VALIDATION_ERROR',
      `Campo "${fieldName}" contém caracteres inválidos.`,
    );
  }
  return clean;
}

export function validateAnchorKey(rawKey) {
  if (typeof rawKey !== 'string') {
    throw new EngineError(400, 'INVALID_ANCHOR_KEY', 'Chave da âncora deve ser texto.');
  }
  const key = rawKey.trim().toLowerCase();
  const spec = ANCHOR_SPEC_MAP.get(key);
  if (!spec) {
    throw new EngineError(
      400,
      'INVALID_ANCHOR_KEY',
      `Âncora "${key}" inválida. Use: ${HOUSING_ANCHOR_SPECS.map((s) => s.key).join(', ')}.`,
    );
  }
  return spec;
}

export function validateVillageId(rawId) {
  if (typeof rawId !== 'string') {
    throw new EngineError(400, 'INVALID_VILLAGE_ID', 'ID da vila deve ser texto.');
  }
  const id = rawId.trim().toLowerCase();
  if (!VILLAGE_ID_RE.test(id) || id.includes('..')) {
    throw new EngineError(400, 'INVALID_VILLAGE_ID', `ID de vila inválido: "${id}".`);
  }
  return id;
}

export function validateLotId(rawId) {
  if (typeof rawId !== 'string') {
    throw new EngineError(400, 'INVALID_LOT_ID', 'ID do lote deve ser texto.');
  }
  const id = rawId.trim().toLowerCase();
  if (!LOT_ID_RE.test(id) || id.includes('..')) {
    throw new EngineError(400, 'INVALID_LOT_ID', `ID de lote inválido: "${id}".`);
  }
  return id;
}

export function computeOverlandWarnings(x, y) {
  const warnings = [];
  if (
    x < OVERLAND_BOUNDS.xMin ||
    x > OVERLAND_BOUNDS.xMax ||
    y < OVERLAND_BOUNDS.yMin ||
    y > OVERLAND_BOUNDS.yMax
  ) {
    warnings.push(
      `Coordenada (x=${x}, y=${y}) está fora dos bounds conhecidos de Overland (x: ${OVERLAND_BOUNDS.xMin}..${OVERLAND_BOUNDS.xMax}, y: ${OVERLAND_BOUNDS.yMin}..${OVERLAND_BOUNDS.yMax}). Permitido para interior custom, mas confirme no jogo.`,
    );
  }
  return warnings;
}

export function isAnchorConfigured(raw) {
  if (!isPlainObject(raw)) return false;
  const x = Number(raw.x);
  const y = Number(raw.y);
  const z = Number(raw.z);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
  if (Math.hypot(x, y, z) < ORIGIN_MIN_DIST_CM) return false;
  if (Math.abs(x) > COORD_MAX || Math.abs(y) > COORD_MAX) return false;
  if (z < FLOOR_Z_MIN || z > FLOOR_Z_MAX) return false;
  const meta = `${raw.areaId || ''} ${raw.regionId || ''}`;
  if (FORBIDDEN_HOGWARTS_RE.test(meta)) return false;
  return true;
}

export function validateHousingCoordsPayload(rawPayload, { existing = null, requireMap = false } = {}) {
  if (!isPlainObject(rawPayload)) {
    throw new EngineError(400, 'INVALID_PAYLOAD', 'Corpo da requisição deve ser um objeto JSON.');
  }

  const posSource = isPlainObject(rawPayload.position) ? rawPayload.position : rawPayload;

  const parseAxis = (value, axis) => {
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
  };

  const x = parseAxis(posSource.x, 'x');
  const y = parseAxis(posSource.y, 'y');
  const z = parseAxis(posSource.z, 'z');

  if (Math.hypot(x, y, z) < ORIGIN_MIN_DIST_CM) {
    throw new EngineError(
      400,
      'ORIGIN_FORBIDDEN',
      'Coordenada na origem (0, 0, 0) é proibida. Capture a posição real no jogo com /housinganchor ou /coords.',
    );
  }

  if (z < FLOOR_Z_MIN || z > FLOOR_Z_MAX) {
    throw new EngineError(
      400,
      'FLOOR_Z_OUT_OF_RANGE',
      `Coordenada "z" (${z}) fora da faixa de piso permitida (${FLOOR_Z_MIN} a ${FLOOR_Z_MAX}).`,
    );
  }

  const rawYaw = posSource.yaw !== undefined ? posSource.yaw : rawPayload.yaw !== undefined ? rawPayload.yaw : (existing?.yaw ?? 0);
  if (typeof rawYaw !== 'number' || !Number.isFinite(rawYaw)) {
    throw new EngineError(400, 'INVALID_YAW', 'Ângulo "yaw" deve ser um número finito válido.');
  }
  if (rawYaw < YAW_MIN || rawYaw > YAW_MAX) {
    throw new EngineError(
      400,
      'INVALID_YAW',
      `Ângulo "yaw" fora do intervalo permitido (${YAW_MIN} a ${YAW_MAX}).`,
    );
  }
  const yaw = roundCoord(rawYaw);

  const areaId = validateSafeText(
    rawPayload.areaId !== undefined ? rawPayload.areaId : existing?.areaId,
    'areaId',
    { maxLength: 80, fallback: 'Overland' },
  );
  const regionId = validateSafeText(
    rawPayload.regionId !== undefined ? rawPayload.regionId : existing?.regionId,
    'regionId',
    { maxLength: 100, fallback: '' },
  );

  if (FORBIDDEN_HOGWARTS_RE.test(areaId) || FORBIDDEN_HOGWARTS_RE.test(regionId)) {
    throw new EngineError(
      400,
      'HOGWARTS_FORBIDDEN',
      'Áreas de Hogwarts, dormitórios ou salas comunais não são permitidas em moradias.',
    );
  }

  const map = requireMap
    ? validateSafeText(
        rawPayload.map !== undefined ? rawPayload.map : existing?.map,
        'map',
        { maxLength: 160, fallback: DEFAULT_MAP_PATH, allowSlash: true },
      ) || DEFAULT_MAP_PATH
    : null;

  const warnings = computeOverlandWarnings(x, y);

  return {
    coords: requireMap ? { map, areaId, regionId, x, y, z, yaw } : { areaId, regionId, x, y, z, yaw },
    warnings,
  };
}

function readAnchorFromDoc(doc, spec) {
  if (!isPlainObject(doc)) return null;
  if (spec.scope === 'instancing') {
    const val = doc.instancing?.[spec.field];
    return isPlainObject(val) ? val : null;
  }
  if (spec.scope === 'tier') {
    const val = doc.tiers?.[spec.tierKey]?.interiorAnchor;
    return isPlainObject(val) ? val : null;
  }
  return null;
}

function writeAnchorToDoc(doc, spec, anchorValue) {
  const next = isPlainObject(doc) ? cloneJson(doc) : {};
  if (!next.$schema) next.$schema = 'viccs-config';
  if (!next.$resource) next.$resource = 'viccs-housing';
  if (!next.$version) next.$version = '1.0.0';

  if (spec.scope === 'instancing') {
    const instancing = isPlainObject(next.instancing) ? { ...next.instancing } : {};
    if (anchorValue === null) {
      delete instancing[spec.field];
    } else {
      instancing[spec.field] = anchorValue;
    }
    next.instancing = instancing;
    return next;
  }

  const tiers = isPlainObject(next.tiers) ? { ...next.tiers } : {};
  const tierObj = isPlainObject(tiers[spec.tierKey]) ? { ...tiers[spec.tierKey] } : {};
  if (anchorValue === null) {
    delete tierObj.interiorAnchor;
  } else {
    tierObj.interiorAnchor = anchorValue;
  }
  tiers[spec.tierKey] = tierObj;
  next.tiers = tiers;
  return next;
}

function formatCoordsSummary(entry) {
  if (!entry || typeof entry !== 'object') return 'pendente (não configurado)';
  const pos = isPlainObject(entry.door)
    ? entry.door
    : isPlainObject(entry.position)
      ? entry.position
      : entry;
  if (pos.x === undefined || pos.y === undefined || pos.z === undefined || pos.x === null) {
    return 'pendente (não configurado)';
  }
  const yaw = pos.yaw ?? 0;
  const meta = [entry.areaId || pos.areaId, entry.regionId || pos.regionId].filter(Boolean).join(' / ');
  return `${pos.x}, ${pos.y}, ${pos.z} (yaw ${yaw})${meta ? ` · ${meta}` : ''}`;
}

function sameCoords(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function buildAnchorView(spec, rawAnchor) {
  const configured = isAnchorConfigured(rawAnchor);
  const warnings = configured ? computeOverlandWarnings(Number(rawAnchor.x), Number(rawAnchor.y)) : [];
  return {
    key: spec.key,
    label: spec.label,
    description: spec.description,
    command: spec.command,
    configPath: spec.configPath,
    configured,
    status: configured ? 'configured' : 'pending',
    map: typeof rawAnchor?.map === 'string' && rawAnchor.map.trim() ? rawAnchor.map.trim() : DEFAULT_MAP_PATH,
    areaId: typeof rawAnchor?.areaId === 'string' ? rawAnchor.areaId.trim() : 'Overland',
    regionId: typeof rawAnchor?.regionId === 'string' ? rawAnchor.regionId.trim() : '',
    x: configured ? roundCoord(Number(rawAnchor.x)) : (typeof rawAnchor?.x === 'number' && Number.isFinite(rawAnchor.x) ? roundCoord(rawAnchor.x) : null),
    y: configured ? roundCoord(Number(rawAnchor.y)) : (typeof rawAnchor?.y === 'number' && Number.isFinite(rawAnchor.y) ? roundCoord(rawAnchor.y) : null),
    z: configured ? roundCoord(Number(rawAnchor.z)) : (typeof rawAnchor?.z === 'number' && Number.isFinite(rawAnchor.z) ? roundCoord(rawAnchor.z) : null),
    yaw: typeof rawAnchor?.yaw === 'number' && Number.isFinite(rawAnchor.yaw) ? roundCoord(rawAnchor.yaw) : 0,
    warnings,
  };
}

function buildLotView(rawLot, parentVillage) {
  const pos = isPlainObject(rawLot?.position) ? rawLot.position : null;
  const doorRaw = isPlainObject(rawLot?.door) ? rawLot.door : null;
  const fallbackAreaId =
    typeof rawLot?.areaId === 'string' && rawLot.areaId.trim()
      ? rawLot.areaId.trim()
      : typeof parentVillage?.areaId === 'string' && parentVillage.areaId.trim()
        ? parentVillage.areaId.trim()
        : 'Overland';
  const fallbackRegionId =
    typeof rawLot?.regionId === 'string' && rawLot.regionId.trim()
      ? rawLot.regionId.trim()
      : typeof parentVillage?.regionId === 'string'
        ? parentVillage.regionId.trim()
        : '';

  const doorAreaId =
    typeof doorRaw?.areaId === 'string' && doorRaw.areaId.trim() ? doorRaw.areaId.trim() : fallbackAreaId;
  const doorRegionId =
    typeof doorRaw?.regionId === 'string' ? doorRaw.regionId.trim() : fallbackRegionId;

  const doorConfigured = isAnchorConfigured(
    doorRaw ? { ...doorRaw, areaId: doorAreaId, regionId: doorRegionId } : null,
  );
  const posConfigured = isAnchorConfigured(
    pos ? { ...pos, areaId: fallbackAreaId, regionId: fallbackRegionId } : null,
  );

  const door = doorConfigured
    ? {
        x: roundCoord(Number(doorRaw.x)),
        y: roundCoord(Number(doorRaw.y)),
        z: roundCoord(Number(doorRaw.z)),
        yaw: typeof doorRaw.yaw === 'number' && Number.isFinite(doorRaw.yaw) ? roundCoord(doorRaw.yaw) : 0,
        areaId: doorAreaId,
        regionId: doorRegionId,
      }
    : null;

  const position = posConfigured
    ? {
        x: roundCoord(Number(pos.x)),
        y: roundCoord(Number(pos.y)),
        z: roundCoord(Number(pos.z)),
        yaw: typeof pos.yaw === 'number' && Number.isFinite(pos.yaw) ? roundCoord(pos.yaw) : 0,
      }
    : null;

  const warnings = doorConfigured
    ? computeOverlandWarnings(Number(doorRaw.x), Number(doorRaw.y))
    : posConfigured
      ? computeOverlandWarnings(Number(pos.x), Number(pos.y))
      : [];

  return {
    id: String(rawLot?.id || ''),
    label: String(rawLot?.label || rawLot?.id || ''),
    tierId: typeof rawLot?.tierId === 'string' ? rawLot.tierId : '',
    maxProps: Number.isFinite(Number(rawLot?.maxProps)) ? Number(rawLot.maxProps) : null,
    rentGalleons: Number.isFinite(Number(rawLot?.rentGalleons)) ? Number(rawLot.rentGalleons) : null,
    buyGalleons: Number.isFinite(Number(rawLot?.buyGalleons)) ? Number(rawLot.buyGalleons) : null,
    status: typeof rawLot?.status === 'string' ? rawLot.status : 'available',
    areaId: doorConfigured ? doorAreaId : fallbackAreaId,
    regionId: doorConfigured ? doorRegionId : fallbackRegionId,
    coordsStatus:
      typeof rawLot?.coordsStatus === 'string' && rawLot.coordsStatus.trim()
        ? rawLot.coordsStatus.trim()
        : doorConfigured || posConfigured
          ? 'verified'
          : 'pending_capture',
    position,
    door,
    doorConfigured,
    configured: doorConfigured || posConfigured,
    warnings,
  };
}

function buildVillageView(rawVillage) {
  const pos = isPlainObject(rawVillage?.position) ? rawVillage.position : null;
  const configured = isAnchorConfigured(
    pos
      ? {
          ...pos,
          areaId: rawVillage.areaId || pos.areaId || 'Overland',
          regionId: rawVillage.regionId || pos.regionId || '',
        }
      : null,
  );
  const warnings = configured ? computeOverlandWarnings(Number(pos.x), Number(pos.y)) : [];
  const rawLots = Array.isArray(rawVillage?.lots) ? rawVillage.lots : [];
  const lots = rawLots.map((l) => buildLotView(l, rawVillage));

  return {
    id: String(rawVillage?.id || ''),
    pdfNumber: Number.isFinite(Number(rawVillage?.pdfNumber)) ? Number(rawVillage.pdfNumber) : null,
    label: String(rawVillage?.label || rawVillage?.id || ''),
    candidateHlHamlet: typeof rawVillage?.candidateHlHamlet === 'string' ? rawVillage.candidateHlHamlet : '',
    regionLabel: typeof rawVillage?.regionLabel === 'string' ? rawVillage.regionLabel : '',
    description: typeof rawVillage?.description === 'string' ? rawVillage.description : '',
    commonArea: typeof rawVillage?.commonArea === 'string' ? rawVillage.commonArea : '',
    areaId: typeof rawVillage?.areaId === 'string' ? rawVillage.areaId : 'Overland',
    regionId: typeof rawVillage?.regionId === 'string' ? rawVillage.regionId : '',
    coordsStatus:
      typeof rawVillage?.coordsStatus === 'string' && rawVillage.coordsStatus.trim()
        ? rawVillage.coordsStatus.trim()
        : configured
          ? 'verified'
          : 'pending_capture',
    configured,
    status: configured ? 'configured' : 'pending',
    x: configured ? roundCoord(Number(pos.x)) : (typeof pos?.x === 'number' && Number.isFinite(pos.x) ? roundCoord(pos.x) : null),
    y: configured ? roundCoord(Number(pos.y)) : (typeof pos?.y === 'number' && Number.isFinite(pos.y) ? roundCoord(pos.y) : null),
    z: configured ? roundCoord(Number(pos.z)) : (typeof pos?.z === 'number' && Number.isFinite(pos.z) ? roundCoord(pos.z) : null),
    yaw: typeof pos?.yaw === 'number' && Number.isFinite(pos.yaw) ? roundCoord(pos.yaw) : 0,
    lots,
    lotsCount: lots.length,
    lotsConfiguredCount: lots.filter((l) => l.configured).length,
    lotsDoorsConfiguredCount: lots.filter((l) => l.doorConfigured).length,
    warnings,
  };
}

export function createHousingCoordsEngine({ serverRoot, overridesDir } = {}) {
  const resolvedServerRoot = path.resolve(serverRoot);
  const resolvedOverridesDir = path.resolve(
    overridesDir || path.join(resolvedServerRoot, 'data', 'overrides'),
  );
  const housingConfigPath = path.join(resolvedOverridesDir, HOUSING_OVERRIDE_FILENAME);
  const villagesPath = path.join(resolvedServerRoot, 'data', HOUSING_VILLAGES_FILENAME);
  const sanctuaryDefaultPath = path.join(
    resolvedServerRoot,
    'resources',
    'viccs-housing',
    'config',
    'sanctuary.default.json',
  );
  const historyDir = path.join(resolvedOverridesDir, 'history', HOUSING_HISTORY_NAMESPACE);

  function resolveInteriorMode(housingDoc) {
    const fromOverride = housingDoc?.interiorMode;
    if (typeof fromOverride === 'string' && VALID_INTERIOR_MODES.has(fromOverride)) {
      return fromOverride;
    }
    try {
      const sanctuaryDefault = readJsonObject(sanctuaryDefaultPath);
      const fromDefault = sanctuaryDefault?.interiorMode;
      if (typeof fromDefault === 'string' && VALID_INTERIOR_MODES.has(fromDefault)) {
        return fromDefault;
      }
    } catch {
      // ignore missing or invalid sanctuary default
    }
    return 'sanctuary';
  }

  function loadHousingDoc() {
    try {
      return readJsonObject(housingConfigPath);
    } catch {
      throw new EngineError(
        500,
        'HOUSING_CONFIG_CORRUPT',
        `Arquivo ${HOUSING_OVERRIDE_FILENAME} contém JSON inválido.`,
      );
    }
  }

  function loadVillagesDoc() {
    if (!fs.existsSync(villagesPath)) return null;
    try {
      return readJsonObject(villagesPath);
    } catch {
      throw new EngineError(
        500,
        'VILLAGES_CONFIG_CORRUPT',
        `Arquivo ${HOUSING_VILLAGES_FILENAME} contém JSON inválido.`,
      );
    }
  }

  function appendHistory({
    targetType,
    targetKey,
    label,
    action,
    actor,
    reason = '',
    before = null,
    after = null,
    undoneHistoryId = null,
  }) {
    const now = new Date();
    const id = `${makeTimestampSlug(now)}_${crypto.randomBytes(4).toString('hex')}`;
    const entry = {
      id,
      timestamp: now.toISOString(),
      resource: HOUSING_HISTORY_NAMESPACE,
      path: `${targetType}:${targetKey}`,
      targetType,
      targetKey,
      label: label || targetKey,
      action,
      actor: sanitizeActor(actor),
      reason: validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' }),
      before: cloneJson(before),
      after: cloneJson(after),
      diff: {
        valueChanged: !sameCoords(before, after),
        defaultSnapshotChanged: false,
        from: formatCoordsSummary(before),
        to: formatCoordsSummary(after),
      },
      ...(undoneHistoryId ? { undoneHistoryId } : {}),
    };
    atomicWriteJson(path.join(historyDir, `${id}.json`), entry);
    return entry;
  }

  function getCoords() {
    const housingDoc = loadHousingDoc();
    const villagesDoc = loadVillagesDoc();

    const anchors = HOUSING_ANCHOR_SPECS.map((spec) =>
      buildAnchorView(spec, readAnchorFromDoc(housingDoc, spec)),
    );
    const rawVillages = Array.isArray(villagesDoc?.villages) ? villagesDoc.villages : [];
    const villages = rawVillages.map((v) => buildVillageView(v));
    const interiorMode = resolveInteriorMode(housingDoc);

    const warnings = [
      ...anchors.flatMap((a) => a.warnings.map((w) => `[${a.label}] ${w}`)),
      ...villages.flatMap((v) => v.warnings.map((w) => `[${v.label}] ${w}`)),
      ...villages.flatMap((v) =>
        v.lots.flatMap((l) => l.warnings.map((w) => `[${v.label} · ${l.label}] ${w}`)),
      ),
    ];

    const lotsTotal = villages.reduce((acc, v) => acc + v.lotsCount, 0);
    const lotsConfigured = villages.reduce((acc, v) => acc + v.lotsConfiguredCount, 0);
    const lotsDoorsConfigured = villages.reduce((acc, v) => acc + v.lotsDoorsConfiguredCount, 0);

    return {
      interiorMode,
      anchors,
      villages,
      villagesAvailable: Boolean(villagesDoc),
      housingConfigExists: Boolean(housingDoc),
      overrideFile: HOUSING_OVERRIDE_FILENAME,
      villagesFile: HOUSING_VILLAGES_FILENAME,
      hotReloadSeconds: HOUSING_HOT_RELOAD_SECONDS,
      overlandBounds: { ...OVERLAND_BOUNDS },
      summary: {
        anchorsTotal: anchors.length,
        anchorsConfigured: anchors.filter((a) => a.configured).length,
        villagesTotal: villages.length,
        villagesConfigured: villages.filter((v) => v.configured).length,
        lotsTotal,
        lotsConfigured,
        lotsDoorsConfigured,
      },
      warnings,
    };
  }

  function updateAnchor({ key: rawKey, payload, reason = '', actor }) {
    const spec = validateAnchorKey(rawKey);
    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const currentDoc = loadHousingDoc() || {};
    const existingAnchor = readAnchorFromDoc(currentDoc, spec);

    const { coords: nextAnchor, warnings } = validateHousingCoordsPayload(payload, {
      existing: existingAnchor,
      requireMap: true,
    });

    if (sameCoords(existingAnchor, nextAnchor)) {
      return {
        anchor: buildAnchorView(spec, existingAnchor),
        warnings,
        historyEntry: null,
        unchanged: true,
      };
    }

    const updatedDoc = writeAnchorToDoc(currentDoc, spec, nextAnchor);
    atomicWriteJson(housingConfigPath, updatedDoc);

    const historyEntry = appendHistory({
      targetType: 'anchor',
      targetKey: spec.key,
      label: spec.label,
      action: 'update',
      actor,
      reason: cleanReason || `Âncora atualizada: ${spec.label}`,
      before: existingAnchor,
      after: nextAnchor,
    });

    return {
      anchor: buildAnchorView(spec, nextAnchor),
      warnings,
      historyEntry,
      unchanged: false,
    };
  }

  function updateVillage({ villageId: rawId, payload, reason = '', actor }) {
    const villageId = validateVillageId(rawId);
    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const currentDoc = loadVillagesDoc();
    if (!currentDoc || !Array.isArray(currentDoc.villages)) {
      throw new EngineError(
        404,
        'VILLAGES_FILE_MISSING',
        `Arquivo ${HOUSING_VILLAGES_FILENAME} não encontrado no servidor.`,
      );
    }

    const idx = currentDoc.villages.findIndex(
      (v) => v && typeof v.id === 'string' && v.id.toLowerCase() === villageId,
    );
    if (idx === -1) {
      throw new EngineError(404, 'VILLAGE_NOT_FOUND', `Vila "${villageId}" não encontrada.`);
    }

    const target = currentDoc.villages[idx];
    const existingPos = isPlainObject(target.position) ? target.position : null;
    const beforeSnapshot = {
      areaId: target.areaId || 'Overland',
      regionId: target.regionId || '',
      coordsStatus: target.coordsStatus || 'pending_capture',
      position: existingPos ? cloneJson(existingPos) : null,
    };

    const { coords, warnings } = validateHousingCoordsPayload(payload, {
      existing: {
        areaId: target.areaId || 'Overland',
        regionId: target.regionId || '',
        yaw: existingPos?.yaw ?? 0,
      },
      requireMap: false,
    });

    const nextPos = { x: coords.x, y: coords.y, z: coords.z, yaw: coords.yaw };
    const afterSnapshot = {
      areaId: coords.areaId,
      regionId: coords.regionId,
      coordsStatus: 'verified',
      position: nextPos,
    };

    if (sameCoords(beforeSnapshot, afterSnapshot)) {
      return {
        village: buildVillageView(target),
        warnings,
        historyEntry: null,
        unchanged: true,
      };
    }

    const updatedDoc = cloneJson(currentDoc);
    updatedDoc.villages[idx] = {
      ...target,
      areaId: coords.areaId,
      regionId: coords.regionId,
      coordsStatus: 'verified',
      position: nextPos,
    };
    atomicWriteJson(villagesPath, updatedDoc);

    const historyEntry = appendHistory({
      targetType: 'village',
      targetKey: villageId,
      label: target.label || villageId,
      action: 'update',
      actor,
      reason: cleanReason || `Coordenadas da vila atualizadas: ${target.label || villageId}`,
      before: beforeSnapshot,
      after: afterSnapshot,
    });

    return {
      village: buildVillageView(updatedDoc.villages[idx]),
      warnings,
      historyEntry,
      unchanged: false,
    };
  }

  function locateLot(currentDoc, rawVillageId, rawLotId) {
    const villageId = validateVillageId(rawVillageId);
    const lotId = validateLotId(rawLotId);
    if (!currentDoc || !Array.isArray(currentDoc.villages)) {
      throw new EngineError(
        404,
        'VILLAGES_FILE_MISSING',
        `Arquivo ${HOUSING_VILLAGES_FILENAME} não encontrado no servidor.`,
      );
    }
    const vIdx = currentDoc.villages.findIndex(
      (v) => v && typeof v.id === 'string' && v.id.toLowerCase() === villageId,
    );
    if (vIdx === -1) {
      throw new EngineError(404, 'VILLAGE_NOT_FOUND', `Vila "${villageId}" não encontrada.`);
    }
    const village = currentDoc.villages[vIdx];
    const lots = Array.isArray(village.lots) ? village.lots : [];
    const lIdx = lots.findIndex(
      (l) => l && typeof l.id === 'string' && l.id.toLowerCase() === lotId,
    );
    if (lIdx === -1) {
      throw new EngineError(
        404,
        'LOT_NOT_FOUND',
        `Lote "${lotId}" não encontrado na vila "${villageId}".`,
      );
    }
    return { villageId, lotId, vIdx, lIdx, village, lot: lots[lIdx] };
  }

  function snapshotLot(lot, village) {
    return {
      areaId:
        typeof lot.areaId === 'string' && lot.areaId.trim()
          ? lot.areaId.trim()
          : typeof village?.areaId === 'string' && village.areaId.trim()
            ? village.areaId.trim()
            : 'Overland',
      regionId:
        typeof lot.regionId === 'string'
          ? lot.regionId.trim()
          : typeof village?.regionId === 'string'
            ? village.regionId.trim()
            : '',
      coordsStatus:
        typeof lot.coordsStatus === 'string' && lot.coordsStatus.trim()
          ? lot.coordsStatus.trim()
          : 'pending_capture',
      position: isPlainObject(lot.position) ? cloneJson(lot.position) : null,
      door: isPlainObject(lot.door) ? cloneJson(lot.door) : null,
    };
  }

  function updateLotDoor({ villageId: rawVillageId, lotId: rawLotId, payload, reason = '', actor }) {
    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const currentDoc = loadVillagesDoc();
    const { villageId, lotId, vIdx, lIdx, village, lot } = locateLot(currentDoc, rawVillageId, rawLotId);
    const beforeSnapshot = snapshotLot(lot, village);

    const existingDoor = isPlainObject(lot.door) ? lot.door : null;
    const existingPos = isPlainObject(lot.position) ? lot.position : null;
    const { coords, warnings } = validateHousingCoordsPayload(payload, {
      existing: {
        areaId: beforeSnapshot.areaId,
        regionId: beforeSnapshot.regionId,
        yaw: existingDoor?.yaw ?? existingPos?.yaw ?? 0,
      },
      requireMap: false,
    });

    const nextPos = { x: coords.x, y: coords.y, z: coords.z, yaw: coords.yaw };
    const nextDoor = {
      x: coords.x,
      y: coords.y,
      z: coords.z,
      yaw: coords.yaw,
      areaId: coords.areaId,
      regionId: coords.regionId,
    };
    const afterSnapshot = {
      areaId: coords.areaId,
      regionId: coords.regionId,
      coordsStatus: 'verified',
      position: nextPos,
      door: nextDoor,
    };

    if (sameCoords(beforeSnapshot, afterSnapshot)) {
      return {
        village: buildVillageView(village),
        lot: buildLotView(lot, village),
        warnings,
        historyEntry: null,
        unchanged: true,
      };
    }

    const updatedDoc = cloneJson(currentDoc);
    updatedDoc.villages[vIdx].lots[lIdx] = {
      ...lot,
      areaId: coords.areaId,
      regionId: coords.regionId,
      coordsStatus: 'verified',
      position: nextPos,
      door: nextDoor,
    };
    atomicWriteJson(villagesPath, updatedDoc);

    const updatedVillage = updatedDoc.villages[vIdx];
    const updatedLot = updatedVillage.lots[lIdx];
    const historyEntry = appendHistory({
      targetType: 'lot',
      targetKey: `${villageId}/${lotId}`,
      label: lot.label || `${village.label || villageId} · ${lotId}`,
      action: 'update',
      actor,
      reason: cleanReason || `Porta do lote atualizada: ${lot.label || lotId}`,
      before: beforeSnapshot,
      after: afterSnapshot,
    });

    return {
      village: buildVillageView(updatedVillage),
      lot: buildLotView(updatedLot, updatedVillage),
      warnings,
      historyEntry,
      unchanged: false,
    };
  }

  function clearLotDoor({ villageId: rawVillageId, lotId: rawLotId, reason = '', actor }) {
    const cleanReason = validateSafeText(reason, 'reason', { maxLength: 240, fallback: '' });
    const currentDoc = loadVillagesDoc();
    const { villageId, lotId, vIdx, lIdx, village, lot } = locateLot(currentDoc, rawVillageId, rawLotId);
    const beforeSnapshot = snapshotLot(lot, village);

    const afterSnapshot = {
      areaId: beforeSnapshot.areaId,
      regionId: beforeSnapshot.regionId,
      coordsStatus: 'pending_capture',
      position: null,
      door: null,
    };

    if (sameCoords(beforeSnapshot, afterSnapshot)) {
      return {
        village: buildVillageView(village),
        lot: buildLotView(lot, village),
        warnings: [],
        historyEntry: null,
        unchanged: true,
      };
    }

    const updatedDoc = cloneJson(currentDoc);
    updatedDoc.villages[vIdx].lots[lIdx] = {
      ...lot,
      areaId: afterSnapshot.areaId,
      regionId: afterSnapshot.regionId,
      coordsStatus: 'pending_capture',
      position: null,
      door: null,
    };
    atomicWriteJson(villagesPath, updatedDoc);

    const updatedVillage = updatedDoc.villages[vIdx];
    const updatedLot = updatedVillage.lots[lIdx];
    const historyEntry = appendHistory({
      targetType: 'lot',
      targetKey: `${villageId}/${lotId}`,
      label: lot.label || `${village.label || villageId} · ${lotId}`,
      action: 'clear',
      actor,
      reason: cleanReason || `Porta do lote limpa: ${lot.label || lotId}`,
      before: beforeSnapshot,
      after: afterSnapshot,
    });

    return {
      village: buildVillageView(updatedVillage),
      lot: buildLotView(updatedLot, updatedVillage),
      warnings: [],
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
          return JSON.parse(fs.readFileSync(path.join(historyDir, f), 'utf8'));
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
    const targetEntry = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
    const targetType = targetEntry.targetType;
    const targetKey = targetEntry.targetKey;

    if (targetType === 'anchor') {
      const spec = validateAnchorKey(targetKey);
      const currentDoc = loadHousingDoc() || {};
      const currentAnchor = readAnchorFromDoc(currentDoc, spec);
      const restoredAnchor = isPlainObject(targetEntry.before) ? cloneJson(targetEntry.before) : null;
      const updatedDoc = writeAnchorToDoc(currentDoc, spec, restoredAnchor);
      atomicWriteJson(housingConfigPath, updatedDoc);

      const undoEntry = appendHistory({
        targetType: 'anchor',
        targetKey: spec.key,
        label: targetEntry.label || spec.label,
        action: 'undo',
        actor,
        reason: cleanReason || `Desfeito snapshot ${historyId}`,
        before: currentAnchor,
        after: restoredAnchor,
        undoneHistoryId: historyId,
      });

      return {
        anchor: buildAnchorView(spec, restoredAnchor),
        historyEntry: undoEntry,
        data: getCoords(),
      };
    }

    if (targetType === 'village') {
      const villageId = validateVillageId(targetKey);
      const currentDoc = loadVillagesDoc();
      if (!currentDoc || !Array.isArray(currentDoc.villages)) {
        throw new EngineError(
          404,
          'VILLAGES_FILE_MISSING',
          `Arquivo ${HOUSING_VILLAGES_FILENAME} não encontrado no servidor.`,
        );
      }
      const idx = currentDoc.villages.findIndex(
        (v) => v && typeof v.id === 'string' && v.id.toLowerCase() === villageId,
      );
      if (idx === -1) {
        throw new EngineError(404, 'VILLAGE_NOT_FOUND', `Vila "${villageId}" não encontrada.`);
      }
      const target = currentDoc.villages[idx];
      const currentSnapshot = {
        areaId: target.areaId || 'Overland',
        regionId: target.regionId || '',
        coordsStatus: target.coordsStatus || 'pending_capture',
        position: isPlainObject(target.position) ? cloneJson(target.position) : null,
      };
      const restoredSnapshot = isPlainObject(targetEntry.before)
        ? {
            areaId: typeof targetEntry.before.areaId === 'string' ? targetEntry.before.areaId : 'Overland',
            regionId: typeof targetEntry.before.regionId === 'string' ? targetEntry.before.regionId : '',
            coordsStatus:
              typeof targetEntry.before.coordsStatus === 'string'
                ? targetEntry.before.coordsStatus
                : 'pending_capture',
            position: isPlainObject(targetEntry.before.position)
              ? cloneJson(targetEntry.before.position)
              : null,
          }
        : {
            areaId: 'Overland',
            regionId: '',
            coordsStatus: 'pending_capture',
            position: null,
          };

      const updatedDoc = cloneJson(currentDoc);
      updatedDoc.villages[idx] = {
        ...target,
        areaId: restoredSnapshot.areaId,
        regionId: restoredSnapshot.regionId,
        coordsStatus: restoredSnapshot.coordsStatus,
        position: restoredSnapshot.position,
      };
      atomicWriteJson(villagesPath, updatedDoc);

      const undoEntry = appendHistory({
        targetType: 'village',
        targetKey: villageId,
        label: targetEntry.label || target.label || villageId,
        action: 'undo',
        actor,
        reason: cleanReason || `Desfeito snapshot ${historyId}`,
        before: currentSnapshot,
        after: restoredSnapshot,
        undoneHistoryId: historyId,
      });

      return {
        village: buildVillageView(updatedDoc.villages[idx]),
        historyEntry: undoEntry,
        data: getCoords(),
      };
    }

    if (targetType === 'lot') {
      const sepIdx = typeof targetKey === 'string' ? targetKey.indexOf('/') : -1;
      if (sepIdx <= 0) {
        throw new EngineError(400, 'INVALID_HISTORY_ENTRY', 'Chave de lote inválida no histórico.');
      }
      const rawVillageId = targetKey.slice(0, sepIdx);
      const rawLotId = targetKey.slice(sepIdx + 1);
      const currentDoc = loadVillagesDoc();
      const { villageId, lotId, vIdx, lIdx, village, lot } = locateLot(currentDoc, rawVillageId, rawLotId);
      const currentSnapshot = snapshotLot(lot, village);
      const restoredSnapshot = isPlainObject(targetEntry.before)
        ? {
            areaId:
              typeof targetEntry.before.areaId === 'string' && targetEntry.before.areaId.trim()
                ? targetEntry.before.areaId.trim()
                : currentSnapshot.areaId,
            regionId:
              typeof targetEntry.before.regionId === 'string' ? targetEntry.before.regionId.trim() : '',
            coordsStatus:
              typeof targetEntry.before.coordsStatus === 'string' && targetEntry.before.coordsStatus.trim()
                ? targetEntry.before.coordsStatus.trim()
                : 'pending_capture',
            position: isPlainObject(targetEntry.before.position)
              ? cloneJson(targetEntry.before.position)
              : null,
            door: isPlainObject(targetEntry.before.door)
              ? cloneJson(targetEntry.before.door)
              : null,
          }
        : {
            areaId: currentSnapshot.areaId,
            regionId: '',
            coordsStatus: 'pending_capture',
            position: null,
            door: null,
          };

      const updatedDoc = cloneJson(currentDoc);
      updatedDoc.villages[vIdx].lots[lIdx] = {
        ...lot,
        areaId: restoredSnapshot.areaId,
        regionId: restoredSnapshot.regionId,
        coordsStatus: restoredSnapshot.coordsStatus,
        position: restoredSnapshot.position,
        door: restoredSnapshot.door,
      };
      atomicWriteJson(villagesPath, updatedDoc);

      const undoEntry = appendHistory({
        targetType: 'lot',
        targetKey: `${villageId}/${lotId}`,
        label: targetEntry.label || lot.label || lotId,
        action: 'undo',
        actor,
        reason: cleanReason || `Desfeito snapshot ${historyId}`,
        before: currentSnapshot,
        after: restoredSnapshot,
        undoneHistoryId: historyId,
      });

      const updatedVillage = updatedDoc.villages[vIdx];
      return {
        village: buildVillageView(updatedVillage),
        lot: buildLotView(updatedVillage.lots[lIdx], updatedVillage),
        historyEntry: undoEntry,
        data: getCoords(),
      };
    }

    throw new EngineError(400, 'INVALID_HISTORY_ENTRY', 'Tipo de entrada de histórico inválido.');
  }

  return {
    serverRoot: resolvedServerRoot,
    overridesDir: resolvedOverridesDir,
    housingConfigPath,
    villagesPath,
    historyDir,
    getCoords,
    updateAnchor,
    updateVillage,
    updateLotDoor,
    clearLotDoor,
    listHistory,
    undoHistory,
  };
}
