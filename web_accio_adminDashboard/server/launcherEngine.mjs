import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { EngineError, atomicWriteJson } from './manifestEngine.mjs';

export const LAUNCHER_BUCKET = 'launcher-updates';
export const LAUNCHER_SETTINGS_KEY = 'launcher_manifest';
export const LAUNCHER_HISTORY_DIRNAME = 'launcher-history';
export const ALLOWED_INSTALLER_EXTS = Object.freeze(['.exe', '.msi', '.zip', '.sig']);
export const ALLOWED_LAUNCHER_CHANNELS = Object.freeze(['alpha', 'beta', 'rc', 'stable']);
export const MAX_INSTALLER_BYTES = 500 * 1024 * 1024; // 500 MB

const SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+.][0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;
const HISTORY_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const SAFE_BASENAME_RE = /^[a-zA-Z0-9._-]+$/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const HTML_ANGLE_RE = /[<>]/;
const EXT_SET = new Set(ALLOWED_INSTALLER_EXTS);
const CHANNEL_SET = new Set(ALLOWED_LAUNCHER_CHANNELS);

const DEFAULT_CONTENT_TYPES = Object.freeze({
  '.exe': 'application/vnd.microsoft.portable-executable',
  '.msi': 'application/x-msi',
  '.zip': 'application/zip',
  '.sig': 'application/octet-stream',
});

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function deepClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function resolveSupabaseConfig(env = process.env) {
  const url = String(env.VICCS_SUPABASE_URL || env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(
    env.VICCS_SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '',
  ).trim();
  return { url, serviceKey, isConfigured: Boolean(url && serviceKey) };
}

export function sanitizeInstallerFileName(rawName) {
  if (typeof rawName !== 'string') {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo do instalador inválido.');
  }
  const trimmed = rawName.trim();
  if (!trimmed || trimmed.length > 160) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo deve ter entre 1 e 160 caracteres.');
  }
  if (
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    CONTROL_CHAR_RE.test(trimmed)
  ) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo não pode conter caminhos ou "..".');
  }

  if (trimmed.toLowerCase() === 'latest.json') {
    throw new EngineError(
      400,
      'PROTECTED_OBJECT_NAME',
      'Não é permitido sobrescrever latest.json automaticamente por este fluxo.',
    );
  }

  const ext = path.posix.extname(trimmed).toLowerCase();
  if (!EXT_SET.has(ext)) {
    throw new EngineError(
      400,
      'INVALID_EXTENSION',
      `Extensão não permitida (${ext || 'nenhuma'}). Use: ${ALLOWED_INSTALLER_EXTS.join(', ')}.`,
    );
  }

  const baseRaw = trimmed.slice(0, trimmed.length - ext.length);
  const cleanedBase = baseRaw
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 96);

  if (!cleanedBase) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo ficou vazio após sanitização.');
  }

  const safeName = `${cleanedBase}${ext}`;
  if (!SAFE_BASENAME_RE.test(safeName)) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome sanitizado contém caracteres inválidos.');
  }
  return { safeName, ext };
}

export function buildLauncherObjectPath(rawName, nowDate = new Date()) {
  const { safeName, ext } = sanitizeInstallerFileName(rawName);
  const datePart = nowDate.toISOString().slice(0, 10);
  const stamp = nowDate.toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  const nonce = crypto.randomBytes(3).toString('hex');
  return {
    objectPath: `releases/${datePart}/${stamp}-${nonce}-${safeName}`,
    safeName,
    ext,
  };
}

export function validateInstallerUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    throw new EngineError(400, 'INVALID_INSTALLER_URL', 'installerUrl deve ser uma URL HTTP(S) válida.');
  }
  const clean = rawUrl.trim();
  if (!clean || clean.length > 1000 || CONTROL_CHAR_RE.test(clean) || HTML_ANGLE_RE.test(clean)) {
    throw new EngineError(400, 'INVALID_INSTALLER_URL', 'installerUrl contém formato ou caracteres inválidos.');
  }
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new EngineError(400, 'INVALID_INSTALLER_URL', 'installerUrl não é uma URL válida.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new EngineError(400, 'INVALID_INSTALLER_URL', 'installerUrl deve usar protocolo https:// ou http://.');
  }
  return parsed.toString();
}

