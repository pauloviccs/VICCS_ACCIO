// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Fila Invisível Pós-Carregamento
// Arquivo: server/queueService.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function tryRequire(id) {
    try {
        return require(id);
    } catch (_) {
        return null;
    }
}

const builtinFs = tryRequire('fs');
const builtinPath = tryRequire('path');
const bundledDefaultConfig = tryRequire('../config/queue.default.json') || {
    enabled: true,
    minLoadScreenMs: 8000,
    entryIntervalMs: 1500,
    maxWaitMs: 45000,
    roles: [
        { id: 'founder', name: 'Fundador', priority: 100, color: '#F5D276', enabled: true },
        { id: 'staff', name: 'Staff', priority: 80, color: '#D89B35', enabled: true },
        { id: 'vip', name: 'VIP', priority: 50, color: '#7C3AED', enabled: true },
        { id: 'default', name: 'Padrão', priority: 0, color: '#8C7F73', enabled: true },
    ],
    assignments: [],
};

const QUEUE_OVERRIDE_FILE = 'viccs-loading-queue.json';
const DEFAULT_WATCH_INTERVAL_MS = 5000;
const DEFAULT_TICK_INTERVAL_MS = 250;
const IDENTITY_FIELDS = ['discordId', 'accountId', 'characterId', 'id', 'guid', 'nickname', 'name'];
const FALLBACK_DEFAULT_ROLE = {
    id: 'default',
    name: 'Padrão',
    priority: 0,
    color: '#8C7F73',
    enabled: true,
};

function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return Math.round(n);
}

function asString(value, fallback, maxLen) {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    if (maxLen && trimmed.length > maxLen) return trimmed.slice(0, maxLen);
    return trimmed;
}

function asBoolean(value, fallback) {
    if (typeof value === 'boolean') return value;
    return fallback;
}

function sanitizeColor(value, fallback) {
    const raw = asString(value, fallback, 16);
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(raw)) {
        return raw;
    }
    return fallback;
}

function sanitizeRoles(rawRoles, fallbackRoles) {
    const source = Array.isArray(rawRoles) && rawRoles.length > 0
        ? rawRoles
        : (Array.isArray(fallbackRoles) ? fallbackRoles : [FALLBACK_DEFAULT_ROLE]);

    const seen = new Set();
    const roles = [];
    for (const item of source) {
        if (!item || typeof item !== 'object') continue;
        const id = asString(item.id, '', 48).toLowerCase();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        roles.push({
            id,
            name: asString(item.name, id, 64),
            priority: clampNumber(item.priority, 0, 10000, 0),
            color: sanitizeColor(item.color, FALLBACK_DEFAULT_ROLE.color),
            enabled: asBoolean(item.enabled, true),
        });
    }

    if (!seen.has('default')) {
        roles.push({ ...FALLBACK_DEFAULT_ROLE });
    }

    return roles;
}

function sanitizeAssignments(rawAssignments) {
    if (!Array.isArray(rawAssignments)) return [];
    const result = [];
    for (const item of rawAssignments) {
        if (!item || typeof item !== 'object') continue;
        const playerKey = asString(item.playerKey, '', 128);
        const roleId = asString(item.roleId, '', 48).toLowerCase();
        if (!playerKey || !roleId) continue;
        result.push({
            playerKey,
            label: asString(item.label, '', 80),
            roleId,
            assignedAt: asString(item.assignedAt, '', 64),
        });
    }
    return result;
}

function mergeQueueConfig(baseConfig, overrideConfig) {
    const base = baseConfig && typeof baseConfig === 'object' ? baseConfig : bundledDefaultConfig;
    const ov = overrideConfig && typeof overrideConfig === 'object' ? overrideConfig : {};

    const defaultRoles = sanitizeRoles(base.roles, [FALLBACK_DEFAULT_ROLE]);
    const defaultMinLoad = clampNumber(base.minLoadScreenMs, 0, 60000, 8000);
    const defaultInterval = clampNumber(base.entryIntervalMs, 0, 30000, 1500);
    const defaultMaxWait = clampNumber(base.maxWaitMs, 0, 300000, 45000);

    return {
        enabled: asBoolean(ov.enabled, asBoolean(base.enabled, true)),
        minLoadScreenMs: clampNumber(ov.minLoadScreenMs, 0, 60000, defaultMinLoad),
        entryIntervalMs: clampNumber(ov.entryIntervalMs, 0, 30000, defaultInterval),
        maxWaitMs: clampNumber(ov.maxWaitMs, 0, 300000, defaultMaxWait),
        roles: Array.isArray(ov.roles) && ov.roles.length > 0
            ? sanitizeRoles(ov.roles, defaultRoles)
            : defaultRoles.map((r) => ({ ...r })),
        assignments: Array.isArray(ov.assignments)
            ? sanitizeAssignments(ov.assignments)
            : sanitizeAssignments(base.assignments),
    };
}

