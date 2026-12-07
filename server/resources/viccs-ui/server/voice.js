// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Proximity Voice Chat Controller (ArcaneMP Voice API)
// Arquivo: server/voice.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_VOICE_CONFIG = Object.freeze({
    enabled: true,
    pushToTalkKey: 'v',
    cycleTierKey: 'f3',
    muteToggleKey: 'f8',
    transmitMode: 'pushToTalk',
    releaseDelayMs: 180,
    noiseSuppression: true,
    defaultVolume: 1,
    defaultTier: 1,
    muteWhileDead: true,
    showNametagIndicator: true,
    rangesCm: {
        whisper: 600,
        normal: 2500,
        shout: 6000,
    },
    tiers: {
        0: { id: 'whisper', label: 'Sussurro', shortLabel: 'Sussurro' },
        1: { id: 'normal', label: 'Voz Normal', shortLabel: 'Normal' },
        2: { id: 'shout', label: 'Gritar', shortLabel: 'Grito' },
    },
});

function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

function normalizeVoiceTier(value, fallback = 1) {
    const n = Math.trunc(Number(value));
    if (n === 0 || n === 1 || n === 2) return n;
    return fallback === 0 || fallback === 2 ? fallback : 1;
}

function normalizeKeyName(raw, fallback) {
    const clean = String(raw ?? '').trim().toLowerCase();
    return /^[a-z0-9_+-]{1,16}$/.test(clean) ? clean : fallback;
}

function normalizeVoiceConfig(raw = {}) {
    const src = raw?.voice && typeof raw.voice === 'object' ? raw.voice : (raw && typeof raw === 'object' ? raw : {});
    const rawRanges = src.rangesCm && typeof src.rangesCm === 'object' ? src.rangesCm : {};
    const whisperCm = Math.round(clampNumber(rawRanges.whisper, 150, 2500, DEFAULT_VOICE_CONFIG.rangesCm.whisper));
    const normalCm = Math.round(clampNumber(rawRanges.normal, 400, 8000, DEFAULT_VOICE_CONFIG.rangesCm.normal));
    const shoutCm = Math.round(clampNumber(rawRanges.shout, 1000, 15000, DEFAULT_VOICE_CONFIG.rangesCm.shout));

    const tiers = {
        0: {
            id: 'whisper',
            label: String(src.tiers?.[0]?.label || DEFAULT_VOICE_CONFIG.tiers[0].label),
            shortLabel: String(src.tiers?.[0]?.shortLabel || DEFAULT_VOICE_CONFIG.tiers[0].shortLabel),
            rangeCm: whisperCm,
            rangeMeters: Math.round((whisperCm / 100) * 10) / 10,
        },
        1: {
            id: 'normal',
            label: String(src.tiers?.[1]?.label || DEFAULT_VOICE_CONFIG.tiers[1].label),
            shortLabel: String(src.tiers?.[1]?.shortLabel || DEFAULT_VOICE_CONFIG.tiers[1].shortLabel),
            rangeCm: normalCm,
            rangeMeters: Math.round((normalCm / 100) * 10) / 10,
        },
        2: {
            id: 'shout',
            label: String(src.tiers?.[2]?.label || DEFAULT_VOICE_CONFIG.tiers[2].label),
            shortLabel: String(src.tiers?.[2]?.shortLabel || DEFAULT_VOICE_CONFIG.tiers[2].shortLabel),
            rangeCm: shoutCm,
            rangeMeters: Math.round((shoutCm / 100) * 10) / 10,
        },
    };

    const muteKeyRaw = src.muteToggleKey === undefined ? DEFAULT_VOICE_CONFIG.muteToggleKey : String(src.muteToggleKey || '').trim().toLowerCase();

    return {
        enabled: src.enabled !== false,
        pushToTalkKey: normalizeKeyName(src.pushToTalkKey, DEFAULT_VOICE_CONFIG.pushToTalkKey),
        cycleTierKey: normalizeKeyName(src.cycleTierKey, DEFAULT_VOICE_CONFIG.cycleTierKey),
        muteToggleKey: muteKeyRaw ? normalizeKeyName(muteKeyRaw, '') : '',
        transmitMode: src.transmitMode === 'voiceActivity' ? 'voiceActivity' : 'pushToTalk',
        releaseDelayMs: Math.round(clampNumber(src.releaseDelayMs, 0, 2000, DEFAULT_VOICE_CONFIG.releaseDelayMs)),
        noiseSuppression: src.noiseSuppression !== false,
        defaultVolume: clampNumber(src.defaultVolume, 0, 4, DEFAULT_VOICE_CONFIG.defaultVolume),
        defaultTier: normalizeVoiceTier(src.defaultTier, DEFAULT_VOICE_CONFIG.defaultTier),
        muteWhileDead: src.muteWhileDead !== false,
        showNametagIndicator: src.showNametagIndicator !== false,
        rangesCm: {
            whisper: whisperCm,
            normal: normalCm,
            shout: shoutCm,
        },
        tiers,
    };
}

