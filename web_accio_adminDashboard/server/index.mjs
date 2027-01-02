#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AuthError, createAuthenticator, extractBearerToken } from './auth.mjs';
import { createItemsEngine } from './itemsEngine.mjs';
import { createStationsEngine } from './stationsEngine.mjs';
import { createHousingCoordsEngine } from './housingCoordsEngine.mjs';
import { createCalendarEngine } from './calendarEngine.mjs';
import { createLauncherEngine } from './launcherEngine.mjs';
import { MAX_ARCANEMP_BASE64_BYTES, createArcaneMpEngine } from './arcanempEngine.mjs';
import { MAX_BASE64_VIDEO_BYTES, createLoadingEngine } from './loadingEngine.mjs';
import { createQueueEngine } from './queueEngine.mjs';
import { EngineError, atomicWriteJson, createManifestEngine, isDeniedFile } from './manifestEngine.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DASHBOARD_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(DASHBOARD_ROOT, '..');

function loadLocalEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) continue;
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const MAX_BODY_BYTES = 256 * 1024;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_READ = 180;
const RATE_LIMIT_WRITE = 60;
const AUDIT_WEBHOOK_TIMEOUT_MS = 4000;
const RESTART_MIN_SECONDS = 15;
const RESTART_MAX_SECONDS = 600;
const DISCORD_WEBHOOK_PREFIXES = Object.freeze([
  'https://discord.com/api/webhooks/',
  'https://discordapp.com/api/webhooks/',
]);
const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function isValidDiscordWebhookUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const clean = rawUrl.trim();
  if (!clean) return false;
  return DISCORD_WEBHOOK_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

function sendAuditWebhook({ webhookUrl, fetchImpl, event, actor, details }) {
  if (!isValidDiscordWebhookUrl(webhookUrl) || typeof fetchImpl !== 'function') return;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => {
    try {
      controller?.abort();
    } catch {
      // ignore abort error
    }
  }, AUDIT_WEBHOOK_TIMEOUT_MS);
  if (typeof timer.unref === 'function') timer.unref();

  const actorLabel = actor
    ? `${actor.username || actor.discordId} (${actor.role || 'unknown'})`
    : 'Sistema';
  const payload = {
    username: 'ACCIO Admin Audit',
    embeds: [
      {
        title: `Auditoria: ${event}`,
        color: 0xD89B35,
        fields: [
          { name: 'Autor', value: actorLabel, inline: true },
          ...(details ? [{ name: 'Detalhes', value: String(details).slice(0, 900), inline: false }] : []),
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  };

  Promise.resolve()
    .then(() =>
      fetchImpl(webhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        ...(controller ? { signal: controller.signal } : {}),
      }),
    )
    .catch((err) => {
      console.warn(`[accio-admin-dashboard] Falha no webhook Discord (${event}): ${err?.message || err}`);
    })
    .finally(() => {
      clearTimeout(timer);
    });
}

function createRateLimiter({
  windowMs = RATE_WINDOW_MS,
  readLimit = RATE_LIMIT_READ,
  writeLimit = RATE_LIMIT_WRITE,
  nowFn = () => Date.now(),
} = {}) {
  const buckets = new Map();

  function check(key, isWrite) {
    const now = nowFn();
    const limit = isWrite ? writeLimit : readLimit;
    const bucketKey = `${isWrite ? 'w' : 'r'}:${key}`;
    let entry = buckets.get(bucketKey);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(bucketKey, entry);
    }
    if (entry.count >= limit) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      return { allowed: false, retryAfterSec, remaining: 0, limit };
    }
    entry.count += 1;
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - entry.count), limit };
  }

  return { check };
}

function getClientIp(req, trustProxy) {
  if (trustProxy) {
    const xff = req.headers?.['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      return xff.split(',')[0].trim();
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

function setSecurityHeaders(res, { isHttps = false } = {}) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', CSP_HEADER);
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

function setCommonHeaders(res, corsOrigin, { isHttps = false } = {}) {
  setSecurityHeaders(res, { isHttps });
  res.setHeader('Cache-Control', 'no-store');
  if (corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', corsOrigin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Video-Filename, X-Asset-Filename, X-Archive-Filename, X-Target-Field');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Vary', 'Origin');
  }
}

function sendJson(res, status, payload, corsOrigin, opts = {}) {
  setCommonHeaders(res, corsOrigin, opts);
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new EngineError(413, 'PAYLOAD_TOO_LARGE', 'Corpo da requisição excede o limite permitido.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new EngineError(400, 'INVALID_JSON', 'JSON inválido no corpo da requisição.'));
      }
    });
    req.on('error', () => reject(new EngineError(400, 'READ_ERROR', 'Falha ao ler corpo da requisição.')));
  });
}

