// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Shared UI Server API (Audio Fix, Fade & Magic Eye)
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const defaultSeatingConfig = require('../config/seating.default.json');
const defaultInventoryGridConfig = require('../config/inventory-grid.default.json');
const defaultWorldMapsConfig = require('../config/worldmaps.default.json');
const WorldMapProjection = require('../ui/worldmap/projection');
const {
    createInventoryGridService,
} = require('./inventory-grid-service');
const {
    createRadialService,
} = require('./radial-service');
const {
    createCrosshairService,
} = require('./crosshair-service');
const {
    createHubService,
} = require('./hub-snapshot');
const {
    buildSeatingEyeCandidates,
    SeatingOccupancyTracker,
} = require('./seating');
const {
    createVoiceController,
} = require('./voice');
const {
    resolveHouseTheme,
    normalizeParchmentPayload,
    resolveAudioCue,
    collectNearbyInteractions,
    buildWizardEyeActions,
    PERSONAL_SERVICE_TARGETS,
    evaluateEyeTarget,
    selectMagicEyeTarget,
    buildPlayerBookPayload,
    buildHudPayload,
    buildHudConfigPayload,
    buildLogoutConfigPayload,
    HUD_LAYOUT_MAX_SLOTS,
    normalizeHudSlotName,
    normalizeHudLayout,
    normalizeEquipmentRequest,
} = require('./service');
const { createDatabase } = require('./database');
const { hasWand } = require('./wand-guard');
const { createStudentJourneyService } = require('./student-journey-service');
const { createKeybindService } = require('./keybind-service');
const { createWorldMapBridge } = require('./worldmap-bridge');
const { createWorldDropService, normalizeWorldDropPrefs, DEFAULT_WORLD_DROP_PREFS } = require('./world-drop-service');
const { createLootFeedbackService } = require('./loot-feedback-service');
const { HL_COLLECTIBLES } = require('./hl-collectibles');
const { applyWearableItem, buildMergedEquipmentSnapshot } = require('./gear-link-service');

const RESOURCE_NAME = 'viccs-ui';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const HmpUI = Imports.get('hmp-ui');
const ViccsCore = Imports.get('viccs-core');
const logger = Hmp.logger.create(RESOURCE_NAME);

let config;
try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (error) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}

let seatingConfig;
try {
    seatingConfig = ViccsCore.config.load('viccs-seating', defaultSeatingConfig);
} catch (error) {
    logger.warn(`Fallback de config em viccs-seating: ${error instanceof Error ? error.message : String(error)}`);
    seatingConfig = defaultSeatingConfig;
}

let worldMapsConfig;
try {
    worldMapsConfig = ViccsCore.config.load('viccs-worldmaps', defaultWorldMapsConfig);
} catch (error) {
    logger.warn(`Fallback de config em viccs-worldmaps: ${error instanceof Error ? error.message : String(error)}`);
    worldMapsConfig = defaultWorldMapsConfig;
}
WorldMapProjection.configure(worldMapsConfig);

const eyeRateLimiter = Hmp.rateLimit.create({ limit: 8, windowMs: 1000 });
const eyeScanLimiter = Hmp.rateLimit.create({ limit: 12, windowMs: 1000 });
const bookRateLimiter = Hmp.rateLimit.create({ limit: 6, windowMs: 1000 });
const equipmentRateLimiter = Hmp.rateLimit.create({ limit: 2, windowMs: 1000 });
const activeAudioHandles = new Map();
const eyeTargetProviders = new Map();
const bookPageProviders = new Map();
const openBookPlayers = new Map();
const pendingHubPushTimers = new Map();
const pendingLogoutKicks = new Map();
const seatingTracker = new SeatingOccupancyTracker();
const RESTED_LOGOUT_META_KEY = 'viccs:restedLogoutState';
const MAX_MUTED_NATIVE_AUDIO_EVENTS = 64;
const DEFAULT_MUTED_NATIVE_AUDIO_EVENTS = Object.freeze([
    'Nurturing_Brewing_CompleteBrewing_Play',
    'Nurturing_Brewing_CauldronSpawn_Play',
]);
let lastAppliedMutedNativeEvents = [];

function buildMutedNativeAudioEventsList(cfg = config) {
    const out = [];
    const seen = new Set();
    const sources = [
        ...DEFAULT_MUTED_NATIVE_AUDIO_EVENTS,
        ...(Array.isArray(cfg?.audio?.mutedNativeEvents) ? cfg.audio.mutedNativeEvents : []),
    ];
    for (const raw of sources) {
        const clean = String(raw ?? '').trim();
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        out.push(lower);
        if (out.length >= MAX_MUTED_NATIVE_AUDIO_EVENTS) break;
    }
    return out;
}

function applyServerMutedNativeEvents() {
    if (typeof Audio === 'undefined' || typeof Audio.setMutedEvents !== 'function') return false;
    const list = buildMutedNativeAudioEventsList(config);
    try {
        const applied = Audio.setMutedEvents(list);
        lastAppliedMutedNativeEvents = Array.isArray(applied) ? [...applied] : [...list];
        return true;
    } catch (err) {
        logger.warn(`Falha ao aplicar Audio.setMutedEvents no servidor: ${err instanceof Error ? err.message : String(err)}`);
        return false;
    }
}

function clearServerMutedNativeEvents() {
    if (typeof Audio === 'undefined' || typeof Audio.setMutedEvents !== 'function') return false;
    try {
        Audio.setMutedEvents([]);
        lastAppliedMutedNativeEvents = [];
        return true;
    } catch (err) {
        logger.warn(`Falha ao limpar Audio.setMutedEvents no servidor: ${err instanceof Error ? err.message : String(err)}`);
        return false;
    }
}

