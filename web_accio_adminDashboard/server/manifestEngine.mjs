import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MANIFEST_SCHEMA = 'viccs-balance-manifest';
export const OVERRIDE_SCHEMA = 'viccs-balance-override';

export const DENIED_FILENAMES = Object.freeze([
  'hmp-mysql.json',
  'hmp-webhooks.json',
  'viccs-core.json',
  'viccs-characters.json',
  'viccs-admin-blips.json',
  'server.json',
]);

const DENIED_SET = new Set(DENIED_FILENAMES.map((f) => f.toLowerCase()));
const RESOURCE_ID_RE = /^viccs-[a-z0-9][a-z0-9-]*$/;
const DEFAULT_EPSILON = 1e-9;

export class EngineError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = 'EngineError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isDeniedFile(filePath) {
  if (!filePath || typeof filePath !== 'string') return true;
  const normalized = filePath.replace(/\\/g, '/').toLowerCase();
  if (normalized.split('/').some((seg) => seg === '..')) return true;
  const base = path.posix.basename(normalized);
  if (DENIED_SET.has(base)) return true;
  for (const denied of DENIED_SET) {
    if (normalized.endsWith(`/${denied}`) || normalized === denied) return true;
  }
  return false;
}

export function isValidResourceId(resourceId) {
  if (typeof resourceId !== 'string' || !RESOURCE_ID_RE.test(resourceId)) return false;
  if (DENIED_SET.has(`${resourceId.toLowerCase()}.json`)) return false;
  return true;
}

function stableStringify(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return '"__NaN__"';
    if (!Number.isFinite(value)) return value > 0 ? '"__Infinity__"' : '"__-Infinity__"';
    return String(Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value);
  }
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

function normalizeForType(value, fieldType) {
  if (value === null || value === undefined) return null;
  if (fieldType === 'number' || fieldType === 'integer') {
    if (typeof value === 'number') {
      if (Number.isNaN(value)) return value;
      return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
    }
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return Math.abs(parsed) < 1e-12 ? 0 : parsed;
      }
    }
  }
  if (fieldType === 'boolean' && typeof value === 'string') {
    const clean = value.trim().toLowerCase();
    if (clean === 'true') return true;
    if (clean === 'false') return false;
  }
  return value;
}

function valuesEqual(a, b, fieldType = null) {
  const na = normalizeForType(a, fieldType);
  const nb = normalizeForType(b, fieldType);
  if (na === null && nb === null) return true;
  if (typeof na === 'number' && typeof nb === 'number') {
    if (Number.isNaN(na) && Number.isNaN(nb)) return true;
    return Math.abs(na - nb) <= DEFAULT_EPSILON;
  }
  return stableStringify(na) === stableStringify(nb);
}

