// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Loading Screen Server Controller
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
let queueDefaultConfig = null;
let createQueueService = null;
try {
    queueDefaultConfig = require('../config/queue.default.json');
} catch (_) {}
try {
    ({ createQueueService } = require('./queueService'));
} catch (_) {}

const RESOURCE_NAME = 'viccs-loading';
const RESOURCE_VERSION = '1.0.0';
const OVERRIDE_FILE = 'viccs-loading.json';
const CONFIG_EVENT = 'viccs:loading:config';
const CONFIG_REQUEST_EVENT = 'viccs:loading:config:request';
const WATCH_INTERVAL_MS = 5000;
const MANIFEST_PATH = (typeof __dirname === 'string' && __dirname)
    ? `${__dirname}/../config/balance.manifest.json`
    : 'config/balance.manifest.json';

const startedAt = Date.now();
const Hmp = Imports.get('hmp-lib');
const ViccsCore = Imports.get('viccs-core');
const logger = Hmp?.logger?.create ? Hmp.logger.create(RESOURCE_NAME) : console;

function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
}

function asString(value, fallback, maxLen) {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    if (maxLen && trimmed.length > maxLen) return trimmed.slice(0, maxLen);
    return trimmed;
}

function asBoolean(value, fallback) {
    if (typeof value === 'boolean') return value;
    return fallback;
}

function sanitizeUrl(value, fallback = '') {
    const raw = asString(value, fallback, 512);
    if (!raw) return '';
    const lower = raw.toLowerCase();
    if (
        lower.startsWith('https://') ||
        lower.startsWith('http://') ||
        lower.startsWith('fw://')
    ) {
        return raw;
    }
    return '';
}

function extractYoutubeVideoId(rawUrl) {
    const clean = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!clean) return '';
    const match = clean.match(/(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|music\.youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/i);
    if (match && match[1]) return match[1];
    if (/^[A-Za-z0-9_-]{11}$/.test(clean)) return clean;
    return '';
}

function sanitizeAudioUrl(value, fallback = '') {
    const raw = asString(value, fallback, 512);
    if (!raw) return '';
    const ytId = extractYoutubeVideoId(raw);
    if (ytId) {
        const lower = raw.toLowerCase();
        if (lower.startsWith('https://') || lower.startsWith('http://')) {
            return raw;
        }
        return `https://www.youtube.com/watch?v=${ytId}`;
    }
    return sanitizeUrl(raw, '');
}

function sanitizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        enabled: asBoolean(src.enabled, defaultConfig.enabled),
        title: asString(src.title, defaultConfig.title, 64) || defaultConfig.title,
        subtitle: asString(src.subtitle, defaultConfig.subtitle, 120),
        videoUrl: sanitizeUrl(src.videoUrl, defaultConfig.videoUrl),
        audioUrl: sanitizeAudioUrl(src.audioUrl, defaultConfig.audioUrl),
        posterUrl: sanitizeUrl(src.posterUrl, defaultConfig.posterUrl),
        audioVolume: Math.round(clampNumber(src.audioVolume, 0, 1, defaultConfig.audioVolume) * 100) / 100,
        loop: asBoolean(src.loop, defaultConfig.loop),
        muted: asBoolean(src.muted, defaultConfig.muted),
        autoPlay: asBoolean(src.autoPlay, defaultConfig.autoPlay),
        tipText: asString(src.tipText, defaultConfig.tipText, 180),
        websiteNoticeTitle: asString(src.websiteNoticeTitle, defaultConfig.websiteNoticeTitle, 80),
        websiteNoticeBody: asString(src.websiteNoticeBody, defaultConfig.websiteNoticeBody, 240),
        btn1Label: asString(src.btn1Label, defaultConfig.btn1Label, 40),
        btn1Url: sanitizeUrl(src.btn1Url, defaultConfig.btn1Url),
        btn2Label: asString(src.btn2Label, defaultConfig.btn2Label, 40),
        btn2Url: sanitizeUrl(src.btn2Url, defaultConfig.btn2Url),
        btn3Label: asString(src.btn3Label, defaultConfig.btn3Label, 40),
        btn3Url: sanitizeUrl(src.btn3Url, defaultConfig.btn3Url),
        minDisplayMs: Math.round(clampNumber(src.minDisplayMs, 0, 15000, defaultConfig.minDisplayMs)),
        fadeOutMs: Math.round(clampNumber(src.fadeOutMs, 150, 2000, defaultConfig.fadeOutMs)),
    };
}

