#!/usr/bin/env node
/**
 * Servidor HTTP leve para hospedar na VPS (`45.146.81.41:27080`):
 * - GET /manifest.json      -> Manifesto atualizado do Accio RP Launcher
 * - GET /launcher/<arquivo> -> Instalador do Launcher (.exe) para auto-update
 * - GET /mods/<arquivo>     -> Pacotes .zip de mods (CurseForge espelho / custom paks)
 * - GET /client/<arq>       -> Runtime ArcaneMP empacotado
 * - GET /health             -> Status rapido para o Launcher
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.ACCIO_MANIFEST_PORT || 27080);
const HOST = process.env.ACCIO_MANIFEST_HOST || '0.0.0.0';
const MANIFEST_PATH = path.resolve(process.env.ACCIO_MANIFEST_FILE || path.join(ROOT, 'launcher', 'manifest.json'));
const DIST_ASSETS_DIR = path.resolve(process.env.ACCIO_DIST_ASSETS_DIR || path.join(ROOT, 'launcher', 'dist-assets'));

const MIME_TYPES = {
  '.json': 'application/json; charset=utf-8',
  '.zip': 'application/zip',
  '.exe': 'application/octet-stream',
  '.pak': 'application/octet-stream',
  '.ucas': 'application/octet-stream',
  '.utoc': 'application/octet-stream',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function safeSubPath(baseDir, relPath) {
  const cleaned = path.normalize(relPath).replace(/^([.]{2}[/\\])+/, '');
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(path.resolve(baseDir))) return null;
  return resolved;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  if (url.pathname === '/health') {
    return sendJson(res, 200, { ok: true, service: 'accio-manifest-server', timestamp: new Date().toISOString() });
  }

  if (url.pathname === '/manifest.json') {
    const fileToRead = fs.existsSync(MANIFEST_PATH)
      ? MANIFEST_PATH
      : path.join(ROOT, 'launcher', 'manifest.example.json');
    if (!fs.existsSync(fileToRead)) {
      return sendJson(res, 404, { error: 'Manifest not found' });
    }
    const content = fs.readFileSync(fileToRead);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': content.length,
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
    });
    return req.method === 'HEAD' ? res.end() : res.end(content);
  }

  if (
    url.pathname.startsWith('/mods/') ||
    url.pathname.startsWith('/client/') ||
    url.pathname.startsWith('/launcher/')
  ) {
    const rel = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const target = safeSubPath(DIST_ASSETS_DIR, rel);
    if (!target || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      return sendJson(res, 404, { error: 'Asset not found' });
    }
    const stat = fs.statSync(target);
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
    });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(target).pipe(res);
  }

  return sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(`[accio-manifest] Escutando em http://${HOST}:${PORT}/manifest.json`);
});