function serveStaticFile(req, res, distDir, pathname, { isHttps = false } = {}) {
  setSecurityHeaders(res, { isHttps });
  if (!fs.existsSync(distDir)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build não encontrado. Execute "npm run build" em web_accio_adminDashboard.');
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  const normalizedRel = path.posix.normalize(decodedPath).replace(/^\/+/, '');
  const resolvedDist = path.resolve(distDir);
  let targetPath = path.resolve(resolvedDist, normalizedRel || 'index.html');

  if (!targetPath.startsWith(`${resolvedDist}${path.sep}`) && targetPath !== resolvedDist) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
    // SPA fallback only for extensionless routes
    if (path.extname(targetPath)) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    targetPath = path.join(resolvedDist, 'index.html');
  }

  const ext = path.extname(targetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isAsset = pathname.startsWith('/assets/') || pathname.startsWith('/fonts/');
  const data = fs.readFileSync(targetPath);

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': data.length,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(data);
}

function readJsonFileOptional(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readServerControlStatus(overridesDir) {
  const controlDir = path.join(path.resolve(overridesDir), '.control');
  const statusFile = path.join(controlDir, 'server-status.json');
  const requestFile = path.join(controlDir, 'restart-request.json');
  const rawStatus = readJsonFileOptional(statusFile);
  const pendingRequest = readJsonFileOptional(requestFile);

  if (!rawStatus) {
    return {
      online: false,
      stale: true,
      state: 'offline',
      heartbeatAgeMs: null,
      bootedAt: null,
      lastHeartbeatAt: null,
      onlinePlayers: 0,
      autoRestart: false,
      serverShutdownSupported: false,
      activeRestart: null,
      stopReadyAt: null,
      pendingRequest,
    };
  }

  const hbMs = typeof rawStatus.lastHeartbeatAt === 'string' ? Date.parse(rawStatus.lastHeartbeatAt) : NaN;
  const heartbeatAgeMs = Number.isFinite(hbMs) ? Math.max(0, Date.now() - hbMs) : null;
  const stale = heartbeatAgeMs === null || heartbeatAgeMs > 20_000;
  const state = stale ? 'offline' : String(rawStatus.state || 'online');
  const online = !stale && state !== 'stopping';

  return {
    online,
    stale,
    state,
    heartbeatAgeMs,
    bootedAt: rawStatus.bootedAt || null,
    lastHeartbeatAt: rawStatus.lastHeartbeatAt || null,
    onlinePlayers: Number(rawStatus.onlinePlayers) || 0,
    autoRestart: Boolean(rawStatus.autoRestart),
    serverShutdownSupported: Boolean(rawStatus.serverShutdownSupported),
    activeRestart: rawStatus.activeRestart || null,
    stopReadyAt: rawStatus.stopReadyAt || null,
    pendingRequest,
  };
}

export function createDashboardServer({
  engine,
  itemsEngine = null,
  stationsEngine = null,
  housingCoordsEngine = null,
  calendarEngine = null,
  launcherEngine = null,
  arcanempEngine = null,
  loadingEngine = null,
  queueEngine = null,
  authenticator,
  distDir = path.join(DASHBOARD_ROOT, 'dist'),
  corsOrigin = process.env.ACCIO_ADMIN_CORS_ORIGIN || '',
  trustProxy = process.env.ACCIO_TRUST_PROXY === 'true',
  auditWebhookUrl = process.env.ACCIO_AUDIT_WEBHOOK_URL || '',
  webhookFetchImpl = globalThis.fetch,
  rateLimitRead = RATE_LIMIT_READ,
  rateLimitWrite = RATE_LIMIT_WRITE,
  rateLimitWindowMs = RATE_WINDOW_MS,
  tlsOptions = null,
} = {}) {
  const resolvedItemsEngine =
    itemsEngine ||
    createItemsEngine({
      serverRoot: engine.serverRoot,
      overridesDir: engine.overridesDir,
    });
  const resolvedStationsEngine =
    stationsEngine ||
    createStationsEngine({
      serverRoot: engine.serverRoot,
      overridesDir: engine.overridesDir,
    });
  const resolvedHousingCoordsEngine =
    housingCoordsEngine ||
    createHousingCoordsEngine({
      serverRoot: engine.serverRoot,
      overridesDir: engine.overridesDir,
    });
  const resolvedCalendarEngine =
    calendarEngine ||
    createCalendarEngine({
      serverRoot: engine.serverRoot,
      overridesDir: engine.overridesDir,
    });
  const resolvedLauncherEngine =
    launcherEngine ||
    createLauncherEngine({
      overridesDir: engine.overridesDir,
    });
  const resolvedArcaneMpEngine =
    arcanempEngine ||
    createArcaneMpEngine({
      serverRoot: engine.serverRoot,
      overridesDir: engine.overridesDir,
      repoRoot: REPO_ROOT,
    });
  const resolvedLoadingEngine =
    loadingEngine ||
    createLoadingEngine({
      serverRoot: engine.serverRoot,
      overridesDir: engine.overridesDir,
    });
  const resolvedQueueEngine =
    queueEngine ||
    createQueueEngine({
      overridesDir: engine.overridesDir,
    });
  const rateLimiter = createRateLimiter({
    windowMs: rateLimitWindowMs,
    readLimit: rateLimitRead,
    writeLimit: rateLimitWrite,
  });
  const isHttpsServer = Boolean(tlsOptions && tlsOptions.cert && tlsOptions.key);

  const handler = async (req, res) => {
    const isHttps = isHttpsServer || Boolean(req.socket?.encrypted);
    const hdrOpts = { isHttps };
    const url = new URL(req.url || '/', `${isHttps ? 'https' : 'http'}://${req.headers.host || '127.0.0.1'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    const reqOrigin = req.headers.origin;
    const allowOrigin =
      corsOrigin && reqOrigin && reqOrigin === corsOrigin ? corsOrigin : '';

    if (method === 'OPTIONS' && pathname.startsWith('/api/')) {
      setCommonHeaders(res, allowOrigin, hdrOpts);
      res.writeHead(204);
      res.end();
      return;
    }

    // Public liveness check (root /health, matching manifest-server pattern)
    if (pathname === '/health' && (method === 'GET' || method === 'HEAD')) {
      return sendJson(
        res,
        200,
        {
          ok: true,
          service: 'accio-admin-dashboard',
          authConfigured: authenticator.isConfigured,
          tls: isHttpsServer,
          timestamp: new Date().toISOString(),
        },
        allowOrigin,
        hdrOpts,
      );
    }

    // Public read-only item icon/image proxy for browser previews of fw://resources/...
    // Strictly allowlisted to viccs-*/ui/assets/* and hmp-*/dist/icons/* (image extensions only).
    if (pathname.startsWith('/api/item-assets/') && method === 'GET') {
      const relRaw = pathname.slice('/api/item-assets/'.length);
      let decodedRel = '';
      try {
        decodedRel = decodeURIComponent(relRaw);
      } catch {
        return sendJson(res, 400, { error: 'Caminho inválido.' }, allowOrigin, hdrOpts);
      }
      if (!decodedRel || decodedRel.includes('\0') || decodedRel.includes('\\') || decodedRel.includes('..')) {
        return sendJson(res, 400, { error: 'Caminho inválido.' }, allowOrigin, hdrOpts);
      }
      const m = decodedRel.match(/^((?:viccs|hmp)-[a-z0-9-]+)\/((?:ui\/assets|dist\/icons)\/.+)$/i);
      if (!m) {
        return sendJson(res, 403, { error: 'Diretório de asset não permitido.' }, allowOrigin, hdrOpts);
      }
      const ext = path.extname(decodedRel).toLowerCase();
      const allowedImageExts = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
      const contentType = allowedImageExts[ext];
      if (!contentType) {
        return sendJson(res, 403, { error: 'Extensão de asset não permitida.' }, allowOrigin, hdrOpts);
      }
      const resourcesRoot = path.resolve(engine.serverRoot, 'resources');
      const candidate = path.resolve(resourcesRoot, decodedRel);
      if (!candidate.startsWith(resourcesRoot + path.sep) || !fs.existsSync(candidate)) {
        res.writeHead(404);
        res.end();
        return;
      }
      try {
        const realRoot = fs.realpathSync(resourcesRoot);
        const realFile = fs.realpathSync(candidate);
        if (!realFile.startsWith(realRoot + path.sep) || !fs.statSync(realFile).isFile()) {
          res.writeHead(403);
          res.end();
          return;
        }
        const data = fs.readFileSync(realFile);
        setSecurityHeaders(res, hdrOpts);
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': String(data.length),
          'Cache-Control': 'public, max-age=86400',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(data);
        return;
      } catch {
        res.writeHead(404);
        res.end();
        return;
      }
    }

    // ALL /api/* routes require rate limit + server-side JWT + public.user_roles check
    if (pathname.startsWith('/api/')) {
      const isWrite = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
      const clientIp = getClientIp(req, trustProxy);
      const bearer = extractBearerToken(req);
      const tokenTag = bearer
        ? crypto.createHash('sha256').update(bearer).digest('hex').slice(0, 16)
        : 'anon';
      const rl = rateLimiter.check(`${clientIp}:${tokenTag}`, isWrite);
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        return sendJson(
          res,
          429,
          {
            error: 'Muitas requisições. Aguarde antes de tentar novamente.',
            code: 'RATE_LIMITED',
            retryAfterSeconds: rl.retryAfterSec,
          },
          allowOrigin,
          hdrOpts,
        );
      }

      try {
        const actor = await authenticator.authenticate(req);

        // GET /api/me
        if (pathname === '/api/me' && method === 'GET') {
          return sendJson(res, 200, { user: actor }, allowOrigin, hdrOpts);
        }

        // GET /api/server/status
        if (pathname === '/api/server/status' && method === 'GET') {
          const status = readServerControlStatus(engine.overridesDir);
          return sendJson(res, 200, { status }, allowOrigin, hdrOpts);
        }

        // POST /api/server/restart
        if (pathname === '/api/server/restart' && method === 'POST') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const rawSeconds = body.countdownSeconds === undefined ? 60 : Number(body.countdownSeconds);
          if (!Number.isInteger(rawSeconds) || rawSeconds < RESTART_MIN_SECONDS || rawSeconds > RESTART_MAX_SECONDS) {
            throw new EngineError(
              400,
              'INVALID_COUNTDOWN',
              `countdownSeconds deve ser um inteiro entre ${RESTART_MIN_SECONDS} e ${RESTART_MAX_SECONDS}.`,
              { min: RESTART_MIN_SECONDS, max: RESTART_MAX_SECONDS },
            );
          }
          const reason = String(body.reason || 'Manutenção programada').trim().slice(0, 200);
          const requestPayload = {
            id: `rst_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
            action: 'start',
            countdownSeconds: rawSeconds,
            reason,
            requestedAt: new Date().toISOString(),
            requestedBy: {
              discordId: actor.discordId,
              username: actor.username,
              role: actor.role,
            },
          };
          const controlRequestPath = path.join(engine.overridesDir, '.control', 'restart-request.json');
          atomicWriteJson(controlRequestPath, requestPayload);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'server.restart.start',
            actor,
            details: `Countdown: ${rawSeconds}s | Motivo: ${reason}`,
          });
          return sendJson(
            res,
            200,
            {
              ok: true,
              request: requestPayload,
              status: readServerControlStatus(engine.overridesDir),
            },
            allowOrigin,
            hdrOpts,
          );
        }

        // POST /api/server/restart/cancel
        if (pathname === '/api/server/restart/cancel' && method === 'POST') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const reason = String(body.reason || 'Cancelado pela administração').trim().slice(0, 200);
          const requestPayload = {
            id: `rst_cancel_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
            action: 'cancel',
            reason,
            requestedAt: new Date().toISOString(),
            requestedBy: {
              discordId: actor.discordId,
              username: actor.username,
              role: actor.role,
            },
          };
          const controlRequestPath = path.join(engine.overridesDir, '.control', 'restart-request.json');
          atomicWriteJson(controlRequestPath, requestPayload);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'server.restart.cancel',
            actor,
            details: `Motivo: ${reason}`,
          });
          return sendJson(
            res,
            200,
            {
              ok: true,
              request: requestPayload,
              status: readServerControlStatus(engine.overridesDir),
            },
            allowOrigin,
            hdrOpts,
          );
        }

        // Block any attempt to access sensitive files
        if (pathname === '/api/files' || isDeniedFile(url.searchParams.get('path') || 'ok.json')) {
          return sendJson(
            res,
            403,
            { error: 'Acesso negado pela denylist de segurança.', code: 'DENYLISTED_FILE' },
            allowOrigin,
            hdrOpts,
          );
        }

        // GET /api/items (lista catálogo unificado com filtros)
        if (pathname === '/api/items' && method === 'GET') {
          const result = resolvedItemsEngine.listItems({
            q: url.searchParams.get('q') || '',
            category: url.searchParams.get('category') || '',
            stage: url.searchParams.get('stage') || '',
            tier: url.searchParams.get('tier') || '',
            rarity: url.searchParams.get('rarity') || '',
            owner: url.searchParams.get('owner') || '',
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // POST /api/items (criar item custom)
        if (pathname === '/api/items' && method === 'POST') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const payload = body.item && typeof body.item === 'object' ? body.item : body;
          const result = resolvedItemsEngine.createItem({ payload, reason, actor });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'items.create',
            actor,
            details: `${result.item.id} (${result.item.label}) | categoria: ${result.item.category}${reason ? ` | Motivo: ${reason}` : ''}`,
          });
          return sendJson(res, 201, result, allowOrigin, hdrOpts);
        }

        // GET /api/items/history (DEVE vir antes de /api/items/:id)
        if (pathname === '/api/items/history' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 100);
          const history = resolvedItemsEngine.listHistory(Number.isFinite(limit) ? limit : 100);
          return sendJson(res, 200, { history }, allowOrigin, hdrOpts);
        }

        // POST /api/items/history/:historyId/undo (DEVE vir antes de /api/items/:id)
        const itemUndoMatch = /^\/api\/items\/history\/([^/]+)\/undo$/.exec(pathname);
        if (itemUndoMatch && method === 'POST') {
          authenticator.requireWrite(actor);
          const historyId = decodeURIComponent(itemUndoMatch[1]);
          const body = await readJsonBody(req);
          const result = resolvedItemsEngine.undoHistory({
            historyId,
            reason: body.reason || '',
            actor,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'items.undo',
            actor,
            details: `${result.historyEntry?.path || historyId} (undo de ${historyId})`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // /api/items/:id
        const itemMatch = /^\/api\/items\/([^/]+)$/.exec(pathname);
        if (itemMatch) {
          const itemId = decodeURIComponent(itemMatch[1]);

          if (method === 'GET') {
            const item = resolvedItemsEngine.getItem(itemId);
            return sendJson(res, 200, { item }, allowOrigin, hdrOpts);
          }

          if (method === 'PUT') {
            authenticator.requireWrite(actor);
            const body = await readJsonBody(req);
            const reason = typeof body.reason === 'string' ? body.reason : '';
            const payload = body.item && typeof body.item === 'object' ? body.item : body;
            const result = resolvedItemsEngine.updateItem({
              id: itemId,
              payload,
              reason,
              actor,
            });
            if (!result.unchanged && result.historyEntry) {
              sendAuditWebhook({
                webhookUrl: auditWebhookUrl,
                fetchImpl: webhookFetchImpl,
                event: 'items.update',
                actor,
                details: `${itemId} (${result.item.label})${reason ? ` | Motivo: ${reason}` : ''}`,
              });
            }
            return sendJson(res, 200, result, allowOrigin, hdrOpts);
          }

          if (method === 'DELETE') {
            if (actor.role !== 'super_admin') {
              throw new AuthError(403, 'DELETE_REQUIRES_SUPER_ADMIN', 'Apenas super_admin pode remover itens do catálogo.');
            }
            const body = await readJsonBody(req);
            const result = resolvedItemsEngine.deleteItem({
              id: itemId,
              reason: body.reason || '',
              actor,
            });
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: result.mode === 'override_reverted' ? 'items.revert_override' : 'items.delete',
              actor,
              details: `${itemId} (${result.mode})${body.reason ? ` | Motivo: ${body.reason}` : ''}`,
            });
            return sendJson(res, 200, result, allowOrigin, hdrOpts);
          }
        }

        // GET /api/stations (lista estações agrupadas por localidade)
        if (pathname === '/api/stations' && method === 'GET') {
          const result = resolvedStationsEngine.listStations({
            q: url.searchParams.get('q') || '',
            area: url.searchParams.get('area') || '',
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/stations/history (DEVE vir antes de /api/stations/:id)
        if (pathname === '/api/stations/history' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 100);
          const history = resolvedStationsEngine.listHistory(Number.isFinite(limit) ? limit : 100);
          return sendJson(res, 200, { history }, allowOrigin, hdrOpts);
        }

        // POST /api/stations/history/:historyId/undo (DEVE vir antes de /api/stations/:id)
        const stationUndoMatch = /^\/api\/stations\/history\/([^/]+)\/undo$/.exec(pathname);
        if (stationUndoMatch && method === 'POST') {
          authenticator.requireWrite(actor);
          const historyId = decodeURIComponent(stationUndoMatch[1]);
          const body = await readJsonBody(req);
          const result = resolvedStationsEngine.undoHistory({
            historyId,
            reason: typeof body.reason === 'string' ? body.reason : '',
            actor,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'stations.undo',
            actor,
            details: `${result.historyEntry?.path || historyId} (undo de ${historyId})`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // POST /api/stations/:id/reset
        const stationResetMatch = /^\/api\/stations\/([^/]+)\/reset$/.exec(pathname);
        if (stationResetMatch && method === 'POST') {
          authenticator.requireWrite(actor);
          const stationId = decodeURIComponent(stationResetMatch[1]);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const result = resolvedStationsEngine.resetStation({
            id: stationId,
            reason,
            actor,
          });
          if (!result.unchanged && result.historyEntry) {
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'stations.reset',
              actor,
              details: `${stationId} (${result.station.label})${reason ? ` | Motivo: ${reason}` : ''}`,
            });
          }
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // PUT /api/stations/:id
        const stationMatch = /^\/api\/stations\/([^/]+)$/.exec(pathname);
        if (stationMatch && method === 'PUT') {
          authenticator.requireWrite(actor);
          const stationId = decodeURIComponent(stationMatch[1]);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const result = resolvedStationsEngine.updateStation({
            id: stationId,
            payload: body,
            reason,
            actor,
          });
          if (!result.unchanged && result.historyEntry) {
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'stations.update',
              actor,
              details: `${stationId}: ${result.historyEntry.diff?.from} → ${result.historyEntry.diff?.to}${reason ? ` | Motivo: ${reason}` : ''}`,
            });
          }
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/housing/coords
        if (pathname === '/api/housing/coords' && method === 'GET') {
          return sendJson(res, 200, resolvedHousingCoordsEngine.getCoords(), allowOrigin, hdrOpts);
        }

        // GET /api/housing/coords/history (DEVE vir antes de :key)
        if (pathname === '/api/housing/coords/history' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 100);
          const history = resolvedHousingCoordsEngine.listHistory(Number.isFinite(limit) ? limit : 100);
          return sendJson(res, 200, { history }, allowOrigin, hdrOpts);
        }

        // POST /api/housing/coords/history/:historyId/undo
        const housingUndoMatch = /^\/api\/housing\/coords\/history\/([^/]+)\/undo$/.exec(pathname);
        if (housingUndoMatch && method === 'POST') {
          authenticator.requireWrite(actor);
          const historyId = decodeURIComponent(housingUndoMatch[1]);
          const body = await readJsonBody(req);
          const result = resolvedHousingCoordsEngine.undoHistory({
            historyId,
            reason: typeof body.reason === 'string' ? body.reason : '',
            actor,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'housing.coords.undo',
            actor,
            details: `${result.historyEntry?.path || historyId} (undo de ${historyId})`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // PUT /api/housing/coords/anchor/:key
        const housingAnchorMatch = /^\/api\/housing\/coords\/anchor\/([^/]+)$/.exec(pathname);
        if (housingAnchorMatch && method === 'PUT') {
          authenticator.requireWrite(actor);
          const anchorKey = decodeURIComponent(housingAnchorMatch[1]);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const result = resolvedHousingCoordsEngine.updateAnchor({
            key: anchorKey,
            payload: body,
            reason,
            actor,
          });
          if (!result.unchanged && result.historyEntry) {
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'housing.coords.update',
              actor,
              details: `anchor:${anchorKey}: ${result.historyEntry.diff?.from} → ${result.historyEntry.diff?.to}${reason ? ` | Motivo: ${reason}` : ''}`,
            });
          }
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // PUT/DELETE /api/housing/coords/village/:villageId/lot/:lotId
        const housingLotMatch = /^\/api\/housing\/coords\/village\/([^/]+)\/lot\/([^/]+)$/.exec(pathname);
        if (housingLotMatch && (method === 'PUT' || method === 'DELETE')) {
          authenticator.requireWrite(actor);
          const villageId = decodeURIComponent(housingLotMatch[1]);
          const lotId = decodeURIComponent(housingLotMatch[2]);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const shouldClear = method === 'DELETE' || body.clear === true;
          const result = shouldClear
            ? resolvedHousingCoordsEngine.clearLotDoor({
                villageId,
                lotId,
                reason,
                actor,
              })
            : resolvedHousingCoordsEngine.updateLotDoor({
                villageId,
                lotId,
                payload: body,
                reason,
                actor,
              });
          if (!result.unchanged && result.historyEntry) {
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: shouldClear ? 'housing.coords.clear' : 'housing.coords.update',
              actor,
              details: `lot:${villageId}/${lotId}: ${result.historyEntry.diff?.from} → ${result.historyEntry.diff?.to}${reason ? ` | Motivo: ${reason}` : ''}`,
            });
          }
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // PUT /api/housing/coords/village/:villageId
        const housingVillageMatch = /^\/api\/housing\/coords\/village\/([^/]+)$/.exec(pathname);
        if (housingVillageMatch && method === 'PUT') {
          authenticator.requireWrite(actor);
          const villageId = decodeURIComponent(housingVillageMatch[1]);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const result = resolvedHousingCoordsEngine.updateVillage({
            villageId,
            payload: body,
            reason,
            actor,
          });
          if (!result.unchanged && result.historyEntry) {
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'housing.coords.update',
              actor,
              details: `village:${villageId}: ${result.historyEntry.diff?.from} → ${result.historyEntry.diff?.to}${reason ? ` | Motivo: ${reason}` : ''}`,
            });
          }
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/calendar
        if (pathname === '/api/calendar' && method === 'GET') {
          return sendJson(res, 200, resolvedCalendarEngine.getCalendar(), allowOrigin, hdrOpts);
        }

        // GET /api/calendar/history
        if (pathname === '/api/calendar/history' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 100);
          const history = resolvedCalendarEngine.listHistory(Number.isFinite(limit) ? limit : 100);
          return sendJson(res, 200, { history }, allowOrigin, hdrOpts);
        }

        // POST /api/calendar/history/:historyId/undo
        const calUndoMatch = /^\/api\/calendar\/history\/([^/]+)\/undo$/.exec(pathname);
        if (calUndoMatch && method === 'POST') {
          authenticator.requireWrite(actor);
          const historyId = decodeURIComponent(calUndoMatch[1]);
          const body = await readJsonBody(req);
          const result = resolvedCalendarEngine.undoHistory({
            historyId,
            reason: typeof body.reason === 'string' ? body.reason : '',
            actor,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'calendar.undo',
            actor,
            details: `undo de ${historyId}`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // POST /api/calendar/reset
        if (pathname === '/api/calendar/reset' && method === 'POST') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const result = resolvedCalendarEngine.resetCalendar({ actor, reason });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'calendar.reset',
            actor,
            details: reason ? `Reset calendário | Motivo: ${reason}` : 'Reset calendário',
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // PUT /api/calendar
        if (pathname === '/api/calendar' && method === 'PUT') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const result = resolvedCalendarEngine.updateCalendar({
            patch: body.patch && typeof body.patch === 'object' ? body.patch : body,
            actor,
            reason,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'calendar.update',
            actor,
            details: reason ? `Atualização calendário | Motivo: ${reason}` : 'Atualização calendário',
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/loading/config (mod+)
        if (pathname === '/api/loading/config' && method === 'GET') {
          return sendJson(res, 200, resolvedLoadingEngine.getConfig(), allowOrigin, hdrOpts);
        }

        // PUT /api/loading/config (requireWrite)
        if (pathname === '/api/loading/config' && method === 'PUT') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const payload = body.config && typeof body.config === 'object' && !Array.isArray(body.config)
            ? body.config
            : body;
          const result = resolvedLoadingEngine.updateConfig(payload);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'loading.config.update',
            actor,
            details: `enabled=${result.config.enabled} | video=${result.config.videoUrl || '(nenhum)'} | audio=${result.youtubeVideoId ? `yt:${result.youtubeVideoId}` : (result.config.audioUrl || '(nenhum)')}`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/loading/videos (mod+)
        if (pathname === '/api/loading/videos' && method === 'GET') {
          const videos = resolvedLoadingEngine.listVideos();
          return sendJson(res, 200, { videos }, allowOrigin, hdrOpts);
        }

        // POST /api/loading/assets (requireWrite — upload universal: vídeo, áudio ou imagem + auto-apply opcional)
        if (pathname === '/api/loading/assets' && method === 'POST') {
          authenticator.requireWrite(actor);
          const contentType = String(req.headers['content-type'] || '').toLowerCase();
          const targetFieldHeader = String(req.headers['x-target-field'] || '').trim();
          let uploaded;

          if (contentType.includes('application/json')) {
            const body = await readJsonBody(req, Math.ceil(MAX_BASE64_VIDEO_BYTES * 1.4) + 8192);
            const rawName = String(body.filename || body.fileName || req.headers['x-asset-filename'] || req.headers['x-video-filename'] || '').trim();
            const rawB64 = String(body.base64 || body.dataBase64 || body.contentBase64 || '').trim();
            const targetField = String(body.targetField || targetFieldHeader || '').trim();
            if (!rawName || !rawB64) {
              throw new EngineError(400, 'INVALID_UPLOAD_PAYLOAD', 'Informe "filename" e "base64" no upload JSON.');
            }
            const cleanB64 = rawB64.replace(/^data:[^;]+;base64,/i, '');
            const buffer = Buffer.from(cleanB64, 'base64');
            if (buffer.length > MAX_BASE64_VIDEO_BYTES) {
              throw new EngineError(
                413,
                'ASSET_TOO_LARGE',
                `Upload JSON base64 limitado a ${Math.round(MAX_BASE64_VIDEO_BYTES / (1024 * 1024))} MB. Use envio binário raw.`,
              );
            }
            uploaded = await resolvedLoadingEngine.saveUploadedAsset(buffer, rawName, { actor, targetField });
          } else {
            const rawHeaderName = String(req.headers['x-asset-filename'] || req.headers['x-video-filename'] || '').trim();
            let decodedName = rawHeaderName;
            try {
              decodedName = decodeURIComponent(rawHeaderName);
            } catch {
              decodedName = rawHeaderName;
            }
            if (!decodedName) {
              throw new EngineError(400, 'MISSING_ASSET_FILENAME', 'Informe o nome do arquivo no header X-Asset-Filename.');
            }
            uploaded = await resolvedLoadingEngine.saveUploadedAsset(req, decodedName, { actor, targetField: targetFieldHeader });
          }

          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'loading.asset.upload',
            actor,
            details: `${uploaded.kind}: ${uploaded.filename} (${uploaded.sizeBytes} B) autoApplied=${uploaded.autoApplied}`,
          });
          return sendJson(res, 201, {
            asset: {
              filename: uploaded.filename,
              sizeBytes: uploaded.sizeBytes,
              url: uploaded.url,
              kind: uploaded.kind,
              autoApplied: uploaded.autoApplied,
            },
            videos: resolvedLoadingEngine.listVideos(),
            ...(uploaded.configState ? { configState: uploaded.configState } : {}),
          }, allowOrigin, hdrOpts);
        }

        // POST /api/loading/videos (requireWrite — raw binary streaming ou JSON base64 pequeno)
        if (pathname === '/api/loading/videos' && method === 'POST') {
          authenticator.requireWrite(actor);
          const contentType = String(req.headers['content-type'] || '').toLowerCase();
          let uploaded;

          if (contentType.includes('application/json')) {
            // Limite de ~20 MB de JSON para comportar até 15 MB em base64
            const body = await readJsonBody(req, Math.ceil(MAX_BASE64_VIDEO_BYTES * 1.4) + 8192);
            const rawName = String(body.filename || body.fileName || req.headers['x-video-filename'] || '').trim();
            const rawB64 = String(body.base64 || body.dataBase64 || body.contentBase64 || '').trim();
            if (!rawName || !rawB64) {
              throw new EngineError(400, 'INVALID_UPLOAD_PAYLOAD', 'Informe "filename" e "base64" no upload JSON.');
            }
            const cleanB64 = rawB64.replace(/^data:[^;]+;base64,/i, '');
            const buffer = Buffer.from(cleanB64, 'base64');
            if (buffer.length > MAX_BASE64_VIDEO_BYTES) {
              throw new EngineError(
                413,
                'VIDEO_TOO_LARGE',
                `Upload JSON base64 limitado a ${Math.round(MAX_BASE64_VIDEO_BYTES / (1024 * 1024))} MB. Use envio binário raw com header X-Video-Filename.`,
              );
            }
            uploaded = await resolvedLoadingEngine.saveUploadedVideo(buffer, rawName, actor);
          } else {
            const rawHeaderName = String(req.headers['x-video-filename'] || '').trim();
            let decodedName = rawHeaderName;
            try {
              decodedName = decodeURIComponent(rawHeaderName);
            } catch {
              // mantém valor bruto para que sanitizeVideoFilename reporte erro claro
            }
            if (!decodedName) {
              throw new EngineError(400, 'MISSING_VIDEO_FILENAME', 'Informe o nome do arquivo no header X-Video-Filename.');
            }
            uploaded = await resolvedLoadingEngine.saveUploadedVideo(req, decodedName, actor);
          }

          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'loading.video.upload',
            actor,
            details: `Arquivo: ${uploaded.filename} | Tamanho: ${uploaded.sizeBytes} bytes`,
          });
          return sendJson(res, 201, { video: uploaded, videos: resolvedLoadingEngine.listVideos() }, allowOrigin, hdrOpts);
        }

        // DELETE /api/loading/videos/:filename (requireWrite)
        const loadingVideoDeleteMatch = /^\/api\/loading\/videos\/([^/]+)$/.exec(pathname);
        if (loadingVideoDeleteMatch && method === 'DELETE') {
          authenticator.requireWrite(actor);
          let filename = loadingVideoDeleteMatch[1];
          try {
            filename = decodeURIComponent(filename);
          } catch {
            throw new EngineError(400, 'INVALID_FILENAME', 'Nome de arquivo inválido na URL.');
          }
          const deleted = resolvedLoadingEngine.deleteVideo(filename);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'loading.video.delete',
            actor,
            details: `Removido: ${deleted.filename}`,
          });
          return sendJson(res, 200, { ...deleted, videos: resolvedLoadingEngine.listVideos() }, allowOrigin, hdrOpts);
        }

        // GET /api/queue/config (mod+)
        if (pathname === '/api/queue/config' && method === 'GET') {
          return sendJson(res, 200, resolvedQueueEngine.getConfig(), allowOrigin, hdrOpts);
        }

        // PUT /api/queue/config (requireWrite)
        if (pathname === '/api/queue/config' && method === 'PUT') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const payload = body.config && typeof body.config === 'object' && !Array.isArray(body.config)
            ? body.config
            : body;
          const result = resolvedQueueEngine.updateConfig(payload, actor);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'queue.config.update',
            actor,
            details: `enabled=${result.config.enabled} | min=${result.config.minLoadScreenMs}ms | interval=${result.config.entryIntervalMs}ms | max=${result.config.maxWaitMs}ms`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // POST /api/queue/roles (requireWrite)
        if (pathname === '/api/queue/roles' && method === 'POST') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const payload = body.role && typeof body.role === 'object' && !Array.isArray(body.role)
            ? body.role
            : body;
          const result = resolvedQueueEngine.createRole(payload, actor);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'queue.role.create',
            actor,
            details: `${result.role.id} (${result.role.name}) | prioridade=${result.role.priority} | cor=${result.role.color}`,
          });
          return sendJson(res, 201, result, allowOrigin, hdrOpts);
        }

        // PUT / DELETE /api/queue/roles/:id (requireWrite)
        const queueRoleMatch = /^\/api\/queue\/roles\/([^/]+)$/.exec(pathname);
        if (queueRoleMatch) {
          let roleId = queueRoleMatch[1];
          try {
            roleId = decodeURIComponent(roleId);
          } catch {
            throw new EngineError(400, 'INVALID_ROLE_ID', 'ID de cargo inválido na URL.');
          }
          if (method === 'PUT') {
            authenticator.requireWrite(actor);
            const body = await readJsonBody(req);
            const payload = body.role && typeof body.role === 'object' && !Array.isArray(body.role)
              ? body.role
              : body;
            const result = resolvedQueueEngine.updateRole(roleId, payload, actor);
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'queue.role.update',
              actor,
              details: `${result.role.id} (${result.role.name}) | prioridade=${result.role.priority} | cor=${result.role.color} | ativo=${result.role.enabled}`,
            });
            return sendJson(res, 200, result, allowOrigin, hdrOpts);
          }
          if (method === 'DELETE') {
            authenticator.requireWrite(actor);
            const result = resolvedQueueEngine.deleteRole(roleId, actor);
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'queue.role.delete',
              actor,
              details: `Removido: ${result.deletedRole.id} (${result.deletedRole.name})${result.reassignedCount ? ` | reatribuídos=${result.reassignedCount}` : ''}`,
            });
            return sendJson(res, 200, result, allowOrigin, hdrOpts);
          }
        }

        // POST /api/queue/assignments (requireWrite)
        if (pathname === '/api/queue/assignments' && method === 'POST') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const payload = body.assignment && typeof body.assignment === 'object' && !Array.isArray(body.assignment)
            ? body.assignment
            : body;
          const result = resolvedQueueEngine.upsertAssignment(payload, actor);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'queue.assignment.upsert',
            actor,
            details: `${result.assignment.playerKey}${result.assignment.label ? ` (${result.assignment.label})` : ''} -> ${result.assignment.roleId} (${result.updatedExisting ? 'update' : 'create'})`,
          });
          return sendJson(res, result.updatedExisting ? 200 : 201, result, allowOrigin, hdrOpts);
        }

        // DELETE /api/queue/assignments/:playerKey (requireWrite)
        const queueAssignDeleteMatch = /^\/api\/queue\/assignments\/([^/]+)$/.exec(pathname);
        if (queueAssignDeleteMatch && method === 'DELETE') {
          authenticator.requireWrite(actor);
          let playerKey = queueAssignDeleteMatch[1];
          try {
            playerKey = decodeURIComponent(playerKey);
          } catch {
            throw new EngineError(400, 'INVALID_PLAYER_KEY', 'Chave do jogador inválida na URL.');
          }
          const result = resolvedQueueEngine.deleteAssignment(playerKey, actor);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'queue.assignment.delete',
            actor,
            details: `Removido: ${result.deletedAssignment.playerKey} (${result.deletedAssignment.roleId})`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/queue/history (mod+)
        if (pathname === '/api/queue/history' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 50);
          const history = resolvedQueueEngine.listHistory(Number.isFinite(limit) ? limit : 50);
          return sendJson(res, 200, { history }, allowOrigin, hdrOpts);
        }

        // POST /api/queue/history/:id/undo (requireWrite)
        const queueUndoMatch = /^\/api\/queue\/history\/([^/]+)\/undo$/.exec(pathname);
        if (queueUndoMatch && method === 'POST') {
          authenticator.requireWrite(actor);
          let historyId = queueUndoMatch[1];
          try {
            historyId = decodeURIComponent(historyId);
          } catch {
            throw new EngineError(400, 'INVALID_HISTORY_ID', 'ID de histórico inválido na URL.');
          }
          const result = resolvedQueueEngine.undoHistory(historyId, actor);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'queue.undo',
            actor,
            details: `Undo de ${historyId}: ${result.undoneEntry?.summary || ''}`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/launcher (mod / admin / super_admin)
        if (pathname === '/api/launcher' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 30);
          const status = await resolvedLauncherEngine.getLauncherStatus({
            historyLimit: Number.isFinite(limit) ? limit : 30,
          });
          return sendJson(res, 200, status, allowOrigin, hdrOpts);
        }

        // POST /api/launcher/upload-url (super_admin ONLY)
        if (pathname === '/api/launcher/upload-url' && method === 'POST') {
          if (actor.role !== 'super_admin') {
            throw new AuthError(
              403,
              'LAUNCHER_REQUIRES_SUPER_ADMIN',
              'Apenas super_admin pode gerar URL de upload do launcher.',
            );
          }
          const body = await readJsonBody(req);
          const result = await resolvedLauncherEngine.createSignedUploadUrl({
            fileName: body.fileName,
            contentType: body.contentType,
            sizeBytes: body.sizeBytes,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'launcher.upload_url',
            actor,
            details: `Bucket: ${result.bucket} | Path: ${result.objectPath} | Size: ${result.sizeBytes} bytes`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // PUT /api/launcher (super_admin ONLY)
        if (pathname === '/api/launcher' && method === 'PUT') {
          if (actor.role !== 'super_admin') {
            throw new AuthError(
              403,
              'LAUNCHER_REQUIRES_SUPER_ADMIN',
              'Apenas super_admin pode publicar nova versão do launcher.',
            );
          }
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const payload = body.launcher && typeof body.launcher === 'object' ? body.launcher : body;
          const result = await resolvedLauncherEngine.publishLauncher({
            payload,
            actor,
            reason,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'launcher.publish',
            actor,
            details: `Versão: ${result.launcher.displayVersion} (${result.launcher.semver}) | Canal: ${result.launcher.channel}${reason ? ` | Motivo: ${reason}` : ''}`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // POST /api/launcher/history/:id/undo (super_admin ONLY)
        const launcherUndoMatch = /^\/api\/launcher\/history\/([^/]+)\/undo$/.exec(pathname);
        if (launcherUndoMatch && method === 'POST') {
          if (actor.role !== 'super_admin') {
            throw new AuthError(
              403,
              'LAUNCHER_REQUIRES_SUPER_ADMIN',
              'Apenas super_admin pode desfazer publicações do launcher.',
            );
          }
          const historyId = decodeURIComponent(launcherUndoMatch[1]);
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const result = await resolvedLauncherEngine.undoLauncher({
            historyId,
            actor,
            reason,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'launcher.undo',
            actor,
            details: `Rollback de ${historyId} -> ${result.launcher.displayVersion || result.launcher.semver || '—'}${reason ? ` | Motivo: ${reason}` : ''}`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/arcanemp (mod / admin / super_admin)
        if (pathname === '/api/arcanemp' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 50);
          const status = await resolvedArcaneMpEngine.getArcaneMpStatus({
            historyLimit: Number.isFinite(limit) ? limit : 50,
          });
          return sendJson(res, 200, status, allowOrigin, hdrOpts);
        }

        // POST /api/arcanemp/upload-url (super_admin ONLY — signed URL ou staging .zip)
        if (pathname === '/api/arcanemp/upload-url' && method === 'POST') {
          if (actor.role !== 'super_admin') {
            throw new AuthError(
              403,
              'ARCANEMP_REQUIRES_SUPER_ADMIN',
              'Apenas super_admin pode enviar pacotes ou gerar URL de upload do ArcaneMP.',
            );
          }
          const contentType = String(req.headers['content-type'] || '').toLowerCase();
          if (contentType.includes('application/json')) {
            const body = await readJsonBody(req, Math.ceil(MAX_ARCANEMP_BASE64_BYTES * 1.4) + 16384);
            const rawB64 = typeof body.base64 === 'string'
              ? body.base64.trim()
              : typeof body.dataBase64 === 'string'
                ? body.dataBase64.trim()
                : '';
            const rawName = String(
              body.fileName || body.filename || req.headers['x-archive-filename'] || req.headers['x-asset-filename'] || '',
            ).trim();
            if (rawB64) {
              const cleanB64 = rawB64.replace(/^data:[^;]+;base64,/i, '');
              const buffer = Buffer.from(cleanB64, 'base64');
              if (buffer.length > MAX_ARCANEMP_BASE64_BYTES) {
                throw new EngineError(
                  413,
                  'ARCHIVE_TOO_LARGE',
                  `Upload JSON base64 limitado a ${Math.round(MAX_ARCANEMP_BASE64_BYTES / (1024 * 1024))} MB. Use envio binário raw.`,
                );
              }
              const staged = await resolvedArcaneMpEngine.saveUploadedArchive(buffer, rawName);
              sendAuditWebhook({
                webhookUrl: auditWebhookUrl,
                fetchImpl: webhookFetchImpl,
                event: 'arcanemp.upload_archive',
                actor,
                details: `Staging: ${staged.safeFileName} | Size: ${staged.sizeBytes} bytes | SHA-256: ${staged.archiveSha256}`,
              });
              return sendJson(res, 201, staged, allowOrigin, hdrOpts);
            }
            const target = await resolvedArcaneMpEngine.createUploadTarget({
              fileName: rawName,
              contentType: body.contentType || 'application/zip',
              sizeBytes: body.sizeBytes,
            });
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'arcanemp.upload_url',
              actor,
              details: `Modo: ${target.mode} | Arquivo: ${target.safeFileName} | Size: ${target.sizeBytes} bytes`,
            });
            return sendJson(res, 200, target, allowOrigin, hdrOpts);
          }

          const rawHeaderName = String(
            req.headers['x-archive-filename'] || req.headers['x-asset-filename'] || '',
          ).trim();
          let decodedName = rawHeaderName;
          try {
            decodedName = decodeURIComponent(rawHeaderName);
          } catch {
            decodedName = rawHeaderName;
          }
          if (!decodedName) {
            throw new EngineError(
              400,
              'MISSING_ARCHIVE_FILENAME',
              'Informe o nome do arquivo .zip no header X-Archive-Filename.',
            );
          }
          const staged = await resolvedArcaneMpEngine.saveUploadedArchive(req, decodedName);
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'arcanemp.upload_archive',
            actor,
            details: `Staging: ${staged.safeFileName} | Size: ${staged.sizeBytes} bytes | SHA-256: ${staged.archiveSha256}`,
          });
          return sendJson(res, 201, staged, allowOrigin, hdrOpts);
        }

        // POST /api/arcanemp/verify-url (admin / super_admin)
        if (pathname === '/api/arcanemp/verify-url' && method === 'POST') {
          authenticator.requireWrite(actor);
          const body = await readJsonBody(req);
          const result = await resolvedArcaneMpEngine.verifyArchiveUrl(
            body.url,
            body.expectedSha256 ?? body.archiveSha256 ?? '',
          );
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // PUT /api/arcanemp (super_admin ONLY)
        if (pathname === '/api/arcanemp' && method === 'PUT') {
          if (actor.role !== 'super_admin') {
            throw new AuthError(
              403,
              'ARCANEMP_REQUIRES_SUPER_ADMIN',
              'Apenas super_admin pode publicar nova versão do ArcaneMP.',
            );
          }
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const expectedUpdatedAt =
            typeof body.expectedUpdatedAt === 'string' ? body.expectedUpdatedAt : null;
          const syncLocalManifest = body.syncLocalManifest === true;
          const patch =
            body.clientRuntime && typeof body.clientRuntime === 'object' && !Array.isArray(body.clientRuntime)
              ? body.clientRuntime
              : body;
          const result = await resolvedArcaneMpEngine.publishClientRuntime(patch, {
            expectedUpdatedAt,
            actor,
            reason,
            syncLocalManifest,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'arcanemp.publish',
            actor,
            details: `ArcaneMP: ${result.clientRuntime.arcanempVersion} | Framework: ${result.clientRuntime.frameworkVersion} | SHA-256: ${result.clientRuntime.archiveSha256}${reason ? ` | Motivo: ${reason}` : ''}`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // POST /api/arcanemp/history/:id/undo (super_admin ONLY)
        const arcanempUndoMatch = /^\/api\/arcanemp\/history\/([^/]+)\/undo$/.exec(pathname);
        if (arcanempUndoMatch && method === 'POST') {
          if (actor.role !== 'super_admin') {
            throw new AuthError(
              403,
              'ARCANEMP_REQUIRES_SUPER_ADMIN',
              'Apenas super_admin pode desfazer publicações do ArcaneMP.',
            );
          }
          let historyId = arcanempUndoMatch[1];
          try {
            historyId = decodeURIComponent(historyId);
          } catch {
            throw new EngineError(400, 'INVALID_HISTORY_ID', 'ID de histórico inválido na URL.');
          }
          const body = await readJsonBody(req);
          const reason = typeof body.reason === 'string' ? body.reason : '';
          const expectedUpdatedAt =
            typeof body.expectedUpdatedAt === 'string' ? body.expectedUpdatedAt : null;
          const syncLocalManifest = body.syncLocalManifest === true;
          const result = await resolvedArcaneMpEngine.undoClientRuntime(historyId, {
            expectedUpdatedAt,
            actor,
            reason,
            syncLocalManifest,
          });
          sendAuditWebhook({
            webhookUrl: auditWebhookUrl,
            fetchImpl: webhookFetchImpl,
            event: 'arcanemp.undo',
            actor,
            details: `Rollback de ${historyId} -> ArcaneMP ${result.clientRuntime.arcanempVersion || '—'}${reason ? ` | Motivo: ${reason}` : ''}`,
          });
          return sendJson(res, 200, result, allowOrigin, hdrOpts);
        }

        // GET /api/resources
        if (pathname === '/api/resources' && method === 'GET') {
          const resources = engine.listResourcesSummary();
          return sendJson(res, 200, { resources }, allowOrigin, hdrOpts);
        }

        // GET /api/history
        if (pathname === '/api/history' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 100);
          const history = engine.listHistory(null, Number.isFinite(limit) ? limit : 100);
          return sendJson(res, 200, { history }, allowOrigin, hdrOpts);
        }

        // Match /api/resources/:resource/...
        const resourceMatch = /^\/api\/resources\/([^/]+)(\/.*)?$/.exec(pathname);
        if (resourceMatch) {
          const resourceId = decodeURIComponent(resourceMatch[1]);
          const subPath = resourceMatch[2] || '';

          if (resourceId.startsWith('hmp-')) {
            return sendJson(
              res,
              403,
              { error: `Recurso "${resourceId}" bloqueado pela denylist.`, code: 'DENYLISTED_RESOURCE' },
              allowOrigin,
              hdrOpts,
            );
          }

          // GET /api/resources/:resource
          if (subPath === '' && method === 'GET') {
            const resource = engine.getResource(resourceId);
            return sendJson(res, 200, { resource }, allowOrigin, hdrOpts);
          }

          // GET /api/resources/:resource/history
          if (subPath === '/history' && method === 'GET') {
            const limit = Number(url.searchParams.get('limit') || 100);
            const history = engine.listHistory(resourceId, Number.isFinite(limit) ? limit : 100);
            return sendJson(res, 200, { history }, allowOrigin, hdrOpts);
          }

          // PUT/POST /api/resources/:resource/overrides
          if ((subPath === '/overrides' || subPath === '/fields') && (method === 'PUT' || method === 'POST')) {
            authenticator.requireWrite(actor);
            const body = await readJsonBody(req);
            const fieldPath = String(body.path || '').trim();
            if (!fieldPath) {
              throw new EngineError(400, 'MISSING_PATH', 'Informe o campo "path".');
            }
            const result = engine.setOverride({
              resourceId,
              fieldPath,
              value: body.value,
              reset: Boolean(body.reset || body.action === 'reset'),
              reason: body.reason || '',
              actor,
            });
            if (!result.unchanged && result.historyEntry) {
              sendAuditWebhook({
                webhookUrl: auditWebhookUrl,
                fetchImpl: webhookFetchImpl,
                event: 'setOverride',
                actor,
                details: `${resourceId} · ${fieldPath}: ${JSON.stringify(result.historyEntry.diff?.from)} → ${JSON.stringify(result.historyEntry.diff?.to)}${result.historyEntry.reason ? ` | Motivo: ${result.historyEntry.reason}` : ''}`,
              });
            }
            return sendJson(res, 200, result, allowOrigin, hdrOpts);
          }

          // POST /api/resources/:resource/resolve-conflict
          if (subPath === '/resolve-conflict' && method === 'POST') {
            authenticator.requireWrite(actor);
            const body = await readJsonBody(req);
            const fieldPath = String(body.path || '').trim();
            if (!fieldPath) {
              throw new EngineError(400, 'MISSING_PATH', 'Informe o campo "path".');
            }
            const result = engine.resolveConflict({
              resourceId,
              fieldPath,
              action: body.action,
              reason: body.reason || '',
              actor,
            });
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'resolveConflict',
              actor,
              details: `${resourceId} · ${fieldPath} (${body.action})${result.historyEntry?.reason ? ` | Motivo: ${result.historyEntry.reason}` : ''}`,
            });
            return sendJson(res, 200, result, allowOrigin, hdrOpts);
          }

          // POST /api/resources/:resource/orphans/archive
          if (subPath === '/orphans/archive' && method === 'POST') {
            authenticator.requireWrite(actor);
            const body = await readJsonBody(req);
            const key = String(body.key || '').trim();
            if (!key) {
              throw new EngineError(400, 'MISSING_KEY', 'Informe a chave órfã "key".');
            }
            const result = engine.archiveOrphan({
              resourceId,
              key,
              reason: body.reason || '',
              actor,
            });
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'archiveOrphan',
              actor,
              details: `${resourceId} · ${key} → ${result.archiveFile}`,
            });
            return sendJson(res, 200, result, allowOrigin, hdrOpts);
          }

          // POST /api/resources/:resource/history/:historyId/undo
          const undoMatch = /^\/history\/([^/]+)\/undo$/.exec(subPath);
          if (undoMatch && method === 'POST') {
            authenticator.requireWrite(actor);
            const historyId = decodeURIComponent(undoMatch[1]);
            const body = await readJsonBody(req);
            const result = engine.undoHistory({
              resourceId,
              historyId,
              reason: body.reason || '',
              actor,
            });
            sendAuditWebhook({
              webhookUrl: auditWebhookUrl,
              fetchImpl: webhookFetchImpl,
              event: 'undoHistory',
              actor,
              details: `${resourceId} · ${result.historyEntry?.path || historyId} (undo de ${historyId})`,
            });
            return sendJson(res, 200, result, allowOrigin, hdrOpts);
          }
        }

        return sendJson(res, 404, { error: 'Endpoint de API não encontrado.', code: 'NOT_FOUND' }, allowOrigin, hdrOpts);
      } catch (err) {
        if (err instanceof AuthError || err instanceof EngineError) {
          console.warn(`[accio-admin-dashboard][${err.status}] ${method} ${pathname} -> ${err.code}: ${err.message}`);
          return sendJson(
            res,
            err.status,
            { error: err.message, code: err.code, ...(err.details ? { details: err.details } : {}) },
            allowOrigin,
            hdrOpts,
          );
        }
        console.error('[accio-admin-dashboard] erro interno:', err);
        return sendJson(res, 500, { error: 'Erro interno do servidor.', code: 'INTERNAL_ERROR' }, allowOrigin, hdrOpts);
      }
    }

    if (method === 'GET' || method === 'HEAD') {
      return serveStaticFile(req, res, distDir, pathname, hdrOpts);
    }

    return sendJson(res, 405, { error: 'Método não permitido.' }, allowOrigin, hdrOpts);
  };

  return isHttpsServer ? https.createServer(tlsOptions, handler) : http.createServer(handler);
}

function loadTlsOptionsFromEnv() {
  const certPath = (process.env.ACCIO_ADMIN_TLS_CERT || '').trim();
  const keyPath = (process.env.ACCIO_ADMIN_TLS_KEY || '').trim();
  if (!certPath && !keyPath) return null;
  if (!certPath || !keyPath) {
    throw new Error('Defina ambos ACCIO_ADMIN_TLS_CERT e ACCIO_ADMIN_TLS_KEY para habilitar HTTPS.');
  }
  return {
    cert: fs.readFileSync(path.resolve(certPath)),
    key: fs.readFileSync(path.resolve(keyPath)),
  };
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === __filename;
}

if (isMainModule()) {
  loadLocalEnv(path.join(DASHBOARD_ROOT, '.env'));

  const port = Number(process.env.ACCIO_ADMIN_PORT || 27090);
  const host = process.env.ACCIO_ADMIN_HOST || '127.0.0.1';
  const serverRoot = path.resolve(process.env.ACCIO_SERVER_ROOT || path.join(REPO_ROOT, 'server'));
  const overridesDir = path.resolve(
    process.env.ACCIO_OVERRIDES_DIR || path.join(serverRoot, 'data', 'overrides'),
  );

  if (port === 27080) {
    console.error('[accio-admin-dashboard] ERRO: porta 27080 é reservada ao manifest-server. Use ACCIO_ADMIN_PORT=27090.');
    process.exit(1);
  }

  let tlsOptions = null;
  try {
    tlsOptions = loadTlsOptionsFromEnv();
  } catch (err) {
    console.error(`[accio-admin-dashboard] ERRO TLS: ${err.message}`);
    process.exit(1);
  }

  const engine = createManifestEngine({ serverRoot, overridesDir });
  const itemsEngine = createItemsEngine({ serverRoot, overridesDir });
  const stationsEngine = createStationsEngine({ serverRoot, overridesDir });
  const housingCoordsEngine = createHousingCoordsEngine({ serverRoot, overridesDir });
  const calendarEngine = createCalendarEngine({ serverRoot, overridesDir });
  const launcherEngine = createLauncherEngine({ overridesDir });
  const arcanempEngine = createArcaneMpEngine({ serverRoot, overridesDir, repoRoot: REPO_ROOT });
  const loadingEngine = createLoadingEngine({ serverRoot, overridesDir });
  const queueEngine = createQueueEngine({ overridesDir });
  const authenticator = createAuthenticator();
  const server = createDashboardServer({ engine, itemsEngine, stationsEngine, housingCoordsEngine, calendarEngine, launcherEngine, arcanempEngine, loadingEngine, queueEngine, authenticator, tlsOptions });
  const proto = tlsOptions ? 'https' : 'http';

  server.listen(port, host, () => {
    console.log(`[accio-admin-dashboard] rodando em ${proto}://${host}:${port}`);
    console.log(`[accio-admin-dashboard] serverRoot=${serverRoot}`);
    console.log(`[accio-admin-dashboard] overridesDir=${overridesDir}`);
    console.log(`[accio-admin-dashboard] authConfigured=${authenticator.isConfigured}`);
  });
}