export function validateInstallerSha256(rawHash) {
  if (typeof rawHash !== 'string') {
    throw new EngineError(400, 'INVALID_SHA256', 'installerSha256 deve ser um hash hex de 64 caracteres.');
  }
  const clean = rawHash.trim().toLowerCase();
  if (!SHA256_RE.test(clean)) {
    throw new EngineError(
      400,
      'INVALID_SHA256',
      'installerSha256 inválido: informe exatamente 64 caracteres hexadecimais (0-9, a-f).',
    );
  }
  return clean;
}

export function validateLauncherPayload(payload = {}, existingLauncher = {}) {
  if (!isPlainObject(payload)) {
    throw new EngineError(400, 'INVALID_PAYLOAD', 'Corpo da publicação inválido.');
  }

  const semver = String(payload.semver ?? existingLauncher.semver ?? '').trim();
  if (!SEMVER_RE.test(semver) || semver.length > 40) {
    throw new EngineError(
      400,
      'INVALID_SEMVER',
      'semver inválido (exemplo esperado: 0.0.10 ou 0.0.10-alpha.1).',
    );
  }

  const displayVersion = String(
    payload.displayVersion ?? existingLauncher.displayVersion ?? `v${semver}`,
  ).trim();
  if (!displayVersion || displayVersion.length > 40 || CONTROL_CHAR_RE.test(displayVersion) || HTML_ANGLE_RE.test(displayVersion)) {
    throw new EngineError(400, 'INVALID_DISPLAY_VERSION', 'displayVersion inválido (1 a 40 caracteres, sem tags).');
  }

  const channel = String(payload.channel ?? existingLauncher.channel ?? 'alpha').trim().toLowerCase();
  if (!CHANNEL_SET.has(channel)) {
    throw new EngineError(
      400,
      'INVALID_CHANNEL',
      `Canal inválido. Valores aceitos: ${ALLOWED_LAUNCHER_CHANNELS.join(', ')}.`,
    );
  }

  const releaseTag = String(payload.releaseTag ?? existingLauncher.releaseTag ?? '').trim();
  if (releaseTag.length > 80 || CONTROL_CHAR_RE.test(releaseTag) || HTML_ANGLE_RE.test(releaseTag)) {
    throw new EngineError(400, 'INVALID_RELEASE_TAG', 'releaseTag inválido (máx 80 caracteres).');
  }

  const githubRepo = String(payload.githubRepo ?? existingLauncher.githubRepo ?? '').trim();
  if (githubRepo.length > 160 || CONTROL_CHAR_RE.test(githubRepo) || HTML_ANGLE_RE.test(githubRepo)) {
    throw new EngineError(400, 'INVALID_GITHUB_REPO', 'githubRepo inválido (máx 160 caracteres).');
  }

  const releaseNotes = String(payload.releaseNotes ?? existingLauncher.releaseNotes ?? '').replace(/\r\n/g, '\n');
  if (releaseNotes.length > 8000 || CONTROL_CHAR_RE.test(releaseNotes.replace(/\n|\t/g, ''))) {
    throw new EngineError(400, 'INVALID_RELEASE_NOTES', 'releaseNotes inválido (máx 8000 caracteres).');
  }

  const installerUrl = validateInstallerUrl(payload.installerUrl);
  const installerSha256 = validateInstallerSha256(payload.installerSha256);

  return {
    ...deepClone(isPlainObject(existingLauncher) ? existingLauncher : {}),
    semver,
    displayVersion,
    channel,
    githubRepo,
    releaseTag,
    installerUrl,
    installerSha256,
    releaseNotes,
  };
}

function summarizeHistoryEntry(entry) {
  return {
    id: entry.id,
    timestamp: entry.timestamp,
    resource: 'launcher',
    path: 'launcher_manifest.launcher',
    label: entry.label || 'Launcher',
    action: entry.action,
    actor: entry.actor,
    reason: entry.reason || '',
    diff: entry.diff,
    ...(entry.undoneHistoryId ? { undoneHistoryId: entry.undoneHistoryId } : {}),
  };
}