function getPlayerMapKey(player) {
    if (!player || typeof player !== 'object') return null;
    for (const field of ['id', 'guid', 'accountId', 'characterId', 'discordId', 'nickname', 'name']) {
        const val = player[field];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
            return String(val).trim();
        }
    }
    return null;
}

function extractPlayerIdentityKeys(player) {
    const keys = new Set();
    if (!player || typeof player !== 'object') return keys;
    for (const field of IDENTITY_FIELDS) {
        const val = player[field];
        if (val !== undefined && val !== null) {
            const norm = String(val).trim().toLowerCase();
            if (norm) keys.add(norm);
        }
    }
    return keys;
}

function resolvePlayerRole(player, config) {
    const roles = Array.isArray(config?.roles) ? config.roles : [FALLBACK_DEFAULT_ROLE];
    const activeRoles = new Map();
    for (const role of roles) {
        if (!role || role.enabled === false) continue;
        const id = String(role.id || '').trim().toLowerCase();
        if (id) activeRoles.set(id, role);
    }

    const fallbackRole = activeRoles.get('default') || { ...FALLBACK_DEFAULT_ROLE };
    const candidateKeys = extractPlayerIdentityKeys(player);
    if (candidateKeys.size === 0 || !Array.isArray(config?.assignments) || config.assignments.length === 0) {
        return { ...fallbackRole };
    }

    let best = null;
    for (const assignment of config.assignments) {
        if (!assignment || typeof assignment !== 'object') continue;
        const targetKey = String(assignment.playerKey || '').trim().toLowerCase();
        if (!targetKey || !candidateKeys.has(targetKey)) continue;
        const roleId = String(assignment.roleId || '').trim().toLowerCase();
        const role = activeRoles.get(roleId);
        if (!role) continue;
        if (!best || role.priority > best.priority) {
            best = role;
        }
    }

    return best ? { ...best } : { ...fallbackRole };
}

function resolveDefaultOverridesDir(pathMod) {
    if (!pathMod || typeof pathMod.resolve !== 'function') return null;
    if (typeof __dirname === 'string' && __dirname) {
        return pathMod.resolve(__dirname, '../../..', 'data', 'overrides');
    }
    return null;
}

function cloneConfig(cfg) {
    return {
        enabled: cfg.enabled,
        minLoadScreenMs: cfg.minLoadScreenMs,
        entryIntervalMs: cfg.entryIntervalMs,
        maxWaitMs: cfg.maxWaitMs,
        roles: cfg.roles.map((r) => ({ ...r })),
        assignments: cfg.assignments.map((a) => ({ ...a })),
    };
}