function applyServerPlayerNametagPolicy(player) {
    if (!player || player.connected === false) return;
    if (config.nametags?.showPlayerNametags === true) return;
    try {
        if (typeof player.setNametagVisible === 'function') {
            player.setNametagVisible(false);
        }
    } catch (err) {
        logger.warn(`Falha ao aplicar setNametagVisible(false) para player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
    try {
        if (typeof player.setNametagHealthVisible === 'function') {
            player.setNametagHealthVisible(false);
        }
    } catch (err) {
        logger.warn(`Falha ao aplicar setNametagHealthVisible(false) para player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
}
const voiceController = createVoiceController({
    config,
    events: Events,
    playerManager: typeof PlayerManager !== 'undefined' ? PlayerManager : null,
    logger,
});
const inventoryRateLimiter = Hmp.rateLimit.create({ limit: 18, windowMs: 1000 });
const wandToggleLimiter = Hmp.rateLimit.create({ limit: 6, windowMs: 1000 });
const WAND_INFLIGHT_TIMEOUT_MS = 3500;
const WAND_BUFFER_TTL_MS = 1200;
const WAND_REVERTED_BACKOFF_MS = 1800;
const WAND_MANA_UNLOCK_PERCENT = 10;
const WAND_NON_RETRYABLE_CODES = new Set(['WAND_REVERTED', 'WAND_NONE', 'WAND_UNAVAILABLE', 'WAND_TIMEOUT', 'WAND_FAILED', 'WAND_MANA_LOCKED']);
const wandToggleStates = new Map();
const serverManaLockedPlayers = new Map();

function getManaUnlockThreshold(manaMax) {
    const max = Math.max(1, Number(manaMax) || 100);
    const pct = Math.max(1, Math.min(100, Number(config?.hud?.wandManaUnlockPct ?? WAND_MANA_UNLOCK_PERCENT)));
    return { pct, threshold: Math.round(((max * pct) / 100) * 100) / 100 };
}

function isServerManaLocked(playerId) {
    return serverManaLockedPlayers.get(Number(playerId))?.locked === true;
}

function emitManaStateToPlayer(player, state) {
    if (!player || player.connected === false || typeof player.emit !== 'function') return;
    try {
        player.emit('viccs:ui:wand:manaState', JSON.stringify(state));
    } catch (_) { }
}

function setServerManaLock(playerOrId, locked, details = {}) {
    const player = resolveOnlinePlayer(playerOrId);
    const pid = Number(player?.id ?? playerOrId);
    if (!Number.isSafeInteger(pid) || pid <= 0) return false;
    const prev = serverManaLockedPlayers.get(pid);
    const manaMax = Math.max(1, Number(details.manaMax ?? prev?.manaMax) || 100);
    const { pct: unlockPercent, threshold: unlockThreshold } = getManaUnlockThreshold(manaMax);
    const nextLocked = Boolean(locked);
    const mana = Math.max(0, Number(details.mana ?? (nextLocked ? 0 : unlockThreshold)) || 0);
    const nextState = {
        locked: nextLocked,
        mana,
        manaMax,
        unlockPercent,
        unlockThreshold: Number.isFinite(Number(details.unlockThreshold)) ? Number(details.unlockThreshold) : unlockThreshold,
        reason: String(details.reason || (nextLocked ? 'mana_depleted' : 'mana_recovered')),
    };
    const changed = Boolean(prev?.locked) !== nextLocked;
    serverManaLockedPlayers.set(pid, nextState);
    if (changed && player) {
        emitManaStateToPlayer(player, nextState);
        if (nextLocked) {
            try {
                Events.emit('viccs:ui:wand:stopToggles', { playerId: pid, player, reason: 'mana_depleted' });
            } catch (_) { }
        }
    }
    return changed;
}

function getOrCreateWandToggleState(playerId) {
    const id = Number(playerId);
    let st = wandToggleStates.get(id);
    if (!st) {
        st = {
            inFlight: false,
            timer: null,
            pendingDesired: null,
            pendingSeq: null,
            pendingExpiresAt: 0,
            blockedUntil: 0,
            lastOutcomeCode: null,
        };
        wandToggleStates.set(id, st);
    }
    return st;
}

function clearWandToggleState(playerId) {
    const id = Number(playerId);
    const st = wandToggleStates.get(id);
    if (st) {
        if (st.timer) {
            clearTimeout(st.timer);
            st.timer = null;
        }
        wandToggleStates.delete(id);
    }
    serverManaLockedPlayers.delete(id);
}

function clearAllWandToggleStates() {
    for (const st of wandToggleStates.values()) {
        if (st.timer) {
            clearTimeout(st.timer);
            st.timer = null;
        }
    }
    wandToggleStates.clear();
    serverManaLockedPlayers.clear();
}

// Prova binária em server/ArcaneMPServer.exe (1.19.3):
// PlayerWand (@ 0x3a87bd, docstring @ 0xca7f90) expõe equipped/style/styles/equip/unequip/setStyle
// (isEquipped não existe no binário do servidor — 0 ocorrências).
// Fallback para isEquipped() mantido apenas para compatibilidade com mocks/testes antigos.
function readServerWandEquipped(player) {
    try {
        const wand = player?.wand;
        if (!wand) return false;
        if (typeof wand.equipped === 'function') {
            return Boolean(wand.equipped());
        }
        if (typeof wand.equipped === 'boolean') {
            return wand.equipped;
        }
        if (typeof wand.isEquipped === 'function') {
            return Boolean(wand.isEquipped());
        }
    } catch (_) { }
    return false;
}

function parseWandErrorCode(err) {
    if (!err) return 'OK';
    const raw = String(err?.code || err?.message || err).trim();
    const match = /\b(WAND_[A-Z_]+)\b/.exec(raw.toUpperCase());
    if (match && match[1]) return match[1];
    return 'WAND_FAILED';
}

function emitWandToggleResult(player, payload) {
    if (!player || player.connected === false || typeof player.emit !== 'function') return;
    try {
        player.emit('viccs:ui:wand:toggle:result', JSON.stringify(payload));
    } catch (_) { }
}

function dispatchServerWandToggle(player, desired, seq = null) {
    if (!player || player.connected === false || !player.wand) return false;
    const st = getOrCreateWandToggleState(player.id);
    const now = Date.now();
    const seqField = Number.isSafeInteger(seq) && seq > 0 ? { seq } : {};

    if (desired === true && isServerManaLocked(player.id)) {
        emitWandToggleResult(player, {
            ok: false,
            code: 'WAND_MANA_LOCKED',
            equipped: readServerWandEquipped(player),
            desired: true,
            retryAfterMs: 0,
            ...seqField,
        });
        return false;
    }

    if (desired === true) {
        const ownedCheck = checkSyncPlayerHasWand(player);
        if (ownedCheck === false) {
            emitWandToggleResult(player, {
                ok: false,
                code: 'WAND_NOT_OWNED',
                equipped: readServerWandEquipped(player),
                desired: true,
                retryAfterMs: 0,
                ...seqField,
            });
            return false;
        }
    }

    if (st.blockedUntil > now) {
        const retryAfterMs = Math.max(0, st.blockedUntil - now);
        emitWandToggleResult(player, {
            ok: false,
            code: st.lastOutcomeCode || 'WAND_REVERTED',
            equipped: readServerWandEquipped(player),
            desired,
            retryAfterMs,
            ...seqField,
        });
        return false;
    }

    if (st.inFlight) {
        st.pendingDesired = desired;
        st.pendingSeq = seq;
        st.pendingExpiresAt = now + WAND_BUFFER_TTL_MS;
        return true;
    }

    const beforeEquipped = readServerWandEquipped(player);
    if (desired === beforeEquipped) {
        emitWandToggleResult(player, {
            ok: true,
            code: 'OK',
            equipped: beforeEquipped,
            desired,
            ...seqField,
        });
        return true;
    }

    const actionFn = desired ? player.wand.equip : player.wand.unequip;
    if (typeof actionFn !== 'function') {
        emitWandToggleResult(player, {
            ok: false,
            code: 'WAND_UNAVAILABLE',
            equipped: beforeEquipped,
            desired,
            ...seqField,
        });
        return false;
    }

    st.inFlight = true;
    let settled = false;

    const settle = (err) => {
        if (settled) return;
        settled = true;
        if (st.timer) {
            clearTimeout(st.timer);
            st.timer = null;
        }
        st.inFlight = false;

        const code = err ? parseWandErrorCode(err) : 'OK';
        st.lastOutcomeCode = code;
        const actualEquipped = readServerWandEquipped(player);
        const ok = !err && code === 'OK';

        if (!ok && WAND_NON_RETRYABLE_CODES.has(code)) {
            // Sem retry loop contra a Behaviour Tree do jogo (em combate ou falha de host):
            // limpa o buffer pendente e aplica backoff curto para sincronizar o estado real na HUD.
            st.pendingDesired = null;
            st.pendingSeq = null;
            st.pendingExpiresAt = 0;
            if (code === 'WAND_REVERTED') {
                st.blockedUntil = Date.now() + WAND_REVERTED_BACKOFF_MS;
            }
            logger.debug(`Alternância de varinha recusada pelo jogo para player #${player.id}: ${code}`);
            emitWandToggleResult(player, {
                ok: false,
                code,
                equipped: actualEquipped,
                desired,
                retryAfterMs: code === 'WAND_REVERTED' ? WAND_REVERTED_BACKOFF_MS : 0,
                ...seqField,
            });
            return;
        }

        emitWandToggleResult(player, {
            ok,
            code,
            equipped: actualEquipped,
            desired,
            ...seqField,
        });

        const nextDesired = st.pendingDesired;
        const nextSeq = st.pendingSeq;
        const nextExpiresAt = st.pendingExpiresAt;
        st.pendingDesired = null;
        st.pendingSeq = null;
        st.pendingExpiresAt = 0;
        if (typeof nextDesired === 'boolean' && nextExpiresAt >= Date.now() && nextDesired !== actualEquipped && player.connected !== false) {
            dispatchServerWandToggle(player, nextDesired, nextSeq);
        }
    };

    st.timer = setTimeout(() => settle({ code: 'WAND_TIMEOUT' }), WAND_INFLIGHT_TIMEOUT_MS);

    try {
        const ret = actionFn.call(player.wand, (err) => settle(err));
        if (ret && typeof ret.then === 'function') {
            ret.then(() => settle(null), (err) => settle(err));
        } else if (!settled) {
            const afterEquipped = readServerWandEquipped(player);
            if (afterEquipped !== beforeEquipped && afterEquipped === desired) {
                settle(null);
            }
        }
    } catch (err) {
        settle(err);
    }
    return true;
}
const worldDropService = createWorldDropService({
    getLootApi: () => getOptApi('hmp-loot'),
    events: Events,
    listPlayers: () => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function' ? PlayerManager.getAll() : []),
    logger,
});

const inventoryGridService = createInventoryGridService({
    resourceName: RESOURCE_NAME,
    defaultConfig: defaultInventoryGridConfig,
    loadConfigOverride: () => ViccsCore.config.load('viccs-inventory', defaultInventoryGridConfig),
    getDatabase: () => getHudDatabase(),
    getInventoryApi: () => getOptApi('hmp-inventory'),
    getCoreApi: () => getOptApi('hmp-core'),
    getCharactersApi: () => getOptApi('viccs-characters'),
    getPvpApi: () => getOptApi('hmp-pvp'),
    getDownedService: () => ViccsCore?.downed || null,
    getItemsCatalog: () => getOptApi('viccs-items')?.catalog || null,
    getLifeskillsApi: () => getOptApi('viccs-lifeskills')?.potions || null,
    getWorldDropService: () => worldDropService,
    dropExpireMs: 190000,
    notify,
    audioCue,
    logger,
});

const inventoryOverridesDir = ViccsCore.balance?.resolveOverridesDir
    ? ViccsCore.balance.resolveOverridesDir()
    : undefined;
const inventoryBalanceWatcher = (inventoryOverridesDir && ViccsCore.balance?.createOverrideWatcher)
    ? ViccsCore.balance.createOverrideWatcher({
        overridesDir: inventoryOverridesDir,
        overrideFile: 'viccs-inventory.json',
        intervalMs: 5000,
        allowlist: ['viccs-inventory.json'],
        onReload: ({ exists, data }) => {
            try {
                const reloaded = exists
                    ? inventoryGridService.reloadConfig(data || {})
                    : inventoryGridService.reloadConfig(null);
                if (!reloaded?.ok) return;
                const players = typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function'
                    ? PlayerManager.getAll()
                    : [];
                if (Array.isArray(players)) {
                    for (const p of players) {
                        if (p && p.connected !== false) {
                            void inventoryGridService.emitGridState(p).catch(() => {});
                        }
                    }
                }
                Events.emit('viccs:inventory:configReloaded', {
                    bounds: reloaded.bounds,
                    timestamp: Date.now(),
                });
                logger.info('Hot-reload viccs-inventory.json aplicado ao vivo.');
            } catch (err) {
                logger.warn(`Erro no hot-reload viccs-inventory.json: ${err instanceof Error ? err.message : String(err)}`);
            }
        },
    })
    : null;

const lootFeedbackService = createLootFeedbackService({
    events: Events,
    getLootApi: () => getOptApi('hmp-loot'),
    getCatalogEntries: () => HL_COLLECTIBLES,
    getItemsCatalog: () => getOptApi('viccs-items')?.catalog || null,
    notify,
    logger,
    resolvePlayer: resolveOnlinePlayer,
});

function normalizeSystemPrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const dmgNorm = typeof ViccsCore?.damageNumbers?.normalizePrefs === 'function'
        ? ViccsCore.damageNumbers.normalizePrefs(src.damageNumbers || {})
        : {
            enabled: src.damageNumbers?.enabled !== false,
            size: Math.max(0.6, Math.min(1.8, Number(src.damageNumbers?.size) || 1.0)),
            color: /^#[0-9a-fA-F]{6}$/.test(String(src.damageNumbers?.color || '')) ? String(src.damageNumbers.color).toUpperCase() : '#F5D276',
            critColor: /^#[0-9a-fA-F]{6}$/.test(String(src.damageNumbers?.critColor || '')) ? String(src.damageNumbers.critColor).toUpperCase() : '#FF5A5F',
            incomingColor: /^#[0-9a-fA-F]{6}$/.test(String(src.damageNumbers?.incomingColor || '')) ? String(src.damageNumbers.incomingColor).toUpperCase() : '#E06C75',
            showIncoming: src.damageNumbers?.showIncoming !== false,
        };
    const nVol = Number(src.notifications?.volume);
    const nOp = Number(src.notifications?.opacity);
    const nScale = Number(src.notifications?.scale);
    const nLeft = src.notifications?.leftPct;
    const nTop = src.notifications?.topPct;
    const hasNLeft = nLeft !== null && nLeft !== undefined && nLeft !== '' && Number.isFinite(Number(nLeft));
    const hasNTop = nTop !== null && nTop !== undefined && nTop !== '' && Number.isFinite(Number(nTop));
    const notifNorm = {
        enabled: src.notifications?.enabled !== false,
        sfxEnabled: src.notifications?.sfxEnabled !== false,
        volume: Number.isFinite(nVol) ? Math.max(0, Math.min(1, Math.round(nVol * 100) / 100)) : 0.7,
        opacity: Number.isFinite(nOp) ? Math.max(0.2, Math.min(1.0, Math.round(nOp * 100) / 100)) : 1.0,
        scale: Number.isFinite(nScale) ? Math.max(0.7, Math.min(1.4, Math.round(nScale * 100) / 100)) : 1.0,
        leftPct: hasNLeft ? Math.max(0, Math.min(92, Math.round(Number(nLeft) * 100) / 100)) : null,
        topPct: hasNTop ? Math.max(0, Math.min(92, Math.round(Number(nTop) * 100) / 100)) : null,
    };
    const rawDrop = src.worldDrops && typeof src.worldDrops === 'object' ? src.worldDrops : {};
    const dropBase = normalizeWorldDropPrefs(rawDrop || DEFAULT_WORLD_DROP_PREFS);
    const dropColorRaw = String(rawDrop.color || '').trim();
    const dropOpacityRaw = Number(rawDrop.opacity);
    const dropSizeRaw = Number(rawDrop.size);
    const dropNorm = {
        enabled: dropBase.enabled,
        distanceM: dropBase.distanceM,
        intensity: dropBase.intensity,
        color: /^#[0-9a-fA-F]{6}$/.test(dropColorRaw) ? dropColorRaw.toUpperCase() : '#F5C451',
        opacity: Number.isFinite(dropOpacityRaw) ? Math.max(0.15, Math.min(1.0, Math.round(dropOpacityRaw * 100) / 100)) : 0.85,
        size: Number.isFinite(dropSizeRaw) ? Math.max(0.5, Math.min(2.0, Math.round(dropSizeRaw * 100) / 100)) : 1.0,
    };
    const scScale = Number(src.seasonClock?.scale);
    const scOpacity = Number(src.seasonClock?.opacity);
    const seasonClockNorm = {
        enabled: src.seasonClock?.enabled !== false,
        scale: Number.isFinite(scScale) ? Math.max(0.7, Math.min(1.4, Math.round(scScale * 100) / 100)) : 1.0,
        opacity: Number.isFinite(scOpacity) ? Math.max(0.35, Math.min(1.0, Math.round(scOpacity * 100) / 100)) : 0.95,
    };
    return {
        damageNumbers: dmgNorm,
        notifications: notifNorm,
        worldDrops: dropNorm,
        seasonClock: seasonClockNorm,
    };
}

async function resolveSystemPrefs(charId) {
    if (!charId) return normalizeSystemPrefs({});
    try {
        const stored = await getHudDatabase().getSystemPrefs(charId);
        return normalizeSystemPrefs(stored);
    } catch (_) {
        return normalizeSystemPrefs({});
    }
}

function pushSystemPrefsToPlayer(player, prefs) {
    if (!player || player.connected === false || typeof player.emit !== 'function') return;
    const norm = normalizeSystemPrefs(prefs);
    try { player.emit('viccs:ui:damageNumbers:prefs', JSON.stringify(norm.damageNumbers)); } catch (_) {}
    try { player.emit('viccs:ui:notifications:prefs', JSON.stringify(norm.notifications)); } catch (_) {}
    try { player.emit('viccs:ui:worldDrops:prefs', JSON.stringify(norm.worldDrops)); } catch (_) {}
    try { player.emit('viccs:ui:seasonClock:prefs', JSON.stringify(norm.seasonClock)); } catch (_) {}
}

function getCalendarStateSafe() {
    try {
        const coreApi = ViccsCore || safeImport('viccs-core');
        return coreApi?.calendar?.getState?.() || null;
    } catch (_) {
        return null;
    }
}

function pushCalendarStateToPlayer(player, state = null) {
    if (!player || player.connected === false || typeof player.emit !== 'function') return;
    const cal = state || getCalendarStateSafe();
    if (!cal) return;
    try { player.emit('viccs:ui:calendar:state', JSON.stringify(cal)); } catch (_) {}
}

Events.on('viccs:calendar:changed', (state) => {
    const cal = state || getCalendarStateSafe();
    if (!cal) return;
    try {
        const players = (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function')
            ? PlayerManager.getAll()
            : [];
        const payload = JSON.stringify(cal);
        for (const p of players) {
            if (p && p.connected !== false && typeof p.emit === 'function') {
                try { p.emit('viccs:ui:calendar:state', payload); } catch (_) {}
            }
        }
    } catch (_) {}
});

Events.onClient('viccs:calendar:refresh', (player) => {
    if (!player || player.connected === false) return;
    try {
        const coreApi = ViccsCore || safeImport('viccs-core');
        const next = coreApi?.calendar?.refresh?.() || getCalendarStateSafe();
        if (next) {
            pushCalendarStateToPlayer(player, next);
            const evLabel = next.activeEvent?.label ? ` • ${next.activeEvent.label}` : '';
            notify(player, {
                title: `Temporada ${next.seasonNumber || 1} • ${next.seasonLabel || next.season}${evLabel}`,
                description: `${String(next.day).padStart(2, '0')} ${next.monthLabel || next.month} ${next.year} • ${String(next.hour).padStart(2, '0')}:${String(next.minute).padStart(2, '0')} • ${next.weather || 'Clear'}`,
                tone: 'inform',
                duration: 3200,
            });
        }
    } catch (_) {}
});

function buildClientSeatingConfig(raw = seatingConfig) {
    const s = raw?.settings || {};
    return {
        enabled: s.enabled !== false,
        scanRadiusCm: Math.max(200, Math.min(2000, Number(s.scanRadiusCm) || 900)),
        interactRadiusCm: Math.max(120, Math.min(600, Number(s.interactRadiusCm) || 260)),
        scanLimit: Math.max(4, Math.min(64, Number(s.scanLimit) || 32)),
        includeProplessSeats: s.includeProplessSeats !== false,
        allowFallbackMeshScan: s.allowFallbackMeshScan !== false,
        lockSpellsWhileSeated: s.lockSpellsWhileSeated !== false,
        alignCameraOnSit: Boolean(s.alignCameraOnSit),
        standKeys: Array.isArray(s.standKeys) && s.standKeys.length ? s.standKeys.map((k) => String(k).toLowerCase()) : ['space', 'w'],
        standGraceMs: Math.max(250, Math.min(3000, Number(s.standGraceMs) || 850)),
        excludePropTypes: Array.isArray(s.excludePropTypes) ? s.excludePropTypes : [],
        models: raw?.models || {},
        propTypes: raw?.propTypes || {},
        patterns: Array.isArray(raw?.patterns) ? raw.patterns : [],
    };
}

async function resolvePlayerGender(player, explicitCharId = 0) {
    try {
        const coreApi = getOptApi('hmp-core');
        const charId = Number(explicitCharId || getActiveCharacterId(player) || 0);
        if (charId > 0 && coreApi?.metadata?.getCharacter) {
            const look = await coreApi.metadata.getCharacter(charId, 'hmp-characters:look');
            if (look && typeof look === 'object') {
                if (look.pronoun === 'witch' || look.gender === 'female') return 'female';
                if (look.pronoun === 'wizard' || look.gender === 'male') return 'male';
            }
        }
    } catch (_) { }
    try {
        if (typeof player?.getLook === 'function') {
            const liveLook = player.getLook();
            if (liveLook?.pronoun === 'witch' || liveLook?.gender === 'female') return 'female';
        }
    } catch (_) { }
    return 'male';
}

function clearPendingLogoutKick(playerId) {
    const id = Number(playerId);
    const t = pendingLogoutKicks.get(id);
    if (t) {
        clearTimeout(t);
        pendingLogoutKicks.delete(id);
    }
}

let ready = false;
const STAFF_NATIVE_MENU_GROUPS = new Set(['mod', 'moderator', 'admin', 'super_admin']);

function getOptApi(name) {
    return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi(name) : ViccsCore.safeImport(name);
}

async function isPlayerStaffForNativeMenu(player) {
    if (!player || player.connected === false) return false;
    try {
        const viccsAdmin = getOptApi('viccs-admin');
        if (viccsAdmin?.permissions?.getAccess) {
            const access = await viccsAdmin.permissions.getAccess(player);
            return Boolean(access?.allowed);
        }
    } catch (_) {}
    try {
        const hmpAdmin = getOptApi('hmp-admin');
        if (hmpAdmin?.permissions?.isBootstrapped?.(player)) return true;
    } catch (_) {}
    try {
        const coreApi = getOptApi('hmp-core');
        const groups = coreApi?.groups?.effective ? await coreApi.groups.effective(player) : [];
        if (Array.isArray(groups)) {
            for (const g of groups) {
                const key = String(typeof g === 'string' ? g : (g?.key || g?.name || g?.id || '')).trim().toLowerCase();
                if (STAFF_NATIVE_MENU_GROUPS.has(key)) return true;
            }
        }
    } catch (_) {}
    return false;
}

async function syncNativeMenuAuthForPlayer(player) {
    if (!player || typeof player.emit !== 'function' || player.connected === false) return false;
    try {
        player.emit('viccs:ui:nativeMenu:auth', JSON.stringify({ allowed: false }));
    } catch (_) {}
    return false;
}

let hudDatabase = null;
function getHudDatabase() {
    if (!hudDatabase) {
        let mysqlApi = getOptApi('hmp-mysql');
        if (!mysqlApi) {
            try { mysqlApi = Imports.get('hmp-mysql'); } catch (_) { }
        }
        hudDatabase = createDatabase({ mysql: mysqlApi || null, logger });
    }
    return hudDatabase;
}

const worldMapBridge = createWorldMapBridge({
    config,
    worldMapsConfig,
    getOptApi,
    isPlayerStaff: isPlayerStaffForNativeMenu,
    logger,
    EventsRef: Events,
    PlayerManagerRef: typeof PlayerManager !== 'undefined' ? PlayerManager : null,
});
worldMapBridge.bindEvents();

function getActiveCharacterId(player) {
    try {
        const coreApi = getOptApi('hmp-core');
        const active = coreApi?.characters?.active?.(player);
        return Number(active?.id || 0);
    } catch (_) {
        return 0;
    }
}

async function resolveHudLayoutState(characterId) {
    const cid = Number(characterId || 0);
    if (!cid) {
        return { maxSlots: HUD_LAYOUT_MAX_SLOTS, activeSlotIndex: 0, activeSlotName: 'Padrão ACCIO', layout: null, slots: [] };
    }
    const db = getHudDatabase();
    const slots = await db.listLayouts(cid).catch(() => []);
    const active = slots.find((s) => s.isActive) || null;
    return {
        maxSlots: HUD_LAYOUT_MAX_SLOTS,
        activeSlotIndex: active ? Number(active.slotIndex) : 0,
        activeSlotName: active ? active.slotName : 'Padrão ACCIO',
        layout: active ? active.layout : null,
        slots,
    };
}

async function emitHudLayoutState(playerOrId, charIdOverride = 0) {
    const player = resolveOnlinePlayer(playerOrId);
    if (!player || typeof player.emit !== 'function' || player.connected === false) return null;
    const charId = Number(charIdOverride || getActiveCharacterId(player));
    const state = await resolveHudLayoutState(charId);
    player.emit('viccs:ui:hud:layout', JSON.stringify(state));
    return state;
}

function stopPlayerAudio(playerId) {
    const prev = activeAudioHandles.get(playerId);
    const audioApi = getOptApi('hmp-audio');
    if (!prev || !audioApi?.sounds?.stop) return;
    activeAudioHandles.delete(playerId);
    try {
        audioApi.sounds.stop(prev.owner, prev.handle);
    } catch (_) { }
}

function audioCue(player, cueOrEvent, durationSeconds = null) {
    if (!config.featureToggles?.audioEnabled || !player) return false;
    const audioApi = getOptApi('hmp-audio');
    if (!audioApi?.sounds?.playForPlayer) return false;

    const eventName = resolveAudioCue(cueOrEvent, config.audioCues || {});
    if (!eventName) return false;

    const maxDur = Math.max(1, Math.min(8, Number(durationSeconds || config.audio?.maxCueDurationSeconds) || 3));
    const owner = { resource: RESOURCE_NAME, id: `cue:${player.id}` };

    stopPlayerAudio(player.id);

    try {
        const handle = audioApi.sounds.playForPlayer(owner, player, eventName, { duration: maxDur });
        if (handle) {
            activeAudioHandles.set(player.id, { owner, handle });
        }
        return true;
    } catch (error) {
        logger.debug(`Audio cue ignorado (${eventName}): ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
}

async function houseTheme(player) {
    const fallback = config.theme?.defaultHouse || 'gryffindor';
    const housesApi = getOptApi('hmp-houses');
    if (!player || !housesApi?.membership?.get) return fallback;

    try {
        const membership = await housesApi.membership.get(player);
        return resolveHouseTheme(membership?.house, fallback);
    } catch (_) {
        return fallback;
    }
}

function emitPlayerHouseTheme(player, explicitHouse = null) {
    if (!player || typeof player.emit !== 'function') return;
    Promise.resolve(explicitHouse ? resolveHouseTheme(explicitHouse, config.theme?.defaultHouse) : houseTheme(player))
        .then((theme) => {
            if (player.connected !== false) {
                player.emit('viccs:ui:theme', JSON.stringify({ house: theme }));
            }
        })
        .catch(() => { });
}

function notify(player, payload) {
    if (!player) return false;
    try {
        const normalized = typeof payload === 'string'
            ? { description: payload, tone: 'inform' }
            : {
                title: payload?.title,
                description: String(payload?.description || payload?.message || '').trim(),
                tone: payload?.tone || payload?.type || 'inform',
                duration: payload?.duration,
            };

        if (!normalized.description) return false;
        return HmpUI.notify(player, normalized);
    } catch (error) {
        logger.warn(`Falha em notify: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
}

async function fade(player, options = {}) {
    if (!player || typeof player.emit !== 'function') return false;
    if (config.featureToggles?.fadeEnabled === false) return false;

    const house = options.house || await houseTheme(player);
    player.emit('viccs:ui:fade', JSON.stringify({
        direction: options.direction === 'out' ? 'out' : 'in',
        durationMs: Number(options.durationMs || config.fade?.defaultDurationMs) || 550,
        eyebrow: options.eyebrow || '',
        caption: options.caption || '',
        house,
    }));
    return true;
}

async function parchment(player, rawPayload) {
    if (!player || typeof player.emit !== 'function') return false;
    const house = rawPayload?.house || await houseTheme(player);
    const normalized = normalizeParchmentPayload(
        { ...rawPayload, house },
        {
            defaultSignature: config.parchment?.defaultSignature,
            defaultHouse: config.theme?.defaultHouse,
        },
    );

    audioCue(player, 'parchmentOpen', 2);
    player.emit('viccs:ui:parchment:open', JSON.stringify(normalized));
    return true;
}

function sanitizeVec3(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const z = Number(raw.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    return { x, y, z };
}

function sanitizeScanPayload(rawPayload) {
    let payload = {};
    try {
        payload = typeof rawPayload === 'string' ? JSON.parse(rawPayload || '{}') : (rawPayload || {});
    } catch (_) {
        payload = {};
    }
    const cameraPos = sanitizeVec3(payload?.camera?.position);
    const cameraRot = payload?.camera?.rotation && typeof payload.camera.rotation === 'object'
        ? {
            pitch: Number(payload.camera.rotation.pitch) || 0,
            yaw: Number(payload.camera.rotation.yaw) || 0,
            roll: Number(payload.camera.rotation.roll) || 0,
        }
        : null;
    const traceHit = payload?.traceHit && typeof payload.traceHit === 'object'
        ? {
            position: sanitizeVec3(payload.traceHit.position || payload.traceHit.hitPoint),
            actor: payload.traceHit.actor?.name ? { name: String(payload.traceHit.actor.name).slice(0, 96) } : null,
            levelObjectKey: payload.traceHit.levelObjectKey ? String(payload.traceHit.levelObjectKey).slice(0, 128) : null,
        }
        : null;

    const rawLocalSeats = Array.isArray(payload?.localSeats) ? payload.localSeats.slice(0, 48) : [];
    const localSeats = [];
    for (const s of rawLocalSeats) {
        if (!s || typeof s !== 'object') continue;
        const pos = sanitizeVec3(s.position || s.pos);
        if (!pos) continue;
        localSeats.push({
            key: s.key ? String(s.key).slice(0, 160) : '',
            levelObjectKey: s.levelObjectKey ? String(s.levelObjectKey).slice(0, 128) : '',
            station: s.station ? String(s.station).slice(0, 96) : null,
            index: Number.isFinite(Number(s.index)) ? Number(s.index) : 0,
            position: pos,
            yaw: Number.isFinite(Number(s.yaw)) ? Number(s.yaw) : null,
            bed: Boolean(s.bed === true || s.isBed === true),
            propType: s.propType ? String(s.propType).slice(0, 48) : (s.prop ? String(s.prop).slice(0, 48) : ''),
            mesh: s.mesh ? String(s.mesh).slice(0, 200) : '',
            actorName: s.actorName ? String(s.actorName).slice(0, 96) : '',
            distance: Number.isFinite(Number(s.distance)) ? Number(s.distance) : null,
            fromObjectFallback: Boolean(s.fromObjectFallback),
            hitNormal: sanitizeVec3(s.hitNormal),
        });
    }

    return {
        id: payload?.id ? String(payload.id).trim().slice(0, 96) : '',
        kind: payload?.kind ? String(payload.kind).trim().slice(0, 32) : '',
        providerId: payload?.providerId ? String(payload.providerId).trim().slice(0, 96) : null,
        playerPos: sanitizeVec3(payload?.playerPos),
        camera: cameraPos && cameraRot ? { position: cameraPos, rotation: cameraRot } : null,
        traceHit,
        localSeats,
    };
}

function registerTargetProvider(spec = {}) {
    const resource = String(spec.resource || 'custom').trim();
    const id = String(spec.id || '').trim();
    if (!id || typeof spec.resolveTargets !== 'function') {
        throw new TypeError('eye.registerTargetProvider exige { id, resolveTargets }');
    }
    const key = `${resource}:${id}`;
    const entry = {
        key,
        resource,
        id,
        resolveTargets: spec.resolveTargets,
        execute: typeof spec.execute === 'function' ? spec.execute : null,
    };
    eyeTargetProviders.set(key, entry);
    return () => eyeTargetProviders.delete(key);
}

function registerPageProvider(spec = {}) {
    const resource = String(spec.resource || 'custom').trim();
    const id = String(spec.id || '').trim();
    if (!id || typeof spec.resolve !== 'function') {
        throw new TypeError('book.registerPageProvider exige { id, resolve }');
    }
    const key = `${resource}:${id}`;
    const entry = {
        key,
        resource,
        id,
        title: String(spec.title || id),
        eyebrow: spec.eyebrow ? String(spec.eyebrow) : null,
        order: Number.isFinite(Number(spec.order)) ? Number(spec.order) : 60,
        resolve: spec.resolve,
        onAction: typeof spec.onAction === 'function' ? spec.onAction : null,
    };
    bookPageProviders.set(key, entry);
    if (spec.hubDestination && typeof spec.hubDestination === 'object' && hubService?.registerDestination) {
        try {
            hubService.registerDestination({
                id: spec.hubDestination.id || id,
                label: spec.hubDestination.label || entry.title,
                description: spec.hubDestination.description || '',
                icon: spec.hubDestination.icon || null,
                group: spec.hubDestination.group || 'progression',
                order: Number.isFinite(Number(spec.hubDestination.order)) ? Number(spec.hubDestination.order) : entry.order,
                action: spec.hubDestination.action || { type: 'page', target: id },
                available: typeof spec.hubDestination.available === 'function'
                    ? spec.hubDestination.available
                    : () => ({ ok: true }),
                resource,
            }, resource);
        } catch (err) {
            logger.warn(`Falha ao registrar hubDestination para '${key}': ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    return () => bookPageProviders.delete(key);
}

function clearProvidersForResource(resourceName) {
    if (!resourceName) return;
    for (const [k, v] of eyeTargetProviders) {
        if (v.resource === resourceName) eyeTargetProviders.delete(k);
    }
    for (const [k, v] of bookPageProviders) {
        if (v.resource === resourceName) bookPageProviders.delete(k);
    }
    hubService?.clearDestinationsForResource?.(resourceName);
}

async function collectWorldEyeCandidates(player, scan = null) {
    const hmpCore = getOptApi('hmp-core');
    const interactApi = getOptApi('hmp-interact');
    const housesApi = getOptApi('hmp-houses');
    const activeChar = hmpCore?.characters?.active ? hmpCore.characters.active(player) : null;
    const membership = housesApi?.membership?.get ? await housesApi.membership.get(player).catch(() => null) : null;

    let location = null;
    try {
        location = typeof player.location === 'function' ? player.location() : null;
    } catch (_) { }

    const candidates = [];
    const allInteract = interactApi?.list ? interactApi.list() : [];
    for (const entry of Array.isArray(allInteract) ? allInteract : []) {
        if (!entry || !entry.id) continue;
        if (entry.areaId && location?.areaId && entry.areaId !== location.areaId) continue;
        candidates.push({
            id: entry.id,
            kind: 'world',
            providerId: null,
            label: entry.label || entry.id,
            actionLabel: entry.actionLabel || 'Interagir',
            controlHint: 'F',
            position: entry.position || null,
            promptDistance: Math.max(Number(entry.promptDistance) || 0, Number(entry.radius) || 0, 0) || Number(config.eye?.radiusCm) || 1800,
            priority: entry.priority || 0,
            levelObjectKey: entry.levelObjectKey || null,
            actorName: entry.actorName || null,
            requiresCharacter: entry.requiresCharacter !== false,
        });
    }

    if (seatingConfig?.settings?.enabled !== false && (Array.isArray(scan?.localSeats) && scan.localSeats.length > 0 || seatingTracker.getActiveSeat(player.id))) {
        const gender = activeChar ? await resolvePlayerGender(player, activeChar.id) : 'male';
        const seatCandidates = buildSeatingEyeCandidates({
            seats: scan?.localSeats || [],
            config: seatingConfig,
            playerId: player.id,
            gender,
            playerPos: player.position || scan?.playerPos || null,
            tracker: seatingTracker,
        });
        candidates.push(...seatCandidates);
    }

    const providerContext = {
        core: hmpCore,
        character: activeChar,
        house: membership?.house || null,
        playerPos: player.position || null,
        areaId: location?.areaId || null,
        config,
    };

    const providerJobs = [...eyeTargetProviders.values()].map(async (provider) => {
        try {
            const items = await provider.resolveTargets(player, providerContext);
            if (!Array.isArray(items)) return [];
            return items
                .filter((item) => item && item.id)
                .map((item) => ({
                    ...item,
                    providerId: provider.key,
                    kind: item.kind || 'provider',
                }));
        } catch (_) {
            return [];
        }
    });

    const settled = await Promise.allSettled(providerJobs);
    for (const res of settled) {
        if (res.status === 'fulfilled' && Array.isArray(res.value)) {
            candidates.push(...res.value);
        }
    }

    return {
        candidates,
        hasCharacter: Boolean(activeChar),
        serverPos: player.position || null,
    };
}

async function handleEyeQuery(player, rawPayload, isScan = false) {
    if (!config.featureToggles?.magicEyeEnabled) return;
    if (isScan ? !eyeScanLimiter.allow(player.id) : !eyeRateLimiter.allow(player.id)) return;

    const scan = sanitizeScanPayload(rawPayload);
    const house = await houseTheme(player);
    const { candidates, hasCharacter, serverPos } = await collectWorldEyeCandidates(player, scan);

    const selection = selectMagicEyeTarget({
        candidates,
        camera: scan.camera,
        playerPos: serverPos || scan.playerPos,
        traceHit: scan.traceHit,
        maxRadiusCm: Number(config.eye?.radiusCm) || 1800,
        hasCharacter,
    });

    if (!isScan) {
        audioCue(player, 'eyeOpen', 1.5);
        player.emit('viccs:ui:eye:open', JSON.stringify({
            house,
            active: true,
            target: selection.target,
            nearbyCount: selection.nearbyCount,
            nearbyPoints: selection.nearbyPoints || [],
        }));
        return;
    }

    player.emit('viccs:ui:eye:update', JSON.stringify({
        house,
        active: true,
        target: selection.target,
        nearbyCount: selection.nearbyCount,
        nearbyPoints: selection.nearbyPoints || [],
    }));
}

async function handleEyeTrigger(player, rawPayload) {
    if (!config.featureToggles?.magicEyeEnabled || !eyeRateLimiter.allow(player.id)) return;

    const scan = sanitizeScanPayload(rawPayload);
    if (!scan.id || PERSONAL_SERVICE_TARGETS.has(scan.id)) {
        player.emit('viccs:ui:eye:feedback', JSON.stringify({
            ok: false,
            state: 'blocked',
            reason: 'Este alvo pertence ao Livro do Jogador ([Esc]).',
        }));
        audioCue(player, 'denied', 1.5);
        return;
    }

    const { candidates, hasCharacter, serverPos } = await collectWorldEyeCandidates(player, scan);
    const candidate = candidates.find((c) => c.id === scan.id && (!scan.providerId || c.providerId === scan.providerId));
    if (!candidate) {
        player.emit('viccs:ui:eye:feedback', JSON.stringify({
            ok: false,
            state: 'unavailable',
            reason: 'Alvo não está mais ao alcance ou disponível.',
        }));
        audioCue(player, 'denied', 1.5);
        return;
    }

    const evaluated = evaluateEyeTarget(candidate, {
        playerPos: serverPos,
        camera: scan.camera,
        maxRadiusCm: Number(config.eye?.radiusCm) || 1800,
        hasCharacter,
    });

    if (!evaluated || evaluated.state !== 'available') {
        player.emit('viccs:ui:eye:feedback', JSON.stringify({
            ok: false,
            state: evaluated?.state || 'unavailable',
            reason: evaluated?.reason || 'Interação indisponível no momento.',
        }));
        audioCue(player, 'denied', 1.5);
        return;
    }

    if (evaluated.providerId === 'viccs-ui:seating' && evaluated.seatAction) {
        if (evaluated.seatAction.mode === 'stand') {
            seatingTracker.releasePlayer(player.id);
            player.emit('viccs:ui:seating:stop', JSON.stringify({
                ...evaluated.seatAction,
                reason: 'eye',
            }));
        } else {
            const claimed = seatingTracker.claim(player.id, {
                ...evaluated.seatAction,
                actorName: evaluated.actorName || null,
            });
            if (!claimed) {
                player.emit('viccs:ui:eye:feedback', JSON.stringify({
                    ok: false,
                    state: 'blocked',
                    reason: 'Este lugar já está ocupado por outro bruxo.',
                }));
                audioCue(player, 'denied', 1.5);
                return;
            }
            player.emit('viccs:ui:seating:start', JSON.stringify(evaluated.seatAction));
        }
        audioCue(player, 'uiConfirm', 1.5);
        player.emit('viccs:ui:eye:feedback', JSON.stringify({
            ok: true,
            id: evaluated.id,
            closeOnTrigger: config.eye?.closeOnTrigger !== false,
        }));
        return;
    }

    if (evaluated.providerId && eyeTargetProviders.has(evaluated.providerId)) {
        const provider = eyeTargetProviders.get(evaluated.providerId);
        if (typeof provider.execute === 'function') {
            try {
                const executed = await provider.execute(player, evaluated);
                if (executed === false) {
                    player.emit('viccs:ui:eye:feedback', JSON.stringify({
                        ok: false,
                        state: 'unavailable',
                        reason: 'Não foi possível concluir esta interação.',
                    }));
                    audioCue(player, 'denied', 1.5);
                    return;
                }
            } catch (error) {
                player.emit('viccs:ui:eye:feedback', JSON.stringify({
                    ok: false,
                    state: 'unavailable',
                    reason: 'Falha ao validar interação no servidor.',
                }));
                logger.warn(`Erro ao executar alvo ${evaluated.id}: ${error instanceof Error ? error.message : String(error)}`);
                audioCue(player, 'denied', 1.5);
                return;
            }
        }
        audioCue(player, 'uiConfirm', 1.5);
        player.emit('viccs:ui:eye:feedback', JSON.stringify({
            ok: true,
            id: evaluated.id,
            closeOnTrigger: config.eye?.closeOnTrigger !== false,
        }));
        return;
    }

    const interactApi = getOptApi('hmp-interact');
    if (evaluated.kind === 'world' && interactApi?.trigger) {
        try {
            const triggered = await interactApi.trigger(player, evaluated.id);
            if (triggered) {
                audioCue(player, 'uiConfirm', 1.5);
                player.emit('viccs:ui:eye:feedback', JSON.stringify({
                    ok: true,
                    id: evaluated.id,
                    closeOnTrigger: config.eye?.closeOnTrigger !== false,
                }));
                return;
            }
            let failReason = 'Aproxime-se ou conclua o menu atual antes de interagir.';
            if (evaluated.distanceCm !== null && Number.isFinite(Number(evaluated.distanceCm))) {
                const distM = (Number(evaluated.distanceCm) / 100).toFixed(1).replace('.', ',');
                const maxCm = Math.max(120, Number(candidate.promptDistance) || Number(candidate.radius) || Number(config.eye?.radiusCm) || 1800);
                const maxM = (maxCm / 100).toFixed(1).replace('.', ',');
                failReason = `Não foi possível interagir (${distM} m / máx. ${maxM} m) — verifique distância ou feche menus abertos.`;
            }
            player.emit('viccs:ui:eye:feedback', JSON.stringify({
                ok: false,
                state: 'unavailable',
                reason: failReason,
            }));
            audioCue(player, 'denied', 1.5);
            return;
        } catch (error) {
            logger.warn(`Falha hmp-interact.trigger(${evaluated.id}): ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    player.emit('viccs:ui:eye:feedback', JSON.stringify({
        ok: false,
        state: 'unavailable',
        reason: 'Interação indisponível neste servidor.',
    }));
    audioCue(player, 'denied', 1.5);
}

async function resolveBookData(player, initialPage = null) {
    const snapshot = ViccsCore.ecosystem?.getPlayerBookSnapshot
        ? await ViccsCore.ecosystem.getPlayerBookSnapshot(player)
        : null;

    const customPages = [];
    const providerJobs = [...bookPageProviders.values()].map(async (provider) => {
        try {
            const page = await provider.resolve(player, snapshot);
            if (!page || page.available === false) return null;
            if ((page.id || provider.id) === 'classes' && page.classesView) {
                try {
                    const journey = await studentJourneyService.buildJourney(player);
                    if (journey) page.classesView = { ...page.classesView, journey };
                } catch (_) { }
            }
            return {
                id: page.id || provider.id,
                title: page.title || provider.title,
                eyebrow: page.eyebrow || provider.eyebrow,
                order: page.order ?? provider.order,
                providerId: page.providerId || provider.key,
                ...page,
                actions: Array.isArray(page.actions)
                    ? page.actions.map((act) => ({ ...act, providerId: act.providerId || provider.key }))
                    : [],
            };
        } catch (_) {
            return null;
        }
    });

    const settled = await Promise.allSettled(providerJobs);
    for (const res of settled) {
        if (res.status === 'fulfilled' && res.value) customPages.push(res.value);
    }
    if (!customPages.some((p) => p.id === 'help')) {
        customPages.push(hubService.getHelpPageDefinition());
    }
    if (!customPages.some((p) => p.id === 'report')) {
        customPages.push(hubService.getReportPageDefinition());
    }

    const charId = Number(snapshot?.character?.id || getActiveCharacterId(player) || 0);
    const hudLayoutState = charId ? await resolveHudLayoutState(charId) : { activeSlotIndex: 0, slots: [] };
    const systemPrefs = await resolveSystemPrefs(charId);

    const bookPayload = buildPlayerBookPayload({
        snapshot,
        customPages,
        initialPage,
        bookConfig: config.book || {},
        hudLayouts: hudLayoutState.slots || [],
        activeHudSlotIndex: hudLayoutState.activeSlotIndex || 0,
        logoutConfig: config.logout || {},
    });
    const hubSnapshot = await hubService.buildHubSnapshot(player, {
        bookSnapshot: snapshot,
        bypassCache: true,
    });
    return {
        ...bookPayload,
        systemPrefs,
        hub: hubSnapshot,
    };
}

async function openBook(player, options = {}) {
    if (!player || config.featureToggles?.enabled === false || config.featureToggles?.playerBookEnabled === false) {
        return false;
    }
    const payload = await resolveBookData(player, options?.initialPage || null);
    openBookPlayers.set(player.id, { activePage: payload.activePage });
    audioCue(player, 'bookOpen', 1.5);
    player.emit('viccs:ui:book:open', JSON.stringify(payload));
    return true;
}

async function refreshBook(player) {
    if (!player || !openBookPlayers.has(player.id)) return false;
    const prev = openBookPlayers.get(player.id);
    const payload = await resolveBookData(player, prev?.activePage || null);
    player.emit('viccs:ui:book:update', JSON.stringify(payload));
    return true;
}

function clearPendingHubPush(playerId) {
    const pid = Number(playerId || 0);
    const timer = pendingHubPushTimers.get(pid);
    if (timer) {
        clearTimeout(timer);
        pendingHubPushTimers.delete(pid);
    }
}

function scheduleHubSnapshotPush(playerOrId, { debounceMs = 0, invalidate = true } = {}) {
    const player = resolveOnlinePlayer(playerOrId);
    if (!player) return;
    if (invalidate) hubService.invalidatePlayer(player);
    if (!openBookPlayers.has(player.id) || player.connected === false) return;

    if (debounceMs > 0) {
        if (pendingHubPushTimers.has(player.id)) return;
        const timer = setTimeout(() => {
            pendingHubPushTimers.delete(player.id);
            const live = resolveOnlinePlayer(player.id);
            if (!live || live.connected === false || !openBookPlayers.has(live.id)) return;
            void hubService.buildHubSnapshot(live, { bypassCache: true })
                .then((snap) => {
                    if (snap && openBookPlayers.has(live.id) && live.connected !== false) {
                        live.emit('viccs:ui:hub:snapshot', JSON.stringify(snap));
                    }
                })
                .catch(() => {});
        }, debounceMs);
        pendingHubPushTimers.set(player.id, timer);
        return;
    }

    void hubService.buildHubSnapshot(player, { bypassCache: true })
        .then((snap) => {
            if (snap && openBookPlayers.has(player.id) && player.connected !== false) {
                player.emit('viccs:ui:hub:snapshot', JSON.stringify(snap));
            }
        })
        .catch(() => {});
}

function closeBook(player, playSound = false) {
    if (!player) return false;
    clearPendingHubPush(player.id);
    const hadOpen = openBookPlayers.delete(player.id);
    if (hadOpen) {
        if (playSound) audioCue(player, 'bookClose', 1.5);
        player.emit('viccs:ui:book:close', '{}');
    }
    return hadOpen;
}

async function toggleBook(player, options = {}) {
    if (!player) return false;
    if (openBookPlayers.has(player.id)) {
        closeBook(player, true);
        return false;
    }
    return await openBook(player, options);
}

async function handleBookAction(player, rawPayload) {
    if (!player || !bookRateLimiter.allow(player.id)) return;

    let payload = {};
    try {
        payload = typeof rawPayload === 'string' ? JSON.parse(rawPayload || '{}') : (rawPayload || {});
    } catch (_) {
        return;
    }

    const action = String(payload.action || 'open-service').trim();
    const serviceTarget = payload.serviceTarget ? String(payload.serviceTarget).trim() : null;
    const providerId = payload.providerId ? String(payload.providerId).trim() : null;

    audioCue(player, 'uiClick', 1.5);

    if (action === 'open-native-settings') {
        openBookPlayers.delete(player.id);
        player.emit('viccs:ui:book:close', '{}');
        player.emit('viccs:ui:book:nativeSettings', '{}');
        return;
    }

    if (action === 'start-logout-ritual') {
        const logoutCfg = buildLogoutConfigPayload(config);
        if (!logoutCfg.enabled) {
            player.emit('viccs:ui:book:feedback', JSON.stringify({ message: 'Saída segura desabilitada nas configurações.' }));
            return;
        }
        const charId = getActiveCharacterId(player);
        const gender = await resolvePlayerGender(player, charId);
        const house = await houseTheme(player);
        closeBook(player, false);
        player.emit('viccs:ui:logout:start', JSON.stringify({
            ...logoutCfg,
            gender,
            house,
        }));
        return;
    }

    if (action === 'open-hud-editor') {
        const charId = getActiveCharacterId(player);
        const state = await resolveHudLayoutState(charId);
        openBookPlayers.delete(player.id);
        player.emit('viccs:ui:book:close', '{}');
        setTimeout(() => {
            if (player.connected === false) return;
            player.emit('viccs:ui:hud:editor:open', JSON.stringify(state));
        }, 75);
        return;
    }

    if (action === 'open-keybinds') {
        closeBook(player, false);
        setTimeout(() => {
            if (player.connected === false) return;
            player.emit('viccs:ui:keybinds:open', '{}');
        }, 65);
        return;
    }

    if (action === 'hud-slot-load' || action === 'hud-slot-reset' || action === 'hud-slot-rename') {
        const charId = getActiveCharacterId(player);
        if (!charId) {
            player.emit('viccs:ui:book:feedback', JSON.stringify({ message: 'Nenhum personagem ativo para gerenciar HUD.' }));
            return;
        }
        const db = getHudDatabase();
        const slotIndex = action === 'hud-slot-reset' ? 0 : Math.trunc(Number(payload.slotIndex) || 0);
        try {
            if (action === 'hud-slot-rename') {
                const slotName = normalizeHudSlotName(payload.slotName, slotIndex);
                await db.renameLayoutSlot(charId, slotIndex, slotName);
                player.emit('viccs:ui:book:feedback', JSON.stringify({ message: `Slot ${slotIndex} renomeado para "${slotName}".` }));
            } else {
                const activated = await db.activateLayoutSlot(charId, slotIndex);
                player.emit('viccs:ui:book:feedback', JSON.stringify({
                    message: slotIndex === 0
                        ? 'Posição da HUD restaurada para o padrão.'
                        : (activated ? `HUD "${activated.slotName}" carregada.` : 'Slot vazio.'),
                }));
            }
            await emitHudLayoutState(player, charId);
            await refreshBook(player);
        } catch (err) {
            player.emit('viccs:ui:book:feedback', JSON.stringify({
                message: err instanceof Error ? err.message : 'Falha ao atualizar HUD salva.',
            }));
        }
        return;
    }

    if (action === 'provider-action' && providerId && bookPageProviders.has(providerId)) {
        const provider = bookPageProviders.get(providerId);
        if (typeof provider.onAction === 'function') {
            try {
                const outcome = await provider.onAction(player, payload);
                if (outcome && typeof outcome === 'object' && outcome.closeBook === true) {
                    closeBook(player, false);
                    if (typeof outcome.afterClose === 'function') {
                        setTimeout(() => {
                            Promise.resolve(outcome.afterClose()).catch(() => {});
                        }, 65);
                    }
                    return;
                }
                await refreshBook(player);
                if (outcome && typeof outcome === 'object' && outcome.message) {
                    player.emit('viccs:ui:book:feedback', JSON.stringify({ message: String(outcome.message) }));
                }
            } catch (error) {
                player.emit('viccs:ui:book:feedback', JSON.stringify({
                    message: error instanceof Error ? error.message : 'Falha ao executar ação.',
                }));
            }
        }
        return;
    }

    if (action === 'open-service' && serviceTarget && PERSONAL_SERVICE_TARGETS.has(serviceTarget)) {
        if (serviceTarget === 'reapply-robes') {
            const result = await ViccsCore.ecosystem?.openService?.(player, 'reapply-robes', payload.payload || {});
            await refreshBook(player);
            const msg = result && typeof result === 'object' && result.message
                ? result.message
                : (result ? 'Vestes da Casa sincronizadas com segurança.' : 'Não foi possível reaplicar vestes agora.');
            player.emit('viccs:ui:book:feedback', JSON.stringify({ message: msg }));
            return;
        }

        openBookPlayers.delete(player.id);
        clearPendingHubPush(player.id);
        player.emit('viccs:ui:book:close', '{}');
        setTimeout(async () => {
            if (player.connected === false) return;
            try {
                const opened = await ViccsCore.ecosystem?.openService?.(player, serviceTarget, payload.payload || {});
                if (!opened) {
                    logger.warn(`Serviço '${serviceTarget}' retornou false ao abrir pelo Livro para player #${player.id}`);
                    notify(player, {
                        title: 'Serviço Indisponível',
                        description: 'Não foi possível abrir esta interface agora. Tente novamente em instantes.',
                        tone: 'warning',
                    });
                }
            } catch (error) {
                logger.error(`Erro ao abrir serviço '${serviceTarget}' pelo Livro: ${error instanceof Error ? error.message : String(error)}`);
                notify(player, {
                    title: 'Erro ao Abrir Interface',
                    description: 'Ocorreu uma falha ao abrir o painel solicitado.',
                    tone: 'error',
                });
            }
        }, 65);
    }
}

function resolveOnlinePlayer(playerOrId) {
    if (playerOrId && typeof playerOrId === 'object' && 'id' in playerOrId) {
        return playerOrId;
    }
    const numericId = Number(playerOrId);
    if (!Number.isSafeInteger(numericId) || numericId <= 0 || typeof PlayerManager === 'undefined') {
        return null;
    }
    if (typeof PlayerManager.getById === 'function') {
        const direct = PlayerManager.getById(numericId);
        if (direct) return direct;
    }
    if (typeof PlayerManager.getAll === 'function') {
        const all = PlayerManager.getAll();
        if (Array.isArray(all)) {
            return all.find((p) => Number(p?.id) === numericId) || null;
        }
    }
    return null;
}

function refreshBookForPlayerOrId(playerOrId) {
    const player = resolveOnlinePlayer(playerOrId);
    if (player) hubService.invalidatePlayer(player);
    if (player && openBookPlayers.has(player.id)) {
        void refreshBook(player);
    }
}

async function handleHubOpenDestination(player, rawPayload) {
    if (!player || player.connected === false || !bookRateLimiter.allow(player.id)) return;
    let payload = {};
    try {
        payload = typeof rawPayload === 'string' ? JSON.parse(rawPayload || '{}') : (rawPayload || {});
    } catch (_) {
        return;
    }
    const destinationId = String(payload.destinationId || '').trim().toLowerCase();
    if (!destinationId) return;

    const resolved = await hubService.resolveDestination(player, destinationId);
    if (!resolved.ok) {
        audioCue(player, 'denied', 1.2);
        player.emit('viccs:ui:book:feedback', JSON.stringify({
            message: resolved.reason || 'Destino indisponível no momento.',
        }));
        return;
    }

    const { type, target } = resolved.action;
    audioCue(player, 'uiClick', 1.2);

    if (type === 'page') {
        player.emit('viccs:ui:book:navigate', JSON.stringify({ pageId: target }));
        return;
    }

    if (type === 'internal' && target === 'worldmap') {
        closeBook(player, false);
        setTimeout(() => {
            if (player.connected === false) return;
            player.emit('viccs:ui:worldmap:open', '{}');
        }, 65);
        return;
    }

    if (type === 'internal' && target === 'crosshair') {
        closeBook(player, false);
        setTimeout(() => {
            if (player.connected === false) return;
            void openCrosshairEditorForPlayer(player).catch(() => {});
        }, 65);
        return;
    }

    if (type === 'internal' && target === 'keybinds') {
        closeBook(player, false);
        setTimeout(() => {
            if (player.connected === false) return;
            player.emit('viccs:ui:keybinds:open', '{}');
        }, 65);
        return;
    }

    if (type === 'internal' && (target === 'hudEditor' || target === 'hud-editor')) {
        const charId = getActiveCharacterId(player);
        const state = await resolveHudLayoutState(charId);
        openBookPlayers.delete(player.id);
        player.emit('viccs:ui:book:close', '{}');
        setTimeout(() => {
            if (player.connected === false) return;
            player.emit('viccs:ui:hud:editor:open', JSON.stringify(state));
        }, 75);
        return;
    }

    if (type === 'service') {
        await handleBookAction(player, { action: 'open-service', serviceTarget: target });
        return;
    }

    if (type === 'event') {
        closeBook(player, false);
        setTimeout(() => {
            if (player.connected === false) return;
            try {
                logger.info(`[hub:openDestination] despachando evento '${target}' (dest='${destinationId}', player=#${player.id})`);
                Events.emit(target, { player, playerId: player.id, source: 'hub' });
            } catch (err) {
                logger.warn(`Erro ao emitir evento '${target}' pelo hub: ${err instanceof Error ? err.message : String(err)}`);
            }
        }, 65);
    }
}

async function handleHubReportProblem(player, rawPayload) {
    if (!player || player.connected === false) return;
    const result = await hubService.handleProblemReport(player, rawPayload);
    audioCue(player, result.ok ? 'uiConfirm' : 'denied', 1.2);
    player.emit('viccs:ui:hub:reportResult', JSON.stringify(result));
}

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        audioAvailable: Boolean(getOptApi('hmp-audio')),
        magicEyeEnabled: config.featureToggles?.magicEyeEnabled !== false,
        playerBookEnabled: config.featureToggles?.playerBookEnabled !== false,
        eyeProviders: eyeTargetProviders.size,
        bookProviders: bookPageProviders.size,
        hubDestinations: hubService?.status?.()?.destinationsCount ?? 0,
        uptimeMs: Date.now() - startedAt,
    };
}

const eyeApi = Object.freeze({
    registerTargetProvider,
    unregisterTargetProvider: (id, resource = 'custom') => eyeTargetProviders.delete(`${resource}:${id}`),
});

const bookApi = Object.freeze({
    open: openBook,
    close: (player) => closeBook(player, false),
    toggle: toggleBook,
    refresh: refreshBook,
    registerPageProvider,
    unregisterPageProvider: (id, resource = 'custom') => bookPageProviders.delete(`${resource}:${id}`),
});

const studentJourneyService = createStudentJourneyService({
    getOptApi,
    getCoreApi: () => getOptApi('hmp-core'),
    logger,
});

const keybindService = createKeybindService({
    mysql: getOptApi('hmp-mysql'),
    logger,
});

const wandApi = Object.freeze({
    isEquipped: (player) => readServerWandEquipped(player),
    isManaLocked: (playerOrId) => isServerManaLocked(typeof playerOrId === 'object' ? playerOrId?.id : playerOrId),
    hasWand: (player) => checkPlayerHasWandAsync(player),
    canCast: (player) => {
        if (!player || player.connected === false) return { ok: false, code: 'PLAYER_UNAVAILABLE' };
        if (isServerManaLocked(player.id)) return { ok: false, code: 'WAND_MANA_LOCKED' };
        if (checkSyncPlayerHasWand(player) === false) return { ok: false, code: 'WAND_NOT_OWNED' };
        if (!readServerWandEquipped(player)) return { ok: false, code: 'WAND_STOWED' };
        return { ok: true, code: 'OK' };
    },
    canToggle: (player) => {
        if (!player || player.connected === false) return { ok: false, code: 'PLAYER_UNAVAILABLE' };
        if (isServerManaLocked(player.id)) return { ok: false, code: 'WAND_MANA_LOCKED' };
        if (checkSyncPlayerHasWand(player) === false) return { ok: false, code: 'WAND_NOT_OWNED' };
        if (!readServerWandEquipped(player)) return { ok: false, code: 'WAND_STOWED' };
        return { ok: true, code: 'OK' };
    },
});

const wandOwnedCacheByChar = new Map();
function checkSyncPlayerHasWand(player) {
    try {
        const cid = getActiveCharacterId(player);
        if (cid && wandOwnedCacheByChar.has(cid)) return wandOwnedCacheByChar.get(cid);
    } catch (_) { }
    return null;
}

async function checkPlayerHasWandAsync(player) {
    try {
        const cid = getActiveCharacterId(player);
        const questState = await getOptApi('viccs-quests')?.quests?.getState?.(player).catch(() => null);
        const res = await hasWand({
            player,
            characterId: cid,
            inventoryApi: getOptApi('hmp-inventory'),
            wandsApi: getOptApi('viccs-characters')?.wands || null,
            questState,
        });
        const owned = Boolean(res?.owned ?? res);
        if (cid) wandOwnedCacheByChar.set(cid, owned);
        return owned;
    } catch (_) {
        return false;
    }
}

const radialService = createRadialService({
    getCoreApi: () => getOptApi('hmp-core'),
    getDatabase: () => getHudDatabase(),
    getInventoryGrid: () => inventoryGridService,
    getInventoryApi: () => getOptApi('hmp-inventory'),
    getQuestsApi: () => getOptApi('viccs-quests')?.quests || null,
    getWandsApi: () => getOptApi('viccs-characters')?.wands || null,
    getWandApi: () => wandApi,
    getNeedsApi: () => getOptApi('viccs-needs')?.needs || getOptApi('viccs-needs') || null,
    onBindingsChanged: (player) => inventoryGridService.emitGridState(player),
    notify,
    audioCue,
    logger,
});

const hubService = createHubService({
    getBookSnapshot: (player) => (ViccsCore.ecosystem?.getPlayerBookSnapshot
        ? ViccsCore.ecosystem.getPlayerBookSnapshot(player)
        : null),
    getNeedsApi: () => getOptApi('viccs-needs')?.needs || getOptApi('viccs-needs') || null,
    getEconomyApi: () => getOptApi('viccs-economy') || null,
    getXpApi: () => ViccsCore?.xp || null,
    getClassesApi: () => getOptApi('viccs-classes') || null,
    getVoiceState: (player) => voiceController.buildPlayerVoiceState(player),
    getViccsVoiceApi: () => getOptApi('viccs-voice') || null,
    getDefaultPttKey: () => voiceController.config?.pushToTalkKey || 'v',
    getDatabase: () => getHudDatabase(),
    getCoreApi: () => getOptApi('hmp-core') || null,
    getAuditApi: () => ViccsCore?.audit || null,
    worldMapsProjection: WorldMapProjection,
    logger,
});

const hubApi = Object.freeze({
    registerDestination: (spec, resource = 'custom') => hubService.registerDestination(spec, resource),
    unregisterDestination: (id, resource = null) => hubService.unregisterDestination(id, resource),
    notifyBadgeChanged: (playerOrId) => {
        Events.emit('viccs:ui:hub:badgeChanged', { playerOrId });
    },
    getSnapshot: (player, opts) => hubService.buildHubSnapshot(player, opts),
    listDestinations: () => hubService.listRegisteredDestinations(),
    status: () => hubService.status(),
});

Exports.register('notify', notify);
Exports.register('parchment', parchment);
Exports.register('fade', fade);
Exports.register('houseTheme', houseTheme);
Exports.register('audioCue', audioCue);
Exports.register('eye', eyeApi);
Exports.register('book', bookApi);
Exports.register('hub', hubApi);
const crosshairService = createCrosshairService({
    getDatabase: () => getHudDatabase(),
    config: config.crosshair || {},
    logger,
});

function getActiveCharacterIdSafe(player) {
    const core = getOptApi('hmp-core');
    const ch = core?.characters?.active ? core.characters.active(player) : null;
    const cid = Number(ch?.id || 0);
    return Number.isSafeInteger(cid) && cid > 0 ? cid : null;
}

async function emitCrosshairState(player) {
    if (!player || player.connected === false) return null;
    const cid = getActiveCharacterIdSafe(player);
    const state = await crosshairService.getState(cid);
    try { player.emit('viccs:ui:crosshair:state', JSON.stringify(state)); } catch (_) {}
    return state;
}

async function openCrosshairEditorForPlayer(player) {
    if (!player || player.connected === false) return { ok: false };
    const state = await emitCrosshairState(player);
    try { player.emit('viccs:ui:crosshair:open', JSON.stringify(state || {})); } catch (_) {}
    return { ok: true };
}

Events.onClient('viccs:ui:crosshair:request', (player) => { void emitCrosshairState(player); });
Events.onClient('viccs:ui:crosshair:open', (player) => { void openCrosshairEditorForPlayer(player); });
Events.onClient('viccs:ui:crosshair:save', (player, raw) => {
    if (!player || player.connected === false) return;
    let payload = {};
    try { payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) {}
    const cid = getActiveCharacterIdSafe(player);
    void crosshairService.savePreset(cid, payload).then((res) => {
        try { player.emit('viccs:ui:crosshair:feedback', JSON.stringify({ ok: res.ok, message: res.message, selectedPresetId: res.presetId || null })); } catch (_) {}
        if (res.state) try { player.emit('viccs:ui:crosshair:state', JSON.stringify(res.state)); } catch (_) {}
    }).catch(() => {});
});
Events.onClient('viccs:ui:crosshair:duplicate', (player, raw) => {
    if (!player || player.connected === false) return;
    let payload = {};
    try { payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) {}
    const cid = getActiveCharacterIdSafe(player);
    void crosshairService.duplicatePreset(cid, payload.presetId).then((res) => {
        try { player.emit('viccs:ui:crosshair:feedback', JSON.stringify({ ok: res.ok, message: res.message, selectedPresetId: res.presetId || null })); } catch (_) {}
        if (res.state) try { player.emit('viccs:ui:crosshair:state', JSON.stringify(res.state)); } catch (_) {}
    }).catch(() => {});
});
Events.onClient('viccs:ui:crosshair:activate', (player, raw) => {
    if (!player || player.connected === false) return;
    let payload = {};
    try { payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) {}
    const cid = getActiveCharacterIdSafe(player);
    void crosshairService.activatePreset(cid, payload.presetId).then((res) => {
        try { player.emit('viccs:ui:crosshair:feedback', JSON.stringify({ ok: res.ok, message: res.message, selectedPresetId: res.presetId || null })); } catch (_) {}
        if (res.state) try { player.emit('viccs:ui:crosshair:state', JSON.stringify(res.state)); } catch (_) {}
    }).catch(() => {});
});
Events.onClient('viccs:ui:crosshair:delete', (player, raw) => {
    if (!player || player.connected === false) return;
    let payload = {};
    try { payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) {}
    const cid = getActiveCharacterIdSafe(player);
    void crosshairService.deletePreset(cid, payload.presetId).then((res) => {
        try { player.emit('viccs:ui:crosshair:feedback', JSON.stringify({ ok: res.ok, message: res.message })); } catch (_) {}
        if (res.state) try { player.emit('viccs:ui:crosshair:state', JSON.stringify(res.state)); } catch (_) {}
    }).catch(() => {});
});
Events.onClient('viccs:ui:crosshair:reset', (player) => {
    if (!player || player.connected === false) return;
    const cid = getActiveCharacterIdSafe(player);
    void crosshairService.resetDefault(cid).then((res) => {
        try { player.emit('viccs:ui:crosshair:feedback', JSON.stringify({ ok: res.ok, message: res.message, selectedPresetId: res.presetId || null })); } catch (_) {}
        if (res.state) try { player.emit('viccs:ui:crosshair:state', JSON.stringify(res.state)); } catch (_) {}
    }).catch(() => {});
});
Events.onClient('viccs:ui:crosshair:import', (player, raw) => {
    if (!player || player.connected === false) return;
    let payload = {};
    try { payload = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) {}
    const cid = getActiveCharacterIdSafe(player);
    void crosshairService.importCode(cid, payload.code, payload.name).then((res) => {
        try { player.emit('viccs:ui:crosshair:feedback', JSON.stringify({ ok: res.ok, message: res.message || res.reason, selectedPresetId: res.presetId || null })); } catch (_) {}
        if (res.state) try { player.emit('viccs:ui:crosshair:state', JSON.stringify(res.state)); } catch (_) {}
    }).catch(() => {});
});

try {
    if (Hmp?.commands?.register) {
        Hmp.commands.register('mira', {
            description: 'Abre o editor de mira/crosshair personalizável.',
            execute(player) {
                void openCrosshairEditorForPlayer(player).catch(() => {});
            },
        });
    }
} catch (_) {}

Events.on('hmp:character:loaded', (payload) => {
    const p = payload?.session?.player || payload?.player;
    if (p && p.connected !== false) void emitCrosshairState(p).catch(() => {});
});

const vaultBridge = Object.freeze({
    listItemsForVault: (player) => inventoryGridService.listItemsForVault(player),
    removeItemForVault: (player, itemOrKey, quantity) => inventoryGridService.removeItemForVault(player, itemOrKey, quantity),
    giveItemForVault: (player, itemEntry, quantity) => inventoryGridService.giveItemForVault(player, itemEntry, quantity),
    emitVaultRefresh: (player) => inventoryGridService.emitVaultRefresh(player),
});
Exports.register('inventoryGrid', Object.freeze({
    ...inventoryGridService,
    vaultBridge,
}));
Exports.register('radial', radialService);
Exports.register('crosshair', crosshairService);
Exports.register('keybinds', keybindService);
Exports.register('studentJourney', studentJourneyService);
Exports.register('wand', wandApi);
Exports.register('status', status);

ViccsCore.registry.register(RESOURCE_NAME, {
    version: RESOURCE_VERSION,
    priority: 25,
    enabled: config.featureToggles?.enabled !== false,
    ready: false,
    statusProvider: status,
});

Events.on('viccs:ui:notify', (player, payload) => notify(player, payload));
Events.on('viccs:ui:parchment', (player, payload) => { void parchment(player, payload); });

// ── Feedback Toast/SFX de Life Skills & Interações de Mundo ──
const LIFESKILL_LABELS_PT = Object.freeze({
    herbology: 'Herbologia',
    potions: 'Poções',
    mining: 'Mineração',
    blacksmithing: 'Forja',
    woodcutting: 'Corte de Madeira',
    carpentry: 'Marcenaria',
});

const LIFESKILL_QUALITY_LABELS_PT = Object.freeze({
    common: 'Comum',
    fine: 'Fina',
    superior: 'Superior',
    masterwork: 'Obra-Prima',
});

const WORLD_INTERACTION_DENIED_THROTTLE_MS = 1500;
const worldInteractionDeniedLastAt = new Map();

function resolveLifeSkillLabel(skillId) {
    const key = String(skillId || '').trim().toLowerCase();
    return LIFESKILL_LABELS_PT[key] || (key ? key : 'Ofício');
}

function resolveLifeSkillItemLabel(itemId) {
    const raw = String(itemId || '').trim();
    if (!raw) return 'Item';
    try {
        const catalog = getOptApi('viccs-items')?.catalog;
        if (typeof catalog?.label === 'function') {
            const label = catalog.label(raw, null);
            if (label && typeof label === 'string' && label.trim()) return label.trim();
        }
        const def = catalog?.get?.(raw);
        if (def?.label && typeof def.label === 'string' && def.label.trim()) return def.label.trim();
    } catch (_) {}
    try {
        const invDef = getOptApi('hmp-inventory')?.items?.get?.(raw);
        if (invDef?.label && typeof invDef.label === 'string' && invDef.label.trim()) return invDef.label.trim();
    } catch (_) {}
    return raw
        .replace(/^native:/i, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function resolveLifeSkillPlayer(payload) {
    const direct = resolveOnlinePlayer(payload?.player || payload?.playerId);
    if (direct) return direct;
    const charId = Number(payload?.characterId || 0);
    return charId > 0 ? findPlayerByCharacterId(charId) : null;
}

function notifyLifeSkillCraft(payload, isRefined) {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    const output = payload?.output || (Array.isArray(payload?.outputs) ? payload.outputs[0] : null) || {};
    const itemId = output.itemId || payload?.recipeId || '';
    const itemLabel = resolveLifeSkillItemLabel(itemId);
    const qty = Math.max(1, Math.trunc(Number(output.qty) || 1));
    const qualityKey = String(payload?.quality?.quality || output?.metadata?.quality || 'common').trim().toLowerCase();
    const qualityLabel = LIFESKILL_QUALITY_LABELS_PT[qualityKey] || qualityKey;
    const xpAmount = Math.max(0, Math.round(Number(payload?.xpResult?.amount) || 0));
    const feeGalleons = Math.max(0, Math.round(Number(payload?.feeGalleons) || 0));
    const manaSpent = Math.max(0, Math.round(Number(payload?.manaSpent) || 0));

    const parts = [`${qty}x ${itemLabel} (${qualityLabel})`];
    if (xpAmount > 0) parts.push(`+${xpAmount} XP`);
    if (feeGalleons > 0) parts.push(`Taxa: ${feeGalleons} G`);
    const manaSuffix = manaSpent > 0 ? ` · -${manaSpent} Mana` : '';

    notify(player, {
        title: isRefined ? 'Refino Concluído' : 'Fabricação Concluída',
        description: `${parts.join(' • ')}${manaSuffix}`,
        tone: 'reward',
        duration: 4000,
    });
}

Events.on('viccs:lifeskill:gatherStarted', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    try {
        player.emit?.('viccs:ui:hud:gatherStart', JSON.stringify({
            nodeId: payload?.nodeId || null,
            nodeLabel: payload?.nodeLabel || '',
            skillId: payload?.skillId || 'herbology',
            pos: payload?.position || null,
            durationMs: Math.max(400, Number(payload?.durationMs) || 1800),
            tool: payload?.tool || null,
            ritual: payload?.ritual || null,
        }));
    } catch (_) {}
});

Events.on('viccs:lifeskill:gatherCancelled', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    try {
        player.emit?.('viccs:ui:hud:gatherCancel', JSON.stringify({
            nodeId: payload?.nodeId || null,
        }));
    } catch (_) {}
});

Events.on('viccs:lifeskill:gathered', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    const items = Array.isArray(payload?.items) ? payload.items : [];
    const summaryParts = [];
    const flyItems = [];
    for (const entry of items) {
        const itemId = entry?.itemId || entry?.item || '';
        const qty = Math.max(1, Math.trunc(Number(entry?.qty ?? entry?.amount ?? entry?.count) || 1));
        if (!itemId) continue;
        const label = String(entry?.label || '').trim() || resolveLifeSkillItemLabel(itemId);
        summaryParts.push(`${qty}x ${label}`);
        flyItems.push({ itemId, label, qty, icon: entry?.icon || null });
    }
    if (summaryParts.length === 0) return;
    const xpAmount = Math.max(0, Math.round(Number(payload?.xpResult?.amount) || 0));
    const areaCount = Array.isArray(payload?.areaTargets) ? payload.areaTargets.length : 0;
    const manaSpent = Math.max(0, Math.round(Number(payload?.manaSpent) || 0));
    const extras = [];
    if (xpAmount > 0) extras.push(`+${xpAmount} XP`);
    if (areaCount > 0) extras.push(`Área +${areaCount}`);
    const manaSuffix = manaSpent > 0 ? ` · -${manaSpent} Mana` : '';
    const description = extras.length > 0
        ? `${summaryParts.join(', ')} • ${extras.join(' • ')}${manaSuffix}`
        : `${summaryParts.join(', ')}${manaSuffix}`;
    notify(player, {
        title: payload?.bonusProc ? 'Coleta Abundante' : 'Coleta Concluída',
        description,
        tone: 'reward',
        duration: 3600,
    });
    const nodePos = payload?.position || null;
    try {
        player.emit?.('viccs:ui:hud:gatherFeedback', JSON.stringify({
            nodeId: payload?.nodeId || null,
            skillId: payload?.skillId || 'herbology',
            pos: nodePos,
            items: flyItems,
            xp: xpAmount,
            tool: payload?.tool || null,
            ritual: payload?.ritual || null,
            bonusProc: Boolean(payload?.bonusProc),
            areaTargets: areaCount,
        }));
    } catch (_) {}
    if (nodePos && typeof nodePos === 'object') {
        const lootColor = payload?.ritual?.color || '#3ecf8e';
        const first = flyItems[0];
        if (first) {
            try {
                player.emit?.('viccs:ui:hud:damageNumber', JSON.stringify({
                    id: `ls-loot-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                    kind: 'loot',
                    targetType: 'npc',
                    amount: first.qty,
                    label: `+${first.qty}x ${first.label}`.slice(0, 36),
                    color: lootColor,
                    pos: nodePos,
                    ttlMs: 1350,
                }));
            } catch (_) {}
        }
        if (xpAmount > 0) {
            try {
                player.emit?.('viccs:ui:hud:damageNumber', JSON.stringify({
                    id: `ls-xp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                    kind: 'xp',
                    targetType: 'npc',
                    amount: xpAmount,
                    label: `+${xpAmount} XP`,
                    color: '#e8c468',
                    pos: { x: Number(nodePos.x) || 0, y: Number(nodePos.y) || 0, z: (Number(nodePos.z) || 0) + 28 },
                    ttlMs: 1450,
                }));
            } catch (_) {}
        }
    }
});

Events.on('viccs:lifeskill:refined', (payload) => notifyLifeSkillCraft(payload, true));
Events.on('viccs:lifeskill:crafted', (payload) => notifyLifeSkillCraft(payload, false));

Events.on('viccs:lifeskill:levelUp', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    const skillName = resolveLifeSkillLabel(payload?.skillId);
    const level = Math.max(1, Math.trunc(Number(payload?.level) || 1));
    const prevLevel = Math.max(1, Math.trunc(Number(payload?.previousLevel ?? (level - 1))) || 1);
    const tierUnlocked = payload?.tierUnlocked || (level % 10 === 0 ? `Tier ${Math.min(5, Math.floor(level / 10) + 1)} disponível` : null);
    try {
        player.emit?.('viccs:ui:hud:levelUp', JSON.stringify({
            kind: 'lifeskill',
            skillId: payload?.skillId || null,
            skillLabel: skillName,
            level,
            previousLevel: prevLevel,
            tierUnlocked,
            rewards: tierUnlocked ? [tierUnlocked] : [],
        }));
    } catch (_) {}
    notify(player, {
        title: 'Novo Nível de Ofício',
        description: `Ofício ${skillName} subiu para Nv ${level}!`,
        tone: 'reward',
        duration: 4500,
    });
});

Events.on('viccs:lifeskill:aptitudeUp', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    const skillName = resolveLifeSkillLabel(payload?.skillId);
    const aptitudeLevel = Math.max(1, Math.trunc(Number(payload?.aptitudeLevel ?? 1)) || 1);
    try {
        player.emit?.('viccs:ui:hud:levelUp', JSON.stringify({
            kind: 'aptitude',
            skillId: payload?.skillId || null,
            skillLabel: skillName,
            aptitudeLevel,
            rewards: [`+1 Aptidão em ${skillName}`],
        }));
    } catch (_) {}
    notify(player, {
        title: 'Aptidão Elevada',
        description: `Aptidão +1 em ${skillName}!`,
        tone: 'reward',
        duration: 4500,
    });
});

Events.on('viccs:collectibles:categoryCompleted', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    const label = String(payload?.label || payload?.title || payload?.category || 'Categoria').trim();
    const total = Math.max(0, Math.trunc(Number(payload?.total) || 0));
    const done = Math.max(0, Math.trunc(Number(payload?.done ?? total) || 0));
    const before = total > 0 ? `${Math.max(0, done - 1)}/${total}` : '';
    const after = total > 0 ? `${done}/${total}` : '';
    const gains = Array.isArray(payload?.gains) && payload.gains.length > 0
        ? payload.gains
        : ['Categoria 100% concluída'];
    const icon = payload?.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FG_Collections.png';
    try {
        player.emit?.('viccs:ui:hud:levelUp', JSON.stringify({
            kind: 'collectible',
            eyebrow: 'GUIA DE COLECIONÁVEIS',
            title: label,
            before,
            after,
            gains,
            icon,
        }));
    } catch (_) {}
});

Events.on('viccs:lifeskill:specialized', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    let description;
    if (payload?.action === 'respec') {
        description = payload?.toSkillId
            ? `Especialização alterada para ${resolveLifeSkillLabel(payload.toSkillId)}.`
            : `Especialização removida de ${resolveLifeSkillLabel(payload?.fromSkillId)}.`;
    } else {
        description = `Especialização ativada em ${resolveLifeSkillLabel(payload?.skillId)}!`;
    }
    notify(player, {
        title: 'Especialização de Ofício',
        description,
        tone: 'success',
        duration: 4000,
    });
});

Events.on('viccs:lifeskill:nodeDiscovered', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    const nodeLabel = String(payload?.label || payload?.nodeId || 'Nó').trim();
    notify(player, {
        title: 'Descoberta',
        description: `Novo nó descoberto: ${nodeLabel}`,
        tone: 'success',
        duration: 4000,
    });
});

