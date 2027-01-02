import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

import { LAUNCHER_BUCKET, LAUNCHER_SETTINGS_KEY } from './launcherEngine.mjs';
import { EngineError, atomicWriteJson } from './manifestEngine.mjs';

export const ARCANEMP_HISTORY_REL_DIR = path.join('history', 'arcanemp');
export const ARCANEMP_STAGING_REL_DIR = path.join('staging', 'arcanemp');
export const ARCANEMP_HISTORY_CAP = 50;
export const MAX_ARCANEMP_ARCHIVE_BYTES = 800 * 1024 * 1024; // 800 MB
export const MAX_ARCANEMP_BASE64_BYTES = 25 * 1024 * 1024; // 25 MB via JSON base64

const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]); // PK\x03\x04
const SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+.][0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;
const HISTORY_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const SAFE_BASENAME_RE = /^[a-zA-Z0-9._-]+$/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const HTML_ANGLE_RE = /[<>]/;
const WINDOWS_ABS_RE = /^[a-zA-Z]:/;
const VERIFY_TIMEOUT_MS = 8000;
const MAX_VERIFY_REDIRECTS = 3;

const METADATA_IPS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  'fd00:ec2::254',
  'metadata.google.internal',
]);

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function deepClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function stripBom(text) {
  return typeof text === 'string' ? text.replace(/^\uFEFF/, '') : '';
}

function readJsonFileNoBom(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(stripBom(raw));
}