function createQueueService(options = {}) {
    const fsMod = options.fs !== undefined ? options.fs : builtinFs;
    const pathMod = options.path !== undefined ? options.path : builtinPath;
    const baseConfig = options.defaultConfig || bundledDefaultConfig;
    const overridesDir = options.overridesDir !== undefined
        ? options.overridesDir
        : resolveDefaultOverridesDir(pathMod);
    const overrideFile = options.overrideFile || QUEUE_OVERRIDE_FILE;
    const overridePath = (overridesDir && pathMod && typeof pathMod.join === 'function')
        ? pathMod.join(overridesDir, overrideFile)
        : null;
    const watchIntervalMs = clampNumber(options.watchIntervalMs, 100, 60000, DEFAULT_WATCH_INTERVAL_MS);
    const tickIntervalMs = clampNumber(options.tickIntervalMs, 50, 5000, DEFAULT_TICK_INTERVAL_MS);
    const onRelease = typeof options.onRelease === 'function' ? options.onRelease : () => {};
    const logger = options.logger || console;
    const now = typeof options.now === 'function' ? options.now : () => Date.now();
    const setIntervalFn = typeof options.setIntervalFn === 'function'
        ? options.setIntervalFn
        : (typeof setInterval === 'function' ? setInterval : null);
    const clearIntervalFn = typeof options.clearIntervalFn === 'function'
        ? options.clearIntervalFn
        : (typeof clearInterval === 'function' ? clearInterval : null);

    let config = mergeQueueConfig(baseConfig, null);
    let lastRawSignature = '__init__';
    let reloadCount = 0;
    let lastReloadAt = null;
    let watchTimer = null;
    let tickTimer = null;
    let seqCounter = 0;
    let lastReleasedAt = null;

    const joinedAtMap = new Map();
    const entries = new Map();

    function refreshEntryPriorities() {
        for (const entry of entries.values()) {
            const role = resolvePlayerRole(entry.player, config);
            entry.priority = role.priority;
            entry.roleId = role.id;
        }
    }

    function loadConfig(force = false) {
        let signature = '__missing__';
        let rawOverride = null;

        if (overridePath && fsMod && typeof fsMod.existsSync === 'function' && typeof fsMod.readFileSync === 'function') {
            try {
                if (fsMod.existsSync(overridePath)) {
                    const text = fsMod.readFileSync(overridePath, 'utf8');
                    signature = `file:${text}`;
                    if (!force && signature === lastRawSignature) {
                        return { reloaded: false, config: cloneConfig(config) };
                    }
                    const parsed = JSON.parse(text);
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                        rawOverride = parsed;
                    } else {
                        logger.warn?.(`Override inválido em ${overrideFile}: esperado objeto JSON.`);
                        return { reloaded: false, config: cloneConfig(config) };
                    }
                }
            } catch (error) {
                logger.warn?.(`Falha ao ler ${overrideFile}: ${error instanceof Error ? error.message : String(error)}`);
                return { reloaded: false, config: cloneConfig(config) };
            }
        }

        if (!force && signature === lastRawSignature) {
            return { reloaded: false, config: cloneConfig(config) };
        }

        const wasInitialized = lastRawSignature !== '__init__';
        lastRawSignature = signature;
        config = mergeQueueConfig(baseConfig, rawOverride);
        refreshEntryPriorities();

        if (wasInitialized) {
            reloadCount += 1;
            lastReloadAt = new Date(now()).toISOString();
            logger.info?.(`Hot-reload ${overrideFile} aplicado (enabled=${config.enabled}, roles=${config.roles.length}, assignments=${config.assignments.length}).`);
        }

        return { reloaded: true, config: cloneConfig(config) };
    }

    function invokeRelease(entry, ts, forced, reasonOverride) {
        const meta = {
            reason: reasonOverride || entry.reason || 'loadingFinished',
            forced: Boolean(forced),
            roleId: entry.roleId,
            priority: entry.priority,
            waitedMs: Math.max(0, ts - entry.enqueuedAt),
            loadScreenMs: Math.max(0, ts - entry.joinedAt),
        };
        try {
            onRelease(entry.player, meta);
        } catch (error) {
            logger.warn?.(`Falha ao liberar jogador da fila: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    function sortEntries() {
        return Array.from(entries.values()).sort((a, b) => {
            if (b.priority !== a.priority) return b.priority - a.priority;
            if (a.enqueuedAt !== b.enqueuedAt) return a.enqueuedAt - b.enqueuedAt;
            return a.seq - b.seq;
        });
    }

    function pruneDisconnected() {
        for (const [key, entry] of entries.entries()) {
            if (!entry.player || entry.player.connected === false) {
                entries.delete(key);
                joinedAtMap.delete(key);
            }
        }
    }

    function processQueue(timestamp) {
        const ts = Number.isFinite(timestamp) ? timestamp : now();
        pruneDisconnected();
        if (entries.size === 0) return null;

        const sorted = sortEntries();

        // Fallback anti-trava: nunca prende jogador acima de maxWaitMs
        const timedOut = sorted.find((entry) => (ts - entry.enqueuedAt) >= config.maxWaitMs);
        if (timedOut) {
            entries.delete(timedOut.key);
            joinedAtMap.delete(timedOut.key);
            lastReleasedAt = ts;
            invokeRelease(timedOut, ts, true);
            return timedOut.player;
        }

        // Ritmo estrito: no máximo 1 liberação por entryIntervalMs
        if (lastReleasedAt !== null && (ts - lastReleasedAt) < config.entryIntervalMs) {
            return null;
        }

        // Libera o primeiro na ordem indiana que já completou minLoadScreenMs
        const ready = sorted.find((entry) => (ts - entry.joinedAt) >= config.minLoadScreenMs);
        if (!ready) return null;

        entries.delete(ready.key);
        joinedAtMap.delete(ready.key);
        lastReleasedAt = ts;
        invokeRelease(ready, ts, false);
        return ready.player;
    }

    function recordJoin(player, timestamp) {
        const key = getPlayerMapKey(player);
        if (!key) return null;
        const ts = Number.isFinite(timestamp) ? timestamp : now();
        joinedAtMap.set(key, ts);
        return ts;
    }

    function ensureJoin(player, timestamp) {
        const key = getPlayerMapKey(player);
        if (!key) return null;
        if (joinedAtMap.has(key)) return joinedAtMap.get(key);
        return recordJoin(player, timestamp);
    }

    function enqueue(player, meta = {}) {
        const ts = Number.isFinite(meta.timestamp) ? meta.timestamp : now();
        const reason = typeof meta.reason === 'string' && meta.reason ? meta.reason : 'loadingFinished';
        const key = getPlayerMapKey(player);
        if (!key) {
            invokeRelease({ player, joinedAt: ts, enqueuedAt: ts, roleId: 'default', priority: 0, reason }, ts, false, reason);
            return { queued: false, released: true, roleId: 'default', priority: 0 };
        }

        const joinedAt = joinedAtMap.has(key) ? joinedAtMap.get(key) : ts;
        joinedAtMap.set(key, joinedAt);
        const role = resolvePlayerRole(player, config);

        if (!config.enabled) {
            entries.delete(key);
            joinedAtMap.delete(key);
            lastReleasedAt = ts;
            invokeRelease({ key, player, joinedAt, enqueuedAt: ts, roleId: role.id, priority: role.priority, reason }, ts, false, reason);
            return { queued: false, released: true, roleId: role.id, priority: role.priority };
        }

        const existing = entries.get(key);
        if (existing) {
            existing.player = player;
            existing.priority = role.priority;
            existing.roleId = role.id;
            if (reason === 'loadingFinished') existing.reason = reason;
        } else {
            entries.set(key, {
                key,
                player,
                joinedAt,
                enqueuedAt: ts,
                seq: ++seqCounter,
                priority: role.priority,
                roleId: role.id,
                reason,
            });
        }

        if (meta.deferRelease !== true) {
            const released = processQueue(ts);
            if (released && getPlayerMapKey(released) === key) {
                return { queued: false, released: true, roleId: role.id, priority: role.priority };
            }
        }

        return { queued: true, released: false, roleId: role.id, priority: role.priority };
    }

    function remove(player) {
        const key = getPlayerMapKey(player);
        if (!key) return false;
        joinedAtMap.delete(key);
        return entries.delete(key);
    }

    function has(player) {
        const key = getPlayerMapKey(player);
        if (!key) return false;
        return entries.has(key);
    }

    function start() {
        loadConfig(true);
        if (setIntervalFn && !watchTimer) {
            watchTimer = setIntervalFn(() => {
                loadConfig(false);
            }, watchIntervalMs);
            if (watchTimer && typeof watchTimer.unref === 'function') {
                watchTimer.unref();
            }
        }
        if (setIntervalFn && !tickTimer) {
            tickTimer = setIntervalFn(() => {
                processQueue(now());
            }, tickIntervalMs);
            if (tickTimer && typeof tickTimer.unref === 'function') {
                tickTimer.unref();
            }
        }
    }

    function stop() {
        if (watchTimer && clearIntervalFn) {
            clearIntervalFn(watchTimer);
            watchTimer = null;
        }
        if (tickTimer && clearIntervalFn) {
            clearIntervalFn(tickTimer);
            tickTimer = null;
        }
    }

    function clear() {
        stop();
        entries.clear();
        joinedAtMap.clear();
        lastReleasedAt = null;
    }

    function getStatus() {
        const sorted = sortEntries();
        return {
            enabled: config.enabled,
            overrideFile,
            minLoadScreenMs: config.minLoadScreenMs,
            entryIntervalMs: config.entryIntervalMs,
            maxWaitMs: config.maxWaitMs,
            size: sorted.length,
            lastReleasedAt,
            reloadCount,
            lastReloadAt,
            roles: config.roles.map((r) => ({ ...r })),
            entries: sorted.map((entry, idx) => ({
                position: idx + 1,
                key: entry.key,
                roleId: entry.roleId,
                priority: entry.priority,
                joinedAt: entry.joinedAt,
                enqueuedAt: entry.enqueuedAt,
            })),
        };
    }

    loadConfig(true);

    return {
        loadConfig,
        recordJoin,
        ensureJoin,
        enqueue,
        processQueue,
        remove,
        has,
        size: () => entries.size,
        start,
        stop,
        clear,
        getConfig: () => cloneConfig(config),
        getStatus,
        resolveRole: (player) => resolvePlayerRole(player, config),
    };
}

module.exports = {
    QUEUE_OVERRIDE_FILE,
    DEFAULT_WATCH_INTERVAL_MS,
    IDENTITY_FIELDS,
    mergeQueueConfig,
    extractPlayerIdentityKeys,
    resolvePlayerRole,
    createQueueService,
};