Events.on('viccs:lifeskill:soldToNpc', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    const qty = Math.max(1, Math.trunc(Number(payload?.qty) || 1));
    const itemLabel = resolveLifeSkillItemLabel(payload?.itemId);
    const total = Math.max(0, Math.round(Number(payload?.totalGalleons) || 0));
    notify(player, {
        title: 'Venda Concluída',
        description: `Vendido ${qty}x ${itemLabel} por ${total} Galeões`,
        tone: 'reward',
        duration: 3800,
    });
});

Events.on('viccs:lifeskill:furniturePlaced', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    notify(player, {
        title: 'Mobiliário',
        description: 'Mobiliário posicionado!',
        tone: 'success',
        duration: 3400,
    });
});

Events.on('viccs:worldInteraction:denied', (payload) => {
    const player = resolveLifeSkillPlayer(payload);
    if (!player || player.connected === false) return;
    const reasonKey = String(payload?.reason || '').trim().toLowerCase();
    const throttleKey = `${player.id}:${String(payload?.nodeId || '')}:${reasonKey}`;
    const nowMs = Date.now();
    const lastMs = worldInteractionDeniedLastAt.get(throttleKey) || 0;
    if (nowMs - lastMs < WORLD_INTERACTION_DENIED_THROTTLE_MS) return;
    worldInteractionDeniedLastAt.set(throttleKey, nowMs);

    const requiredTool = String(payload?.requiredToolLabel || '').trim()
        || (payload?.requiredTool ? resolveLifeSkillItemLabel(payload.requiredTool) : '');
    let description;
    if (reasonKey === 'missing_wand') {
        description = 'Equipe sua varinha para coletar este recurso.';
    } else if (reasonKey === 'tool_broken') {
        description = 'Sua ferramenta equipada está quebrada. Repare-a antes de continuar.';
    } else if (reasonKey === 'missing_tool' || reasonKey === 'wrong_tool_type' || reasonKey === 'tool_tier_too_low') {
        description = requiredTool
            ? `Ferramenta necessária: ${requiredTool}.`
            : 'Equipe a ferramenta adequada para interagir aqui.';
    } else if (reasonKey === 'respawning') {
        description = 'Este recurso ainda está se regenerando. Aguarde um instante.';
    } else if (reasonKey === 'cooldown') {
        description = 'Aguarde um instante antes de interagir novamente.';
    } else {
        description = String(payload?.message || 'Não foi possível interagir com este objeto agora.').trim();
    }

    notify(player, {
        title: 'Interação Bloqueada',
        description,
        tone: 'warning',
        duration: 3600,
    });
});