function resolveSupabaseConfig(env = process.env) {
  const url = String(env.VICCS_SUPABASE_URL || env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(
    env.VICCS_SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '',
  ).trim();
  return { url, serviceKey, isConfigured: Boolean(url && serviceKey) };
}

function normalizeHostEntry(raw) {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (!clean) return null;
  try {
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      return new URL(clean).hostname.toLowerCase();
    }
    return new URL(`http://${clean}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isForbiddenMetadataHost(hostname) {
  const clean = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;
  if (METADATA_IPS.has(clean)) return true;
  if (clean.endsWith('.internal') && clean.includes('metadata')) return true;
  return false;
}

function isPrivateOrLoopbackIp(ipRaw) {
  const ip = String(ipRaw || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  const v4Mapped = ip.startsWith('::ffff:') ? ip.slice(7) : null;
  const candidate = v4Mapped || ip;

  const ipType = net.isIP(candidate);
  if (ipType === 4) {
    const parts = candidate.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }
  if (ipType === 6) {
    if (candidate === '::' || candidate === '::1') return true;
    if (candidate.startsWith('fc') || candidate.startsWith('fd')) return true; // ULA
    if (candidate.startsWith('fe80:')) return true; // link-local
    return false;
  }
  return false;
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

export function sanitizeArchiveFileName(rawName) {
  if (typeof rawName !== 'string') {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo .zip inválido.');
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

  const ext = path.posix.extname(trimmed).toLowerCase();
  if (ext !== '.zip') {
    throw new EngineError(
      400,
      'INVALID_EXTENSION',
      `Extensão não permitida (${ext || 'nenhuma'}). Apenas arquivos .zip são aceitos.`,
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

  const safeName = `${cleanedBase}.zip`;
  if (!SAFE_BASENAME_RE.test(safeName)) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome sanitizado contém caracteres inválidos.');
  }
  return safeName;
}

export function validateRequiredFilePath(rawPath) {
  if (typeof rawPath !== 'string') {
    throw new EngineError(400, 'INVALID_REQUIRED_FILE', 'Cada item de requiredFiles deve conter um caminho válido.');
  }
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.length > 260) {
    throw new EngineError(400, 'INVALID_REQUIRED_FILE', 'Caminho em requiredFiles deve ter entre 1 e 260 caracteres.');
  }
  if (CONTROL_CHAR_RE.test(trimmed) || HTML_ANGLE_RE.test(trimmed)) {
    throw new EngineError(400, 'INVALID_REQUIRED_FILE', 'Caminho em requiredFiles contém caracteres inválidos.');
  }
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || WINDOWS_ABS_RE.test(trimmed)) {
    throw new EngineError(400, 'INVALID_REQUIRED_FILE', `Caminho absoluto não permitido em requiredFiles: "${trimmed}".`);
  }
  const normalized = trimmed.replace(/\\/g, '/');
  if (normalized.startsWith('/')) {
    throw new EngineError(400, 'INVALID_REQUIRED_FILE', `Caminho absoluto não permitido em requiredFiles: "${trimmed}".`);
  }
  const segments = normalized.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) {
    throw new EngineError(
      400,
      'INVALID_REQUIRED_FILE',
      `Caminho inválido ou traversal ("..") não permitido em requiredFiles: "${trimmed}".`,
    );
  }
  return normalized;
}

export function validateArchiveUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    throw new EngineError(400, 'INVALID_ARCHIVE_URL', 'archiveUrl deve ser uma URL HTTP(S) válida.');
  }
  const clean = rawUrl.trim();
  if (!clean || clean.length > 1000 || CONTROL_CHAR_RE.test(clean) || HTML_ANGLE_RE.test(clean)) {
    throw new EngineError(400, 'INVALID_ARCHIVE_URL', 'archiveUrl contém formato ou caracteres inválidos.');
  }
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new EngineError(400, 'INVALID_ARCHIVE_URL', 'archiveUrl não é uma URL válida.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new EngineError(400, 'INVALID_ARCHIVE_URL', 'archiveUrl deve usar protocolo https:// ou http://.');
  }
  if (parsed.username || parsed.password) {
    throw new EngineError(400, 'INVALID_ARCHIVE_URL', 'archiveUrl não deve conter credenciais embutidas.');
  }
  return parsed.toString();
}

export function validateSha256Hex(rawHash, fieldName = 'archiveSha256') {
  if (typeof rawHash !== 'string') {
    throw new EngineError(400, 'INVALID_SHA256', `${fieldName} deve ser um hash hex de 64 caracteres.`);
  }
  const clean = rawHash.trim().toLowerCase();
  if (!SHA256_RE.test(clean)) {
    throw new EngineError(
      400,
      'INVALID_SHA256',
      `${fieldName} inválido: informe exatamente 64 caracteres hexadecimais (0-9, a-f).`,
    );
  }
  return clean;
}

export function validateClientRuntimeInput(input = {}, existingRuntime = {}) {
  if (!isPlainObject(input)) {
    throw new EngineError(400, 'INVALID_PAYLOAD', 'Payload de clientRuntime inválido.');
  }

  const base = isPlainObject(existingRuntime) ? deepClone(existingRuntime) : {};

  const arcanempVersion = String(input.arcanempVersion ?? base.arcanempVersion ?? '').trim();
  if (!SEMVER_RE.test(arcanempVersion) || arcanempVersion.length > 40) {
    throw new EngineError(
      400,
      'INVALID_ARCANEMP_VERSION',
      'arcanempVersion inválido (use formato SemVer, ex.: 1.21.1).',
    );
  }

  const frameworkVersion = String(input.frameworkVersion ?? base.frameworkVersion ?? '').trim();
  if (!SEMVER_RE.test(frameworkVersion) || frameworkVersion.length > 40) {
    throw new EngineError(
      400,
      'INVALID_FRAMEWORK_VERSION',
      'frameworkVersion inválido (use formato SemVer, ex.: 46.1.0).',
    );
  }

  const archiveUrl = validateArchiveUrl(input.archiveUrl ?? base.archiveUrl);
  const archiveSha256 = validateSha256Hex(input.archiveSha256 ?? base.archiveSha256, 'archiveSha256');

  const rawRequired = input.requiredFiles !== undefined ? input.requiredFiles : base.requiredFiles;
  if (!Array.isArray(rawRequired)) {
    throw new EngineError(400, 'INVALID_REQUIRED_FILES', 'requiredFiles deve ser uma lista (array).');
  }
  if (rawRequired.length > 200) {
    throw new EngineError(400, 'INVALID_REQUIRED_FILES', 'requiredFiles excede o limite de 200 entradas.');
  }

  const seenPaths = new Set();
  const requiredFiles = rawRequired.map((entry) => {
    if (typeof entry === 'string') {
      const cleanPath = validateRequiredFilePath(entry);
      const dedupeKey = cleanPath.toLowerCase();
      if (seenPaths.has(dedupeKey)) {
        throw new EngineError(400, 'DUPLICATE_REQUIRED_FILE', `Arquivo duplicado em requiredFiles: "${cleanPath}".`);
      }
      seenPaths.add(dedupeKey);
      return cleanPath;
    }

    if (isPlainObject(entry) && typeof entry.path === 'string') {
      const cleanPath = validateRequiredFilePath(entry.path);
      const dedupeKey = cleanPath.toLowerCase();
      if (seenPaths.has(dedupeKey)) {
        throw new EngineError(400, 'DUPLICATE_REQUIRED_FILE', `Arquivo duplicado em requiredFiles: "${cleanPath}".`);
      }
      seenPaths.add(dedupeKey);
      const out = { path: cleanPath };
      if (typeof entry.sha256 === 'string' && entry.sha256.trim()) {
        out.sha256 = validateSha256Hex(entry.sha256, `requiredFiles[${cleanPath}].sha256`);
      }
      if (entry.size !== undefined && entry.size !== null && entry.size !== '') {
        const numericSize = Number(entry.size);
        if (!Number.isFinite(numericSize) || numericSize < 0) {
          throw new EngineError(400, 'INVALID_REQUIRED_FILE', `Tamanho inválido em requiredFiles[${cleanPath}].`);
        }
        out.size = Math.trunc(numericSize);
      }
      return out;
    }

    throw new EngineError(
      400,
      'INVALID_REQUIRED_FILE',
      'Cada item de requiredFiles deve ser uma string não vazia ou objeto com "path".',
    );
  });

  const nextRuntime = {
    ...base,
    arcanempVersion,
    frameworkVersion,
    archiveUrl,
    archiveSha256,
    requiredFiles,
  };

  if (input.archiveSize !== undefined) {
    if (input.archiveSize === null || input.archiveSize === '') {
      delete nextRuntime.archiveSize;
    } else {
      const parsedSize = Number(input.archiveSize);
      if (!Number.isFinite(parsedSize) || parsedSize < 0 || parsedSize > 10 * 1024 * 1024 * 1024) {
        throw new EngineError(400, 'INVALID_ARCHIVE_SIZE', 'archiveSize inválido.');
      }
      nextRuntime.archiveSize = Math.trunc(parsedSize);
    }
  }

  return nextRuntime;
}

export function readSanitizedServerJson(serverRoot) {
  if (!serverRoot) return null;
  const serverJsonPath = path.join(path.resolve(serverRoot), 'server.json');
  if (!fs.existsSync(serverJsonPath)) return null;
  try {
    const raw = readJsonFileNoBom(serverJsonPath);
    if (!isPlainObject(raw)) return null;
    // Allowlist estrita: NUNCA lê/retorna server-token, password, package-secret, download-url ou host.
    const safeName =
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 120)
        : null;
    const rawPort = Number(raw.port);
    const safePort = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : null;
    const modsList = Array.isArray(raw.mods)
      ? raw.mods
      : Array.isArray(raw.mod)
        ? raw.mod
        : [];
    return {
      found: true,
      name: safeName,
      port: safePort,
      modsCount: modsList.length,
    };
  } catch {
    return {
      found: true,
      name: null,
      port: null,
      modsCount: 0,
      parseError: true,
    };
  }
}

export function readSanitizedLocalManifest(manifestPath) {
  if (!manifestPath || !fs.existsSync(manifestPath)) {
    return {
      manifestFound: false,
      serverVersion: null,
      resourceCount: null,
      arcanempVersion: null,
      frameworkVersion: null,
      archiveUrl: null,
      archiveSha256: null,
      archiveSize: null,
      requiredFiles: [],
      generatedAt: null,
    };
  }

  try {
    const raw = readJsonFileNoBom(manifestPath);
    if (!isPlainObject(raw)) {
      throw new Error('Formato inválido');
    }
    const resources = isPlainObject(raw.resources) ? raw.resources : {};
    const servers = isPlainObject(raw.servers) ? raw.servers : {};
    const prodServer = isPlainObject(servers.production) ? servers.production : {};
    const runtime = isPlainObject(raw.clientRuntime) ? raw.clientRuntime : {};

    const serverVersion =
      typeof resources.serverVersion === 'string' && resources.serverVersion.trim()
        ? resources.serverVersion.trim()
        : typeof prodServer.serverVersion === 'string' && prodServer.serverVersion.trim()
          ? prodServer.serverVersion.trim()
          : null;

    const resourceCount = Number.isFinite(Number(resources.count))
      ? Math.trunc(Number(resources.count))
      : Array.isArray(resources.items)
        ? resources.items.length
        : null;

    const requiredFiles = Array.isArray(runtime.requiredFiles)
      ? runtime.requiredFiles
          .map((item) => {
            if (typeof item === 'string' && item.trim()) return item.trim();
            if (isPlainObject(item) && typeof item.path === 'string' && item.path.trim()) {
              return {
                path: item.path.trim(),
                ...(typeof item.sha256 === 'string' && item.sha256.trim() ? { sha256: item.sha256.trim() } : {}),
                ...(Number.isFinite(Number(item.size)) ? { size: Math.trunc(Number(item.size)) } : {}),
              };
            }
            return null;
          })
          .filter(Boolean)
      : [];

    return {
      manifestFound: true,
      serverVersion,
      resourceCount,
      arcanempVersion:
        typeof runtime.arcanempVersion === 'string' && runtime.arcanempVersion.trim()
          ? runtime.arcanempVersion.trim()
          : null,
      frameworkVersion:
        typeof runtime.frameworkVersion === 'string' && runtime.frameworkVersion.trim()
          ? runtime.frameworkVersion.trim()
          : null,
      archiveUrl:
        typeof runtime.archiveUrl === 'string' && runtime.archiveUrl.trim()
          ? runtime.archiveUrl.trim()
          : null,
      archiveSha256:
        typeof runtime.archiveSha256 === 'string' && runtime.archiveSha256.trim()
          ? runtime.archiveSha256.trim().toLowerCase()
          : null,
      archiveSize:
        runtime.archiveSize !== undefined && Number.isFinite(Number(runtime.archiveSize))
          ? Math.trunc(Number(runtime.archiveSize))
          : null,
      requiredFiles,
      generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : null,
    };
  } catch {
    return {
      manifestFound: true,
      parseError: true,
      serverVersion: null,
      resourceCount: null,
      arcanempVersion: null,
      frameworkVersion: null,
      archiveUrl: null,
      archiveSha256: null,
      archiveSize: null,
      requiredFiles: [],
      generatedAt: null,
    };
  }
}

function summarizeHistoryEntry(entry) {
  return {
    id: entry.id,
    timestamp: entry.timestamp,
    resource: 'arcanemp',
    path: 'launcher_manifest.clientRuntime',
    label: entry.label || 'ArcaneMP Runtime',
    action: entry.action,
    actor: entry.actor,
    reason: entry.reason || '',
    diff: entry.diff,
    ...(entry.undoneHistoryId ? { undoneHistoryId: entry.undoneHistoryId } : {}),
  };
}

function inferSemverFromFileName(name) {
  const withoutZip = String(name || '').replace(/\.zip$/i, '');
  const match = /(\d+\.\d+\.\d+(?:[-+.][0-9A-Za-z.-]+)?)/.exec(withoutZip);
  return match ? match[1] : null;
}

export function createArcaneMpEngine({
  serverRoot,
  overridesDir,
  repoRoot = serverRoot ? path.resolve(serverRoot, '..') : null,
  localManifestPath = repoRoot ? path.join(repoRoot, 'launcher', 'manifest.json') : null,
  env = process.env,
  fetchFn = globalThis.fetch,
  dnsLookupFn = dns.lookup,
  allowedHosts = null,
  nowFn = () => new Date(),
  historyCap = ARCANEMP_HISTORY_CAP,
} = {}) {
  if (!overridesDir) {
    throw new Error('createArcaneMpEngine requer overridesDir.');
  }
  const resolvedOverrides = path.resolve(overridesDir);
  const historyDir = path.join(resolvedOverrides, ARCANEMP_HISTORY_REL_DIR);
  const stagingDir = path.join(resolvedOverrides, ARCANEMP_STAGING_REL_DIR);
  const safeHistoryCap = Math.max(1, Math.min(200, Math.trunc(Number(historyCap) || ARCANEMP_HISTORY_CAP)));

  function ensureConfigured() {
    const cfg = resolveSupabaseConfig(env);
    if (!cfg.isConfigured) {
      throw new EngineError(
        503,
        'SUPABASE_NOT_CONFIGURED',
        'Servidor sem VICCS_SUPABASE_URL/SUPABASE_URL ou chave service role configurada (modo offline/read-only).',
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

  function pruneHistory() {
    const files = listHistoryFiles();
    if (files.length <= safeHistoryCap) return;
    for (const oldFile of files.slice(safeHistoryCap)) {
      try {
        fs.unlinkSync(path.join(historyDir, oldFile));
      } catch {
        // ignore prune errors
      }
    }
  }

  function listHistory(limit = safeHistoryCap) {
    const max = Math.max(1, Math.min(safeHistoryCap, Number(limit) || safeHistoryCap));
    const files = listHistoryFiles().slice(0, max);
    const items = [];
    for (const file of files) {
      try {
        const parsed = readJsonFileNoBom(path.join(historyDir, file));
        if (isPlainObject(parsed)) {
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
    pruneHistory();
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
    return readJsonFileNoBom(filePath);
  }

  function readLocalStatus() {
    const manifestInfo = readSanitizedLocalManifest(localManifestPath);
    const serverInfo = readSanitizedServerJson(serverRoot);
    return {
      ...manifestInfo,
      server: serverInfo || {
        found: false,
        name: null,
        port: null,
        modsCount: 0,
      },
    };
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

  function collectAllowedHosts({ remoteRuntime = null, localStatus = null } = {}) {
    const hosts = new Set();
    const addHost = (raw) => {
      const normalized = normalizeHostEntry(raw);
      if (normalized && !isForbiddenMetadataHost(normalized)) {
        hosts.add(normalized);
      }
    };

    if (Array.isArray(allowedHosts)) {
      for (const h of allowedHosts) addHost(h);
    }

    const envHosts = String(env.ACCIO_ARCANEMP_ALLOWED_HOSTS || '').trim();
    if (envHosts) {
      for (const h of envHosts.split(',')) addHost(h);
    }

    const cfg = resolveSupabaseConfig(env);
    if (cfg.url) addHost(cfg.url);

    if (env.ACCIO_MANIFEST_PUBLIC_URL) addHost(env.ACCIO_MANIFEST_PUBLIC_URL);
    if (remoteRuntime?.archiveUrl) addHost(remoteRuntime.archiveUrl);
    if (localStatus?.archiveUrl) addHost(localStatus.archiveUrl);

    return Array.from(hosts).sort();
  }

  function computeVersionMismatch(remoteRuntime, localStatus) {
    if (!remoteRuntime || !localStatus?.manifestFound) return false;
    const fields = ['arcanempVersion', 'frameworkVersion', 'archiveSha256'];
    return fields.some((field) => {
      const remoteVal = typeof remoteRuntime[field] === 'string' ? remoteRuntime[field].trim().toLowerCase() : '';
      const localVal = typeof localStatus[field] === 'string' ? localStatus[field].trim().toLowerCase() : '';
      return Boolean(remoteVal && localVal && remoteVal !== localVal);
    });
  }

  function syncLocalManifestRuntime(nextClientRuntime) {
    if (!localManifestPath || !fs.existsSync(localManifestPath)) {
      return false;
    }
    const localJson = readJsonFileNoBom(localManifestPath);
    if (!isPlainObject(localJson)) return false;
    const nextLocal = {
      ...localJson,
      clientRuntime: deepClone(nextClientRuntime),
    };
    atomicWriteJson(localManifestPath, nextLocal);
    return true;
  }

  async function getArcaneMpStatus({ historyLimit = safeHistoryCap } = {}) {
    const localStatus = readLocalStatus();
    const cfg = resolveSupabaseConfig(env);

    if (!cfg.isConfigured) {
      const fallbackRuntime = localStatus.manifestFound
        ? {
            arcanempVersion: localStatus.arcanempVersion || '',
            frameworkVersion: localStatus.frameworkVersion || '',
            archiveUrl: localStatus.archiveUrl || '',
            archiveSha256: localStatus.archiveSha256 || '',
            ...(localStatus.archiveSize !== null ? { archiveSize: localStatus.archiveSize } : {}),
            requiredFiles: localStatus.requiredFiles || [],
          }
        : null;

      return {
        settingsKey: LAUNCHER_SETTINGS_KEY,
        supabaseConfigured: false,
        readOnly: true,
        mode: 'offline_readonly',
        notice:
          'Supabase não configurado neste ambiente. Exibindo status local sanitizado em modo somente leitura.',
        clientRuntime: fallbackRuntime,
        updatedAt: null,
        preservedKeys: [],
        localStatus,
        versionMismatch: false,
        allowedHosts: collectAllowedHosts({ remoteRuntime: fallbackRuntime, localStatus }),
        history: listHistory(historyLimit),
      };
    }

    const row = await fetchCurrentManifestRow(cfg);
    const clientRuntime = isPlainObject(row.value.clientRuntime) ? deepClone(row.value.clientRuntime) : {};
    const preservedKeys = Object.keys(row.value).filter((k) => k !== 'clientRuntime');

    return {
      settingsKey: LAUNCHER_SETTINGS_KEY,
      supabaseConfigured: true,
      readOnly: false,
      mode: 'online',
      notice: null,
      clientRuntime,
      updatedAt: row.updated_at || null,
      preservedKeys,
      localStatus,
      versionMismatch: computeVersionMismatch(clientRuntime, localStatus),
      allowedHosts: collectAllowedHosts({ remoteRuntime: clientRuntime, localStatus }),
      history: listHistory(historyLimit),
    };
  }

  async function createUploadTarget({ fileName, contentType = 'application/zip', sizeBytes } = {}) {
    const safeName = sanitizeArchiveFileName(fileName);
    const numericSize = Number(sizeBytes);
    if (!Number.isFinite(numericSize) || numericSize <= 0 || numericSize > MAX_ARCANEMP_ARCHIVE_BYTES) {
      throw new EngineError(
        400,
        'INVALID_FILE_SIZE',
        `Tamanho do arquivo inválido. Máximo permitido: ${Math.round(MAX_ARCANEMP_ARCHIVE_BYTES / (1024 * 1024))} MB.`,
      );
    }

    const normalizedContentType =
      typeof contentType === 'string' && contentType.trim() && !CONTROL_CHAR_RE.test(contentType)
        ? contentType.trim().slice(0, 120)
        : 'application/zip';

    const cfg = resolveSupabaseConfig(env);
    if (!cfg.isConfigured) {
      return {
        mode: 'staging',
        bucket: null,
        objectPath: null,
        safeFileName: safeName,
        contentType: normalizedContentType,
        sizeBytes: Math.trunc(numericSize),
        signedUrl: null,
        publicUrl: null,
        suggestedVersion: inferSemverFromFileName(safeName),
        uploadEndpoint: '/api/arcanemp/upload-url',
        message: 'Supabase Storage não configurado. Envie o .zip binário para gravação em staging seguro.',
      };
    }

    const now = nowFn();
    const datePart = now.toISOString().slice(0, 10);
    const stamp = now.toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
    const nonce = crypto.randomBytes(3).toString('hex');
    const objectPath = `arcanemp/${datePart}/${stamp}-${nonce}-${safeName}`;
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
      throw new EngineError(502, 'STORAGE_SIGN_ERROR', 'Falha de rede ao gerar URL assinada no Supabase Storage.');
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
      mode: 'supabase_signed',
      bucket: LAUNCHER_BUCKET,
      objectPath,
      safeFileName: safeName,
      contentType: normalizedContentType,
      sizeBytes: Math.trunc(numericSize),
      signedUrl,
      publicUrl,
      suggestedVersion: inferSemverFromFileName(safeName),
    };
  }

  async function saveUploadedArchive(
    source,
    rawFileName,
    { maxBytes = MAX_ARCANEMP_ARCHIVE_BYTES } = {},
  ) {
    const safeName = sanitizeArchiveFileName(rawFileName);
    const limit = Math.max(4, Math.min(MAX_ARCANEMP_ARCHIVE_BYTES, Number(maxBytes) || MAX_ARCANEMP_ARCHIVE_BYTES));
    fs.mkdirSync(stagingDir, { recursive: true });

    const now = nowFn();
    const stamp = now.toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
    const nonce = crypto.randomBytes(3).toString('hex');
    const stagedFileName = `${stamp}-${nonce}-${safeName}`;
    const targetPath = path.resolve(stagingDir, stagedFileName);
    if (!targetPath.startsWith(`${stagingDir}${path.sep}`)) {
      throw new EngineError(400, 'INVALID_FILENAME', 'Destino de staging inválido.');
    }

    const hash = crypto.createHash('sha256');
    const headerChunks = [];
    let headerBytes = 0;
    let totalBytes = 0;

    if (Buffer.isBuffer(source)) {
      if (source.length < 4) {
        throw new EngineError(400, 'INVALID_ZIP_MAGIC', 'Arquivo muito pequeno: não é um arquivo .zip válido.');
      }
      if (source.length > limit) {
        throw new EngineError(413, 'ARCHIVE_TOO_LARGE', `Arquivo excede o limite de ${Math.round(limit / (1024 * 1024))} MB.`);
      }
      if (!source.subarray(0, 4).equals(ZIP_MAGIC)) {
        throw new EngineError(400, 'INVALID_ZIP_MAGIC', 'Assinatura inválida: o arquivo não começa com magic bytes PK\\x03\\x04.');
      }
      hash.update(source);
      totalBytes = source.length;
      const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, source);
      fs.renameSync(tmpPath, targetPath);
    } else if (source && typeof source.on === 'function') {
      const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
      const writeStream = fs.createWriteStream(tmpPath, { mode: 0o600 });
      try {
        await new Promise((resolve, reject) => {
          let settled = false;
          const fail = (err) => {
            if (settled) return;
            settled = true;
            try {
              writeStream.destroy();
            } catch {
              // ignore
            }
            reject(err);
          };

          source.on('data', (chunk) => {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buf.length;
            if (totalBytes > limit) {
              fail(
                new EngineError(
                  413,
                  'ARCHIVE_TOO_LARGE',
                  `Arquivo excede o limite de ${Math.round(limit / (1024 * 1024))} MB.`,
                ),
              );
              return;
            }
            if (headerBytes < 4) {
              const needed = 4 - headerBytes;
              headerChunks.push(buf.subarray(0, needed));
              headerBytes += Math.min(needed, buf.length);
              if (headerBytes === 4) {
                const sig = Buffer.concat(headerChunks);
                if (!sig.equals(ZIP_MAGIC)) {
                  fail(
                    new EngineError(
                      400,
                      'INVALID_ZIP_MAGIC',
                      'Assinatura inválida: o arquivo não começa com magic bytes PK\\x03\\x04.',
                    ),
                  );
                  return;
                }
              }
            }
            hash.update(buf);
            if (!writeStream.write(buf)) {
              source.pause?.();
              writeStream.once('drain', () => source.resume?.());
            }
          });

          source.on('error', () => fail(new EngineError(400, 'UPLOAD_READ_ERROR', 'Falha ao ler stream do upload.')));
          writeStream.on('error', () => fail(new EngineError(500, 'STAGING_WRITE_ERROR', 'Falha ao gravar arquivo em staging.')));
          source.on('end', () => {
            if (settled) return;
            if (headerBytes < 4) {
              fail(new EngineError(400, 'INVALID_ZIP_MAGIC', 'Arquivo muito pequeno: não é um arquivo .zip válido.'));
              return;
            }
            writeStream.end(() => {
              if (settled) return;
              settled = true;
              resolve();
            });
          });
        });
        fs.renameSync(tmpPath, targetPath);
      } catch (err) {
        if (fs.existsSync(tmpPath)) {
          try {
            fs.unlinkSync(tmpPath);
          } catch {
            // ignore
          }
        }
        throw err;
      }
    } else {
      throw new EngineError(400, 'INVALID_UPLOAD_SOURCE', 'Fonte de upload inválida.');
    }

    const archiveSha256 = hash.digest('hex');
    return {
      mode: 'staging',
      safeFileName: safeName,
      stagedFileName,
      stagingPath: path.join(ARCANEMP_STAGING_REL_DIR, stagedFileName).replace(/\\/g, '/'),
      sizeBytes: totalBytes,
      archiveSha256,
      contentType: 'application/zip',
      suggestedVersion: inferSemverFromFileName(safeName),
    };
  }

  async function assertHostAllowedForVerify(parsedUrl, allowedList) {
    const hostname = parsedUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (isForbiddenMetadataHost(hostname)) {
      throw new EngineError(403, 'SSRF_HOST_BLOCKED', `Host de metadados bloqueado por segurança: ${hostname}.`);
    }

    const allowSet = new Set(allowedList.map((h) => h.toLowerCase().replace(/^\[|\]$/g, '')));
    if (!allowSet.has(hostname)) {
      throw new EngineError(
        403,
        'SSRF_HOST_BLOCKED',
        `Host não permitido para verificação (${hostname}). Apenas hosts configurados no manifesto/ambiente são aceitos.`,
      );
    }

    // Se for hostname DNS (não IP literal), previne DNS rebinding para loopback/rede interna privada
    if (net.isIP(hostname) === 0 && typeof dnsLookupFn === 'function') {
      let resolved;
      try {
        resolved = await dnsLookupFn(hostname, { all: true });
      } catch {
        // se DNS falhar no ambiente de teste/mock com fetch interceptado, deixamos prosseguir somente se explicitamente permitido
        return;
      }
      if (Array.isArray(resolved) && resolved.some((entry) => entry?.address && isPrivateOrLoopbackIp(entry.address))) {
        throw new EngineError(
          403,
          'SSRF_PRIVATE_IP_BLOCKED',
          `Hostname "${hostname}" resolveu para IP interno/loopback não permitido.`,
        );
      }
    }
  }

  async function verifyArchiveUrl(rawUrl, expectedSha256 = '') {
    const initialUrl = validateArchiveUrl(rawUrl);
    let normalizedExpectedSha = null;
    if (expectedSha256 !== undefined && expectedSha256 !== null && String(expectedSha256).trim() !== '') {
      normalizedExpectedSha = validateSha256Hex(String(expectedSha256), 'expectedSha256');
    }

    const localStatus = readLocalStatus();
    let remoteRuntime = null;
    const cfg = resolveSupabaseConfig(env);
    if (cfg.isConfigured) {
      try {
        const row = await fetchCurrentManifestRow(cfg);
        remoteRuntime = isPlainObject(row.value.clientRuntime) ? row.value.clientRuntime : null;
      } catch {
        remoteRuntime = null;
      }
    }

    const allowedList = collectAllowedHosts({ remoteRuntime, localStatus });
    let currentUrl = new URL(initialUrl);

    for (let hop = 0; hop <= MAX_VERIFY_REDIRECTS; hop += 1) {
      await assertHostAllowedForVerify(currentUrl, allowedList);

      const probe = async (method, extraHeaders = {}) => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = setTimeout(() => {
          try {
            controller?.abort();
          } catch {
            // ignore
          }
        }, VERIFY_TIMEOUT_MS);
        if (typeof timer.unref === 'function') timer.unref();
        try {
          return await fetchFn(currentUrl.toString(), {
            method,
            redirect: 'manual',
            headers: {
              ...extraHeaders,
            },
            ...(controller ? { signal: controller.signal } : {}),
          });
        } catch (err) {
          throw new EngineError(
            502,
            'VERIFY_NETWORK_ERROR',
            `Falha de rede ao sondar URL do arquivo ArcaneMP (${err?.name === 'AbortError' ? 'timeout' : 'erro de conexão'}).`,
          );
        } finally {
          clearTimeout(timer);
        }
      };

      let res = await probe('HEAD');
      if (res.status === 405 || res.status === 501) {
        res = await probe('GET', { Range: 'bytes=0-3' });
        try {
          await res.body?.cancel?.();
        } catch {
          // ignore cancel errors
        }
      }

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers?.get?.('location');
        if (!location || hop >= MAX_VERIFY_REDIRECTS) {
          return {
            ok: false,
            status: res.status,
            contentLength: null,
            contentType: null,
            url: currentUrl.toString(),
            expectedSha256: normalizedExpectedSha,
            checkedAt: nowFn().toISOString(),
          };
        }
        const nextUrl = new URL(validateArchiveUrl(new URL(location, currentUrl).toString()));
        currentUrl = nextUrl;
        continue;
      }

      const rawLen = res.headers?.get?.('content-length');
      const rawRange = res.headers?.get?.('content-range');
      let contentLength = null;
      if (rawRange) {
        const rangeMatch = /\/(\d+)$/.exec(rawRange.trim());
        if (rangeMatch) contentLength = Number(rangeMatch[1]);
      }
      if (contentLength === null && rawLen !== null && rawLen !== undefined && rawLen !== '') {
        const parsedLen = Number(rawLen);
        if (Number.isFinite(parsedLen) && parsedLen >= 0) contentLength = parsedLen;
      }

      const contentType = res.headers?.get?.('content-type') || null;
      const ok = res.status === 200 || res.status === 206;

      return {
        ok,
        status: res.status,
        contentLength,
        contentType,
        url: currentUrl.toString(),
        expectedSha256: normalizedExpectedSha,
        checkedAt: nowFn().toISOString(),
      };
    }

    return {
      ok: false,
      status: 0,
      contentLength: null,
      contentType: null,
      url: currentUrl.toString(),
      expectedSha256: normalizedExpectedSha,
      checkedAt: nowFn().toISOString(),
    };
  }

  async function publishClientRuntime(
    patch,
    { expectedUpdatedAt = null, actor = null, reason = '', syncLocalManifest = false } = {},
  ) {
    const cfg = ensureConfigured();
    const currentRow = await fetchCurrentManifestRow(cfg);

    if (
      typeof expectedUpdatedAt === 'string' &&
      expectedUpdatedAt.trim() &&
      currentRow.updated_at !== expectedUpdatedAt.trim()
    ) {
      throw new EngineError(
        409,
        'MANIFEST_CONFLICT',
        'launcher_manifest foi alterado por outro administrador. Recarregue antes de publicar.',
      );
    }

    const currentValue = currentRow.value;
    const beforeClientRuntime = isPlainObject(currentValue.clientRuntime)
      ? deepClone(currentValue.clientRuntime)
      : {};
    const nextClientRuntime = validateClientRuntimeInput(patch, beforeClientRuntime);

    // Atualização estritamente restrita à chave `.clientRuntime`!
    const nextValue = {
      ...deepClone(currentValue),
      clientRuntime: nextClientRuntime,
    };
    const preservedKeys = Object.keys(nextValue).filter((k) => k !== 'clientRuntime');
    const now = nowFn();
    const nowIso = now.toISOString();

    await patchManifestRow(cfg, currentRow, nextValue, nowIso);

    let localSynced = false;
    if (syncLocalManifest) {
      localSynced = syncLocalManifestRuntime(nextClientRuntime);
    }

    const historyId = `arc_${now.getTime()}_${crypto.randomBytes(4).toString('hex')}`;
    const cleanReason = String(reason || '').trim().slice(0, 300);
    const historyEntry = writeHistoryEntry({
      id: historyId,
      timestamp: nowIso,
      resource: 'arcanemp',
      label: `ArcaneMP v${nextClientRuntime.arcanempVersion}`,
      action: 'publish',
      actor: toSafeActor(actor),
      reason: cleanReason,
      beforeClientRuntime,
      afterClientRuntime: nextClientRuntime,
      diff: {
        valueChanged: JSON.stringify(beforeClientRuntime) !== JSON.stringify(nextClientRuntime),
        from: beforeClientRuntime.arcanempVersion || '—',
        to: nextClientRuntime.arcanempVersion,
      },
    });

    return {
      clientRuntime: nextClientRuntime,
      updatedAt: nowIso,
      preservedKeys,
      localSynced,
      historyEntry,
      history: listHistory(safeHistoryCap),
    };
  }

  async function undoClientRuntime(
    historyId,
    { expectedUpdatedAt = null, actor = null, reason = '', syncLocalManifest = false } = {},
  ) {
    const cfg = ensureConfigured();
    const snapshot = readHistoryEntry(historyId);
    if (!isPlainObject(snapshot.beforeClientRuntime)) {
      throw new EngineError(400, 'HISTORY_NO_SNAPSHOT', 'Snapshot de rollback inválido.');
    }

    const currentRow = await fetchCurrentManifestRow(cfg);
    if (
      typeof expectedUpdatedAt === 'string' &&
      expectedUpdatedAt.trim() &&
      currentRow.updated_at !== expectedUpdatedAt.trim()
    ) {
      throw new EngineError(
        409,
        'MANIFEST_CONFLICT',
        'launcher_manifest foi alterado por outro administrador. Recarregue antes de desfazer.',
      );
    }

    const currentValue = currentRow.value;
    const beforeClientRuntime = isPlainObject(currentValue.clientRuntime)
      ? deepClone(currentValue.clientRuntime)
      : {};
    const restoredClientRuntime = deepClone(snapshot.beforeClientRuntime);

    // Preserva quaisquer alterações recentes em .launcher, resources, customPaks, curseforgeMods, etc.!
    const nextValue = {
      ...deepClone(currentValue),
      clientRuntime: restoredClientRuntime,
    };
    const preservedKeys = Object.keys(nextValue).filter((k) => k !== 'clientRuntime');
    const now = nowFn();
    const nowIso = now.toISOString();

    await patchManifestRow(cfg, currentRow, nextValue, nowIso);

    let localSynced = false;
    if (syncLocalManifest) {
      localSynced = syncLocalManifestRuntime(restoredClientRuntime);
    }

    const newHistoryId = `arc_${now.getTime()}_${crypto.randomBytes(4).toString('hex')}`;
    const cleanReason = String(reason || `Rollback para snapshot ${historyId}`).trim().slice(0, 300);
    const historyEntry = writeHistoryEntry({
      id: newHistoryId,
      timestamp: nowIso,
      resource: 'arcanemp',
      label: `Rollback v${restoredClientRuntime.arcanempVersion || 'ArcaneMP'}`,
      action: 'undo',
      actor: toSafeActor(actor),
      reason: cleanReason,
      beforeClientRuntime,
      afterClientRuntime: restoredClientRuntime,
      undoneHistoryId: historyId,
      diff: {
        valueChanged: JSON.stringify(beforeClientRuntime) !== JSON.stringify(restoredClientRuntime),
        from: beforeClientRuntime.arcanempVersion || '—',
        to: restoredClientRuntime.arcanempVersion || '—',
      },
    });

    return {
      clientRuntime: restoredClientRuntime,
      updatedAt: nowIso,
      preservedKeys,
      localSynced,
      historyEntry,
      history: listHistory(safeHistoryCap),
    };
  }

  return {
    getArcaneMpStatus,
    validateClientRuntimeInput,
    createUploadTarget,
    saveUploadedArchive,
    verifyArchiveUrl,
    publishClientRuntime,
    undoClientRuntime,
    listHistory,
    get isConfigured() {
      return resolveSupabaseConfig(env).isConfigured;
    },
  };
}