function getVoiceTierMeta(tier, rawConfig = {}) {
    const cfg = normalizeVoiceConfig(rawConfig);
    const normalizedTier = normalizeVoiceTier(tier, cfg.defaultTier);
    const entry = cfg.tiers[normalizedTier] || cfg.tiers[1];
    return {
        tier: normalizedTier,
        id: entry.id,
        label: entry.label,
        shortLabel: entry.shortLabel,
        rangeCm: entry.rangeCm,
        rangeMeters: entry.rangeMeters,
    };
}

function buildVoiceConfigPayload(rawConfig = {}) {
    const cfg = normalizeVoiceConfig(rawConfig);
    return {
        enabled: cfg.enabled,
        pushToTalkKey: cfg.pushToTalkKey,
        cycleTierKey: cfg.cycleTierKey,
        muteToggleKey: cfg.muteToggleKey,
        transmitMode: cfg.transmitMode,
        releaseDelayMs: cfg.releaseDelayMs,
        noiseSuppression: cfg.noiseSuppression,
        defaultVolume: cfg.defaultVolume,
        defaultTier: cfg.defaultTier,
        showNametagIndicator: cfg.showNametagIndicator,
        tiers: cfg.tiers,
    };
}

/**
 * Controlador server-side de voz por proximidade sobre `Voice` (ArcaneMP).
 */