Events.onClient('viccs:ui:eye:query', (player, raw) => { void handleEyeQuery(player, raw, false); });
Events.onClient('viccs:ui:eye:scan', (player, raw) => { void handleEyeQuery(player, raw, true); });
Events.onClient('viccs:ui:eye:trigger', (player, raw) => { void handleEyeTrigger(player, raw); });
Events.onClient('viccs:ui:seating:ended', (player) => {
    if (player) seatingTracker.releasePlayer(player.id);
});

Events.onClient('viccs:ui:book:toggle', (player, raw) => {
    let opts = {};
    try {
        opts = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
    } catch (_) { }
    void toggleBook(player, opts);
});
Events.onClient('viccs:ui:book:action', (player, raw) => { void handleBookAction(player, raw); });
Events.onClient('viccs:ui:book:closed', (player) => {
    if (player && openBookPlayers.delete(player.id)) {
        clearPendingHubPush(player.id);
        audioCue(player, 'bookClose', 1.5);
    }
});
Events.onClient('viccs:ui:hub:openDestination', (player, raw) => { void handleHubOpenDestination(player, raw); });
Events.onClient('viccs:ui:hub:reportProblem', (player, raw) => { void handleHubReportProblem(player, raw); });
Events.on('viccs:ui:hub:badgeChanged', (payload) => {
    scheduleHubSnapshotPush(payload?.player || payload?.playerId || payload?.playerOrId, { debounceMs: 80, invalidate: true });
});