function readJsonSafe(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function atomicWriteJson(targetPath, data) {
  ensureDir(path.dirname(targetPath));
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const payload = `${JSON.stringify(data, null, 2)}\n`;
  let fd;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o600);
    fs.writeFileSync(fd, payload, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close error
      }
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function resolveDefaultFilePath(serverRoot, resourceDir, relPath) {
  if (!relPath || typeof relPath !== 'string') return null;
  const normalized = relPath.replace(/\\/g, '/').trim();
  const base = path.posix.basename(normalized);
  if (DENIED_SET.has(base.toLowerCase())) return null;

  // Reject absolute paths or Windows drive prefixes
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;

  const resolvedResourceDir = path.resolve(resourceDir);
  const resolvedDataDir = path.resolve(serverRoot, 'data');
  const candidate = path.resolve(resolvedResourceDir, normalized);

  // Only allow files inside the resource directory itself OR inside server/data/
  const insideResource =
    candidate === resolvedResourceDir || candidate.startsWith(`${resolvedResourceDir}${path.sep}`);
  const insideServerData =
    candidate === resolvedDataDir || candidate.startsWith(`${resolvedDataDir}${path.sep}`);
  if (!insideResource && !insideServerData) return null;

  // Also check relative fallback inside config/ for manifests written as "default.json"
  if (!fs.existsSync(candidate) && !normalized.includes('/')) {
    const inConfig = path.resolve(resolvedResourceDir, 'config', normalized);
    if (
      inConfig.startsWith(`${resolvedResourceDir}${path.sep}`) &&
      !DENIED_SET.has(path.basename(inConfig).toLowerCase())
    ) {
      return inConfig;
    }
  }
  return candidate;
}

function isSafeOverrideFilename(fileName) {
  if (!fileName || typeof fileName !== 'string') return false;
  if (fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) return false;
  if (!fileName.endsWith('.json')) return false;
  return !DENIED_SET.has(fileName.toLowerCase());
}

function getByPath(obj, dotPath) {
  if (!obj || typeof obj !== 'object' || !dotPath) return undefined;
  const parts = String(dotPath).split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    if (!Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

const UNSAFE_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

function setByPath(obj, dotPath, value) {
  const parts = String(dotPath).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part || UNSAFE_SEGMENTS.has(part)) return;
    if (i === parts.length - 1) {
      cur[part] = value;
      return;
    }
    if (!cur[part] || typeof cur[part] !== 'object' || Array.isArray(cur[part])) {
      cur[part] = {};
    }
    cur = cur[part];
  }
}

function sanitizeKeyForFile(key) {
  return String(key)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
}

function makeTimestampSlug(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function normalizeFieldType(rawType, defaultValue, options) {
  if (Array.isArray(options) && options.length > 0) return 'enum';
  const t = String(rawType || '').toLowerCase();
  if (t === 'number' || t === 'float' || t === 'double') return 'number';
  if (t === 'int' || t === 'integer') return 'integer';
  if (t === 'bool' || t === 'boolean') return 'boolean';
  if (t === 'enum' || t === 'select') return 'enum';
  if (t === 'string' || t === 'text') return 'string';
  if (typeof defaultValue === 'boolean') return 'boolean';
  if (typeof defaultValue === 'number') {
    return Number.isInteger(defaultValue) ? 'number' : 'number';
  }
  return 'string';
}

function normalizeOptionList(options) {
  if (!Array.isArray(options)) return undefined;
  return options.map((opt) => {
    if (opt !== null && typeof opt === 'object' && 'value' in opt) {
      return { value: opt.value, label: String(opt.label ?? opt.value) };
    }
    return { value: opt, label: String(opt) };
  });
}

export function validateFieldValue(fieldDef, value) {
  const type = fieldDef.type;
  if (type === 'boolean') {
    if (typeof value !== 'boolean') {
      throw new EngineError(400, 'INVALID_TYPE', `Campo "${fieldDef.path}" exige valor booleano (true/false).`);
    }
    return value;
  }

  if (type === 'number' || type === 'integer') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new EngineError(400, 'INVALID_TYPE', `Campo "${fieldDef.path}" exige um número finito válido.`);
    }
    if (type === 'integer' && !Number.isInteger(value)) {
      throw new EngineError(400, 'INVALID_INTEGER', `Campo "${fieldDef.path}" exige um número inteiro.`);
    }
    if (typeof fieldDef.min === 'number' && value < fieldDef.min - DEFAULT_EPSILON) {
      throw new EngineError(
        400,
        'OUT_OF_BOUNDS',
        `Valor ${value} abaixo do mínimo permitido (${fieldDef.min}) para "${fieldDef.path}".`,
        { min: fieldDef.min, max: fieldDef.max, value },
      );
    }
    if (typeof fieldDef.max === 'number' && value > fieldDef.max + DEFAULT_EPSILON) {
      throw new EngineError(
        400,
        'OUT_OF_BOUNDS',
        `Valor ${value} acima do máximo permitido (${fieldDef.max}) para "${fieldDef.path}".`,
        { min: fieldDef.min, max: fieldDef.max, value },
      );
    }
    // Clean floating-point representation jitter without altering semantics
    return Math.abs(value) < 1e-12 ? 0 : value;
  }

  if (type === 'enum') {
    const allowed = (fieldDef.options || []).map((opt) => opt.value);
    if (!allowed.some((candidate) => valuesEqual(candidate, value))) {
      throw new EngineError(
        400,
        'INVALID_OPTION',
        `Valor inválido para "${fieldDef.path}". Opções permitidas: ${allowed.join(', ')}.`,
        { options: allowed, value },
      );
    }
    return value;
  }

  if (typeof value !== 'string') {
    throw new EngineError(400, 'INVALID_TYPE', `Campo "${fieldDef.path}" exige texto (string).`);
  }
  if (typeof fieldDef.minLength === 'number' && value.length < fieldDef.minLength) {
    throw new EngineError(400, 'OUT_OF_BOUNDS', `Texto curto demais para "${fieldDef.path}" (mín: ${fieldDef.minLength}).`);
  }
  if (typeof fieldDef.maxLength === 'number' && value.length > fieldDef.maxLength) {
    throw new EngineError(400, 'OUT_OF_BOUNDS', `Texto longo demais para "${fieldDef.path}" (máx: ${fieldDef.maxLength}).`);
  }
  return value;
}

function buildFieldDescriptor(raw, defaultValue, fallbackCategory, defaultRequiresRestart, pathOverride) {
  const fieldPath = pathOverride || raw.path || raw.key;
  const options = normalizeOptionList(raw.options);
  const type = normalizeFieldType(raw.type, defaultValue, options);
  const min = typeof raw.min === 'number' ? raw.min : undefined;
  const max = typeof raw.max === 'number' ? raw.max : undefined;
  const step = typeof raw.step === 'number' ? raw.step : undefined;
  const sliderStep = typeof raw.sliderStep === 'number' && Number.isFinite(raw.sliderStep) && raw.sliderStep > 0
    ? raw.sliderStep
    : undefined;

  return {
    path: fieldPath,
    key: raw.key || fieldPath,
    label: String(raw.label || fieldPath),
    description: raw.description ? String(raw.description) : '',
    category: String(raw.category || fallbackCategory || 'Geral'),
    type,
    min,
    max,
    step,
    ...(sliderStep !== undefined ? { sliderStep } : {}),
    minLength: typeof raw.minLength === 'number' ? raw.minLength : undefined,
    maxLength: typeof raw.maxLength === 'number' ? raw.maxLength : undefined,
    unit: raw.unit ? String(raw.unit) : '',
    options,
    critical: Boolean(raw.critical),
    locked: Boolean(raw.locked),
    requiresRestart:
      typeof raw.requiresRestart === 'boolean'
        ? raw.requiresRestart
        : typeof raw.restartRequired === 'boolean'
          ? raw.restartRequired
          : Boolean(defaultRequiresRestart),
    defaultValue,
  };
}