function toSafeActor(actor) {
  return {
    discordId: String(actor?.discordId || 'unknown'),
    username: String(actor?.username || actor?.discordId || 'Sistema'),
    role: String(actor?.role || 'unknown'),
  };
}

function normalizeSignedUrl(baseUrl, rawSignedUrl) {
  const clean = String(rawSignedUrl || '').trim();
  if (!clean) {
    throw new EngineError(502, 'STORAGE_SIGN_EMPTY', 'Supabase Storage não retornou URL assinada.');
  }
  if (clean.startsWith('https://') || clean.startsWith('http://')) {
    return clean;
  }
  if (clean.startsWith('/storage/v1/')) {
    return `${baseUrl}${clean}`;
  }
  if (clean.startsWith('/')) {
    return `${baseUrl}/storage/v1${clean}`;
  }
  return `${baseUrl}/storage/v1/${clean}`;
}

export function createLauncherEngine({
  overridesDir,
  env = process.env,
  fetchFn = globalThis.fetch,
  nowFn = () => new Date(),
} = {}) {
  if (!overridesDir) {
    throw new Error('createLauncherEngine requer overridesDir.');
  }
  const historyDir = path.join(path.resolve(overridesDir), LAUNCHER_HISTORY_DIRNAME);

  function ensureConfigured() {
    const cfg = resolveSupabaseConfig(env);
    if (!cfg.isConfigured) {
      throw new EngineError(
        503,
        'SUPABASE_NOT_CONFIGURED',
        'Servidor sem VICCS_SUPABASE_URL/SUPABASE_URL ou chave service role configurada.',
      );
    }
    return cfg;
  }

  function listHistoryFiles() {
    if (!fs.existsSync(historyDir)) return [];
    return fs
      .readdirSync(historyDir)
      .filter((name) => name.endsWith('.json'))
      .sort()
      .reverse();
  }

  function listHistory(limit = 30) {
    const max = Math.max(1, Math.min(200, Number(limit) || 30));
    const files = listHistoryFiles().slice(0, max);
    const items = [];
    for (const file of files) {
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(historyDir, file), 'utf8'));
        if (parsed && typeof parsed === 'object') {
          items.push(summarizeHistoryEntry(parsed));
        }
      } catch {
        // ignore corrupted history file
      }
    }
    return items;
  }

  function writeHistoryEntry(entry) {
    const filePath = path.join(historyDir, `${entry.id}.json`);
    atomicWriteJson(filePath, entry);
    return summarizeHistoryEntry(entry);
  }

  function readHistoryEntry(historyId) {
    if (typeof historyId !== 'string' || !HISTORY_ID_RE.test(historyId)) {
      throw new EngineError(400, 'INVALID_HISTORY_ID', 'Identificador de histórico inválido.');
    }
    const filePath = path.join(historyDir, `${historyId}.json`);
    if (!fs.existsSync(filePath)) {
      throw new EngineError(404, 'HISTORY_NOT_FOUND', `Registro de histórico "${historyId}" não encontrado.`);
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  async function fetchCurrentManifestRow(cfg) {
    const qs = new URLSearchParams({
      key: `eq.${LAUNCHER_SETTINGS_KEY}`,
      select: 'key,value,updated_at',
      limit: '1',
    });
    let res;
    try {
      res = await fetchFn(`${cfg.url}/rest/v1/accio_settings?${qs.toString()}`, {
        method: 'GET',
        headers: {
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          Accept: 'application/json',
        },
      });
    } catch {
      throw new EngineError(502, 'SUPABASE_READ_ERROR', 'Falha de rede ao ler launcher_manifest no Supabase.');
    }

    if (!res.ok) {
      throw new EngineError(502, 'SUPABASE_READ_FAILED', `Erro ao ler accio_settings (HTTP ${res.status}).`);
    }

    const rows = await res.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || !isPlainObject(row.value)) {
      throw new EngineError(
        404,
        'MANIFEST_ROW_NOT_FOUND',
        'Linha accio_settings.launcher_manifest não encontrada ou com formato inválido.',
      );
    }
    return row;
  }

  async function patchManifestRow(cfg, currentRow, nextValue, nowIso) {
    const qs = new URLSearchParams({
      key: `eq.${LAUNCHER_SETTINGS_KEY}`,
    });
    if (typeof currentRow.updated_at === 'string' && currentRow.updated_at.trim()) {
      qs.set('updated_at', `eq.${currentRow.updated_at}`);
    }

    let res;
    try {
      res = await fetchFn(`${cfg.url}/rest/v1/accio_settings?${qs.toString()}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          value: nextValue,
          updated_at: nowIso,
        }),
      });
    } catch {
      throw new EngineError(502, 'SUPABASE_WRITE_ERROR', 'Falha de rede ao atualizar launcher_manifest.');
    }

    if (!res.ok) {
      throw new EngineError(502, 'SUPABASE_WRITE_FAILED', `Erro ao atualizar accio_settings (HTTP ${res.status}).`);
    }

    const updatedRows = await res.json().catch(() => []);
    if (Array.isArray(updatedRows) && updatedRows.length === 0) {
      throw new EngineError(
        409,
        'MANIFEST_CONFLICT',
        'launcher_manifest foi alterado simultaneamente por outro processo. Recarregue e tente novamente.',
      );
    }
    return Array.isArray(updatedRows) ? updatedRows[0] : null;
  }

  async function getLauncherStatus({ historyLimit = 30 } = {}) {
    const cfg = ensureConfigured();
    const row = await fetchCurrentManifestRow(cfg);
    const launcher = isPlainObject(row.value.launcher) ? deepClone(row.value.launcher) : {};
    const preservedKeys = Object.keys(row.value).filter((k) => k !== 'launcher');

    return {
      bucket: LAUNCHER_BUCKET,
      settingsKey: LAUNCHER_SETTINGS_KEY,
      launcher,
      updatedAt: row.updated_at || null,
      preservedKeys,
      history: listHistory(historyLimit),
    };
  }

  async function createSignedUploadUrl({ fileName, contentType = '', sizeBytes } = {}) {
    const cfg = ensureConfigured();
    const { objectPath, safeName, ext } = buildLauncherObjectPath(fileName, nowFn());

    const numericSize = Number(sizeBytes);
    if (!Number.isFinite(numericSize) || numericSize <= 0 || numericSize > MAX_INSTALLER_BYTES) {
      throw new EngineError(
        400,
        'INVALID_FILE_SIZE',
        `Tamanho do arquivo inválido. Máximo permitido: ${Math.round(MAX_INSTALLER_BYTES / (1024 * 1024))} MB.`,
      );
    }

    const normalizedContentType =
      typeof contentType === 'string' && contentType.trim() && !CONTROL_CHAR_RE.test(contentType)
        ? contentType.trim().slice(0, 120)
        : DEFAULT_CONTENT_TYPES[ext] || 'application/octet-stream';

    const encodedObjectPath = objectPath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const signEndpoint = `${cfg.url}/storage/v1/object/upload/sign/${LAUNCHER_BUCKET}/${encodedObjectPath}`;

    let res;
    try {
      res = await fetchFn(signEndpoint, {
        method: 'POST',
        headers: {
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expiresIn: 600 }),
      });
    } catch {
      throw new EngineError(502, 'STORAGE_SIGN_ERROR', 'Falha de rede ao gerar signed upload URL no Supabase Storage.');
    }

    if (!res.ok) {
      throw new EngineError(
        502,
        'STORAGE_SIGN_FAILED',
        `Supabase Storage recusou a criação da URL assinada (HTTP ${res.status}).`,
      );
    }

    const data = await res.json().catch(() => ({}));
    const signedUrl = normalizeSignedUrl(cfg.url, data.url || data.signedURL || data.signedUrl);
    const publicUrl = `${cfg.url}/storage/v1/object/public/${LAUNCHER_BUCKET}/${encodedObjectPath}`;

    return {
      bucket: LAUNCHER_BUCKET,
      objectPath,
      safeFileName: safeName,
      contentType: normalizedContentType,
      sizeBytes: Math.trunc(numericSize),
      signedUrl,
      publicUrl,
    };
  }

  async function publishLauncher({ payload, actor, reason = '' } = {}) {
    const cfg = ensureConfigured();
    const currentRow = await fetchCurrentManifestRow(cfg);
    const currentValue = currentRow.value;
    const beforeLauncher = isPlainObject(currentValue.launcher) ? deepClone(currentValue.launcher) : {};
    const nextLauncher = validateLauncherPayload(payload, beforeLauncher);

    // Atualização estritamente restrita à chave `.launcher` — preserva resources, customPaks, clientRuntime, curseforgeMods, schemaVersion, etc.
    const nextValue = {
      ...deepClone(currentValue),
      launcher: nextLauncher,
    };
    const preservedKeys = Object.keys(nextValue).filter((k) => k !== 'launcher');
    const now = nowFn();
    const nowIso = now.toISOString();

    await patchManifestRow(cfg, currentRow, nextValue, nowIso);

    const historyId = `lch_${now.getTime()}_${crypto.randomBytes(4).toString('hex')}`;
    const cleanReason = String(reason || '').trim().slice(0, 300);
    const historyEntry = writeHistoryEntry({
      id: historyId,
      timestamp: nowIso,
      resource: 'launcher',
      label: `Launcher ${nextLauncher.displayVersion}`,
      action: 'publish',
      actor: toSafeActor(actor),
      reason: cleanReason,
      beforeLauncher,
      afterLauncher: nextLauncher,
      diff: {
        valueChanged: JSON.stringify(beforeLauncher) !== JSON.stringify(nextLauncher),
        from: beforeLauncher.displayVersion || beforeLauncher.semver || '—',
        to: nextLauncher.displayVersion || nextLauncher.semver,
      },
    });

    return {
      bucket: LAUNCHER_BUCKET,
      launcher: nextLauncher,
      updatedAt: nowIso,
      preservedKeys,
      historyEntry,
      history: listHistory(30),
    };
  }

  async function undoLauncher({ historyId, actor, reason = '' } = {}) {
    const cfg = ensureConfigured();
    const snapshot = readHistoryEntry(historyId);
    if (!isPlainObject(snapshot.beforeLauncher)) {
      throw new EngineError(400, 'HISTORY_NO_SNAPSHOT', 'Snapshot de rollback inválido.');
    }

    const currentRow = await fetchCurrentManifestRow(cfg);
    const currentValue = currentRow.value;
    const beforeLauncher = isPlainObject(currentValue.launcher) ? deepClone(currentValue.launcher) : {};
    const restoredLauncher = deepClone(snapshot.beforeLauncher);

    // Preserva quaisquer atualizações recentes em resources, customPaks, clientRuntime, curseforgeMods, schemaVersion!
    const nextValue = {
      ...deepClone(currentValue),
      launcher: restoredLauncher,
    };
    const preservedKeys = Object.keys(nextValue).filter((k) => k !== 'launcher');
    const now = nowFn();
    const nowIso = now.toISOString();

    await patchManifestRow(cfg, currentRow, nextValue, nowIso);

    const newHistoryId = `lch_${now.getTime()}_${crypto.randomBytes(4).toString('hex')}`;
    const cleanReason = String(reason || `Rollback para snapshot ${historyId}`).trim().slice(0, 300);
    const historyEntry = writeHistoryEntry({
      id: newHistoryId,
      timestamp: nowIso,
      resource: 'launcher',
      label: `Rollback ${restoredLauncher.displayVersion || restoredLauncher.semver || 'Launcher'}`,
      action: 'undo',
      actor: toSafeActor(actor),
      reason: cleanReason,
      beforeLauncher,
      afterLauncher: restoredLauncher,
      undoneHistoryId: historyId,
      diff: {
        valueChanged: JSON.stringify(beforeLauncher) !== JSON.stringify(restoredLauncher),
        from: beforeLauncher.displayVersion || beforeLauncher.semver || '—',
        to: restoredLauncher.displayVersion || restoredLauncher.semver || '—',
      },
    });

    return {
      bucket: LAUNCHER_BUCKET,
      launcher: restoredLauncher,
      updatedAt: nowIso,
      preservedKeys,
      historyEntry,
      history: listHistory(30),
    };
  }

  return {
    getLauncherStatus,
    createSignedUploadUrl,
    publishLauncher,
    undoLauncher,
    listHistory,
    get isConfigured() {
      return resolveSupabaseConfig(env).isConfigured;
    },
  };
}