async function emitHudMeta(playerOrId) {
    if (config.featureToggles?.enabled === false || config.featureToggles?.hudEnabled === false) return;
    const player = resolveOnlinePlayer(playerOrId);
    if (!player || typeof player.emit !== 'function' || player.connected === false) return;

    const snapshot = ViccsCore.ecosystem?.getPlayerBookSnapshot
        ? await ViccsCore.ecosystem.getPlayerBookSnapshot(player).catch(() => null)
        : null;
    const char = snapshot?.character || {};
    const onb = snapshot?.onboarding || {};
    const res = snapshot?.resources || {};

    let level = null;
    let xpCurrent = null;
    let xpNextLevel = null;
    let xpPercent = null;
    try {
        const xpApi = ViccsCore?.xp || null;
        if (char.id && typeof xpApi?.get === 'function') {
            const xpProfile = await xpApi.get(char.id).catch(() => null);
            if (xpProfile && Number.isFinite(Number(xpProfile.level))) {
                level = Math.max(1, Math.round(Number(xpProfile.level)));
            }
            if (xpProfile) {
                const rawCur = Number(xpProfile.xpIntoLevel ?? xpProfile.xpCurrent);
                const rawNext = Number(xpProfile.xpForNextLevel ?? xpProfile.xpNextLevel ?? xpProfile.xpNext);
                const rawPct = Number(xpProfile.xpPct ?? xpProfile.xpPercent);
                if (Number.isFinite(rawCur)) xpCurrent = Math.max(0, Math.round(rawCur));
                if (Number.isFinite(rawNext) && rawNext > 0) xpNextLevel = Math.max(1, Math.round(rawNext));
                if (Number.isFinite(rawPct)) {
                    xpPercent = Math.max(0, Math.min(100, Math.round(rawPct * 100) / 100));
                } else if (xpCurrent !== null && xpNextLevel !== null) {
                    xpPercent = Math.max(0, Math.min(100, Math.round((xpCurrent / xpNextLevel) * 10000) / 100));
                }
            }
        }
    } catch (_) { }

    let inHouse = false;
    let houseName = '';
    try {
        const vw = Number(typeof player.getVirtualWorld === 'function' ? player.getVirtualWorld() : (player.virtualWorld ?? 0)) || 0;
        if (vw >= 30000) inHouse = true;
        const housingApi = getOptApi('viccs-housing');
        const inst = typeof housingApi?.instances?.getPlayerInstance === 'function'
            ? housingApi.instances.getPlayerInstance(player.id)
            : null;
        const sancSession = typeof housingApi?.sanctuary?.access?.getSession === 'function'
            ? housingApi.sanctuary.access.getSession(player)
            : null;
        if (inst || sancSession) {
            inHouse = true;
            houseName = String(inst?.houseName || sancSession?.houseName || '').trim();
        }
    } catch (_) { }

    const payload = buildHudPayload({
        hasCharacter: Boolean(onb.hasCharacter),
        house: char.house || snapshot?.house || config.theme?.defaultHouse,
        houseLabel: char.houseLabel || 'Hogwarts',
        yearLabel: char.academicYearLabel || '1º Ano',
        name: char.name || player.nickname || 'Bruxo',
        galleons: res.galleons ?? null,
        level,
    });
    payload.inHouse = inHouse;
    payload.housingMode = inHouse;
    payload.houseName = houseName || (inHouse ? 'Sua Moradia' : '');
    if (xpCurrent !== null) payload.xpCurrent = xpCurrent;
    if (xpNextLevel !== null) payload.xpNextLevel = xpNextLevel;
    if (xpPercent !== null) payload.xpPercent = xpPercent;

    player.emit('viccs:ui:hud:meta', JSON.stringify(payload));
}

