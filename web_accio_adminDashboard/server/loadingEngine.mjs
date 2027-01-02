import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';

import { EngineError, atomicWriteJson } from './manifestEngine.mjs';

export const LOADING_OVERRIDE_FILENAME = 'viccs-loading.json';
export const LOADING_HOT_RELOAD_SECONDS = 5;
export const MAX_VIDEO_BYTES = 250 * 1024 * 1024; // 250 MB
export const MAX_BASE64_VIDEO_BYTES = 15 * 1024 * 1024; // 15 MB para fallback JSON base64
export const ALLOWED_VIDEO_EXTS = Object.freeze(['.mp4', '.webm']);
export const ALLOWED_AUDIO_EXTS = Object.freeze(['.mp3', '.ogg', '.wav']);
export const ALLOWED_IMAGE_EXTS = Object.freeze(['.png', '.jpg', '.jpeg', '.webp']);
export const ALLOWED_ASSET_EXTS = Object.freeze([
  ...ALLOWED_VIDEO_EXTS,
  ...ALLOWED_AUDIO_EXTS,
  ...ALLOWED_IMAGE_EXTS,
]);
export const VIDEO_FW_PREFIX = 'fw://resources/viccs-loading/ui/assets/videos/';
export const MEDIA_FW_PREFIX = 'fw://resources/viccs-loading/ui/assets/media/';

const VIDEO_EXT_SET = new Set(ALLOWED_VIDEO_EXTS);
const AUDIO_EXT_SET = new Set(ALLOWED_AUDIO_EXTS);
const IMAGE_EXT_SET = new Set(ALLOWED_IMAGE_EXTS);
const ASSET_EXT_SET = new Set(ALLOWED_ASSET_EXTS);
const TARGET_AUTO_APPLY_FIELDS = new Set(['videoUrl', 'posterUrl', 'audioUrl']);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const RIFF_MAGIC = Buffer.from('RIFF', 'ascii');
const WEBP_MAGIC = Buffer.from('WEBP', 'ascii');
const WAVE_MAGIC = Buffer.from('WAVE', 'ascii');
const OGG_MAGIC = Buffer.from('OggS', 'ascii');
const ID3_MAGIC = Buffer.from('ID3', 'ascii');
const SAFE_BASENAME_RE = /^[a-zA-Z0-9._-]+$/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const HTML_ANGLE_RE = /[<>]/;
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const WEBM_MAGIC = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
const MP4_FTYP = Buffer.from('ftyp', 'ascii');

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export const DEFAULT_LOADING_FALLBACK = Object.freeze({
  enabled: true,
  title: 'ACCIO RP',
  subtitle: 'Sincronizando Hogwarts...',
  videoUrl: '',
  audioUrl: '',
  posterUrl: '',
  audioVolume: 0.45,
  loop: true,
  muted: false,
  autoPlay: true,
  tipText: 'Dica: Pressione C para alternar andar e corrida leve, Shift para correr rápido.',
  websiteNoticeTitle: 'Acesso Exclusivo',
  websiteNoticeBody: 'Para entrar e criar personagem, sua ficha precisa estar aprovada no website.',
  btn1Label: 'Site Oficial',
  btn1Url: 'https://acciorp.com.br',
  btn2Label: 'Discord',
  btn2Url: 'https://discord.gg/acciorp',
  btn3Label: 'Regras',
  btn3Url: 'https://acciorp.com.br/regras',
  minDisplayMs: 1200,
  fadeOutMs: 550,
});

function readJsonOptional(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function roundDecimal(value, digits = 2) {
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function assertSafeObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new EngineError(400, 'INVALID_PAYLOAD', 'Payload de configuração inválido.');
  }
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (UNSAFE_KEYS.has(key)) {
      throw new EngineError(400, 'UNSAFE_KEY', `Chave proibida no payload: "${key}".`);
    }
  }
}