let balanceManifest = null;
try {
    if (ViccsCore?.balance?.loadManifest) {
        balanceManifest = ViccsCore.balance.loadManifest(MANIFEST_PATH);
    }
} catch (error) {
    logger.warn?.(`Manifesto indisponível em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
}

function loadEffectiveConfig() {
    let baseLoaded = defaultConfig;
    try {
        if (ViccsCore?.config?.load) {
            baseLoaded = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
        }
    } catch (error) {
        logger.warn?.(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    }

    try {
        if (balanceManifest && ViccsCore?.balance?.loadWithManifest) {
            const resolved = ViccsCore.balance.loadWithManifest({
                manifest: balanceManifest,
                defaultConfig: baseLoaded,
            });
            if (resolved && resolved.effective) {
                return sanitizeConfig(resolved.effective);
            }
        }
    } catch (error) {
        logger.warn?.(`Fallback de override em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    }

    return sanitizeConfig(baseLoaded);
}

let currentConfig = loadEffectiveConfig();
let reloadCount = 0;
let lastReloadAt = null;
let overrideWatcher = null;
const PROGRESS_EVENT = 'viccs:loading:progress';
const CLOSE_EVENT = 'viccs:loading:close';
const WORLD_READY_FALLBACK_CLOSE_MS = 12000;
const playerCloseTimers = new Map();
const playerJoinTimes = new Map();

const overridesDirResolved = typeof ViccsCore?.balance?.resolveOverridesDir === 'function'
    ? ViccsCore.balance.resolveOverridesDir()
    : undefined;

const queueService = typeof createQueueService === 'function'
    ? createQueueService({
        defaultConfig: queueDefaultConfig || undefined,
        overridesDir: overridesDirResolved,
        watchIntervalMs: WATCH_INTERVAL_MS,
        logger,
        now: () => Date.now(),
        ...(typeof setInterval === 'function' ? { setIntervalFn: setInterval } : {}),
        ...(typeof clearInterval === 'function' ? { clearIntervalFn: clearInterval } : {}),
        onRelease: (player, meta) => {
            releasePlayerToWorld(player, meta?.reason || 'loadingFinished');
        },
    })
    : null;

function getPlayerKey(player) {
    if (!player) return null;
    if (player.id !== undefined && player.id !== null) return String(player.id);
    if (player.guid !== undefined && player.guid !== null) return String(player.guid);
    return null;
}

function clearPlayerCloseTimer(player) {
    const key = getPlayerKey(player);
    if (!key) return;
    const timer = playerCloseTimers.get(key);
    if (timer) {
        clearTimeout(timer);
        playerCloseTimers.delete(key);
    }
}

function clearAllPlayerCloseTimers() {
    for (const timer of playerCloseTimers.values()) {
        clearTimeout(timer);
    }
    playerCloseTimers.clear();
}