const equippedCustomByPlayer = new Map();

function getEquippedCustomMap(playerId) {
    const existing = equippedCustomByPlayer.get(playerId);
    return existing && typeof existing === 'object' ? { ...existing } : {};
}

function updateEquippedCustomMap(playerId, wearRes) {
    if (!wearRes || !wearRes.slot) return;
    const current = getEquippedCustomMap(playerId);
    if (wearRes.unequipped || !wearRes.sourceKey) {
        delete current[wearRes.slot];
    } else {
        current[wearRes.slot] = {
            itemId: wearRes.nativeGearId || wearRes.itemId,
            nativeGearId: wearRes.nativeGearId || wearRes.itemId,
            sourceKey: wearRes.sourceKey,
            ...(wearRes.label ? { label: wearRes.label } : {}),
            ...(wearRes.variation ? { variation: wearRes.variation } : {}),
        };
    }
    if (Object.keys(current).length > 0) equippedCustomByPlayer.set(playerId, current);
    else equippedCustomByPlayer.delete(playerId);
}

async function handleEquipmentApply(player, rawPayload) {
    if (!player || player.connected === false) return;
    if (!equipmentRateLimiter.allow(player.id)) {
        const message = 'Aguarde um instante antes de trocar outro equipamento.';
        logger.warn(`[viccs-ui][equip] player #${player.id} code=RATE_LIMITED message=${message}`);
        audioCue(player, 'equipError', 1.2);
        player.emit('viccs:ui:equipment:result', JSON.stringify({
            ok: false,
            unequipped: false,
            slot: null,
            itemId: null,
            nativeGearId: null,
            sourceKey: null,
            label: null,
            variation: null,
            equipped: null,
            code: 'RATE_LIMITED',
            message,
            reason: message,
        }));
        return;
    }

    let parsed = {};
    try {
        parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload || '{}') : (rawPayload || {});
    } catch (_) {
        return;
    }

    const req = normalizeEquipmentRequest(parsed);
    if (!req) {
        const message = 'Solicitação de equipamento inválida.';
        logger.warn(`[viccs-ui][equip] player #${player.id} code=INVALID_REQUEST message=${message}`);
        audioCue(player, 'equipError', 1.2);
        player.emit('viccs:ui:equipment:result', JSON.stringify({
            ok: false,
            unequipped: false,
            slot: null,
            itemId: null,
            nativeGearId: null,
            sourceKey: null,
            label: null,
            variation: null,
            equipped: null,
            code: 'INVALID_REQUEST',
            message,
            reason: message,
        }));
        return;
    }

    const done = (ok, extra = {}) => {
        const isUnequip = Boolean(extra.unequipped ?? (req.kind === 'gear' && !req.itemId));
        const cue = ok ? (isUnequip ? 'unequip' : 'equip') : 'equipError';
        const message = extra.message || extra.reason || (
            ok
                ? (isUnequip ? 'Equipamento removido.' : 'Equipamento atualizado no personagem.')
                : 'Falha ao atualizar aparência.'
        );
        const resultPayload = {
            ...req,
            ...extra,
            ok: Boolean(ok),
            unequipped: isUnequip,
            slot: Object.prototype.hasOwnProperty.call(extra, 'slot') ? extra.slot : (req.slot ?? null),
            itemId: Object.prototype.hasOwnProperty.call(extra, 'itemId') ? extra.itemId : (req.itemId ?? null),
            nativeGearId: extra.nativeGearId ?? null,
            sourceKey: Object.prototype.hasOwnProperty.call(extra, 'sourceKey') ? extra.sourceKey : (req.sourceKey ?? null),
            label: extra.label ?? null,
            variation: Object.prototype.hasOwnProperty.call(extra, 'variation') ? extra.variation : (req.variation ?? null),
            equipped: extra.equipped ?? null,
            code: extra.code ?? null,
            message,
            reason: extra.reason || message,
        };
        if (!resultPayload.ok) {
            logger.warn(
                `[viccs-ui][equip] player #${player.id} slot=${resultPayload.slot || '-'} itemId=${resultPayload.itemId || '-'} sourceKey=${resultPayload.sourceKey || '-'} unequipped=${resultPayload.unequipped} code=${resultPayload.code || 'UNKNOWN'} message=${resultPayload.message}`
            );
        }
        audioCue(player, cue, 1.2);
        player.emit('viccs:ui:equipment:result', JSON.stringify(resultPayload));
        if (resultPayload.ok) refreshBookForPlayerOrId(player);
    };

    try {
        if (req.kind === 'wand') {
            // Regra de design fechada: a aparência da varinha é escolhida no Olivaras e permanece fixa.
            // Nenhuma rota pós-Olivaras pode reaplicar ou persistir skin/estilo de varinha.
            logger.info(`Troca de aparência de varinha bloqueada (pós-Olivaras) para player #${player.id}`);
            return done(false, {
                blocked: true,
                code: 'WAND_APPEARANCE_LOCKED',
                message: 'A aparência da varinha é escolhida no Olivaras e não pode ser alterada depois.',
                reason: 'A aparência da varinha é escolhida no Olivaras e não pode ser alterada depois.',
            });
        }

        const hasGearApi = Boolean(
            player.gear
            && (
                typeof player.gear.apply === 'function'
                || typeof player.gear.equip === 'function'
                || typeof player.gear.unequip === 'function'
            )
        );
        if (!hasGearApi) {
            return done(false, {
                code: 'GEAR_API_UNAVAILABLE',
                message: 'API de vestimentas indisponível.',
                reason: 'API de vestimentas indisponível.',
            });
        }

        const coreApi = getOptApi('hmp-core');
        let activeChar = null;
        try {
            activeChar = coreApi?.characters?.active?.(player) || null;
        } catch (charErr) {
            logger.warn(`Erro ao resolver personagem ativo para player #${player?.id}: ${charErr instanceof Error ? charErr.message : String(charErr)}`);
        }
        const invApi = getOptApi('hmp-inventory');
        const charsApi = getOptApi('viccs-characters');
        const wearRes = await applyWearableItem(player, req, {
            invApi,
            charsApi,
            logger,
            activeChar,
        });
        if (wearRes?.ok) {
            updateEquippedCustomMap(player.id, wearRes);
            try {
                const invData = invApi?.inventory?.get ? await invApi.inventory.get(player) : null;
                const baseSnap = {
                    equipped: typeof player.gear?.equipped === 'function' ? player.gear.equipped() : {},
                    availableBySlot: {},
                };
                const merged = buildMergedEquipmentSnapshot(baseSnap, invData?.items || [], getEquippedCustomMap(player.id));
                player.emit('viccs:ui:equipment:snapshot', JSON.stringify(merged));
            } catch (_) {}
            done(true, wearRes);
        } else {
            done(false, {
                unequipped: Boolean(wearRes?.unequipped ?? !req.itemId),
                slot: wearRes?.slot ?? req.slot ?? null,
                itemId: Object.prototype.hasOwnProperty.call(wearRes || {}, 'itemId') ? wearRes.itemId : (req.itemId ?? null),
                nativeGearId: wearRes?.nativeGearId ?? null,
                sourceKey: wearRes?.sourceKey ?? req.sourceKey ?? null,
                label: wearRes?.label ?? null,
                variation: Object.prototype.hasOwnProperty.call(wearRes || {}, 'variation') ? wearRes.variation : (req.variation ?? null),
                equipped: wearRes?.equipped ?? null,
                code: wearRes?.code || 'GEAR_APPLY_FAILED',
                message: wearRes?.message || wearRes?.reason || 'Falha ao atualizar aparência.',
                reason: wearRes?.reason || wearRes?.message || 'Falha ao atualizar aparência.',
            });
        }
    } catch (error) {
        const msg = error instanceof Error ? error.message : 'Falha ao atualizar aparência.';
        done(false, { code: 'GEAR_APPLY_EXCEPTION', message: msg, reason: msg });
    }
}

Events.onClient('viccs:ui:equipment:apply', (player, raw) => { void handleEquipmentApply(player, raw); });

Events.on('viccs:ui:equipment:refresh', (payload) => {
    const player = resolveOnlinePlayer(payload?.playerId);
    if (!player || player.connected === false) return;
    void (async () => {
        try {
            await inventoryGridService.emitGridState(player);
            const invApi = getOptApi('hmp-inventory');
            const invData = invApi?.inventory?.get ? await invApi.inventory.get(player) : null;
            const baseSnap = {
                equipped: typeof player.gear?.equipped === 'function' ? player.gear.equipped() : {},
                availableBySlot: {},
            };
            const merged = buildMergedEquipmentSnapshot(baseSnap, invData?.items || [], getEquippedCustomMap(player.id));
            player.emit('viccs:ui:equipment:snapshot', JSON.stringify(merged));
        } catch (err) {
            logger.debug(`Erro em viccs:ui:equipment:refresh: ${err instanceof Error ? err.message : String(err)}`);
        }
    })();
});

function handleSaveSystemPrefs(player, raw) {
    if (!player || player.connected === false || !bookRateLimiter.allow(player.id)) return;
    const charId = getActiveCharacterId(player);
    if (!charId) return;
    let body = {};
    try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) { return; }
    if (!body || typeof body !== 'object') return;
    void (async () => {
        const existing = await resolveSystemPrefs(charId);
        const merged = {
            damageNumbers: body.damageNumbers && typeof body.damageNumbers === 'object'
                ? { ...existing.damageNumbers, ...body.damageNumbers }
                : existing.damageNumbers,
            notifications: body.notifications && typeof body.notifications === 'object'
                ? { ...existing.notifications, ...body.notifications }
                : existing.notifications,
            worldDrops: body.worldDrops && typeof body.worldDrops === 'object'
                ? { ...existing.worldDrops, ...body.worldDrops }
                : existing.worldDrops,
            seasonClock: body.seasonClock && typeof body.seasonClock === 'object'
                ? { ...existing.seasonClock, ...body.seasonClock }
                : existing.seasonClock,
        };
        const norm = normalizeSystemPrefs(merged);
        await getHudDatabase().saveSystemPrefs(charId, norm);
        pushSystemPrefsToPlayer(player, norm);
        audioCue(player, 'uiConfirm', 1.1);
        player.emit('viccs:ui:book:feedback', JSON.stringify({ message: 'Preferências de Sistema salvas.' }));
    })().catch((err) => {
        logger.warn(`Erro ao salvar systemPrefs char #${charId}: ${err instanceof Error ? err.message : String(err)}`);
    });
}

Events.onClient('viccs:ui:system:prefs:save', handleSaveSystemPrefs);
Events.onClient('viccs:ui:systemPrefs:save', handleSaveSystemPrefs);