function validateSafeText(value, fieldName, maxLen, fallback = '') {
  if (value === undefined) return fallback;
  if (typeof value !== 'string') {
    throw new EngineError(400, 'INVALID_TYPE', `Campo "${fieldName}" deve ser texto.`);
  }
  const clean = value.trim();
  if (clean.length > maxLen) {
    throw new EngineError(400, 'OUT_OF_BOUNDS', `Campo "${fieldName}" excede o limite de ${maxLen} caracteres.`);
  }
  if (CONTROL_CHAR_RE.test(clean) || HTML_ANGLE_RE.test(clean)) {
    throw new EngineError(400, 'INVALID_TEXT', `Campo "${fieldName}" contém caracteres inválidos ou HTML não permitido.`);
  }
  return clean;
}

function validateBoolean(value, fieldName, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') {
    throw new EngineError(400, 'INVALID_TYPE', `Campo "${fieldName}" deve ser booleano (true/false).`);
  }
  return value;
}

function validateNumberRange(value, fieldName, min, max, { integer = false, digits = 2 } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new EngineError(400, 'INVALID_TYPE', `Campo "${fieldName}" deve ser um número finito entre ${min} e ${max}.`);
  }
  if (integer && !Number.isInteger(value)) {
    throw new EngineError(400, 'INVALID_INTEGER', `Campo "${fieldName}" deve ser um número inteiro.`);
  }
  if (value < min || value > max) {
    throw new EngineError(
      400,
      'OUT_OF_BOUNDS',
      `Campo "${fieldName}" fora do intervalo permitido (${min} a ${max}).`,
      { min, max, value },
    );
  }
  return integer ? value : roundDecimal(value, digits);
}

function validateUrl(rawValue, fieldName, { allowFw = true, maxLen = 512 } = {}) {
  if (rawValue === undefined) return undefined;
  if (typeof rawValue !== 'string') {
    throw new EngineError(400, 'INVALID_TYPE', `Campo "${fieldName}" deve ser uma URL em texto.`);
  }
  const clean = rawValue.trim();
  if (!clean) return '';
  if (clean.length > maxLen || CONTROL_CHAR_RE.test(clean) || HTML_ANGLE_RE.test(clean)) {
    throw new EngineError(400, 'INVALID_URL', `URL inválida em "${fieldName}".`);
  }
  const lower = clean.toLowerCase();
  if (allowFw && lower.startsWith('fw://')) {
    if (clean.includes('..') || clean.includes('\\')) {
      throw new EngineError(400, 'INVALID_URL', `URL fw:// inválida em "${fieldName}".`);
    }
    return clean;
  }
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new EngineError(400, 'INVALID_URL', `URL malformada em "${fieldName}".`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new EngineError(
      400,
      'INVALID_URL',
      `Protocolo não permitido em "${fieldName}". Use ${allowFw ? 'fw://, https:// ou http://' : 'https:// ou http://'}.`,
    );
  }
  return clean;
}

export function extractYoutubeVideoId(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;

  const segments = parsed.pathname.split('/').filter(Boolean);
  let id = '';

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    id = segments[0] || '';
  } else if (parsed.pathname === '/watch') {
    id = parsed.searchParams.get('v') || '';
  } else if (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'v' || segments[0] === 'live') {
    id = segments[1] || '';
  } else if (parsed.searchParams.has('v')) {
    id = parsed.searchParams.get('v') || '';
  }

  id = id.trim();
  return YOUTUBE_ID_RE.test(id) ? id : null;
}

