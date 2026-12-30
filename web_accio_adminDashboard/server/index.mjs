#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AuthError, createAuthenticator } from './auth.mjs';
import { EngineError, createManifestEngine, isDeniedFile } from './manifestEngine.mjs';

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

function setCommonHeaders(res, corsOrigin) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', corsOrigin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Vary', 'Origin');
  }
}

function sendJson(res, status, payload, corsOrigin) {
  setCommonHeaders(res, corsOrigin);
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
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

function serveStaticFile(req, res, distDir, pathname) {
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
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(data);
}

export function createDashboardServer({
  engine,
  authenticator,
  distDir = path.join(DASHBOARD_ROOT, 'dist'),
  corsOrigin = process.env.ACCIO_ADMIN_CORS_ORIGIN || '',
} = {}) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    const reqOrigin = req.headers.origin;
    const allowOrigin =
      corsOrigin && reqOrigin && reqOrigin === corsOrigin ? corsOrigin : '';

    if (method === 'OPTIONS' && pathname.startsWith('/api/')) {
      setCommonHeaders(res, allowOrigin);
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
          timestamp: new Date().toISOString(),
        },
        allowOrigin,
      );
    }

    // ALL /api/* routes require server-side JWT + public.user_roles check
    if (pathname.startsWith('/api/')) {
      try {
        const actor = await authenticator.authenticate(req);

        // GET /api/me
        if (pathname === '/api/me' && method === 'GET') {
          return sendJson(res, 200, { user: actor }, allowOrigin);
        }

        // Block any attempt to access sensitive files
        if (pathname === '/api/files' || isDeniedFile(url.searchParams.get('path') || 'ok.json')) {
          return sendJson(
            res,
            403,
            { error: 'Acesso negado pela denylist de segurança.', code: 'DENYLISTED_FILE' },
            allowOrigin,
          );
        }

        // GET /api/resources
        if (pathname === '/api/resources' && method === 'GET') {
          const resources = engine.listResourcesSummary();
          return sendJson(res, 200, { resources }, allowOrigin);
        }

        // GET /api/history
        if (pathname === '/api/history' && method === 'GET') {
          const limit = Number(url.searchParams.get('limit') || 100);
          const history = engine.listHistory(null, Number.isFinite(limit) ? limit : 100);
          return sendJson(res, 200, { history }, allowOrigin);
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
            );
          }

          // GET /api/resources/:resource
          if (subPath === '' && method === 'GET') {
            const resource = engine.getResource(resourceId);
            return sendJson(res, 200, { resource }, allowOrigin);
          }

          // GET /api/resources/:resource/history
          if (subPath === '/history' && method === 'GET') {
            const limit = Number(url.searchParams.get('limit') || 100);
            const history = engine.listHistory(resourceId, Number.isFinite(limit) ? limit : 100);
            return sendJson(res, 200, { history }, allowOrigin);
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
            return sendJson(res, 200, result, allowOrigin);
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
            return sendJson(res, 200, result, allowOrigin);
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
            return sendJson(res, 200, result, allowOrigin);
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
            return sendJson(res, 200, result, allowOrigin);
          }
        }

        return sendJson(res, 404, { error: 'Endpoint de API não encontrado.', code: 'NOT_FOUND' }, allowOrigin);
      } catch (err) {
        if (err instanceof AuthError || err instanceof EngineError) {
          console.warn(`[accio-admin-dashboard][${err.status}] ${method} ${pathname} -> ${err.code}: ${err.message}`);
          return sendJson(
            res,
            err.status,
            { error: err.message, code: err.code, ...(err.details ? { details: err.details } : {}) },
            allowOrigin,
          );
        }
        console.error('[accio-admin-dashboard] erro interno:', err);
        return sendJson(res, 500, { error: 'Erro interno do servidor.', code: 'INTERNAL_ERROR' }, allowOrigin);
      }
    }

    if (method === 'GET' || method === 'HEAD') {
      return serveStaticFile(req, res, distDir, pathname);
    }

    return sendJson(res, 405, { error: 'Método não permitido.' }, allowOrigin);
  });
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

  const engine = createManifestEngine({ serverRoot, overridesDir });
  const authenticator = createAuthenticator();
  const server = createDashboardServer({ engine, authenticator });

  server.listen(port, host, () => {
    console.log(`[accio-admin-dashboard] rodando em http://${host}:${port}`);
    console.log(`[accio-admin-dashboard] serverRoot=${serverRoot}`);
    console.log(`[accio-admin-dashboard] overridesDir=${overridesDir}`);
    console.log(`[accio-admin-dashboard] authConfigured=${authenticator.isConfigured}`);
  });
}