function createVoiceController({
    voiceApi = typeof Voice !== 'undefined' ? Voice : null,
    events = typeof Events !== 'undefined' ? Events : null,
    playerManager = typeof PlayerManager !== 'undefined' ? PlayerManager : null,
    config = {},
    logger = console,
} = {}) {
    const voiceCfg = normalizeVoiceConfig(config);
    const deadMutedPlayers = new Set();
    let started = false;

    function getRuntimeVoice() {
        return voiceApi || (typeof Voice !== 'undefined' ? Voice : null);
    }

    function applyServerVoiceRanges() {
        const api = getRuntimeVoice();
        if (!api || !voiceCfg.enabled) return false;
        try {
            if (typeof api.setRange === 'function') {
                api.setRange(voiceCfg.rangesCm.normal);
            }
            if (typeof api.setTierRange === 'function') {
                api.setTierRange(0, voiceCfg.rangesCm.whisper);
                api.setTierRange(1, 0);
                api.setTierRange(2, voiceCfg.rangesCm.shout);
            }
            return true;
        } catch (error) {
            logger.warn?.(`Falha ao aplicar alcances globais de Voice: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    function buildPlayerVoiceState(player) {
        const api = getRuntimeVoice();
        let tier = voiceCfg.defaultTier;
        let talking = false;
        let muted = false;
        let deaf = false;
        let clientEnabled = true;

        if (api && player) {
            try {
                if (typeof api.getPlayerTier === 'function') {
                    tier = normalizeVoiceTier(api.getPlayerTier(player), voiceCfg.defaultTier);
                }
                if (typeof api.isPlayerTalking === 'function') {
                    talking = Boolean(api.isPlayerTalking(player));
                }
                if (typeof api.isPlayerMuted === 'function') {
                    muted = Boolean(api.isPlayerMuted(player));
                }
                if (typeof api.isPlayerDeaf === 'function') {
                    deaf = Boolean(api.isPlayerDeaf(player));
                }
                if (typeof api.isPlayerVoiceEnabled === 'function') {
                    clientEnabled = Boolean(api.isPlayerVoiceEnabled(player));
                }
            } catch (_) {}
        }

        const meta = getVoiceTierMeta(tier, voiceCfg);
        return {
            enabled: voiceCfg.enabled,
            tier: meta.tier,
            tierId: meta.id,
            label: meta.label,
            shortLabel: meta.shortLabel,
            rangeCm: meta.rangeCm,
            rangeMeters: meta.rangeMeters,
            talking,
            serverMuted: muted,
            serverDeaf: deaf,
            clientEnabled,
        };
    }

    function emitStateToPlayer(player) {
        if (!player || player.connected === false || typeof player.emit !== 'function') return;
        try {
            player.emit('viccs:ui:voice:state', JSON.stringify(buildPlayerVoiceState(player)));
        } catch (_) {}
    }

    function syncPlayerConfig(player, { resetDefaultTier = false } = {}) {
        if (!player || player.connected === false || typeof player.emit !== 'function') return;
        const api = getRuntimeVoice();
        if (resetDefaultTier && api && typeof api.setPlayerTier === 'function' && voiceCfg.enabled) {
            try {
                api.setPlayerTier(player, voiceCfg.defaultTier);
            } catch (_) {}
        }
        try {
            player.emit('viccs:ui:voice:config', JSON.stringify(buildVoiceConfigPayload(voiceCfg)));
        } catch (_) {}
        emitStateToPlayer(player);
    }

    function broadcastPeerTalking(player, talking) {
        if (!player || !events || typeof events.emitAllClients !== 'function') return;
        const api = getRuntimeVoice();
        let tier = voiceCfg.defaultTier;
        try {
            if (api && typeof api.getPlayerTier === 'function') {
                tier = normalizeVoiceTier(api.getPlayerTier(player), voiceCfg.defaultTier);
            }
        } catch (_) {}
        const meta = getVoiceTierMeta(tier, voiceCfg);
        try {
            events.emitAllClients('viccs:ui:voice:peerTalking', JSON.stringify({
                playerId: Number(player.id),
                talking: Boolean(talking),
                tier: meta.tier,
                tierId: meta.id,
                shortLabel: meta.shortLabel,
            }));
        } catch (_) {}
    }

    function setDeadMute(player, deadMuted) {
        if (!player || !voiceCfg.muteWhileDead) return;
        const api = getRuntimeVoice();
        if (!api || typeof api.setPlayerMuted !== 'function') return;
        const pid = Number(player.id);
        try {
            if (deadMuted) {
                deadMutedPlayers.add(pid);
                api.setPlayerMuted(player, true);
            } else if (deadMutedPlayers.delete(pid)) {
                api.setPlayerMuted(player, false);
            }
            emitStateToPlayer(player);
        } catch (_) {}
    }

    function handleTierRequest(player, requestedTier) {
        if (!player || !voiceCfg.enabled) return false;
        const nextTier = normalizeVoiceTier(requestedTier, voiceCfg.defaultTier);
        const api = getRuntimeVoice();
        if (api && typeof api.setPlayerTier === 'function') {
            try {
                api.setPlayerTier(player, nextTier);
            } catch (_) {}
        }
        emitStateToPlayer(player);
        return true;
    }

    function bindEvents() {
        if (!events || typeof events.on !== 'function') return;

        events.on('playerVoiceStart', (player) => {
            if (!player || !voiceCfg.enabled) return;
            emitStateToPlayer(player);
            broadcastPeerTalking(player, true);
        });

        events.on('playerVoiceStop', (player) => {
            if (!player || !voiceCfg.enabled) return;
            emitStateToPlayer(player);
            broadcastPeerTalking(player, false);
        });

        events.on('playerVoiceTierChange', (player, tier) => {
            if (!player || !voiceCfg.enabled) return;
            const meta = getVoiceTierMeta(tier, voiceCfg);
            try {
                player.emit('viccs:ui:voice:state', JSON.stringify({
                    ...buildPlayerVoiceState(player),
                    tier: meta.tier,
                    tierId: meta.id,
                    label: meta.label,
                    shortLabel: meta.shortLabel,
                    rangeCm: meta.rangeCm,
                    rangeMeters: meta.rangeMeters,
                }));
            } catch (_) {}
        });

        events.on('playerDied', (player) => {
            setDeadMute(player, true);
        });

        events.on('playerDownedEnd', (player) => {
            setDeadMute(player, false);
        });

        events.on('viccs:admin:playerRevived', (payload) => {
            const pid = Number(payload?.playerId || 0);
            if (!pid) return;
            const p = playerManager?.getById?.(pid) || null;
            if (p) setDeadMute(p, false);
            else deadMutedPlayers.delete(pid);
        });

        events.on('playerDisconnect', (player) => {
            if (!player) return;
            const pid = Number(player.id);
            deadMutedPlayers.delete(pid);
            broadcastPeerTalking(player, false);
        });

        if (typeof events.onClient === 'function') {
            events.onClient('viccs:ui:voice:tierRequest', (player, raw) => {
                let tier = voiceCfg.defaultTier;
                try {
                    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
                    if (parsed && typeof parsed === 'object') tier = parsed.tier;
                } catch (_) {}
                handleTierRequest(player, tier);
            });
        }
    }

    function start() {
        if (started) return;
        started = true;
        applyServerVoiceRanges();
        bindEvents();
        if (voiceCfg.enabled) {
            logger.info?.(
                `Voice Chat ArcaneMP ativo (PTT: [${voiceCfg.pushToTalkKey.toUpperCase()}] | Proximidade: [${voiceCfg.cycleTierKey.toUpperCase()}] -> Sussurro ${voiceCfg.rangesCm.whisper}cm, Normal ${voiceCfg.rangesCm.normal}cm, Grito ${voiceCfg.rangesCm.shout}cm)`,
            );
        }
    }

    function stop() {
        started = false;
        const api = getRuntimeVoice();
        if (api && typeof api.setPlayerMuted === 'function' && playerManager?.getById) {
            for (const pid of [...deadMutedPlayers]) {
                try {
                    const p = playerManager.getById(pid);
                    if (p) api.setPlayerMuted(p, false);
                } catch (_) {}
            }
        }
        deadMutedPlayers.clear();
    }

    return {
        config: voiceCfg,
        start,
        stop,
        applyServerVoiceRanges,
        syncPlayerConfig,
        buildPlayerVoiceState,
        handleTierRequest,
        setDeadMute,
    };
}

module.exports = {
    DEFAULT_VOICE_CONFIG,
    normalizeVoiceTier,
    normalizeVoiceConfig,
    getVoiceTierMeta,
    buildVoiceConfigPayload,
    createVoiceController,
};