function isYoutubeHostname(rawUrl) {
  try {
    const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const parsed = new URL(candidate);
    return YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function validateAudioUrl(rawValue) {
  const clean = validateUrl(rawValue, 'audioUrl', { allowFw: true });
  if (clean === undefined || clean === '') return { url: clean ?? '', kind: 'none', youtubeId: null };

  const youtubeId = extractYoutubeVideoId(clean);
  if (youtubeId) {
    return { url: clean, kind: 'youtube', youtubeId };
  }

  if (isYoutubeHostname(clean)) {
    throw new EngineError(
      400,
      'INVALID_YOUTUBE_URL',
      'Link do YouTube inválido. Use um link de vídeo (/watch?v=..., youtu.be/..., /embed/..., /shorts/... ou music.youtube.com).',
    );
  }

  const lowerPath = clean.split('?')[0].split('#')[0].toLowerCase();
  const ext = path.posix.extname(lowerPath);
  if (AUDIO_EXT_SET.has(ext)) {
    return { url: clean, kind: 'direct', youtubeId: null };
  }

  // Aceita fw:// ou https:// / http:// diretos mesmo sem extensão explícita
  return { url: clean, kind: 'direct', youtubeId: null };
}

export function sanitizeVideoFilename(rawName) {
  if (typeof rawName !== 'string') {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo de vídeo inválido.');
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
  if (!VIDEO_EXT_SET.has(ext)) {
    throw new EngineError(
      400,
      'INVALID_VIDEO_EXTENSION',
      `Extensão não permitida (${ext || 'nenhuma'}). Envie apenas arquivos .mp4 ou .webm.`,
    );
  }

  const baseRaw = trimmed.slice(0, trimmed.length - ext.length);
  const cleanedBase = baseRaw
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 96);

  if (!cleanedBase) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo ficou vazio após sanitização.');
  }

  const safeName = `${cleanedBase}${ext}`;
  if (!SAFE_BASENAME_RE.test(safeName) || safeName.includes('..')) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome sanitizado contém caracteres inválidos.');
  }

  return { filename: safeName, ext };
}

export function validateVideoMagicBytes(headerBuf, ext) {
  if (!Buffer.isBuffer(headerBuf) || headerBuf.length < 4) {
    return false;
  }
  const normalizedExt = String(ext || '').toLowerCase();
  if (normalizedExt === '.mp4') {
    const windowBuf = headerBuf.subarray(0, Math.min(16, headerBuf.length));
    return windowBuf.includes(MP4_FTYP);
  }
  if (normalizedExt === '.webm') {
    if (headerBuf.length < 4) return false;
    return headerBuf.subarray(0, 4).equals(WEBM_MAGIC);
  }
  return false;
}

export function validateAssetMagicBytes(headerBuf, ext) {
  if (!Buffer.isBuffer(headerBuf) || headerBuf.length < 3) return false;
  const normalizedExt = String(ext || '').toLowerCase();
  if (VIDEO_EXT_SET.has(normalizedExt)) {
    return validateVideoMagicBytes(headerBuf, normalizedExt);
  }
  if (normalizedExt === '.png') {
    return headerBuf.length >= 8 && headerBuf.subarray(0, 8).equals(PNG_MAGIC);
  }
  if (normalizedExt === '.jpg' || normalizedExt === '.jpeg') {
    return headerBuf.subarray(0, 3).equals(JPEG_MAGIC);
  }
  if (normalizedExt === '.webp') {
    return (
      headerBuf.length >= 12 &&
      headerBuf.subarray(0, 4).equals(RIFF_MAGIC) &&
      headerBuf.subarray(8, 12).equals(WEBP_MAGIC)
    );
  }
  if (normalizedExt === '.wav') {
    return (
      headerBuf.length >= 12 &&
      headerBuf.subarray(0, 4).equals(RIFF_MAGIC) &&
      headerBuf.subarray(8, 12).equals(WAVE_MAGIC)
    );
  }
  if (normalizedExt === '.ogg') {
    return headerBuf.length >= 4 && headerBuf.subarray(0, 4).equals(OGG_MAGIC);
  }
  if (normalizedExt === '.mp3') {
    if (headerBuf.length >= 3 && headerBuf.subarray(0, 3).equals(ID3_MAGIC)) return true;
    // MPEG audio frame sync (11 bits set: 0xFF followed by 0xE0..0xFF)
    return headerBuf.length >= 2 && headerBuf[0] === 0xff && (headerBuf[1] & 0xe0) === 0xe0;
  }
  return false;
}