function emitEventToPlayer(player, eventName, payload) {
    if (!player || player.connected === false) return;
    const raw = JSON.stringify(payload || {});
    try {
        if (typeof player.emit === 'function') {
            player.emit(eventName, raw);
        }
    } catch (error) {
        logger.warn?.(`Falha ao enviar ${eventName}: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function getPublicConfig() {
    return { ...currentConfig };
}

function emitConfigToPlayer(player) {
    emitEventToPlayer(player, CONFIG_EVENT, getPublicConfig());
}

function broadcastConfig() {
    const all = typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function'
        ? PlayerManager.getAll()
        : [];
    if (!Array.isArray(all)) return;
    for (const player of all) {
        emitConfigToPlayer(player);
    }
}

function reloadConfigFromOverride() {
    currentConfig = loadEffectiveConfig();
    reloadCount += 1;
    lastReloadAt = new Date().toISOString();
    logger.info?.(`Hot-reload ${OVERRIDE_FILE} aplicado (enabled=${currentConfig.enabled}, video=${currentConfig.videoUrl ? 'custom' : 'fallback'}).`);
    broadcastConfig();
    try {
        Events.emit('viccs:loading:configReloaded', {
            config: getPublicConfig(),
            reloadCount,
            timestamp: Date.now(),
        });
    } catch (_) {}
    return getPublicConfig();
}

function startOverrideWatcher() {
    if (overrideWatcher || !ViccsCore?.balance?.createOverrideWatcher) return;
    const overridesDir = typeof ViccsCore.balance.resolveOverridesDir === 'function'
        ? ViccsCore.balance.resolveOverridesDir()
        : undefined;
    overrideWatcher = ViccsCore.balance.createOverrideWatcher({
        overridesDir,
        overrideFile: OVERRIDE_FILE,
        intervalMs: WATCH_INTERVAL_MS,
        ...(balanceManifest ? { manifest: balanceManifest } : { allowlist: [OVERRIDE_FILE] }),
        onReload: () => {
            reloadConfigFromOverride();
        },
    });
    overrideWatcher.start();
}

function stopOverrideWatcher() {
    if (!overrideWatcher) return;
    try { overrideWatcher.stop(); } catch (_) {}
    overrideWatcher = null;
}

function releasePlayerToWorld(player, reason) {
    if (!player || player.connected === false) return;
    emitEventToPlayer(player, PROGRESS_EVENT, {
        percent: 100,
        status: 'Bem-vindo a Hogwarts',
    });
    emitEventToPlayer(player, CLOSE_EVENT, {
        fadeOutMs: currentConfig.fadeOutMs,
        reason: reason || 'loadingFinished',
    });
}

function recordPlayerJoin(player) {
    const key = getPlayerKey(player);
    const ts = Date.now();
    if (key) playerJoinTimes.set(key, ts);
    if (queueService) queueService.recordJoin(player, ts);
}

function ensurePlayerJoin(player) {
    const key = getPlayerKey(player);
    const ts = Date.now();
    if (key && !playerJoinTimes.has(key)) playerJoinTimes.set(key, ts);
    if (queueService) queueService.ensureJoin(player, key ? playerJoinTimes.get(key) : ts);
}

function enqueuePlayerRelease(player, reason) {
    if (!player || player.connected === false) return;
    ensurePlayerJoin(player);
    if (queueService) {
        queueService.enqueue(player, { reason });
        return;
    }
    releasePlayerToWorld(player, reason);
}

Events.on('playerJoin', (player) => {
    clearPlayerCloseTimer(player);
    recordPlayerJoin(player);
    emitConfigToPlayer(player);
});

Events.on(CONFIG_REQUEST_EVENT, (player) => {
    emitConfigToPlayer(player);
});

Events.on('worldReady', (player) => {
    if (!player) return;
    ensurePlayerJoin(player);
    emitEventToPlayer(player, PROGRESS_EVENT, {
        percent: 85,
        status: 'Preparando o castelo...',
    });
    const key = getPlayerKey(player);
    if (key && typeof setTimeout === 'function') {
        clearPlayerCloseTimer(player);
        const timer = setTimeout(() => {
            playerCloseTimers.delete(key);
            enqueuePlayerRelease(player, 'worldReady_fallback');
        }, WORLD_READY_FALLBACK_CLOSE_MS);
        playerCloseTimers.set(key, timer);
    }
});

Events.on('loadingFinished', (player) => {
    if (!player) return;
    clearPlayerCloseTimer(player);
    enqueuePlayerRelease(player, 'loadingFinished');
});

Events.on('playerDisconnect', (player) => {
    clearPlayerCloseTimer(player);
    const key = getPlayerKey(player);
    if (key) playerJoinTimes.delete(key);
    if (queueService) queueService.remove(player);
});

Events.on('resourceStop', (resourceName) => {
    if (resourceName && resourceName !== RESOURCE_NAME) return;
    clearAllPlayerCloseTimers();
    playerJoinTimes.clear();
    if (queueService) queueService.stop();
    stopOverrideWatcher();
});

startOverrideWatcher();
if (queueService) queueService.start();

function getConfig() {
    return getPublicConfig();
}

function getQueueStatus() {
    if (!queueService) {
        return {
            enabled: false,
            size: 0,
            reloadCount: 0,
            lastReloadAt: null,
            entries: [],
        };
    }
    return queueService.getStatus();
}

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: currentConfig.enabled,
        hasVideo: Boolean(currentConfig.videoUrl),
        hasAudio: Boolean(currentConfig.audioUrl),
        hasPoster: Boolean(currentConfig.posterUrl),
        reloadCount,
        lastReloadAt,
        uptimeMs: Math.max(0, Date.now() - startedAt),
    };
}

if (typeof Exports !== 'undefined' && typeof Exports.register === 'function') {
    Exports.register('getConfig', getConfig);
    Exports.register('status', status);
    Exports.register('getQueueStatus', getQueueStatus);
}

logger.info?.(`${RESOURCE_NAME} v${RESOURCE_VERSION} pronto (hot-reload ${OVERRIDE_FILE} a cada ${WATCH_INTERVAL_MS}ms).`);