function buildDiff(beforeEntry, afterEntry) {
  const beforeVal = beforeEntry ? beforeEntry.value : undefined;
  const afterVal = afterEntry ? afterEntry.value : undefined;
  const beforeSnap = beforeEntry ? beforeEntry.defaultSnapshot : undefined;
  const afterSnap = afterEntry ? afterEntry.defaultSnapshot : undefined;
  return {
    valueChanged: !valuesEqual(beforeVal, afterVal),
    defaultSnapshotChanged: !valuesEqual(beforeSnap, afterSnap),
    from: beforeVal === undefined ? null : beforeVal,
    to: afterVal === undefined ? null : afterVal,
  };
}

export function createManifestEngine({
  serverRoot,
  overridesDir,
  processStart = new Date().toISOString(),
} = {}) {
  const resolvedServerRoot = path.resolve(serverRoot);
  const resolvedResourcesDir = path.join(resolvedServerRoot, 'resources');
  const resolvedOverridesDir = path.resolve(overridesDir || path.join(resolvedServerRoot, 'data', 'overrides'));
  const controlDir = path.join(resolvedOverridesDir, '.control');
  const serverStatusPath = path.join(controlDir, 'server-status.json');
  const fallbackBootedAt = String(processStart);

  function getServerBootInfo() {
    if (fs.existsSync(serverStatusPath)) {
      try {
        const parsed = readJsonSafe(serverStatusPath);
        if (parsed && typeof parsed.bootedAt === 'string' && !Number.isNaN(Date.parse(parsed.bootedAt))) {
          return {
            bootedAt: parsed.bootedAt,
            bootedAtMs: Date.parse(parsed.bootedAt),
            source: 'server',
          };
        }
      } catch {
        // fallback below
      }
    }
    return {
      bootedAt: fallbackBootedAt,
      bootedAtMs: Date.parse(fallbackBootedAt) || Date.now(),
      source: 'dashboard',
    };
  }

  function getOverrideFilePath(resourceId) {
    return path.join(resolvedOverridesDir, '.dashboard', `${resourceId}.meta.json`);
  }

  function getProjectedOverridePath(resourceId) {
    const raw = discoverRawManifests().find((r) => r.resourceId === resourceId);
    const targetName = raw?.manifest?.overrideFile || `${resourceId}.json`;
    if (!targetName || !isSafeOverrideFilename(targetName)) return null;
    return path.join(resolvedOverridesDir, targetName);
  }

  function getHistoryDir(resourceId) {
    return path.join(resolvedOverridesDir, 'history', resourceId);
  }

  function getArchivedDir(resourceId) {
    return path.join(resolvedOverridesDir, 'archived', resourceId);
  }

  function isKnownAllowedResourceId(resourceId) {
    if (!RESOURCE_ID_RE.test(String(resourceId || ''))) return false;
    if (isValidResourceId(resourceId)) return true;
    return discoverRawManifests().some((r) => r.resourceId === resourceId);
  }

  function readOverrideDoc(resourceId) {
    const filePath = getOverrideFilePath(resourceId);
    const legacyPath = !DENIED_SET.has(`${String(resourceId).toLowerCase()}.json`)
      ? path.join(resolvedOverridesDir, `${resourceId}.json`)
      : null;
    const readPath = fs.existsSync(filePath)
      ? filePath
      : (legacyPath && fs.existsSync(legacyPath) ? legacyPath : null);
    if (!readPath) {
      return {
        $schema: OVERRIDE_SCHEMA,
        resource: resourceId,
        updatedAt: null,
        entries: {},
      };
    }
    const parsed = readJsonSafe(readPath);
    if (!parsed || typeof parsed !== 'object') {
      return { $schema: OVERRIDE_SCHEMA, resource: resourceId, updatedAt: null, entries: {} };
    }
    const entries = parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries)
      ? { ...parsed.entries }
      : {};
    return {
      $schema: OVERRIDE_SCHEMA,
      resource: resourceId,
      updatedAt: parsed.updatedAt || null,
      entries,
    };
  }

  function writeOverrideDoc(resourceId, entries) {
    const now = new Date().toISOString();
    const doc = {
      $schema: OVERRIDE_SCHEMA,
      resource: resourceId,
      updatedAt: now,
      entries,
    };
    atomicWriteJson(getOverrideFilePath(resourceId), doc);

    // Projeta JSON aninhado puro no `overrideFile` declarado pelo manifesto
    // (ex.: viccs-xp.json, viccs-spells-balance.json) para consumo direto por
    // viccs-core/server/balanceManifest.js e xpService.js — nunca escreve arquivo na denylist.
    const projectedPath = getProjectedOverridePath(resourceId);
    if (projectedPath) {
      const plain = {};
      for (const [dotPath, entry] of Object.entries(entries || {})) {
        if (entry && typeof entry === 'object' && 'value' in entry) {
          setByPath(plain, dotPath, entry.value);
        }
      }
      if (Object.keys(plain).length > 0) {
        atomicWriteJson(projectedPath, plain);
      } else if (fs.existsSync(projectedPath)) {
        try {
          fs.unlinkSync(projectedPath);
        } catch {
          // ignore cleanup error
        }
      }
    }
    return doc;
  }

  function appendHistory(resourceId, record) {
    const now = new Date();
    const id = `${makeTimestampSlug(now)}_${crypto.randomBytes(4).toString('hex')}`;
    const entry = {
      id,
      timestamp: now.toISOString(),
      resource: resourceId,
      path: record.path,
      label: record.label || record.path,
      action: record.action,
      actor: {
        discordId: record.actor?.discordId || 'unknown',
        username: record.actor?.username || record.actor?.discordId || 'staff',
        role: record.actor?.role || 'unknown',
      },
      reason: String(record.reason || '').trim(),
      before: record.before ?? null,
      after: record.after ?? null,
      diff: buildDiff(record.before, record.after),
      ...(record.undoneHistoryId ? { undoneHistoryId: record.undoneHistoryId } : {}),
    };
    const filePath = path.join(getHistoryDir(resourceId), `${id}.json`);
    atomicWriteJson(filePath, entry);
    return entry;
  }

  function discoverRawManifests() {
    if (!fs.existsSync(resolvedResourcesDir)) return [];
    const entries = fs.readdirSync(resolvedResourcesDir, { withFileTypes: true });
    const discovered = [];

    for (const dirEntry of entries) {
      if (!dirEntry.isDirectory()) continue;
      const resourceDirName = dirEntry.name;
      if (!RESOURCE_ID_RE.test(resourceDirName)) continue;

      const configDir = path.join(resolvedResourcesDir, resourceDirName, 'config');
      const manifestPath = path.join(configDir, 'balance.manifest.json');
      if (!fs.existsSync(manifestPath)) continue;

      let manifest;
      try {
        manifest = readJsonSafe(manifestPath);
      } catch {
        continue;
      }

      if (!manifest || manifest.$schema !== MANIFEST_SCHEMA) continue;

      const candidateOverride = manifest.overrideFile || `${resourceDirName}.json`;
      if (!isSafeOverrideFilename(candidateOverride)) continue;

      const rawId = typeof manifest.resource === 'string' && RESOURCE_ID_RE.test(manifest.resource)
        ? manifest.resource
        : resourceDirName;
      // Permite viccs-core exclusivamente quando overrideFile é seguro (ex.: viccs-xp.json),
      // mantendo viccs-core.json bloqueado pela denylist estrita.
      if (DENIED_SET.has(`${rawId.toLowerCase()}.json`) && (!manifest.overrideFile || !isSafeOverrideFilename(manifest.overrideFile))) {
        continue;
      }
      const resourceId = rawId;

      const resourceDir = path.join(resolvedResourcesDir, resourceDirName);
      const defaultFileName = manifest.defaultFile || 'config/default.json';
      const defaultFilePath = resolveDefaultFilePath(resolvedServerRoot, resourceDir, defaultFileName);
      if (!defaultFilePath) continue;

      let defaultData = {};
      if (fs.existsSync(defaultFilePath)) {
        try {
          defaultData = readJsonSafe(defaultFilePath);
        } catch {
          defaultData = {};
        }
      }

      discovered.push({
        resourceId,
        dirName: resourceDirName,
        manifestPath,
        defaultFileName,
        defaultFilePath,
        manifest,
        defaultData,
      });
    }

    discovered.sort((a, b) => a.resourceId.localeCompare(b.resourceId));
    return discovered;
  }

  function resolveResourceRecord(raw) {
    const { resourceId, manifest, defaultData, defaultFileName } = raw;
    const overrideDoc = readOverrideDoc(resourceId);
    const overrideEntries = overrideDoc.entries || {};
    const resourceRequiresRestart = Boolean(manifest.requiresRestart ?? manifest.restartRequired);
    const bootInfo = getServerBootInfo();
    const seenPaths = new Set();
    const fieldMap = new Map();
    const fields = [];

    const registerField = (desc) => {
      seenPaths.add(desc.path);
      const ov = Object.prototype.hasOwnProperty.call(overrideEntries, desc.path)
        ? overrideEntries[desc.path]
        : null;

      let status = 'default';
      let conflict = false;
      let effectiveValue = desc.defaultValue;
      let modifiedSinceBoot = false;

      if (ov && typeof ov === 'object' && 'value' in ov) {
        effectiveValue = ov.value;
        const rawSnapshot = Object.prototype.hasOwnProperty.call(ov, 'defaultSnapshot')
          ? ov.defaultSnapshot
          : undefined;
        const hasComparableSnapshot = rawSnapshot !== undefined && rawSnapshot !== null;
        const snapshotDiverged = hasComparableSnapshot
          && !valuesEqual(rawSnapshot, desc.defaultValue, desc.type);
        const alreadyConverged = valuesEqual(ov.value, desc.defaultValue, desc.type);

        if (snapshotDiverged && !alreadyConverged) {
          conflict = true;
          status = 'conflict';
        } else {
          status = 'override';
        }
        const ovUpdatedMs = typeof ov.updatedAt === 'string' ? Date.parse(ov.updatedAt) : NaN;
        if (Number.isFinite(ovUpdatedMs) && ovUpdatedMs > bootInfo.bootedAtMs) {
          modifiedSinceBoot = true;
        }
      }

      const resolved = {
        ...desc,
        effectiveValue,
        overrideValue: ov ? ov.value : null,
        defaultSnapshot: ov && 'defaultSnapshot' in ov ? ov.defaultSnapshot : null,
        status,
        conflict,
        modifiedSinceBoot,
        updatedAt: ov?.updatedAt || null,
        updatedBy: ov?.updatedBy || null,
        reason: ov?.reason || null,
      };
      fieldMap.set(desc.path, resolved);
      return resolved;
    };

    // 1. Flat / nested fields
    if (Array.isArray(manifest.fields)) {
      for (const rawField of manifest.fields) {
        if (!rawField || typeof rawField !== 'object') continue;
        const fieldPath = rawField.path || rawField.key;
        if (!fieldPath || typeof fieldPath !== 'string') continue;
        const fromDefault = getByPath(defaultData, fieldPath);
        const defaultValue = fromDefault !== undefined ? fromDefault : rawField.default;
        const desc = buildFieldDescriptor(
          rawField,
          defaultValue,
          rawField.category || manifest.category || 'Geral',
          resourceRequiresRestart,
          fieldPath,
        );
        fields.push(registerField(desc));
      }
    }

    // 2. Dynamic collections (maps or arrays of objects / scalar maps)
    const collections = [];
    if (Array.isArray(manifest.collections)) {
      for (const rawCol of manifest.collections) {
        if (!rawCol || typeof rawCol !== 'object') continue;
        const colPath = rawCol.mapPath || rawCol.path || rawCol.key;
        if (!colPath || typeof colPath !== 'string') continue;

        const rawValue = getByPath(defaultData, colPath);
        const itemFieldsSpec = Array.isArray(rawCol.itemFields)
          ? rawCol.itemFields
          : Array.isArray(rawCol.fields)
            ? rawCol.fields
            : [];
        const kind = rawCol.kind || (Array.isArray(rawValue) ? 'array' : 'map');
        const idField = rawCol.idField || 'name';
        const labelField = rawCol.itemLabelField || rawCol.labelField || 'label';
        const items = [];

        if (kind === 'array' && Array.isArray(rawValue)) {
          rawValue.forEach((entry, idx) => {
            if (!entry || typeof entry !== 'object') return;
            const entryId = String(entry[idField] ?? entry.id ?? entry.key ?? idx);
            const entryLabel = String(entry[labelField] ?? entry.label ?? entry.title ?? entryId);
            const entryMeta = rawCol.itemMetaField ? entry[rawCol.itemMetaField] : entry.category;
            const itemFields = itemFieldsSpec.map((fSpec) => {
              const fKey = fSpec.key || fSpec.path;
              const fullPath = `${colPath}.${entryId}.${fKey}`;
              const defVal = entry[fKey] !== undefined ? entry[fKey] : fSpec.default;
              const desc = buildFieldDescriptor(
                { ...fSpec, key: fKey, path: fullPath, label: fSpec.label || fKey },
                defVal,
                rawCol.category || rawCol.label || 'Coleção',
                typeof rawCol.requiresRestart === 'boolean' ? rawCol.requiresRestart : resourceRequiresRestart,
                fullPath,
              );
              return registerField(desc);
            });
            items.push({
              id: entryId,
              label: entryLabel,
              meta: entryMeta ? String(entryMeta) : '',
              fields: itemFields,
            });
          });
        } else if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
          for (const [entryId, entry] of Object.entries(rawValue)) {
            if (itemFieldsSpec.length > 0 && entry && typeof entry === 'object' && !Array.isArray(entry)) {
              const entryLabel = String(entry[labelField] ?? entry.label ?? entry.title ?? entryId);
              const entryMeta = rawCol.itemMetaField ? entry[rawCol.itemMetaField] : entry.category;
              const itemFields = itemFieldsSpec.map((fSpec) => {
                const fKey = fSpec.key || fSpec.path;
                const fullPath = `${colPath}.${entryId}.${fKey}`;
                const defVal = entry[fKey] !== undefined ? entry[fKey] : fSpec.default;
                const desc = buildFieldDescriptor(
                  { ...fSpec, key: fKey, path: fullPath, label: fSpec.label || fKey },
                  defVal,
                  rawCol.category || rawCol.label || 'Coleção',
                  typeof rawCol.requiresRestart === 'boolean' ? rawCol.requiresRestart : resourceRequiresRestart,
                  fullPath,
                );
                return registerField(desc);
              });
              items.push({
                id: entryId,
                label: entryLabel,
                meta: entryMeta ? String(entryMeta) : '',
                fields: itemFields,
              });
            } else {
              // Scalar map collection (e.g., salaries: { student_stipend: 8, ... })
              const fullPath = `${colPath}.${entryId}`;
              const scalarSpec = rawCol.valueField || {};
              const desc = buildFieldDescriptor(
                {
                  ...scalarSpec,
                  key: entryId,
                  path: fullPath,
                  label: rawCol.itemLabels?.[entryId] || entryId,
                },
                entry,
                rawCol.category || rawCol.label || 'Coleção',
                typeof rawCol.requiresRestart === 'boolean' ? rawCol.requiresRestart : resourceRequiresRestart,
                fullPath,
              );
              const resolved = registerField(desc);
              items.push({
                id: entryId,
                label: resolved.label,
                meta: '',
                fields: [resolved],
              });
            }
          }
        }

        collections.push({
          path: colPath,
          label: String(rawCol.label || colPath),
          description: rawCol.description ? String(rawCol.description) : '',
          category: String(rawCol.category || manifest.category || 'Catálogo'),
          kind,
          count: items.length,
          itemFields: itemFieldsSpec.map((f) => ({
            key: f.key || f.path,
            label: String(f.label || f.key || f.path),
            type: normalizeFieldType(f.type, undefined, normalizeOptionList(f.options)),
            unit: f.unit ? String(f.unit) : '',
            min: f.min,
            max: f.max,
            step: f.step,
            ...(typeof f.sliderStep === 'number' && Number.isFinite(f.sliderStep) && f.sliderStep > 0
              ? { sliderStep: f.sliderStep }
              : {}),
            critical: Boolean(f.critical),
          })),
          items,
        });
      }
    }

    // 3. Orphans: override keys that no longer exist in manifest/default
    const orphans = [];
    for (const [key, ov] of Object.entries(overrideEntries)) {
      if (seenPaths.has(key)) continue;
      orphans.push({
        key,
        value: ov?.value ?? null,
        defaultSnapshot: ov && 'defaultSnapshot' in ov ? ov.defaultSnapshot : null,
        updatedAt: ov?.updatedAt || null,
        updatedBy: ov?.updatedBy || null,
        reason: ov?.reason || null,
        status: 'orphan',
      });
    }
    orphans.sort((a, b) => a.key.localeCompare(b.key));

    // Compute counts (separa overrideCount de restartPendingCount baseado em modifiedSinceBoot)
    let overrideCount = 0;
    let conflictCount = 0;
    let restartPendingCount = 0;
    let modifiedSinceBootCount = 0;
    const categorySet = new Set();
    for (const field of fieldMap.values()) {
      categorySet.add(field.category);
      if (field.status === 'override') overrideCount += 1;
      if (field.status === 'conflict') conflictCount += 1;
      if (field.modifiedSinceBoot) modifiedSinceBootCount += 1;
      if (field.status !== 'default' && field.requiresRestart && field.modifiedSinceBoot) {
        restartPendingCount += 1;
      }
    }

    return {
      resource: resourceId,
      label: String(manifest.label || resourceId),
      description: manifest.description ? String(manifest.description) : '',
      category: String(manifest.category || 'Geral'),
      icon: manifest.icon ? String(manifest.icon) : 'sliders',
      version: String(manifest.$version || '1.0.0'),
      defaultFile: defaultFileName,
      requiresRestart: resourceRequiresRestart,
      updatedAt: overrideDoc.updatedAt,
      bootedAt: bootInfo.bootedAt,
      bootedAtSource: bootInfo.source,
      modifiedSinceBoot: modifiedSinceBootCount > 0,
      overrideFileExists: fs.existsSync(getOverrideFilePath(resourceId)),
      categories: Array.from(categorySet),
      stats: {
        totalFields: fieldMap.size,
        overrideCount,
        conflictCount,
        orphanCount: orphans.length,
        restartPendingCount,
        modifiedSinceBootCount,
      },
      fields,
      collections,
      orphans,
      _fieldMap: fieldMap,
    };
  }

  function toPublicResource(record) {
    const { _fieldMap, ...pub } = record;
    return pub;
  }

  function listResourcesSummary() {
    return discoverRawManifests().map((raw) => {
      const rec = resolveResourceRecord(raw);
      return {
        resource: rec.resource,
        label: rec.label,
        description: rec.description,
        category: rec.category,
        icon: rec.icon,
        version: rec.version,
        requiresRestart: rec.requiresRestart,
        updatedAt: rec.updatedAt,
        bootedAt: rec.bootedAt,
        bootedAtSource: rec.bootedAtSource,
        modifiedSinceBoot: rec.modifiedSinceBoot,
        categories: rec.categories,
        stats: rec.stats,
        collectionSummary: rec.collections.map((c) => ({
          path: c.path,
          label: c.label,
          count: c.count,
        })),
      };
    });
  }

  function getResourceInternal(resourceId) {
    if (!RESOURCE_ID_RE.test(String(resourceId || ''))) {
      if (isDeniedFile(`${resourceId}.json`) || String(resourceId || '').startsWith('hmp-')) {
        throw new EngineError(403, 'DENYLISTED_RESOURCE', `Recurso "${resourceId}" bloqueado pela política de segurança.`);
      }
      throw new EngineError(400, 'INVALID_RESOURCE', `Identificador de recurso inválido: "${resourceId}".`);
    }
    const raw = discoverRawManifests().find((r) => r.resourceId === resourceId);
    if (!raw) {
      if (isDeniedFile(`${resourceId}.json`)) {
        throw new EngineError(403, 'DENYLISTED_RESOURCE', `Recurso "${resourceId}" bloqueado pela política de segurança.`);
      }
      throw new EngineError(404, 'RESOURCE_NOT_FOUND', `Manifesto de balanceamento não encontrado para "${resourceId}".`);
    }
    return resolveResourceRecord(raw);
  }

  function getResource(resourceId) {
    return toPublicResource(getResourceInternal(resourceId));
  }

  function assertFieldPermission(fieldDef, actor) {
    if (fieldDef.locked) {
      throw new EngineError(
        403,
        'LOCKED_FIELD',
        `O campo "${fieldDef.path}" está travado por invariante do sistema e não pode ser alterado pelo painel.`,
      );
    }
    if (fieldDef.critical && actor?.role !== 'super_admin') {
      throw new EngineError(
        403,
        'CRITICAL_REQUIRES_SUPER_ADMIN',
        `O campo crítico "${fieldDef.path}" exige permissão super_admin.`,
      );
    }
  }

  function setOverride({ resourceId, fieldPath, value, reset = false, reason = '', actor }) {
    const rec = getResourceInternal(resourceId);
    const fieldDef = rec._fieldMap.get(fieldPath);
    if (!fieldDef) {
      throw new EngineError(400, 'UNKNOWN_FIELD', `Campo "${fieldPath}" não está declarado no manifesto de "${resourceId}".`);
    }
    assertFieldPermission(fieldDef, actor);

    const doc = readOverrideDoc(resourceId);
    const before = Object.prototype.hasOwnProperty.call(doc.entries, fieldPath)
      ? { ...doc.entries[fieldPath] }
      : null;

    let action = 'update';
    let after = null;

    if (reset) {
      if (!before) {
        return { resource: getResource(resourceId), historyEntry: null, unchanged: true };
      }
      action = 'reset';
      delete doc.entries[fieldPath];
    } else {
      const validated = validateFieldValue(fieldDef, value);
      if (valuesEqual(validated, fieldDef.defaultValue) && !before) {
        return { resource: getResource(resourceId), historyEntry: null, unchanged: true };
      }
      if (valuesEqual(validated, fieldDef.defaultValue) && before) {
        action = 'reset';
        delete doc.entries[fieldPath];
      } else {
        const now = new Date().toISOString();
        after = {
          value: validated,
          defaultSnapshot: fieldDef.defaultValue,
          updatedAt: now,
          updatedBy: {
            discordId: actor?.discordId || 'unknown',
            username: actor?.username || actor?.discordId || 'staff',
            role: actor?.role || 'admin',
          },
          reason: String(reason || '').trim(),
        };
        doc.entries[fieldPath] = after;
      }
    }

    writeOverrideDoc(resourceId, doc.entries);
    const historyEntry = appendHistory(resourceId, {
      path: fieldPath,
      label: fieldDef.label,
      action,
      actor,
      reason,
      before,
      after,
    });

    return { resource: getResource(resourceId), historyEntry, unchanged: false };
  }

  function resolveConflict({ resourceId, fieldPath, action, reason = '', actor }) {
    const rec = getResourceInternal(resourceId);
    const fieldDef = rec._fieldMap.get(fieldPath);
    if (!fieldDef) {
      throw new EngineError(400, 'UNKNOWN_FIELD', `Campo "${fieldPath}" não está declarado no manifesto de "${resourceId}".`);
    }
    assertFieldPermission(fieldDef, actor);

    const doc = readOverrideDoc(resourceId);
    const before = Object.prototype.hasOwnProperty.call(doc.entries, fieldPath)
      ? { ...doc.entries[fieldPath] }
      : null;
    if (!before) {
      throw new EngineError(404, 'OVERRIDE_NOT_FOUND', `Não existe override ativo para "${fieldPath}".`);
    }

    if (action !== 'keep_override' && action !== 'adopt_default') {
      throw new EngineError(400, 'INVALID_ACTION', 'Ação de conflito inválida. Use "keep_override" ou "adopt_default".');
    }

    let after = null;
    if (action === 'keep_override') {
      // Revalidate stored override against new manifest constraints before keeping
      const validated = validateFieldValue(fieldDef, before.value);
      after = {
        ...before,
        value: validated,
        defaultSnapshot: fieldDef.defaultValue,
        updatedAt: new Date().toISOString(),
        updatedBy: {
          discordId: actor?.discordId || 'unknown',
          username: actor?.username || actor?.discordId || 'staff',
          role: actor?.role || 'admin',
        },
        reason: String(reason || 'Conflito resolvido: mantido ajuste da equipe').trim(),
      };
      doc.entries[fieldPath] = after;
    } else {
      delete doc.entries[fieldPath];
    }

    writeOverrideDoc(resourceId, doc.entries);
    const historyEntry = appendHistory(resourceId, {
      path: fieldPath,
      label: fieldDef.label,
      action: action === 'keep_override' ? 'resolve_keep_override' : 'resolve_adopt_default',
      actor,
      reason: reason || (action === 'keep_override' ? 'Manter ajuste da equipe' : 'Adotar novo padrão'),
      before,
      after,
    });

    return { resource: getResource(resourceId), historyEntry };
  }

  function archiveOrphan({ resourceId, key, reason = '', actor }) {
    const rec = getResourceInternal(resourceId);
    const orphan = rec.orphans.find((o) => o.key === key);
    if (!orphan) {
      throw new EngineError(404, 'ORPHAN_NOT_FOUND', `Override órfão "${key}" não encontrado em "${resourceId}".`);
    }

    const doc = readOverrideDoc(resourceId);
    const before = { ...doc.entries[key] };
    const now = new Date();
    const archiveFileName = `${makeTimestampSlug(now)}_${sanitizeKeyForFile(key)}.json`;
    const archivePath = path.join(getArchivedDir(resourceId), archiveFileName);

    const archiveRecord = {
      archivedAt: now.toISOString(),
      resource: resourceId,
      key,
      reason: String(reason || 'Chave órfã arquivada manualmente').trim(),
      archivedBy: {
        discordId: actor?.discordId || 'unknown',
        username: actor?.username || actor?.discordId || 'staff',
        role: actor?.role || 'admin',
      },
      entry: before,
    };
    atomicWriteJson(archivePath, archiveRecord);

    delete doc.entries[key];
    writeOverrideDoc(resourceId, doc.entries);

    const historyEntry = appendHistory(resourceId, {
      path: key,
      label: key,
      action: 'archive_orphan',
      actor,
      reason: archiveRecord.reason,
      before,
      after: null,
    });

    return {
      resource: getResource(resourceId),
      archiveFile: path.relative(resolvedOverridesDir, archivePath).replace(/\\/g, '/'),
      historyEntry,
    };
  }

  function listHistory(resourceId, limit = 100) {
    if (resourceId) {
      if (!isKnownAllowedResourceId(resourceId)) {
        throw new EngineError(400, 'INVALID_RESOURCE', `Recurso inválido: "${resourceId}".`);
      }
      const dir = getHistoryDir(resourceId);
      if (!fs.existsSync(dir)) return [];
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .reverse()
        .slice(0, Math.max(1, Math.min(limit, 500)));
      return files
        .map((f) => {
          try {
            return readJsonSafe(path.join(dir, f));
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    }

    const historyRoot = path.join(resolvedOverridesDir, 'history');
    if (!fs.existsSync(historyRoot)) return [];
    const items = [];
    for (const d of fs.readdirSync(historyRoot, { withFileTypes: true })) {
      if (!d.isDirectory() || !isKnownAllowedResourceId(d.name)) continue;
      items.push(...listHistory(d.name, limit));
    }
    items.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
    return items.slice(0, Math.max(1, Math.min(limit, 500)));
  }

  function undoHistory({ resourceId, historyId, reason = '', actor }) {
    if (!isKnownAllowedResourceId(resourceId)) {
      throw new EngineError(400, 'INVALID_RESOURCE', `Recurso inválido: "${resourceId}".`);
    }
    if (!historyId || /[/\\]|\.\./.test(historyId)) {
      throw new EngineError(400, 'INVALID_HISTORY_ID', 'Identificador de histórico inválido.');
    }

    const targetPath = path.join(getHistoryDir(resourceId), `${historyId}.json`);
    if (!fs.existsSync(targetPath)) {
      throw new EngineError(404, 'HISTORY_NOT_FOUND', `Entrada de histórico "${historyId}" não encontrada.`);
    }
    const targetEntry = readJsonSafe(targetPath);

    // Check critical permission if the field exists in the manifest right now
    const raw = discoverRawManifests().find((r) => r.resourceId === resourceId);
    if (raw) {
      const rec = resolveResourceRecord(raw);
      const currentField = rec._fieldMap.get(targetEntry.path);
      if (currentField) assertFieldPermission(currentField, actor);
    }

    const doc = readOverrideDoc(resourceId);
    const current = Object.prototype.hasOwnProperty.call(doc.entries, targetEntry.path)
      ? { ...doc.entries[targetEntry.path] }
      : null;

    let restored = null;
    if (targetEntry.before && typeof targetEntry.before === 'object') {
      restored = {
        ...targetEntry.before,
        updatedAt: new Date().toISOString(),
        updatedBy: {
          discordId: actor?.discordId || 'unknown',
          username: actor?.username || actor?.discordId || 'staff',
          role: actor?.role || 'admin',
        },
        reason: String(reason || `Desfazer alteração ${historyId}`).trim(),
      };
      doc.entries[targetEntry.path] = restored;
    } else {
      delete doc.entries[targetEntry.path];
    }

    writeOverrideDoc(resourceId, doc.entries);
    const undoEntry = appendHistory(resourceId, {
      path: targetEntry.path,
      label: targetEntry.label || targetEntry.path,
      action: 'undo',
      actor,
      reason: reason || `Desfeito snapshot ${historyId}`,
      before: current,
      after: restored,
      undoneHistoryId: historyId,
    });

    return { resource: getResource(resourceId), historyEntry: undoEntry };
  }

  return {
    serverRoot: resolvedServerRoot,
    overridesDir: resolvedOverridesDir,
    controlDir,
    getServerBootInfo,
    listResourcesSummary,
    getResource,
    setOverride,
    resolveConflict,
    archiveOrphan,
    listHistory,
    undoHistory,
    isDeniedFile,
  };
}