export function sanitizeAssetFilename(rawName) {
  if (typeof rawName !== 'string') {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo inválido.');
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
  if (!ASSET_EXT_SET.has(ext)) {
    throw new EngineError(
      400,
      'INVALID_ASSET_EXTENSION',
      `Extensão não permitida (${ext || 'nenhuma'}). Envie .mp4, .webm, .mp3, .ogg, .wav, .png, .jpg ou .webp.`,
    );
  }
  const baseRaw = trimmed.slice(0, trimmed.length - ext.length);
  const cleanedBase = baseRaw
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 96);
  if (!cleanedBase) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome do arquivo ficou vazio após sanitização.');
  }
  const safeName = `${cleanedBase}${ext}`;
  if (!SAFE_BASENAME_RE.test(safeName) || safeName.includes('..')) {
    throw new EngineError(400, 'INVALID_FILENAME', 'Nome sanitizado contém caracteres inválidos.');
  }
  const kind = VIDEO_EXT_SET.has(ext) ? 'video' : AUDIO_EXT_SET.has(ext) ? 'audio' : 'image';
  return { filename: safeName, ext, kind };
}

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore cleanup error
  }
}

export function createLoadingEngine({ serverRoot, overridesDir, maxVideoBytes = MAX_VIDEO_BYTES } = {}) {
  const resolvedServerRoot = path.resolve(serverRoot || process.cwd());
  const resolvedOverridesDir = path.resolve(overridesDir || path.join(resolvedServerRoot, 'data', 'overrides'));
  const defaultPath = path.join(resolvedServerRoot, 'resources', 'viccs-loading', 'config', 'default.json');
  const overridePath = path.join(resolvedOverridesDir, LOADING_OVERRIDE_FILENAME);
  const videosDir = path.join(resolvedServerRoot, 'resources', 'viccs-loading', 'ui', 'assets', 'videos');

  function ensureVideosDir() {
    fs.mkdirSync(videosDir, { recursive: true });
    return videosDir;
  }

  function loadDefaults() {
    const disk = readJsonOptional(defaultPath);
    return {
      ...DEFAULT_LOADING_FALLBACK,
      ...(disk || {}),
    };
  }

  function loadRawOverride() {
    return readJsonOptional(overridePath);
  }

  function getMergedConfig() {
    const defaults = loadDefaults();
    const override = loadRawOverride();
    const config = {
      ...defaults,
      ...(override || {}),
    };
    return { config, defaults, override, overrideExists: Boolean(override) };
  }

  function listVideos(activeVideoUrl = null) {
    ensureVideosDir();
    const currentVideoUrl =
      typeof activeVideoUrl === 'string'
        ? activeVideoUrl
        : String(getMergedConfig().config.videoUrl || '');
    const resolvedDir = path.resolve(videosDir);
    const entries = fs.readdirSync(resolvedDir, { withFileTypes: true });
    const items = [];

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const name = entry.name;
      if (name.endsWith('.tmp') || !SAFE_BASENAME_RE.test(name) || name.includes('..')) continue;
      const ext = path.posix.extname(name).toLowerCase();
      if (!VIDEO_EXT_SET.has(ext)) continue;

      const fullPath = path.resolve(resolvedDir, name);
      if (!fullPath.startsWith(`${resolvedDir}${path.sep}`)) continue;

      let stat;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;

      const url = `${VIDEO_FW_PREFIX}${name}`;
      items.push({
        filename: name,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        url,
        isActive: currentVideoUrl === url,
      });
    }

    items.sort((a, b) => Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt) || a.filename.localeCompare(b.filename));
    return items;
  }

  function getConfig() {
    const { config, defaults, overrideExists } = getMergedConfig();
    const youtubeVideoId = extractYoutubeVideoId(String(config.audioUrl || ''));
    const stat = overrideExists ? fs.statSync(overridePath) : null;
    return {
      config,
      defaults,
      overrideExists,
      overrideFile: LOADING_OVERRIDE_FILENAME,
      hotReloadSeconds: LOADING_HOT_RELOAD_SECONDS,
      youtubeVideoId,
      updatedAt: stat ? stat.mtime.toISOString() : null,
      videos: listVideos(String(config.videoUrl || '')),
    };
  }

  function updateConfig(payload) {
    assertSafeObject(payload);
    const { config: current, override } = getMergedConfig();
    // Preserva todos os campos existentes no override (incluindo campos extras/desconhecidos)
    const next = {
      ...(override ? { ...current, ...override } : { ...current }),
    };

    if ('enabled' in payload) {
      next.enabled = validateBoolean(payload.enabled, 'enabled', current.enabled);
    }
    if ('autoPlay' in payload) {
      next.autoPlay = validateBoolean(payload.autoPlay, 'autoPlay', current.autoPlay);
    }
    if ('loop' in payload) {
      next.loop = validateBoolean(payload.loop, 'loop', current.loop);
    }
    if ('muted' in payload) {
      next.muted = validateBoolean(payload.muted, 'muted', current.muted);
    }
    if ('audioVolume' in payload) {
      next.audioVolume = validateNumberRange(payload.audioVolume, 'audioVolume', 0, 1, { digits: 2 });
    }
    if ('minDisplayMs' in payload) {
      next.minDisplayMs = validateNumberRange(payload.minDisplayMs, 'minDisplayMs', 0, 15000, { integer: true });
    }
    if ('fadeOutMs' in payload) {
      next.fadeOutMs = validateNumberRange(payload.fadeOutMs, 'fadeOutMs', 150, 2000, { integer: true });
    }
    if ('videoUrl' in payload) {
      next.videoUrl = validateUrl(payload.videoUrl, 'videoUrl', { allowFw: true });
    }
    if ('posterUrl' in payload) {
      next.posterUrl = validateUrl(payload.posterUrl, 'posterUrl', { allowFw: true });
    }
    if ('audioUrl' in payload) {
      const audioCheck = validateAudioUrl(payload.audioUrl);
      next.audioUrl = audioCheck.url;
    }
    if ('title' in payload) {
      next.title = validateSafeText(payload.title, 'title', 64, current.title);
      if (!next.title) {
        throw new EngineError(400, 'VALIDATION_ERROR', 'O título principal não pode ficar vazio.');
      }
    }
    if ('subtitle' in payload) {
      next.subtitle = validateSafeText(payload.subtitle, 'subtitle', 120, current.subtitle);
    }
    if ('tipText' in payload) {
      next.tipText = validateSafeText(payload.tipText, 'tipText', 180, current.tipText);
    }
    if ('websiteNoticeTitle' in payload) {
      next.websiteNoticeTitle = validateSafeText(payload.websiteNoticeTitle, 'websiteNoticeTitle', 80, current.websiteNoticeTitle);
    }
    if ('websiteNoticeBody' in payload) {
      next.websiteNoticeBody = validateSafeText(payload.websiteNoticeBody, 'websiteNoticeBody', 240, current.websiteNoticeBody);
    }
    for (const idx of [1, 2, 3]) {
      const labelKey = `btn${idx}Label`;
      const urlKey = `btn${idx}Url`;
      if (labelKey in payload) {
        next[labelKey] = validateSafeText(payload[labelKey], labelKey, 40, current[labelKey]);
      }
      if (urlKey in payload) {
        next[urlKey] = validateUrl(payload[urlKey], urlKey, { allowFw: false });
      }
    }

    atomicWriteJson(overridePath, next);
    const youtubeVideoId = extractYoutubeVideoId(String(next.audioUrl || ''));
    const stat = fs.statSync(overridePath);

    return {
      config: next,
      overrideExists: true,
      overrideFile: LOADING_OVERRIDE_FILENAME,
      hotReloadSeconds: LOADING_HOT_RELOAD_SECONDS,
      youtubeVideoId,
      updatedAt: stat.mtime.toISOString(),
      videos: listVideos(String(next.videoUrl || '')),
    };
  }

  async function saveUploadedVideo(streamOrBuffer, originalName, _actor = null) {
    ensureVideosDir();
    const { filename, ext } = sanitizeVideoFilename(originalName);
    const resolvedDir = path.resolve(videosDir);
    const targetPath = path.resolve(resolvedDir, filename);
    if (!targetPath.startsWith(`${resolvedDir}${path.sep}`)) {
      throw new EngineError(400, 'INVALID_PATH', 'Caminho de destino inválido.');
    }

    const tmpPath = path.join(
      resolvedDir,
      `.${filename}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`,
    );

    if (Buffer.isBuffer(streamOrBuffer)) {
      if (streamOrBuffer.length === 0) {
        throw new EngineError(400, 'EMPTY_FILE', 'O arquivo de vídeo está vazio.');
      }
      if (streamOrBuffer.length > maxVideoBytes) {
        throw new EngineError(
          413,
          'VIDEO_TOO_LARGE',
          `Arquivo excede o limite máximo de ${Math.round(maxVideoBytes / (1024 * 1024))} MB.`,
        );
      }
      if (!validateVideoMagicBytes(streamOrBuffer.subarray(0, 16), ext)) {
        throw new EngineError(
          400,
          'INVALID_VIDEO_SIGNATURE',
          `Assinatura binária inválida para arquivo ${ext}. Envie um vídeo ${ext} válido.`,
        );
      }

      let fd;
      try {
        fd = fs.openSync(tmpPath, 'w', 0o644);
        fs.writeFileSync(fd, streamOrBuffer);
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fd = undefined;
        fs.renameSync(tmpPath, targetPath);
      } catch (err) {
        if (fd !== undefined) {
          try { fs.closeSync(fd); } catch { /* ignore */ }
        }
        safeUnlink(tmpPath);
        throw err;
      }

      return {
        filename,
        sizeBytes: streamOrBuffer.length,
        url: `${VIDEO_FW_PREFIX}${filename}`,
      };
    }

    if (!streamOrBuffer || typeof streamOrBuffer[Symbol.asyncIterator] !== 'function') {
      throw new EngineError(400, 'INVALID_STREAM', 'Stream ou Buffer de vídeo inválido.');
    }

    const source = streamOrBuffer instanceof Readable ? streamOrBuffer : streamOrBuffer;
    const headerChunks = [];
    let headerBytes = 0;
    let headerChecked = false;
    let totalBytes = 0;
    let writeStream = null;

    try {
      for await (const rawChunk of source) {
        const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
        if (chunk.length === 0) continue;

        totalBytes += chunk.length;
        if (totalBytes > maxVideoBytes) {
          throw new EngineError(
            413,
            'VIDEO_TOO_LARGE',
            `Arquivo excede o limite máximo de ${Math.round(maxVideoBytes / (1024 * 1024))} MB.`,
          );
        }

        if (!headerChecked) {
          headerChunks.push(chunk);
          headerBytes += chunk.length;
          if (headerBytes >= 16) {
            const headerBuf = Buffer.concat(headerChunks);
            if (!validateVideoMagicBytes(headerBuf.subarray(0, 16), ext)) {
              throw new EngineError(
                400,
                'INVALID_VIDEO_SIGNATURE',
                `Assinatura binária inválida para arquivo ${ext}. Envie um vídeo ${ext} válido.`,
              );
            }
            headerChecked = true;
            writeStream = fs.createWriteStream(tmpPath, { mode: 0o644 });
            await writeChunk(writeStream, headerBuf);
            headerChunks.length = 0;
          }
        } else {
          await writeChunk(writeStream, chunk);
        }
      }

      if (totalBytes === 0) {
        throw new EngineError(400, 'EMPTY_FILE', 'O arquivo de vídeo está vazio.');
      }

      if (!headerChecked) {
        const headerBuf = Buffer.concat(headerChunks);
        if (!validateVideoMagicBytes(headerBuf, ext)) {
          throw new EngineError(
            400,
            'INVALID_VIDEO_SIGNATURE',
            `Assinatura binária inválida para arquivo ${ext}. Envie um vídeo ${ext} válido.`,
          );
        }
        writeStream = fs.createWriteStream(tmpPath, { mode: 0o644 });
        await writeChunk(writeStream, headerBuf);
      }

      await finishWriteStream(writeStream);
      writeStream = null;

      // Garantir fsync antes do rename atômico ('r+' evita EPERM no Windows)
      const fd = fs.openSync(tmpPath, 'r+');
      try {
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }

      fs.renameSync(tmpPath, targetPath);

      return {
        filename,
        sizeBytes: totalBytes,
        url: `${VIDEO_FW_PREFIX}${filename}`,
      };
    } catch (err) {
      if (writeStream) {
        try { writeStream.destroy(); } catch { /* ignore */ }
      }
      safeUnlink(tmpPath);
      throw err;
    }
  }

  function deleteVideo(rawFilename) {
    ensureVideosDir();
    if (typeof rawFilename !== 'string') {
      throw new EngineError(400, 'INVALID_FILENAME', 'Nome de vídeo inválido.');
    }
    const trimmed = rawFilename.trim();
    if (
      !trimmed ||
      trimmed.includes('..') ||
      trimmed.includes('/') ||
      trimmed.includes('\\') ||
      CONTROL_CHAR_RE.test(trimmed) ||
      !SAFE_BASENAME_RE.test(trimmed)
    ) {
      throw new EngineError(400, 'INVALID_FILENAME', 'Nome de vídeo inválido ou tentativa de path traversal detectada.');
    }

    const ext = path.posix.extname(trimmed).toLowerCase();
    if (!VIDEO_EXT_SET.has(ext)) {
      throw new EngineError(400, 'INVALID_VIDEO_EXTENSION', 'Apenas vídeos .mp4 e .webm podem ser removidos.');
    }

    const resolvedDir = path.resolve(videosDir);
    const targetPath = path.resolve(resolvedDir, trimmed);
    if (!targetPath.startsWith(`${resolvedDir}${path.sep}`)) {
      throw new EngineError(403, 'PATH_TRAVERSAL', 'Caminho fora do diretório de vídeos.');
    }
    if (!fs.existsSync(targetPath)) {
      throw new EngineError(404, 'VIDEO_NOT_FOUND', `Vídeo "${trimmed}" não encontrado.`);
    }

    const realDir = fs.realpathSync(resolvedDir);
    const realTarget = fs.realpathSync(targetPath);
    if (!realTarget.startsWith(`${realDir}${path.sep}`) || !fs.statSync(realTarget).isFile()) {
      throw new EngineError(403, 'PATH_TRAVERSAL', 'Caminho real fora do diretório permitido.');
    }

    fs.unlinkSync(realTarget);
    return { deleted: true, filename: trimmed };
  }

  async function saveUploadedAsset(streamOrBuffer, originalName, options = {}) {
    const { filename, ext, kind } = sanitizeAssetFilename(originalName);
    const isVideo = kind === 'video';
    const targetDir = isVideo
      ? ensureVideosDir()
      : path.join(resolvedServerRoot, 'resources', 'viccs-loading', 'ui', 'assets', 'media');
    fs.mkdirSync(targetDir, { recursive: true });

    const fwPrefix = isVideo ? VIDEO_FW_PREFIX : MEDIA_FW_PREFIX;
    const resolvedDir = path.resolve(targetDir);
    const targetPath = path.resolve(resolvedDir, filename);
    if (!targetPath.startsWith(`${resolvedDir}${path.sep}`)) {
      throw new EngineError(400, 'INVALID_PATH', 'Caminho de destino inválido.');
    }

    const tmpPath = path.join(
      resolvedDir,
      `.${filename}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`,
    );

    let totalBytes = 0;

    if (Buffer.isBuffer(streamOrBuffer)) {
      if (streamOrBuffer.length === 0) {
        throw new EngineError(400, 'EMPTY_FILE', 'O arquivo está vazio.');
      }
      if (streamOrBuffer.length > maxVideoBytes) {
        throw new EngineError(
          413,
          'ASSET_TOO_LARGE',
          `Arquivo excede o limite máximo de ${Math.round(maxVideoBytes / (1024 * 1024))} MB.`,
        );
      }
      if (!validateAssetMagicBytes(streamOrBuffer.subarray(0, 16), ext)) {
        throw new EngineError(
          400,
          'INVALID_ASSET_SIGNATURE',
          `Assinatura binária inválida para arquivo ${ext}.`,
        );
      }
      let fd;
      try {
        fd = fs.openSync(tmpPath, 'w', 0o644);
        fs.writeFileSync(fd, streamOrBuffer);
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fd = undefined;
        fs.renameSync(tmpPath, targetPath);
      } catch (err) {
        if (fd !== undefined) {
          try { fs.closeSync(fd); } catch { /* ignore */ }
        }
        safeUnlink(tmpPath);
        throw err;
      }
      totalBytes = streamOrBuffer.length;
    } else if (streamOrBuffer && typeof streamOrBuffer[Symbol.asyncIterator] === 'function') {
      const source = streamOrBuffer instanceof Readable ? streamOrBuffer : streamOrBuffer;
      const headerChunks = [];
      let headerBytes = 0;
      let headerChecked = false;
      let writeStream = null;
      try {
        for await (const rawChunk of source) {
          const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
          if (chunk.length === 0) continue;
          totalBytes += chunk.length;
          if (totalBytes > maxVideoBytes) {
            throw new EngineError(
              413,
              'ASSET_TOO_LARGE',
              `Arquivo excede o limite máximo de ${Math.round(maxVideoBytes / (1024 * 1024))} MB.`,
            );
          }
          if (!headerChecked) {
            headerChunks.push(chunk);
            headerBytes += chunk.length;
            if (headerBytes >= 16) {
              const headerBuf = Buffer.concat(headerChunks);
              if (!validateAssetMagicBytes(headerBuf.subarray(0, 16), ext)) {
                throw new EngineError(400, 'INVALID_ASSET_SIGNATURE', `Assinatura binária inválida para arquivo ${ext}.`);
              }
              headerChecked = true;
              writeStream = fs.createWriteStream(tmpPath, { mode: 0o644 });
              await writeChunk(writeStream, headerBuf);
              headerChunks.length = 0;
            }
          } else {
            await writeChunk(writeStream, chunk);
          }
        }
        if (totalBytes === 0) {
          throw new EngineError(400, 'EMPTY_FILE', 'O arquivo está vazio.');
        }
        if (!headerChecked) {
          const headerBuf = Buffer.concat(headerChunks);
          if (!validateAssetMagicBytes(headerBuf, ext)) {
            throw new EngineError(400, 'INVALID_ASSET_SIGNATURE', `Assinatura binária inválida para arquivo ${ext}.`);
          }
          writeStream = fs.createWriteStream(tmpPath, { mode: 0o644 });
          await writeChunk(writeStream, headerBuf);
        }
        await finishWriteStream(writeStream);
        writeStream = null;
        const fd = fs.openSync(tmpPath, 'r+');
        try {
          fs.fsyncSync(fd);
        } finally {
          fs.closeSync(fd);
        }
        fs.renameSync(tmpPath, targetPath);
      } catch (err) {
        if (writeStream) {
          try { writeStream.destroy(); } catch { /* ignore */ }
        }
        safeUnlink(tmpPath);
        throw err;
      }
    } else {
      throw new EngineError(400, 'INVALID_STREAM', 'Stream ou Buffer de arquivo inválido.');
    }

    const url = `${fwPrefix}${filename}`;
    const targetField = typeof options?.targetField === 'string' ? options.targetField.trim() : '';
    let autoApplied = false;
    let updatedState = null;

    if (targetField && TARGET_AUTO_APPLY_FIELDS.has(targetField)) {
      updatedState = updateConfig({ [targetField]: url });
      autoApplied = true;
    }

    return {
      filename,
      sizeBytes: totalBytes,
      url,
      kind,
      autoApplied,
      ...(updatedState ? { configState: updatedState } : {}),
    };
  }

  return {
    getConfig,
    updateConfig,
    listVideos,
    saveUploadedVideo,
    saveUploadedAsset,
    deleteVideo,
    extractYoutubeVideoId,
    videosDir: path.resolve(videosDir),
    overridePath,
    defaultPath,
  };
}

function writeChunk(stream, buffer) {
  return new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    stream.once('error', onError);
    const ok = stream.write(buffer, (err) => {
      stream.removeListener('error', onError);
      if (err) reject(err);
    });
    if (ok) {
      stream.removeListener('error', onError);
      resolve();
    } else {
      stream.once('drain', () => {
        stream.removeListener('error', onError);
        resolve();
      });
    }
  });
}

function finishWriteStream(stream) {
  return new Promise((resolve, reject) => {
    stream.once('error', reject);
    stream.once('finish', resolve);
    stream.end();
  });
}