Events.onClient('viccs:ui:hud:layout:save', (player, raw) => {
    if (!player || !bookRateLimiter.allow(player.id)) return;
    const charId = getActiveCharacterId(player);
    if (!charId) return;
    let body = {};
    try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) { return; }
    const slotIndex = Math.trunc(Number(body.slotIndex) || 1);
    const slotName = normalizeHudSlotName(body.slotName, slotIndex);
    const layout = normalizeHudLayout(body.layout || {});
    const activate = body.activate !== false;
    void (async () => {
        const db = getHudDatabase();
        const saved = await db.saveLayoutSlot(charId, { slotIndex, slotName, layout, activate });
        const state = await emitHudLayoutState(player, charId);
        audioCue(player, 'uiConfirm', 1.2);
        refreshBookForPlayerOrId(player);
        notify(player, {
            title: 'HUD Personalizada Salva',
            description: saved ? `Slot ${saved.slotIndex} ("${saved.slotName}") salvo e aplicado.` : 'Layout salvo.',
            tone: 'success',
        });
        if (openBookPlayers.has(player.id) && state) {
            void refreshBook(player);
        }
    })().catch((err) => {
        logger.warn(`Erro ao salvar layout da HUD para char #${charId}: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.onClient('viccs:ui:hud:layout:load', (player, raw) => {
    if (!player || !bookRateLimiter.allow(player.id)) return;
    const charId = getActiveCharacterId(player);
    if (!charId) return;
    let body = {};
    try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) { return; }
    const slotIndex = Math.trunc(Number(body.slotIndex) || 0);
    void (async () => {
        const db = getHudDatabase();
        const activated = await db.activateLayoutSlot(charId, slotIndex);
        await emitHudLayoutState(player, charId);
        audioCue(player, 'uiConfirm', 1.2);
        refreshBookForPlayerOrId(player);
        notify(player, {
            title: 'HUD Atualizada',
            description: slotIndex === 0
                ? 'Layout padrão da HUD restaurado.'
                : (activated ? `Layout "${activated.slotName}" carregado.` : 'Slot selecionado está vazio.'),
            tone: 'inform',
        });
    })().catch((err) => {
        logger.warn(`Erro ao carregar layout da HUD para char #${charId}: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.onClient('viccs:ui:hud:layout:rename', (player, raw) => {
    if (!player || !bookRateLimiter.allow(player.id)) return;
    const charId = getActiveCharacterId(player);
    if (!charId) return;
    let body = {};
    try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (_) { return; }
    const slotIndex = Math.trunc(Number(body.slotIndex) || 1);
    const slotName = normalizeHudSlotName(body.slotName, slotIndex);
    void (async () => {
        const db = getHudDatabase();
        await db.renameLayoutSlot(charId, slotIndex, slotName);
        await emitHudLayoutState(player, charId);
        audioCue(player, 'uiClick', 1.0);
        refreshBookForPlayerOrId(player);
    })().catch((err) => {
        logger.warn(`Erro ao renomear slot da HUD para char #${charId}: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('hmp:character:loaded', (payload) => {
    const player = payload?.session?.player;
    if (!player || typeof player.emit !== 'function') return;
    emitPlayerHouseTheme(player);
    const loadedCharId = Number(payload?.character?.id || getActiveCharacterId(player) || 0);
    if (loadedCharId) {
        void resolveSystemPrefs(loadedCharId).then((prefs) => pushSystemPrefsToPlayer(player, prefs)).catch(() => {});
    }
    pushCalendarStateToPlayer(player);
    player.emit('viccs:ui:eye:config', JSON.stringify({
        enabled: config.featureToggles?.magicEyeEnabled !== false,
        key: config.eye?.key || 'alt',
        mode: config.eye?.mode === 'toggle' ? 'toggle' : 'hold',
        radiusCm: Number(config.eye?.radiusCm) || 1800,
        scanIntervalMs: Number(config.eye?.scanIntervalMs) || 140,
        syncIntervalMs: Number(config.eye?.syncIntervalMs) || 450,
    }));
    player.emit('viccs:ui:book:config', JSON.stringify({
        enabled: config.featureToggles?.playerBookEnabled !== false,
        disableNativePauseMenu: config.featureToggles?.disableNativePauseMenu !== false,
        key: config.book?.key || 'escape',
        settingsKey: '',
        allowNativeMenuToggle: false,
    }));
    player.emit('viccs:ui:hud:config', JSON.stringify({
        ...buildHudConfigPayload(config),
        worldMaps: WorldMapProjection.getConfigSnapshot(),
        allowNativeMenuToggle: false,
    }));
    applyServerPlayerNametagPolicy(player);
    player.emit('viccs:ui:nametags:policy', JSON.stringify({
        showPlayerNametags: config.nametags?.showPlayerNametags === true,
    }));
    player.emit('viccs:ui:audio:config', JSON.stringify({
        mutedNativeEvents: buildMutedNativeAudioEventsList(config),
    }));
    void syncNativeMenuAuthForPlayer(player);
    void worldMapBridge.syncPlayer(player).catch(() => {});
    player.emit('viccs:ui:seating:config', JSON.stringify(buildClientSeatingConfig(seatingConfig)));
    player.emit('viccs:ui:logout:config', JSON.stringify(buildLogoutConfigPayload(config)));
    voiceController.syncPlayerConfig(player, { resetDefaultTier: false });
    void emitHudLayoutState(player, payload?.character?.id);
    void emitHudMeta(player);

    const charId = Number(payload?.character?.id || 0);
    if (charId > 0) {
        void (async () => {
            const coreApi = getOptApi('hmp-core');
            if (!coreApi?.metadata?.getCharacter) return;
            const savedLogout = await coreApi.metadata.getCharacter(charId, RESTED_LOGOUT_META_KEY).catch(() => null);
            if (!savedLogout || savedLogout.pendingWakeUp !== true) return;
            await coreApi.metadata.deleteCharacter?.(charId, RESTED_LOGOUT_META_KEY).catch(() => {});
            const logoutCfg = buildLogoutConfigPayload(config);
            if (!logoutCfg.enabled || player.connected === false) return;
            const gender = savedLogout.gender === 'female' ? 'female' : await resolvePlayerGender(player, charId);
            const house = await houseTheme(player);
            if (player.connected === false) return;
            player.emit('viccs:ui:logout:wake', JSON.stringify({
                ...logoutCfg,
                gender,
                house,
            }));
        })();
    }
});

Events.onClient('viccs:ui:logout:commit', (player) => {
    if (!player || player.connected === false) return;
    clearPendingLogoutKick(player.id);
    const pid = player.id;
    void (async () => {
        const coreApi = getOptApi('hmp-core');
        const char = coreApi?.characters?.active?.(player);
        const charId = Number(char?.id || 0);
        const gender = await resolvePlayerGender(player, charId);
        if (charId > 0 && coreApi?.metadata?.setCharacter) {
            await coreApi.metadata.setCharacter(charId, RESTED_LOGOUT_META_KEY, {
                pendingWakeUp: true,
                gender,
                savedAt: Date.now(),
            });
        }
        try {
            const invApi = getOptApi('hmp-inventory');
            if (invApi?.native?.save && char) await invApi.native.save(player, char);
        } catch (_) {}
        try {
            const charsApi = ViccsCore?.ecosystem?.getApi?.('viccs-characters') || ViccsCore?.safeImport?.('viccs-characters');
            if (charsApi?.wardrobe?.syncGearSnapshot && char) await charsApi.wardrobe.syncGearSnapshot(player, char);
        } catch (_) {}
        try {
            Events.emit('viccs:spawn:savePlayer', { player, character: char || null });
        } catch (_) {}

        clearPendingLogoutKick(pid);
        const t = setTimeout(() => {
            pendingLogoutKicks.delete(pid);
            const live = resolveOnlinePlayer(pid);
            if (live && live.connected !== false && typeof live.kick === 'function') {
                try { live.kick('Você descansou e deixou Hogwarts com segurança.'); } catch (_) {}
            }
        }, 1200);
        pendingLogoutKicks.set(pid, t);
    })().catch((err) => {
        logger.warn(`Falha ao registrar logout seguro do player #${pid}: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('hmp:houses:changed', (payload) => {
    if (payload?.player) {
        emitPlayerHouseTheme(payload.player, payload.membership?.house || null);
        refreshBookForPlayerOrId(payload.player);
        void emitHudMeta(payload.player);
    }
});

function syncPlayerEconomyUi(playerOrId) {
    const p = resolveOnlinePlayer(playerOrId);
    if (!p) return;
    void emitHudMeta(p);
    refreshBookForPlayerOrId(p);
}

function findPlayerByCharacterId(characterId) {
    const targetId = Number(characterId || 0);
    if (!targetId || typeof PlayerManager === 'undefined' || typeof PlayerManager.getAll !== 'function') return null;
    const coreApi = getOptApi('hmp-core');
    if (!coreApi?.characters?.active) return null;
    for (const p of PlayerManager.getAll() || []) {
        const active = coreApi.characters.active(p);
        if (Number(active?.id || 0) === targetId) return p;
    }
    return null;
}

Events.on('hmp:banking:changed', (payload) => { syncPlayerEconomyUi(payload?.player || payload?.playerId); });
Events.on('hmp:banking:deposited', (payload) => { syncPlayerEconomyUi(payload?.player || payload?.playerId); });
Events.on('hmp:banking:withdrawn', (payload) => { syncPlayerEconomyUi(payload?.player || payload?.playerId); });
Events.on('hmp:banking:transferred', (payload) => { syncPlayerEconomyUi(payload?.player || payload?.playerId); });
Events.on('hmp:banking:transaction', (payload) => {
    const charId = payload?.transaction?.actorCharacterId || payload?.characterId;
    const p = resolveOnlinePlayer(payload?.player || payload?.playerId) || findPlayerByCharacterId(charId);
    if (p) syncPlayerEconomyUi(p);
});
Events.on('hmp:shop:purchased', (payload) => { syncPlayerEconomyUi(payload?.player || payload?.playerId); });
Events.on('hmp:shop:sold', (payload) => { syncPlayerEconomyUi(payload?.player || payload?.playerId); });
Events.on('hmp:progression:changed', (payload) => refreshBookForPlayerOrId(payload?.player || payload?.playerId));
Events.on('hmp:spells:granted', (payload) => refreshBookForPlayerOrId(payload?.player));
Events.on('hmp:spells:revoked', (payload) => refreshBookForPlayerOrId(payload?.player));
Events.on('hmp:spells:assignments', (payload) => refreshBookForPlayerOrId(payload?.player));
Events.on('hmp:inventory:changed', (payload) => {
    refreshBookForPlayerOrId(payload?.player);
    if (payload?.player && payload?.action !== 'use') {
        void inventoryGridService.emitGridState(payload.player).catch(() => {});
        void radialService.emitState(payload.player).catch(() => {});
    }
});
Events.on('hmp:inventory:used', (context) => {
    void inventoryGridService.handleItemUsed(context)
        .then(() => { if (context?.player) return radialService.emitState(context.player); return null; })
        .catch(() => {});
});
Events.onClient('viccs:inventory:grid:action', (player, raw) => {
    if (!player || player.connected === false || !inventoryRateLimiter.allow(player.id)) return;
    let parsed = raw;
    if (typeof raw === 'string') {
        try { parsed = JSON.parse(raw || '{}'); } catch (_) { parsed = {}; }
    }
    const act = String(parsed?.action || '').toLowerCase();
    if (act === 'radial:assign') {
        void radialService.handleAssign(player, parsed).then((res) => {
            try { player.emit('viccs:radial:assignResult', JSON.stringify(res)); } catch (_) {}
        }).catch((err) => {
            logger.warn(`Radial assign falhou para player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
        });
        return;
    }
    if (act === 'radial:clear') {
        void radialService.handleClear(player, parsed).then((res) => {
            try { player.emit('viccs:radial:assignResult', JSON.stringify(res)); } catch (_) {}
        }).catch((err) => {
            logger.warn(`Radial clear falhou para player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
        });
        return;
    }
    void inventoryGridService.handleGridAction(player, raw).catch((err) => {
        logger.warn(`Grid action falhou para player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:worldDrops:pickup', (player, raw) => {
    if (!player || player.connected === false || !inventoryRateLimiter.allow(player.id)) return;
    let parsed = raw;
    if (typeof raw === 'string') {
        try { parsed = JSON.parse(raw || '{}'); } catch (_) { parsed = { dropId: raw }; }
    }
    const dropId = typeof parsed === 'object' && parsed !== null
        ? String(parsed.dropId ?? parsed.id ?? '').trim()
        : String(parsed ?? '').trim();
    if (!dropId) return;
    void inventoryGridService.pickupWorldDrop(player, dropId).then((res) => {
        try { player.emit('viccs:worldDrops:pickupResult', JSON.stringify({ ok: Boolean(res?.ok), code: res?.code || null, dropId, error: res?.error || null })); } catch (_) {}
    }).catch((err) => {
        logger.warn(`Pickup de drop falhou para player #${player.id} (${dropId}): ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:radial:request', (player) => {
    if (!player || player.connected === false) return;
    void radialService.emitState(player).catch(() => {});
});
Events.onClient('viccs:radial:assign', (player, raw) => {
    if (!player || player.connected === false || !inventoryRateLimiter.allow(player.id)) return;
    void radialService.handleAssign(player, raw).then((res) => {
        try { player.emit('viccs:radial:assignResult', JSON.stringify(res)); } catch (_) {}
    }).catch((err) => {
        logger.warn(`Radial assign falhou para player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:radial:clear', (player, raw) => {
    if (!player || player.connected === false || !inventoryRateLimiter.allow(player.id)) return;
    void radialService.handleClear(player, raw).then((res) => {
        try { player.emit('viccs:radial:assignResult', JSON.stringify(res)); } catch (_) {}
    }).catch((err) => {
        logger.warn(`Radial clear falhou para player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.onClient('viccs:radial:use', (player, raw) => {
    if (!player || player.connected === false || !inventoryRateLimiter.allow(player.id)) return;
    void radialService.handleUse(player, raw).then((res) => {
        try { player.emit('viccs:radial:useResult', JSON.stringify(res)); } catch (_) {}
    }).catch((err) => {
        logger.warn(`Radial use falhou para player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
    });
});
Events.on('hmp:duels:invited', (payload) => refreshBookForPlayerOrId(payload?.target || payload?.player));

Events.on('viccs:sorting:completed', (payload) => {
    const player = resolveOnlinePlayer(payload?.playerId) || (payload?.characterId ? findPlayerByCharacterId(payload.characterId) : null);
    if (payload?.characterId) hubService.invalidateCharacter(payload.characterId);
    if (player && payload?.primaryHouse) {
        emitPlayerHouseTheme(player, payload.primaryHouse);
    }
    if (player) {
        scheduleHubSnapshotPush(player, { debounceMs: 25, invalidate: true });
    }
    refreshBookForPlayerOrId(player || payload?.playerId);
    void emitHudMeta(player || payload?.playerId);
});
Events.on('viccs:sorting:paused', (payload) => refreshBookForPlayerOrId(payload?.playerId));
Events.on('viccs:sorting:closed', (payload) => refreshBookForPlayerOrId(payload?.playerId));
Events.on('viccs:characters:profileUpdated', (payload) => {
    refreshBookForPlayerOrId(payload?.playerId);
    void emitHudMeta(payload?.playerId);
});
Events.on('viccs:characters:robesUpdated', (payload) => refreshBookForPlayerOrId(payload?.playerId));
Events.on('viccs:auth:linked', (payload) => refreshBookForPlayerOrId(payload?.playerId));
Events.on('viccs:needs:manaDepleted', (payload) => {
    setServerManaLock(payload?.player || payload?.playerId, true, {
        mana: 0,
        manaMax: payload?.manaMax,
        unlockThreshold: payload?.unlockThreshold,
        reason: payload?.reason || 'mana_depleted',
    });
});
Events.on('viccs:needs:manaRecovered', (payload) => {
    setServerManaLock(payload?.player || payload?.playerId, false, {
        mana: payload?.mana,
        manaMax: payload?.manaMax,
        unlockThreshold: payload?.unlockThreshold,
        reason: payload?.reason || 'mana_recovered',
    });
});
Events.on('viccs:needs:updated', (payload) => {
    const player = resolveOnlinePlayer(payload?.playerId);
    if (player && payload?.needs) {
        player.emit('viccs:ui:hud:needs', JSON.stringify(payload.needs));
        scheduleHubSnapshotPush(player, { debounceMs: 250, invalidate: true });
        const manaVal = Number(payload.needs.manaExact ?? payload.needs.mana);
        const manaMax = Math.max(1, Number(payload.needs.manaMax) || 100);
        if (Number.isFinite(manaVal)) {
            const { threshold } = getManaUnlockThreshold(manaMax);
            const currentlyLocked = isServerManaLocked(player.id);
            if (!currentlyLocked && manaVal <= 0.01) {
                setServerManaLock(player, true, { mana: 0, manaMax, unlockThreshold: threshold, reason: 'mana_depleted' });
            } else if (currentlyLocked && manaVal >= threshold) {
                setServerManaLock(player, false, { mana: manaVal, manaMax, unlockThreshold: threshold, reason: 'mana_recovered' });
            }
        }
    }
});
Events.on('viccs:quests:wandEquipped', (payload) => {
    const player = resolveOnlinePlayer(payload?.player || payload?.playerId);
    if (!player || player.connected === false || typeof player.emit !== 'function') return;
    try {
        player.emit('viccs:ui:wand:externalEquip', JSON.stringify({
            source: String(payload?.source || 'ollivanders'),
            equipped: readServerWandEquipped(player),
        }));
    } catch (_) { }
});
Events.onClient('viccs:ui:wand:stopToggles', (player, raw) => {
    if (!player || player.connected === false) return;
    let payload = {};
    try { payload = raw ? JSON.parse(String(raw)) : {}; } catch (_) { }
    try {
        Events.emit('viccs:ui:wand:stopToggles', {
            playerId: player.id,
            player,
            reason: String(payload?.reason || 'mana_depleted'),
        });
    } catch (_) { }
});
Events.on('viccs:spells:updated', (payload) => {
    const player = resolveOnlinePlayer(payload?.playerId);
    if (player && payload?.spells) {
        player.emit('viccs:ui:hud:spells', JSON.stringify(payload.spells));
    }
    refreshBookForPlayerOrId(player || payload?.playerId);
});
Events.on('viccs:spells:learned', (payload) => {
    const player = payload?.player || resolveOnlinePlayer(payload?.playerId) || (payload?.characterId ? findPlayerByCharacterId(Number(payload.characterId)) : null);
    if (!player || player.connected === false || typeof player.emit !== 'function') return;
    const spellId = String(payload?.spellId || '').trim();
    if (!spellId) return;
    let name = spellId;
    let icon = null;
    try {
        const spellsApi = getOptApi('viccs-spells');
        const catalog = spellsApi?.spells?.getCatalog?.() || spellsApi?.getCatalog?.() || null;
        if (Array.isArray(catalog)) {
            const match = catalog.find((s) => String(s?.id || s?.spellId || '').toLowerCase() === spellId.toLowerCase());
            if (match) {
                name = String(match.name || match.label || spellId);
                icon = match.icon || null;
            }
        } else if (typeof spellsApi?.spells?.getSpellMeta === 'function') {
            const meta = spellsApi.spells.getSpellMeta(spellId);
            if (meta) {
                name = String(meta.name || meta.label || spellId);
                icon = meta.icon || null;
            }
        }
    } catch (_) { }
    player.emit('viccs:ui:hud:spellLearned', JSON.stringify({
        spellId,
        name,
        icon,
        source: payload?.source || null,
    }));
});
Events.on('viccs:xp:changed', (payload) => {
    const player = payload?.player || resolveOnlinePlayer(payload?.playerId);
    if (payload?.characterId) hubService.invalidateCharacter(payload.characterId);
    if (player) {
        if (player.connected !== false && typeof player.emit === 'function') {
            const xpProfile = payload?.profile || null;
            const levelAfter = Number.isFinite(Number(payload?.levelAfter ?? xpProfile?.level))
                ? Math.max(1, Math.round(Number(payload.levelAfter ?? xpProfile.level)))
                : null;
            const rawCur = Number(xpProfile?.xpIntoLevel ?? xpProfile?.xpCurrent ?? payload?.xpCurrent);
            const rawNext = Number(xpProfile?.xpForNextLevel ?? xpProfile?.xpNextLevel ?? xpProfile?.xpNext ?? payload?.xpNextLevel);
            const rawPct = Number(xpProfile?.xpPct ?? xpProfile?.xpPercent ?? payload?.xpPercent);
            const xpCurrent = Number.isFinite(rawCur) ? Math.max(0, Math.round(rawCur)) : null;
            const xpNextLevel = Number.isFinite(rawNext) && rawNext > 0 ? Math.max(1, Math.round(rawNext)) : null;
            const xpPercent = Number.isFinite(rawPct)
                ? Math.max(0, Math.min(100, Math.round(rawPct * 100) / 100))
                : (xpCurrent !== null && xpNextLevel !== null
                    ? Math.max(0, Math.min(100, Math.round((xpCurrent / xpNextLevel) * 10000) / 100))
                    : null);
            player.emit('viccs:ui:hud:xp', JSON.stringify({
                amount: Number(payload?.amount) || 0,
                reason: String(payload?.reason || '').trim().slice(0, 64),
                source: String(payload?.source || ''),
                levelBefore: Number(payload?.levelBefore) || null,
                levelAfter,
                leveledUp: Boolean(payload?.leveledUp),
                level: levelAfter,
                xpCurrent,
                xpNextLevel,
                xpPercent,
            }));
        }
        scheduleHubSnapshotPush(player, { debounceMs: 80, invalidate: true });
        refreshBookForPlayerOrId(player);
    }
});
function notifySchoolRoleChange(payload) {
    const cid = Number(payload?.characterId || 0);
    if (cid > 0) hubService.invalidateCharacter(cid);
    const targetPlayer = payload?.player || (cid > 0 ? findPlayerByCharacterId(cid) : null);
    if (targetPlayer) {
        scheduleHubSnapshotPush(targetPlayer, { debounceMs: 25, invalidate: true });
        refreshBookForPlayerOrId(targetPlayer);
    }
}
Events.on('viccs:classes:teacherChanged', notifySchoolRoleChange);
Events.on('viccs:classes:professionChanged', notifySchoolRoleChange);
Events.on('viccs:classes:curriculumUpdated', () => {
    for (const playerId of openBookPlayers.keys()) {
        const target = resolveOnlinePlayer(playerId);
        if (target) refreshBookForPlayerOrId(target);
    }
});

// ── Restart imersivo (Frente C) ──
function broadcastUiEventAll(eventName, payload) {
    const raw = JSON.stringify(payload || {});
    const all = typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function'
        ? PlayerManager.getAll()
        : [];
    if (!Array.isArray(all)) return;
    for (const p of all) {
        if (!p || p.connected === false) continue;
        try { p.emit(eventName, raw); } catch (_) { }
    }
}

Events.on('viccs:server:restart:tick', (p) => {
    const s = Math.ceil(Number(p?.remainingSeconds) || 0);
    if (s === p?.totalSeconds || s === 60 || s === 30 || s <= 10) {
        const all = typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function'
            ? PlayerManager.getAll()
            : [];
        for (const pl of (Array.isArray(all) ? all : [])) {
            if (pl && pl.connected !== false) audioCue(pl, 'uiConfirm', 1.5);
        }
    }
    broadcastUiEventAll('viccs:ui:restart:state', { visible: true, status: 'countdown', ...(p || {}) });
});
Events.on('viccs:server:restart:cancel', (p) => {
    broadcastUiEventAll('viccs:ui:restart:state', { visible: true, status: 'cancelling', ...(p || {}) });
});
Events.on('viccs:server:restart:saving', (p) => {
    broadcastUiEventAll('viccs:ui:restart:state', { visible: true, status: 'saving', ...(p || {}) });
});

// ── Desmaio 90s + Glifo de Mob Morrendo (Frente D) ──
let mobGlyphSyncTimer = null;

function broadcastMobGlyphsPerViewer(tracker) {
    if (!tracker || typeof tracker.getVisibleGlyphs !== 'function') return;
    const players = (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function')
        ? PlayerManager.getAll()
        : [];
    if (!Array.isArray(players) || players.length === 0) return;
    for (const viewer of players) {
        if (!viewer || viewer.connected === false || typeof viewer.emit !== 'function') continue;
        try {
            const entries = tracker.getVisibleGlyphs({ viewerId: viewer.id, excludeSelf: true });
            viewer.emit('viccs:ui:hud:mobGlyphs', JSON.stringify({ entries: Array.isArray(entries) ? entries : [] }));
        } catch (_) { }
    }
}

Events.on('viccs:mob:stateChanged', () => {
    try {
        const tracker = ViccsCore?.mobHealthState;
        broadcastMobGlyphsPerViewer(tracker);
    } catch (_) { }
});

function startMobGlyphSyncTimer() {
    if (mobGlyphSyncTimer) return;
    mobGlyphSyncTimer = setInterval(() => {
        try {
            const tracker = ViccsCore?.mobHealthState;
            if (!tracker) return;
            const res = typeof tracker.syncActiveMobs === 'function' ? tracker.syncActiveMobs() : null;
            const visible = typeof tracker.getVisibleGlyphs === 'function' ? tracker.getVisibleGlyphs() : [];
            if ((res && (res.transitioned > 0 || res.removed > 0)) || visible.length > 0) {
                broadcastMobGlyphsPerViewer(tracker);
            }
        } catch (_) { }
    }, 500);
    if (typeof mobGlyphSyncTimer.unref === 'function') mobGlyphSyncTimer.unref();
}

Events.onClient('downed:giveUp', async (player, raw) => {
    if (!player || player.connected === false) return;
    let payload = {};
    try { payload = raw ? JSON.parse(String(raw)) : {}; } catch (_) { }
    try {
        // Nunca aceitar loseAll/role do cliente — apenas o destino desejado (validado no servidor).
        const safeOpts = typeof payload?.destination === 'string' && payload.destination.trim()
            ? { destination: payload.destination.trim() }
            : {};
        await ViccsCore?.downed?.giveUp?.(player, safeOpts);
    } catch (err) {
        logger.warn(`Erro em downed:giveUp: ${err instanceof Error ? err.message : String(err)}`);
    }
});

Events.onClient('downed:selectDestination', async (player, raw) => {
    if (!player || player.connected === false) return;
    let payload = {};
    try { payload = raw ? JSON.parse(String(raw)) : {}; } catch (_) { }
    try {
        await ViccsCore?.downed?.selectDestination?.(player, payload?.destination || payload);
    } catch (err) {
        logger.debug(`Erro em downed:selectDestination: ${err instanceof Error ? err.message : String(err)}`);
    }
});

// ── Keybinds remapeáveis (Frente E + Fonte única voice-ptt via viccs-voice) ──
async function readAuthoritativeVoicePtt(player) {
    try {
        const voiceApi = getOptApi('viccs-voice');
        if (typeof voiceApi?.voice?.loadSavedPttKey === 'function') {
            const raw = await Promise.resolve(voiceApi.voice.loadSavedPttKey(player));
            const key = typeof raw === 'string' ? raw : raw?.pttKey;
            if (typeof key === 'string' && key.trim()) return key.trim().toLowerCase();
        }
    } catch (_) {}
    return '';
}

async function syncVoicePttFromKeybinds(player, pttKey) {
    try {
        const voiceApi = getOptApi('viccs-voice');
        if (typeof voiceApi?.voice?.savePttKey === 'function') {
            await Promise.resolve(voiceApi.voice.savePttKey(player, { pttKey }));
        }
        hubService?.invalidatePlayer?.(player);
        player.emit?.('viccs:voice:pttChanged', JSON.stringify({ key: pttKey, pttKey }));
    } catch (err) {
        logger.debug(`Falha ao sincronizar voice-ptt com viccs-voice: ${err instanceof Error ? err.message : String(err)}`);
    }
}

Events.onClient('viccs:ui:keybinds:action', async (player, raw) => {
    if (!player || player.connected === false) return;
    const cid = getActiveCharacterId(player);
    let msg = {};
    try { msg = raw ? JSON.parse(String(raw)) : {}; } catch (_) { }
    try {
        const act = String(msg.action || '');
        const voicePttKey = await readAuthoritativeVoicePtt(player);
        if (act === 'keybinds:ready') {
            if (!cid) {
                player.emit('viccs:ui:keybinds:state', JSON.stringify({ voicePttKey: voicePttKey || 'v' }));
                return;
            }
            const state = await keybindService.getKeybinds(cid, { voicePttKey });
            player.emit('viccs:ui:keybinds:state', JSON.stringify({ ...state, voicePttKey: voicePttKey || state?.voicePttKey || 'v' }));
            return;
        }
        if (act === 'keybinds:set') {
            const res = await keybindService.setKeybind(cid, msg.actionId, msg.key, { voicePttKey });
            if (res?.ok && msg.actionId === 'voice-ptt') {
                await syncVoicePttFromKeybinds(player, String(msg.key || '').trim().toLowerCase());
            }
            player.emit('viccs:ui:keybinds:state', JSON.stringify(res));
            if (res?.ok && res.state?.effective) {
                player.emit('viccs:ui:keybinds:effective', JSON.stringify(res.state.effective));
            }
            return;
        }
        if (act === 'keybinds:reset') {
            const res = await keybindService.resetKeybind(cid, msg.actionId, { voicePttKey });
            if (res?.ok && msg.actionId === 'voice-ptt') {
                await syncVoicePttFromKeybinds(player, 'v');
            }
            player.emit('viccs:ui:keybinds:state', JSON.stringify(res));
            if (res?.ok && res.state?.effective) {
                player.emit('viccs:ui:keybinds:effective', JSON.stringify(res.state.effective));
            }
            return;
        }
        if (act === 'keybinds:resetAll') {
            const res = await keybindService.resetAllKeybinds(cid, { voicePttKey });
            if (res?.ok) {
                await syncVoicePttFromKeybinds(player, 'v');
            }
            player.emit('viccs:ui:keybinds:state', JSON.stringify(res));
            if (res?.ok && res.state?.effective) {
                player.emit('viccs:ui:keybinds:effective', JSON.stringify(res.state.effective));
            }
        }
    } catch (err) {
        logger.debug(`Erro em keybinds:action: ${err instanceof Error ? err.message : String(err)}`);
        try {
            const fallbackPtt = await readAuthoritativeVoicePtt(player);
            if (fallbackPtt) {
                player.emit('viccs:ui:keybinds:state', JSON.stringify({ voicePttKey: fallbackPtt }));
            }
        } catch (_) {}
    }
});

Events.on('hmp:character:loaded', (payload) => {
    const p = payload?.session?.player || payload?.player;
    if (!p || p.connected === false) return;
    void checkPlayerHasWandAsync(p).catch(() => {});
    const cid = getActiveCharacterId(p);
    if (cid) {
        void (async () => {
            const voicePttKey = await readAuthoritativeVoicePtt(p);
            const st = await keybindService.getKeybinds(cid, { voicePttKey });
            if (st?.effective) p.emit('viccs:ui:keybinds:effective', JSON.stringify(st.effective));
        })().catch(() => {});
    }
});

Events.onClient('viccs:ui:wand:toggle', (player, raw) => {
    if (!player || player.connected === false || !wandToggleLimiter.allow(player.id)) return;
    if (!player.wand) return;
    let payload = null;
    try {
        payload = raw ? JSON.parse(String(raw)) : null;
    } catch (_) {
        payload = null;
    }
    try {
        const rawSeq = Number(payload?.seq);
        const seq = Number.isSafeInteger(rawSeq) && rawSeq > 0 ? rawSeq : null;
        const seqField = seq !== null ? { seq } : {};
        const currentForCheck = readServerWandEquipped(player);
        const desiredForCheck = typeof payload?.equipped === 'boolean' ? payload.equipped : !currentForCheck;
        if (desiredForCheck === true && isServerManaLocked(player.id)) {
            emitWandToggleResult(player, {
                ok: false,
                code: 'WAND_MANA_LOCKED',
                equipped: currentForCheck,
                desired: true,
                retryAfterMs: 0,
                ...seqField,
            });
            return;
        }
        if (desiredForCheck === true && checkSyncPlayerHasWand(player) === false) {
            emitWandToggleResult(player, {
                ok: false,
                code: 'WAND_NOT_OWNED',
                equipped: currentForCheck,
                desired: true,
                retryAfterMs: 0,
                ...seqField,
            });
            return;
        }
        // Autoridade única: se o client já executou LocalPlayer.wand.equip/unequip localmente,
        // evita disparar um segundo round-trip redundante no servidor (causa de WAND_REVERTED em combate).
        if (payload?.clientApplied === true) {
            const actual = readServerWandEquipped(player);
            const desired = typeof payload?.equipped === 'boolean' ? payload.equipped : actual;
            if (desired === true && isServerManaLocked(player.id)) {
                emitWandToggleResult(player, {
                    ok: false,
                    code: 'WAND_MANA_LOCKED',
                    equipped: actual,
                    desired: true,
                    retryAfterMs: 0,
                    ...seqField,
                });
                return;
            }
            if (payload?.reverted === true) {
                const st = getOrCreateWandToggleState(player.id);
                st.lastOutcomeCode = 'WAND_REVERTED';
                st.blockedUntil = Date.now() + WAND_REVERTED_BACKOFF_MS;
                st.pendingDesired = null;
                st.pendingSeq = null;
                st.pendingExpiresAt = 0;
            }
            emitWandToggleResult(player, {
                ok: payload?.reverted !== true,
                code: payload?.reverted === true ? 'WAND_REVERTED' : 'OK',
                equipped: actual,
                desired,
                retryAfterMs: payload?.reverted === true ? WAND_REVERTED_BACKOFF_MS : 0,
                ...seqField,
            });
            return;
        }
        const current = readServerWandEquipped(player);
        const desired = typeof payload?.equipped === 'boolean' ? payload.equipped : !current;
        dispatchServerWandToggle(player, desired, seq);
    } catch (err) {
        logger.debug(`Falha ao alternar varinha do player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
});
Events.on('viccs:quests:updated', (payload) => {
    const player = resolveOnlinePlayer(payload?.playerId);
    if (player && payload?.state) {
        player.emit('viccs:ui:hud:quests', JSON.stringify(payload.state));
    }
    refreshBookForPlayerOrId(player || payload?.playerId);
});

function syncAllNativeMenuAuth() {
    if (typeof PlayerManager === 'undefined' || typeof PlayerManager.getAll !== 'function') return;
    const all = PlayerManager.getAll();
    if (!Array.isArray(all)) return;
    for (const p of all) {
        if (p && p.connected !== false) void syncNativeMenuAuthForPlayer(p);
    }
}

Events.on('hmp:groups:changed', syncAllNativeMenuAuth);
Events.on('viccs:roles:changed', syncAllNativeMenuAuth);

Events.on('hmp:character:unloading', (payload) => {
    const pid = payload?.session?.player?.id ?? payload?.player?.id;
    if (pid) {
        seatingTracker.releasePlayer(pid);
        clearWandToggleState(pid);
    }
});

Events.on('playerDisconnect', (player) => {
    if (!player) return;
    stopPlayerAudio(player.id);
    clearPendingLogoutKick(player.id);
    clearPendingHubPush(player.id);
    clearWandToggleState(player.id);
    seatingTracker.releasePlayer(player.id);
    openBookPlayers.delete(player.id);
    equippedCustomByPlayer.delete(player.id);
    for (const key of worldInteractionDeniedLastAt.keys()) {
        if (key.startsWith(`${player.id}:`)) worldInteractionDeniedLastAt.delete(key);
    }
    hubService.forgetPlayer(player.id);
    lootFeedbackService.clearPlayer(player);
});

Events.on('resourceStop', (name) => {
    if (name === 'hmp-loot') {
        lootFeedbackService.detachLootApi();
        return;
    }
    if (!name || name === RESOURCE_NAME) {
        for (const playerId of activeAudioHandles.keys()) stopPlayerAudio(playerId);
        for (const t of pendingLogoutKicks.values()) clearTimeout(t);
        pendingLogoutKicks.clear();
        for (const t of pendingHubPushTimers.values()) clearTimeout(t);
        pendingHubPushTimers.clear();
        clearAllWandToggleStates();
        clearServerMutedNativeEvents();
        if (mobGlyphSyncTimer) {
            clearInterval(mobGlyphSyncTimer);
            mobGlyphSyncTimer = null;
        }
        inventoryBalanceWatcher?.stop();
        worldDropService.stop();
        lootFeedbackService.stop();
        voiceController.stop();
        seatingTracker.clear();
        openBookPlayers.clear();
        equippedCustomByPlayer.clear();
        worldInteractionDeniedLastAt.clear();
        eyeTargetProviders.clear();
        bookPageProviders.clear();
        hubService.clearCache();
        ready = false;
        ViccsCore.registry.setReady(RESOURCE_NAME, false);
        return;
    }
    clearProvidersForResource(name);
});

Events.on('resourceStart', (name) => {
    if (name === 'hmp-inventory') {
        inventoryGridService.registerExpanderItem();
        inventoryGridService.registerCollectibleItems();
        return;
    }
    if (name === 'hmp-loot') {
        lootFeedbackService.attachLootApi();
        return;
    }
    if (name && name !== RESOURCE_NAME) return;
    if (config.featureToggles?.enabled === false) {
        logger.warn('viccs-ui desabilitado via featureToggles.enabled = false');
        return;
    }

    void getHudDatabase().init().then(() => {
        inventoryGridService.registerExpanderItem();
        inventoryGridService.registerCollectibleItems();
        void keybindService.ensureSchema().catch(() => {});
    }).catch((err) => {
        logger.warn(`Inicialização de viccs_hud_layouts/inventory em modo fallback: ${err instanceof Error ? err.message : String(err)}`);
    });
    applyServerMutedNativeEvents();
    startMobGlyphSyncTimer();
    worldDropService.start();
    inventoryBalanceWatcher?.start();
    lootFeedbackService.start();
    voiceController.start();
    ready = true;
    ViccsCore.registry.setReady(RESOURCE_NAME, true);
    logger.info(`Kit visual ArcaneMP + Olho Magico (${config.eye?.key || 'alt'}) + Livro do Jogador (${config.book?.key || 'escape'}) pronto`);
});
