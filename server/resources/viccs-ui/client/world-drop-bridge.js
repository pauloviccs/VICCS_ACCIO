// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Client Bridge de Drops Diegeticos no Mundo
// Arquivo: client/world-drop-bridge.js
// Descricao: Projeta itens proximos (`viccs:ui:hud:worldDrops`)
//            respeitando prefs do jogador (`viccs:ui:worldDrops:prefs`),
//            reproduz SFX discreto uma vez por entrada (cooldown 8s),
//            gating de `[F] <Nome>` apenas para o item mirado ou mais
//            proximo <= 2.8m, e para o timer quando vazio (zero idle).
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsWorldDropBridge = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DEFAULT_INTERVAL_MS = 50; // 20Hz
    const DEFAULT_SFX_NAME = 'fgb_magic_item_pickup_Play';
    const DEFAULT_SFX_COOLDOWN_MS = 8000;
    const DEFAULT_Z_OFFSET_CM = 28;
    const DEFAULT_NODE_Z_OFFSET_CM = 18;
    const DEFAULT_AIM_RADIUS_NORM = 0.085;
    const DEFAULT_NODE_AIM_RADIUS_NORM = 0.13;
    const DEFAULT_CLOSE_AIM_DIST_M = 2.8;
    const DEFAULT_NODE_CLOSE_AIM_DIST_M = 10.5;
    const MAX_ACTIVE_ITEMS = 12;

    const DEFAULT_WORLD_DROP_PREFS = Object.freeze({
        enabled: true,
        distanceM: 12,
        intensity: 0.7,
    });

    const DEFAULT_WORLD_DROP_GLOW_PREFS = Object.freeze({
        enabled: true,
        distanceM: 12,
        intensity: 0.7,
        color: '#F5C451',
        opacity: 0.85,
        size: 1.0,
    });

    function toFiniteNumber(value) {
        if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function clamp(value, min, max, fallback) {
        const n = toFiniteNumber(value);
        if (n === null) return fallback;
        return Math.max(min, Math.min(max, n));
    }

    function normalizeHexColor(value, fallback = '#F5C451') {
        const s = String(value ?? '').trim();
        return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
    }

    function normalizeWorldDropGlowPrefs(raw = {}, base = DEFAULT_WORLD_DROP_GLOW_PREFS) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const b = base && typeof base === 'object' ? base : DEFAULT_WORLD_DROP_GLOW_PREFS;
        const enabled = src.enabled !== undefined ? Boolean(src.enabled) : Boolean(b.enabled);
        const distanceM = Math.round(clamp(src.distanceM, 3, 30, b.distanceM ?? DEFAULT_WORLD_DROP_GLOW_PREFS.distanceM));
        const intensityRaw = clamp(src.intensity, 0.1, 1.0, b.intensity ?? DEFAULT_WORLD_DROP_GLOW_PREFS.intensity);
        const intensity = Math.round(intensityRaw * 100) / 100;
        const color = normalizeHexColor(src.color, normalizeHexColor(b.color, DEFAULT_WORLD_DROP_GLOW_PREFS.color));
        const opacityRaw = clamp(src.opacity, 0.15, 1.0, b.opacity ?? DEFAULT_WORLD_DROP_GLOW_PREFS.opacity);
        const opacity = Math.round(opacityRaw * 100) / 100;
        const sizeRaw = clamp(src.size, 0.5, 2.0, b.size ?? DEFAULT_WORLD_DROP_GLOW_PREFS.size);
        const size = Math.round(sizeRaw * 100) / 100;
        return { enabled, distanceM, intensity, color, opacity, size };
    }

    function normalizeWorldDropPrefs(raw = {}, base = DEFAULT_WORLD_DROP_PREFS) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const b = base && typeof base === 'object' ? base : DEFAULT_WORLD_DROP_PREFS;
        const enabled = src.enabled !== undefined ? Boolean(src.enabled) : Boolean(b.enabled);
        const distanceM = Math.round(clamp(src.distanceM, 3, 30, b.distanceM ?? DEFAULT_WORLD_DROP_PREFS.distanceM));
        const intensityRaw = clamp(src.intensity, 0.1, 1.0, b.intensity ?? DEFAULT_WORLD_DROP_PREFS.intensity);
        const intensity = Math.round(intensityRaw * 100) / 100;
        const hasGlowFields = src.color !== undefined
            || src.opacity !== undefined
            || src.size !== undefined
            || b.color !== undefined
            || b.opacity !== undefined
            || b.size !== undefined;
        if (!hasGlowFields) {
            return { enabled, distanceM, intensity };
        }
        return normalizeWorldDropGlowPrefs(src, b);
    }

    function normalizePos(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const x = toFiniteNumber(raw.x);
        const y = toFiniteNumber(raw.y);
        const z = toFiniteNumber(raw.z);
        if (x === null || y === null || z === null) return null;
        return { x, y, z };
    }

    function parseJsonSafe(raw, fallback) {
        if (raw && typeof raw === 'object') return raw;
        if (typeof raw !== 'string') return fallback;
        try {
            return JSON.parse(raw);
        } catch (_) {
            return fallback;
        }
    }

    function resolveInteractionKey(kind, rawKey) {
        if (kind === 'node' || kind === 'station') return 'alt+f';
        const clean = String(rawKey ?? '').trim().toLowerCase();
        if (clean === 'alt+f') return 'alt+f';
        return 'f';
    }

    function isWorldNodeKind(kind) {
        return kind === 'node' || kind === 'station';
    }

    function normalizeItem(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const id = String(raw.id ?? '').trim();
        if (!id) return null;
        const pos = normalizePos(raw.pos || raw.position);
        if (!pos) return null;
        const label = String(raw.label ?? '').trim().slice(0, 48) || 'Item';
        const kind = String(raw.kind ?? 'drop').trim().toLowerCase().slice(0, 24) || 'drop';
        const interactionKey = resolveInteractionKey(kind, raw.interactionKey);
        const item = { id, label, kind, interactionKey, pos };

        const distM = toFiniteNumber(raw.distanceM);
        if (distM !== null) item.distanceM = Math.round(clamp(distM, 3, 30, 12));

        const promptDist = toFiniteNumber(raw.promptDistance);
        if (promptDist !== null) item.promptDistance = Math.round(clamp(promptDist, 25, 2000, 280));

        if (raw.beacon !== undefined) item.beacon = Boolean(raw.beacon);

        const intensity = toFiniteNumber(raw.intensity);
        if (intensity !== null) item.intensity = Math.round(clamp(intensity, 0.1, 1.0, 0.7) * 100) / 100;

        if (raw.skillId !== undefined && raw.skillId !== null && String(raw.skillId).trim() !== '') {
            item.skillId = String(raw.skillId).trim().slice(0, 48);
        }

        const tier = toFiniteNumber(raw.tier);
        if (tier !== null && tier >= 1) {
            item.tier = Math.trunc(tier);
        }

        if (raw.icon !== undefined && raw.icon !== null && String(raw.icon).trim() !== '') {
            item.icon = String(raw.icon).trim().slice(0, 256);
        }

        if (raw.requiredTool !== undefined && raw.requiredTool !== null && String(raw.requiredTool).trim() !== '') {
            item.requiredTool = String(raw.requiredTool).trim().slice(0, 64);
        }

        if (raw.requiredToolLabel !== undefined && raw.requiredToolLabel !== null && String(raw.requiredToolLabel).trim() !== '') {
            item.requiredToolLabel = String(raw.requiredToolLabel).trim().slice(0, 64);
        }

        if (raw.cooldown !== undefined) {
            if (typeof raw.cooldown === 'number' && Number.isFinite(raw.cooldown)) {
                item.cooldown = raw.cooldown > 0;
                if (raw.cooldown > 0) item.cooldownSeconds = Math.ceil(raw.cooldown);
            } else {
                item.cooldown = Boolean(raw.cooldown);
            }
        }

        if (raw.depleted !== undefined) {
            item.depleted = Boolean(raw.depleted);
        }

        const respawnAt = toFiniteNumber(raw.respawnAt);
        if (respawnAt !== null && respawnAt > 0) {
            item.respawnAt = respawnAt;
        }

        const cdSec = toFiniteNumber(raw.cooldownSeconds ?? raw.cooldownRemainingSec);
        if (cdSec !== null && cdSec >= 0) {
            item.cooldownSeconds = Math.ceil(cdSec);
        }

        return item;
    }

    function isEntryOnCooldown(entry, ts) {
        if (!entry) return false;
        if (entry.cooldown === true || entry.depleted === true) return true;
        if (typeof entry.respawnAt === 'number' && entry.respawnAt > ts) return true;
        if (typeof entry.cooldownSeconds === 'number' && entry.cooldownSeconds > 0) return true;
        return false;
    }

    function createWorldDropBridge({
        events = typeof Events !== 'undefined' ? Events : null,
        camera = typeof Camera !== 'undefined' ? Camera : null,
        localPlayer = typeof LocalPlayer !== 'undefined' ? LocalPlayer : null,
        audio = typeof Audio !== 'undefined' ? Audio : null,
        playSfx = null,
        isAudioAllowed = () => true,
        allowNodeProximitySfx = false,
        emitToHud = null,
        isHudReady = () => true,
        isAltHeld = () => true,
        now = () => Date.now(),
        setIntervalFn = (fn, ms) => setInterval(fn, ms),
        clearIntervalFn = (id) => clearInterval(id),
        intervalMs = DEFAULT_INTERVAL_MS,
        sfxName = DEFAULT_SFX_NAME,
        sfxCooldownMs = DEFAULT_SFX_COOLDOWN_MS,
        zOffsetCm = undefined,
        nodeZOffsetCm = DEFAULT_NODE_Z_OFFSET_CM,
        aimRadiusNorm = DEFAULT_AIM_RADIUS_NORM,
        nodeAimRadiusNorm = DEFAULT_NODE_AIM_RADIUS_NORM,
        closeAimDistM = DEFAULT_CLOSE_AIM_DIST_M,
        nodeCloseAimDistM = DEFAULT_NODE_CLOSE_AIM_DIST_M,
        maxItems = MAX_ACTIVE_ITEMS,
        initialPrefs = DEFAULT_WORLD_DROP_PREFS,
    } = {}) {
        const safeIntervalMs = Math.max(33, Math.trunc(Number(intervalMs) || DEFAULT_INTERVAL_MS));
        const safeCooldownMs = Math.max(500, Math.trunc(Number(sfxCooldownMs) || DEFAULT_SFX_COOLDOWN_MS));
        const hasExplicitZOffset = toFiniteNumber(zOffsetCm) !== null;
        const safeZOffsetCm = hasExplicitZOffset ? toFiniteNumber(zOffsetCm) : DEFAULT_Z_OFFSET_CM;
        const safeNodeZOffsetCm = hasExplicitZOffset ? safeZOffsetCm : (toFiniteNumber(nodeZOffsetCm) ?? DEFAULT_NODE_Z_OFFSET_CM);
        const safeAimRadius = Math.max(0.01, Math.min(0.45, toFiniteNumber(aimRadiusNorm) ?? DEFAULT_AIM_RADIUS_NORM));
        const safeNodeAimRadius = Math.max(safeAimRadius, Math.min(0.45, toFiniteNumber(nodeAimRadiusNorm) ?? DEFAULT_NODE_AIM_RADIUS_NORM));
        const safeCloseAimDistM = Math.max(0.5, Math.min(8, toFiniteNumber(closeAimDistM) ?? DEFAULT_CLOSE_AIM_DIST_M));
        const safeNodeCloseAimDistM = Math.max(safeCloseAimDistM, Math.min(12, toFiniteNumber(nodeCloseAimDistM) ?? DEFAULT_NODE_CLOSE_AIM_DIST_M));
        const safeMaxItems = Math.max(1, Math.min(MAX_ACTIVE_ITEMS, Math.trunc(Number(maxItems) || MAX_ACTIVE_ITEMS)));
        const safeSfxName = String(sfxName || DEFAULT_SFX_NAME).trim() || DEFAULT_SFX_NAME;

        let prefs = normalizeWorldDropGlowPrefs(initialPrefs, DEFAULT_WORLD_DROP_GLOW_PREFS);
        let serverItems = [];
        let projectTimer = null;
        let dropsHandler = null;
        let prefsHandler = null;
        let started = false;
        let sfxPlayedCount = 0;
        let lastAimedNodeKey = null;

        const inRangeIds = new Set();
        const sfxLastPlayedAt = new Map();

        function checkAltHeld() {
            if (typeof isAltHeld !== 'function') return true;
            try {
                return Boolean(isAltHeld());
            } catch (_) {
                return true;
            }
        }

        function emitNodeAimed(nextPayload) {
            if (!events || typeof events.emit !== 'function') return;
            try {
                events.emit('viccs:worldDrops:nodeAimed', nextPayload);
            } catch (_) {}
        }

        function syncNodeAimedState(aimedNode, ts) {
            if (!aimedNode || !isWorldNodeKind(aimedNode.kind)) {
                if (lastAimedNodeKey !== null) {
                    lastAimedNodeKey = null;
                    emitNodeAimed({ active: false });
                }
                return;
            }
            const cooldown = isEntryOnCooldown(aimedNode, ts);
            const nextKey = `${aimedNode.id}|${cooldown ? 1 : 0}`;
            if (nextKey === lastAimedNodeKey) return;
            lastAimedNodeKey = nextKey;
            emitNodeAimed({
                active: true,
                id: aimedNode.id,
                skillId: aimedNode.skillId || null,
                cooldown,
                pos: aimedNode.pos ? { x: aimedNode.pos.x, y: aimedNode.pos.y, z: aimedNode.pos.z } : null,
            });
        }

        function stopTimer() {
            if (projectTimer !== null) {
                try { clearIntervalFn(projectTimer); } catch (_) {}
                projectTimer = null;
            }
        }

        function ensureTimer() {
            if (projectTimer !== null) return;
            projectTimer = setIntervalFn(() => {
                projectAndEmit(false);
            }, safeIntervalMs);
            if (projectTimer && typeof projectTimer.unref === 'function') {
                projectTimer.unref();
            }
        }

        function safeEmit(payload) {
            if (typeof emitToHud !== 'function') return;
            try {
                emitToHud('viccs:hud:worldDrops', payload);
            } catch (_) {}
        }

        function triggerProximitySfx(item, distM) {
            if (isWorldNodeKind(item?.kind) && !allowNodeProximitySfx) return false;
            if (typeof isAudioAllowed === 'function') {
                try {
                    if (!isAudioAllowed()) return false;
                } catch (_) {
                    return false;
                }
            }
            const volume = Math.round(Math.max(0.08, Math.min(0.45, prefs.intensity * 0.45)) * 100) / 100;
            if (typeof playSfx === 'function') {
                try {
                    playSfx(safeSfxName, volume, { id: item.id, label: item.label, distanceMeters: distM });
                    sfxPlayedCount += 1;
                    return true;
                } catch (_) {
                    return false;
                }
            }
            if (audio && typeof audio.playSound === 'function') {
                try {
                    if (typeof audio.bankFor === 'function' && typeof audio.isBankLoaded === 'function' && typeof audio.loadBank === 'function') {
                        const bank = String(audio.bankFor(safeSfxName) || '').trim();
                        if (bank && !audio.isBankLoaded(bank)) {
                            audio.loadBank(bank);
                        }
                    }
                    audio.playSound(safeSfxName);
                    sfxPlayedCount += 1;
                    return true;
                } catch (_) {
                    return false;
                }
            }
            return false;
        }

        function resolvePlayerPos() {
            try {
                if (localPlayer && typeof localPlayer.getPosition === 'function') {
                    const p = normalizePos(localPlayer.getPosition());
                    if (p) return p;
                }
            } catch (_) {}
            try {
                if (camera && typeof camera.capture === 'function') {
                    const cap = camera.capture();
                    const p = normalizePos(cap?.position);
                    if (p) return p;
                }
            } catch (_) {}
            return null;
        }

        function projectScreenPos(pos, offsetCm = safeZOffsetCm) {
            if (!camera || typeof camera.worldToScreen !== 'function') return null;
            try {
                const screen = camera.worldToScreen({
                    x: pos.x,
                    y: pos.y,
                    z: pos.z + offsetCm,
                });
                if (!screen || screen.visible === false) return null;
                const sx = toFiniteNumber(screen.x);
                const sy = toFiniteNumber(screen.y);
                if (sx === null || sy === null) return null;
                const isPixel = Math.abs(sx) > 1.5 || Math.abs(sy) > 1.5;
                if (isPixel) {
                    const w = toFiniteNumber(screen.width) ?? 1920;
                    const h = toFiniteNumber(screen.height) ?? 1080;
                    return {
                        screenX: sx,
                        screenY: sy,
                        normX: sx / Math.max(1, w),
                        normY: sy / Math.max(1, h),
                        normalized: false,
                    };
                }
                return {
                    screenX: sx,
                    screenY: sy,
                    normX: sx,
                    normY: sy,
                    normalized: true,
                };
            } catch (_) {
                return null;
            }
        }

        function syncSfxState(currentInRange, ts) {
            const currentIds = new Set();
            const newlyEnteredEligible = [];
            let newlyEnteredClosest = null;

            for (const entry of currentInRange) {
                const id = entry.item.id;
                currentIds.add(id);
                if (isWorldNodeKind(entry.item.kind) && !allowNodeProximitySfx) continue;
                if (!inRangeIds.has(id)) {
                    const lastPlayed = sfxLastPlayedAt.get(id) ?? -Infinity;
                    if (ts - lastPlayed >= safeCooldownMs) {
                        newlyEnteredEligible.push(id);
                        if (!newlyEnteredClosest || entry.distanceMeters < newlyEnteredClosest.distanceMeters) {
                            newlyEnteredClosest = entry;
                        }
                    }
                }
            }

            // Atualiza itens atualmente dentro do raio
            inRangeIds.clear();
            for (const id of currentIds) {
                inRangeIds.add(id);
            }

            // Dispara no maximo um SFX discreto por tick e aplica cooldown
            // a todos os itens que entraram no mesmo cluster para evitar spam.
            if (newlyEnteredClosest) {
                for (const id of newlyEnteredEligible) {
                    sfxLastPlayedAt.set(id, ts);
                }
                triggerProximitySfx(newlyEnteredClosest.item, newlyEnteredClosest.distanceMeters);
            }

            // Limpa cooldowns expirados de itens ja fora de alcance
            for (const [id, playedAt] of sfxLastPlayedAt.entries()) {
                if (!currentIds.has(id) && ts - playedAt >= safeCooldownMs * 2) {
                    sfxLastPlayedAt.delete(id);
                }
            }
        }

        function pickAimedId(projected) {
            let bestReticle = null;
            let bestClose = null;

            for (const entry of projected) {
                if (!entry.visible) continue;
                const reticleDist = Math.hypot(entry.normX - 0.5, entry.normY - 0.5);
                const entryAimRadius = entry.aimRadiusNorm ?? safeAimRadius;
                if (reticleDist <= entryAimRadius) {
                    if (
                        !bestReticle
                        || reticleDist < bestReticle.reticleDist
                        || (reticleDist === bestReticle.reticleDist && entry.distanceMeters < bestReticle.distanceMeters)
                    ) {
                        bestReticle = { id: entry.id, reticleDist, distanceMeters: entry.distanceMeters };
                    }
                }
                if (entry.distanceMeters <= (entry.closeAimDistM ?? safeCloseAimDistM)) {
                    if (!bestClose || entry.distanceMeters < bestClose.distanceMeters) {
                        bestClose = { id: entry.id, distanceMeters: entry.distanceMeters };
                    }
                }
            }

            if (bestReticle) return bestReticle.id;
            if (bestClose) return bestClose.id;
            return null;
        }

        function projectAndEmit(force = false) {
            if (!isHudReady()) return { emitted: false, count: 0 };

            if (prefs.enabled === false || !serverItems.length) {
                inRangeIds.clear();
                syncNodeAimedState(null, now());
                safeEmit({
                    items: [],
                    enabled: prefs.enabled,
                    intensity: prefs.intensity,
                    color: prefs.color,
                    opacity: prefs.opacity,
                    size: prefs.size,
                    force: true,
                });
                stopTimer();
                return { emitted: true, count: 0, items: [] };
            }

            const playerPos = resolvePlayerPos();
            if (!playerPos) {
                syncNodeAimedState(null, now());
                safeEmit({
                    items: [],
                    enabled: prefs.enabled,
                    intensity: prefs.intensity,
                    color: prefs.color,
                    opacity: prefs.opacity,
                    size: prefs.size,
                    force: Boolean(force),
                });
                return { emitted: true, count: 0, items: [] };
            }

            const ts = now();
            const inRange = [];
            for (const item of serverItems) {
                const distCm = Math.hypot(
                    item.pos.x - playerPos.x,
                    item.pos.y - playerPos.y,
                    item.pos.z - playerPos.z,
                );
                const distanceMeters = distCm / 100;
                const itemMaxDistM = item.distanceM !== undefined ? item.distanceM : prefs.distanceM;
                if (!Number.isFinite(distanceMeters) || distanceMeters > itemMaxDistM) continue;
                inRange.push({ item, distanceMeters });
            }

            inRange.sort((a, b) => a.distanceMeters - b.distanceMeters);
            syncSfxState(inRange, ts);

            const limited = inRange.slice(0, safeMaxItems);
            const projected = [];
            for (const entry of limited) {
                const isNode = isWorldNodeKind(entry.item.kind);
                const screen = projectScreenPos(entry.item.pos, isNode ? safeNodeZOffsetCm : safeZOffsetCm);
                if (!screen) continue;
                const baseCloseAimM = entry.item.promptDistance !== undefined
                    ? Math.max(0.5, Math.min(20, entry.item.promptDistance / 100))
                    : safeCloseAimDistM;
                const closeAimM = isNode ? Math.max(safeNodeCloseAimDistM, baseCloseAimM) : baseCloseAimM;
                const entryAimRadius = isNode ? safeNodeAimRadius : safeAimRadius;
                projected.push({
                    id: entry.item.id,
                    label: entry.item.label,
                    kind: entry.item.kind,
                    interactionKey: entry.item.interactionKey,
                    distanceM: entry.item.distanceM,
                    promptDistance: entry.item.promptDistance,
                    beacon: entry.item.beacon,
                    intensity: entry.item.intensity,
                    skillId: entry.item.skillId,
                    tier: entry.item.tier,
                    icon: entry.item.icon,
                    requiredTool: entry.item.requiredTool,
                    requiredToolLabel: entry.item.requiredToolLabel,
                    cooldown: entry.item.cooldown,
                    depleted: entry.item.depleted,
                    respawnAt: entry.item.respawnAt,
                    cooldownSeconds: entry.item.cooldownSeconds,
                    pos: entry.item.pos,
                    closeAimDistM: closeAimM,
                    aimRadiusNorm: entryAimRadius,
                    distanceMeters: Math.round(entry.distanceMeters * 100) / 100,
                    screenX: screen.screenX,
                    screenY: screen.screenY,
                    normX: screen.normX,
                    normY: screen.normY,
                    normalized: screen.normalized,
                    visible: true,
                    aimed: false,
                });
            }

            const altHeld = checkAltHeld();
            const aimedId = altHeld ? pickAimedId(projected) : null;
            const aimedEntry = aimedId ? projected.find((entry) => entry.id === aimedId) : null;
            syncNodeAimedState(altHeld ? aimedEntry : null, ts);

            const output = projected.map((entry) => {
                const out = {
                    id: entry.id,
                    label: entry.label,
                    kind: entry.kind,
                    interactionKey: entry.interactionKey,
                    distanceMeters: entry.distanceMeters,
                    screenX: entry.screenX,
                    screenY: entry.screenY,
                    normalized: entry.normalized,
                    visible: entry.visible,
                    aimed: altHeld && entry.id === aimedId,
                };
                if (entry.distanceM !== undefined) out.distanceM = entry.distanceM;
                if (entry.promptDistance !== undefined) out.promptDistance = entry.promptDistance;
                if (entry.beacon !== undefined) out.beacon = entry.beacon;
                if (entry.intensity !== undefined) out.intensity = entry.intensity;
                if (entry.skillId !== undefined) out.skillId = entry.skillId;
                if (entry.tier !== undefined) out.tier = entry.tier;
                if (entry.icon !== undefined) out.icon = entry.icon;
                if (entry.requiredTool !== undefined) out.requiredTool = entry.requiredTool;
                if (entry.requiredToolLabel !== undefined) out.requiredToolLabel = entry.requiredToolLabel;
                if (entry.cooldown !== undefined) out.cooldown = Boolean(entry.cooldown);
                if (entry.depleted !== undefined) out.depleted = Boolean(entry.depleted);
                if (entry.respawnAt !== undefined) out.respawnAt = entry.respawnAt;
                if (entry.cooldownSeconds !== undefined) out.cooldownSeconds = entry.cooldownSeconds;
                return out;
            });

            safeEmit({
                items: output,
                enabled: prefs.enabled,
                intensity: prefs.intensity,
                color: prefs.color,
                opacity: prefs.opacity,
                size: prefs.size,
                force: Boolean(force),
            });
            return { emitted: true, count: output.length, items: output };
        }

        function syncTimerState() {
            if (prefs.enabled !== false && serverItems.length > 0) {
                ensureTimer();
            } else {
                stopTimer();
            }
        }

        function setItems(rawItems, { force = false } = {}) {
            const list = Array.isArray(rawItems) ? rawItems : [];
            const next = [];
            const seen = new Set();
            for (const raw of list) {
                const norm = normalizeItem(raw);
                if (!norm || seen.has(norm.id)) continue;
                seen.add(norm.id);
                next.push(norm);
            }
            serverItems = next;
            const res = projectAndEmit(Boolean(force));
            syncTimerState();
            return res;
        }

        function setPrefs(rawPrefs, { force = true } = {}) {
            prefs = normalizeWorldDropGlowPrefs(rawPrefs, prefs);
            const res = projectAndEmit(Boolean(force));
            syncTimerState();
            return res;
        }

        function start() {
            if (started) return;
            started = true;
            if (events && typeof events.on === 'function') {
                dropsHandler = (raw) => {
                    const parsed = parseJsonSafe(raw, { items: [] });
                    const items = Array.isArray(parsed) ? parsed : (parsed?.items || []);
                    setItems(items, { force: false });
                };
                prefsHandler = (raw) => {
                    const parsed = parseJsonSafe(raw, null);
                    if (parsed && typeof parsed === 'object') {
                        setPrefs(parsed, { force: true });
                    }
                };
                events.on('viccs:ui:hud:worldDrops', dropsHandler);
                events.on('viccs:ui:worldDrops:prefs', prefsHandler);
            }
        }

        function stop() {
            stopTimer();
            if (events && typeof events.off === 'function') {
                if (dropsHandler) {
                    try { events.off('viccs:ui:hud:worldDrops', dropsHandler); } catch (_) {}
                }
                if (prefsHandler) {
                    try { events.off('viccs:ui:worldDrops:prefs', prefsHandler); } catch (_) {}
                }
            }
            dropsHandler = null;
            prefsHandler = null;
            serverItems = [];
            inRangeIds.clear();
            sfxLastPlayedAt.clear();
            syncNodeAimedState(null, now());
            started = false;
        }

        return Object.freeze({
            DEFAULT_WORLD_DROP_PREFS,
            DEFAULT_WORLD_DROP_GLOW_PREFS,
            DEFAULT_INTERVAL_MS,
            DEFAULT_SFX_NAME,
            DEFAULT_SFX_COOLDOWN_MS,
            start,
            stop,
            setItems,
            setPrefs,
            getPrefs: () => ({ ...prefs }),
            projectAndEmit,
            isTimerActive: () => projectTimer !== null,
            getStats: () => ({
                started,
                timerActive: projectTimer !== null,
                serverCount: serverItems.length,
                inRangeCount: inRangeIds.size,
                sfxPlayedCount,
                intervalMs: safeIntervalMs,
                sfxCooldownMs: safeCooldownMs,
                prefs: { ...prefs },
            }),
        });
    }

    return Object.freeze({
        DEFAULT_WORLD_DROP_PREFS,
        DEFAULT_WORLD_DROP_GLOW_PREFS,
        DEFAULT_INTERVAL_MS,
        DEFAULT_SFX_NAME,
        DEFAULT_SFX_COOLDOWN_MS,
        normalizeWorldDropPrefs,
        normalizeWorldDropGlowPrefs,
        createWorldDropBridge,
        parseJsonSafe,
    });
});
