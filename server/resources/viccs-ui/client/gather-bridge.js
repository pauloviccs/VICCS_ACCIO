// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Gather Focus & Loot Fly Client Bridge
// File: client/gather-bridge.js
// Description: Mirrors damage-number-bridge.js pattern.
//              Listens to 'viccs:ui:hud:gatherStart',
//              'viccs:ui:hud:gatherFeedback', and
//              'viccs:ui:hud:gatherCancel'. Projects active node
//              world coords via Camera.worldToScreen at 30 Hz
//              ONLY while a gather is active (zero idle CPU).
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsGatherBridge = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DEFAULT_INTERVAL_MS = 33; // ~30Hz while active
    const DEFAULT_NODE_OFFSET_Z = 65;
    const DEFAULT_DURATION_MS = 2200;
    const MAX_ACTIVE_FOCUSES = 4;
    const MAX_FLY_ITEMS = 10;
    const MAX_LABEL_LEN = 48;
    const MAX_FLY_LABEL_LEN = 40;
    const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

    const ASSET_BASE = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

    const SKILL_COLORS = Object.freeze({
        herbology: '#3ECF8E',
        mining: '#F0A43B',
        woodcutting: '#D9B15F',
        default: '#E8C56B',
    });

    const SKILL_DEFAULT_TOOLS = Object.freeze({
        herbology: `${ASSET_BASE}ls_gen_sickle.png`,
        mining: `${ASSET_BASE}ls_gen_pickaxe.png`,
        woodcutting: `${ASSET_BASE}ls_gen_axe.png`,
    });

    const MODE_BADGES = Object.freeze({
        hand: 'Foco na Mão',
        orbit: 'Foco Flutuante',
        wand_only: 'Aura de Varinha',
        mastery: 'Maestria',
    });

    function toFiniteNumber(value) {
        if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function normalizeHexColor(value, fallback) {
        if (typeof value !== 'string') return fallback;
        const trimmed = value.trim();
        if (!HEX_COLOR_RE.test(trimmed)) return fallback;
        return trimmed.toUpperCase();
    }

    function sanitizeText(raw, maxLen = MAX_LABEL_LEN, fallback = '') {
        const clean = String(raw ?? '')
            .replace(/<[^>]*>/g, '')
            .replace(/[\r\n\t]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, maxLen);
        return clean || fallback;
    }

    function sanitizeAssetUrl(raw) {
        if (typeof raw !== 'string') return '';
        const trimmed = raw.trim();
        if (!trimmed) return '';
        if (
            trimmed.startsWith('fw://resources/')
            || trimmed.startsWith('../assets/')
            || trimmed.startsWith('./assets/')
            || trimmed.startsWith('/assets/')
        ) {
            return trimmed.slice(0, 220);
        }
        if (/^[a-z0-9_.-]+\.(png|webp|svg)$/i.test(trimmed)) {
            return `${ASSET_BASE}${trimmed}`;
        }
        return '';
    }

    function normalizePos(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const x = toFiniteNumber(raw.x);
        const y = toFiniteNumber(raw.y);
        const z = toFiniteNumber(raw.z);
        if (x === null || y === null || z === null) return null;
        return { x, y, z };
    }

    function parseJsonSafe(raw, fallback = null) {
        if (raw && typeof raw === 'object') return raw;
        if (typeof raw !== 'string') return fallback;
        try {
            return JSON.parse(raw);
        } catch (_) {
            return fallback;
        }
    }

    function resolveSkillId(raw) {
        const clean = String(raw ?? '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        if (clean === 'herb' || clean === 'herbologia') return 'herbology';
        if (clean === 'mine' || clean === 'mineracao') return 'mining';
        if (clean === 'wood' || clean === 'lenha' || clean === 'lumber') return 'woodcutting';
        return clean || 'herbology';
    }

    function resolveSkillColor(skillId, explicitColor) {
        const safeExplicit = normalizeHexColor(explicitColor, '');
        if (safeExplicit) return safeExplicit;
        const key = resolveSkillId(skillId);
        return SKILL_COLORS[key] || SKILL_COLORS.default;
    }

    function resolveDefaultToolIcon(skillId) {
        const key = resolveSkillId(skillId);
        return SKILL_DEFAULT_TOOLS[key] || '';
    }

    function resolveRitualMode(rawRitual, tier, modeHint) {
        const explicit = String(modeHint ?? rawRitual?.mode ?? '').trim().toLowerCase();
        if (explicit === 'hand' || explicit === 'orbit' || explicit === 'wand_only') {
            return explicit;
        }
        if (explicit === 'wand' || explicit === 'master' || explicit === 'mastery') {
            return 'wand_only';
        }
        const t = Math.max(1, Math.min(6, Math.trunc(toFiniteNumber(tier ?? rawRitual?.tier) ?? 1)));
        if (t >= 5) return 'wand_only';
        if (t >= 3) return 'orbit';
        return 'hand';
    }

    function resolveRitualMeta(payload, skillId) {
        const rawRitual = payload && typeof payload.ritual === 'object' && payload.ritual !== null
            ? payload.ritual
            : null;
        const tier = Math.max(1, Math.min(6, Math.trunc(toFiniteNumber(payload?.tier ?? rawRitual?.tier) ?? 1)));
        const mode = resolveRitualMode(rawRitual, tier, payload?.mode);
        const mastery = Boolean(rawRitual?.mastery || tier >= 5 && rawRitual?.isMaster);
        const defaultBadge = mode === 'wand_only'
            ? (mastery ? MODE_BADGES.mastery : MODE_BADGES.wand_only)
            : (MODE_BADGES[mode] || MODE_BADGES.hand);
        const badge = sanitizeText(rawRitual?.badge ?? rawRitual?.label ?? payload?.badge, 28, defaultBadge);
        const color = resolveSkillColor(skillId, rawRitual?.color ?? payload?.color);
        return {
            mode,
            tier,
            mastery,
            badge,
            color,
            spellId: sanitizeText(rawRitual?.spellId ?? payload?.spellId, 32, ''),
        };
    }

    function normalizeFlyItems(rawItems, skillId) {
        const list = Array.isArray(rawItems) ? rawItems : [];
        const out = [];
        for (let i = 0; i < list.length && out.length < MAX_FLY_ITEMS; i += 1) {
            const entry = list[i];
            if (!entry || typeof entry !== 'object') continue;
            const itemId = sanitizeText(entry.itemId ?? entry.id ?? entry.item, 64, '');
            const label = sanitizeText(entry.label ?? entry.name ?? itemId, MAX_FLY_LABEL_LEN, 'Item');
            const qty = Math.max(1, Math.min(999, Math.trunc(toFiniteNumber(entry.qty ?? entry.count ?? entry.amount) ?? 1)));
            const icon = sanitizeAssetUrl(entry.icon ?? entry.image ?? '') || resolveDefaultToolIcon(skillId);
            out.push({ itemId, label, qty, icon });
        }
        return out;
    }

    function createGatherBridge({
        events = typeof Events !== 'undefined' ? Events : null,
        camera = typeof Camera !== 'undefined' ? Camera : null,
        emitToHud = null,
        isHudReady = () => true,
        now = () => Date.now(),
        setIntervalFn = (fn, ms) => setInterval(fn, ms),
        clearIntervalFn = (id) => clearInterval(id),
        intervalMs = DEFAULT_INTERVAL_MS,
        nodeOffsetZ = DEFAULT_NODE_OFFSET_Z,
    } = {}) {
        const safeIntervalMs = Math.max(16, Math.trunc(Number(intervalMs) || DEFAULT_INTERVAL_MS));
        const safeOffsetZ = toFiniteNumber(nodeOffsetZ) ?? DEFAULT_NODE_OFFSET_Z;

        const activeFocuses = new Map();
        let projectTimer = null;
        let startHandler = null;
        let feedbackHandler = null;
        let cancelHandler = null;
        let started = false;
        let seq = 0;

        function stopTimer() {
            if (projectTimer !== null) {
                try { clearIntervalFn(projectTimer); } catch (_) {}
                projectTimer = null;
            }
        }

        function ensureTimer() {
            if (projectTimer !== null) return;
            projectTimer = setIntervalFn(() => {
                tick(false);
            }, safeIntervalMs);
            if (projectTimer && typeof projectTimer.unref === 'function') {
                projectTimer.unref();
            }
        }

        function safeEmit(eventName, payload) {
            if (typeof emitToHud !== 'function') return;
            try {
                emitToHud(eventName, payload);
            } catch (_) {}
        }

        function projectWorldPos(pos, fallbackX = 0.5, fallbackY = 0.48) {
            if (pos && camera && typeof camera.worldToScreen === 'function') {
                try {
                    const screen = camera.worldToScreen({
                        x: pos.x,
                        y: pos.y,
                        z: pos.z + safeOffsetZ,
                    });
                    if (screen && screen.visible !== false) {
                        const sx = toFiniteNumber(screen.x);
                        const sy = toFiniteNumber(screen.y);
                        if (sx !== null && sy !== null) {
                            const isNormalized = screen.normalized === true
                                || (screen.normalized !== false && Math.abs(sx) <= 1.5 && Math.abs(sy) <= 1.5);
                            return {
                                screenX: sx,
                                screenY: sy,
                                normalized: isNormalized,
                                visible: true,
                                fallback: false,
                            };
                        }
                    }
                    return {
                        screenX: fallbackX,
                        screenY: fallbackY,
                        normalized: true,
                        visible: false,
                        fallback: true,
                    };
                } catch (_) {
                    // Fallback below
                }
            }
            return {
                screenX: fallbackX,
                screenY: fallbackY,
                normalized: true,
                visible: true,
                fallback: true,
            };
        }

        function pruneExpired(ts = now()) {
            let removed = 0;
            for (const [key, entry] of activeFocuses.entries()) {
                if (ts >= entry.expiresAt) {
                    activeFocuses.delete(key);
                    removed += 1;
                }
            }
            return removed;
        }

        function buildProjectedFocusList(ts) {
            const out = [];
            for (const entry of activeFocuses.values()) {
                const elapsed = Math.max(0, ts - entry.startedAt);
                const progress = Math.max(0, Math.min(1, elapsed / entry.durationMs));
                const screen = projectWorldPos(entry.pos, 0.5, 0.48);
                if (!screen.visible && !screen.fallback) continue;
                out.push({
                    id: entry.id,
                    nodeId: entry.nodeId,
                    label: entry.label,
                    skillId: entry.skillId,
                    ritual: { ...entry.ritual },
                    toolIcon: entry.ritual.mode === 'wand_only' ? '' : entry.toolIcon,
                    progress,
                    screenX: screen.screenX,
                    screenY: screen.screenY,
                    normalized: screen.normalized,
                    visible: screen.visible,
                });
            }
            return out;
        }

        function tick(force = false) {
            const ts = now();
            pruneExpired(ts);

            if (!isHudReady()) {
                if (activeFocuses.size === 0) stopTimer();
                return { emitted: false, count: 0 };
            }

            if (activeFocuses.size === 0) {
                safeEmit('viccs:hud:gatherFocus', { items: [], ts, force: true });
                stopTimer();
                return { emitted: true, count: 0, items: [] };
            }

            const items = buildProjectedFocusList(ts);
            safeEmit('viccs:hud:gatherFocus', { items, ts, force: Boolean(force) });
            return { emitted: true, count: items.length, items };
        }

        function evictOldestIfNeeded() {
            while (activeFocuses.size >= MAX_ACTIVE_FOCUSES) {
                let oldestKey = null;
                let oldestAt = Infinity;
                for (const [k, v] of activeFocuses.entries()) {
                    if (v.startedAt < oldestAt) {
                        oldestAt = v.startedAt;
                        oldestKey = k;
                    }
                }
                if (oldestKey === null) break;
                activeFocuses.delete(oldestKey);
            }
        }

        function handleGatherStart(raw) {
            const payload = parseJsonSafe(raw, null);
            if (!payload || typeof payload !== 'object') return { accepted: false, reason: 'invalid_payload' };

            const ts = now();
            pruneExpired(ts);

            const nodeId = sanitizeText(payload.nodeId ?? payload.id, 64, '') || `node_${++seq}`;
            const skillId = resolveSkillId(payload.skillId ?? payload.skill);
            const ritual = resolveRitualMeta(payload, skillId);
            const durationMs = Math.max(
                200,
                Math.min(30000, Math.trunc(toFiniteNumber(payload.durationMs ?? payload.progressMs) ?? DEFAULT_DURATION_MS)),
            );
            const pos = normalizePos(payload.pos || payload.position);
            const explicitTool = sanitizeAssetUrl(payload.toolIcon ?? payload.icon ?? '');
            const toolIcon = ritual.mode === 'wand_only'
                ? ''
                : (explicitTool || resolveDefaultToolIcon(skillId));
            const label = sanitizeText(payload.label ?? payload.name, MAX_LABEL_LEN, 'Coletando');

            if (!activeFocuses.has(nodeId)) {
                evictOldestIfNeeded();
            }

            const entry = {
                id: payload.id ? sanitizeText(payload.id, 64, nodeId) : nodeId,
                nodeId,
                label,
                skillId,
                ritual,
                toolIcon,
                pos,
                durationMs,
                startedAt: ts,
                expiresAt: ts + durationMs + 800,
            };
            activeFocuses.set(nodeId, entry);

            tick(true);
            ensureTimer();
            return { accepted: true, nodeId, activeCount: activeFocuses.size };
        }

        function handleGatherFeedback(raw) {
            const payload = parseJsonSafe(raw, null);
            if (!payload || typeof payload !== 'object') return { accepted: false, reason: 'invalid_payload' };

            const ts = now();
            const rawKey = sanitizeText(payload.nodeId ?? payload.id, 64, '');
            let matched = rawKey ? activeFocuses.get(rawKey) || null : null;
            if (!matched && activeFocuses.size === 1) {
                matched = activeFocuses.values().next().value || null;
            }

            const skillId = resolveSkillId(payload.skillId ?? payload.skill ?? matched?.skillId);
            const pos = normalizePos(payload.pos || payload.position) || matched?.pos || null;
            const color = resolveSkillColor(skillId, payload.color ?? matched?.ritual?.color);
            const items = normalizeFlyItems(payload.items, skillId);

            if (matched) {
                activeFocuses.delete(matched.nodeId);
            } else if (rawKey) {
                activeFocuses.delete(rawKey);
            }

            // Atualiza foco imediatamente (para o timer se era o ultimo)
            tick(true);

            let emittedFly = false;
            if (items.length > 0 && isHudReady()) {
                const screen = projectWorldPos(pos, 0.5, 0.48);
                safeEmit('viccs:hud:gatherFly', {
                    id: `fly_${++seq}`,
                    nodeId: rawKey || matched?.nodeId || '',
                    skillId,
                    color,
                    screenX: screen.visible || screen.fallback ? screen.screenX : 0.5,
                    screenY: screen.visible || screen.fallback ? screen.screenY : 0.48,
                    normalized: screen.visible ? screen.normalized : true,
                    items,
                    ts,
                });
                emittedFly = true;
            }

            return {
                accepted: true,
                emittedFly,
                flyCount: items.length,
                activeFocusCount: activeFocuses.size,
            };
        }

        function handleGatherCancel(raw) {
            const payload = parseJsonSafe(raw, null);
            const key = payload && typeof payload === 'object'
                ? sanitizeText(payload.nodeId ?? payload.id, 64, '')
                : sanitizeText(raw, 64, '');

            if (key) {
                activeFocuses.delete(key);
            } else {
                activeFocuses.clear();
            }

            tick(true);
            return { ok: true, activeCount: activeFocuses.size };
        }

        function clear() {
            activeFocuses.clear();
            stopTimer();
            safeEmit('viccs:hud:gatherFocus', { items: [], ts: now(), force: true });
        }

        function start() {
            if (started) return;
            started = true;
            if (events && typeof events.on === 'function') {
                startHandler = (raw) => { handleGatherStart(raw); };
                feedbackHandler = (raw) => { handleGatherFeedback(raw); };
                cancelHandler = (raw) => { handleGatherCancel(raw); };
                events.on('viccs:ui:hud:gatherStart', startHandler);
                events.on('viccs:ui:hud:gatherFeedback', feedbackHandler);
                events.on('viccs:ui:hud:gatherCancel', cancelHandler);
            }
        }

        function stop() {
            stopTimer();
            if (events && typeof events.off === 'function') {
                if (startHandler) {
                    try { events.off('viccs:ui:hud:gatherStart', startHandler); } catch (_) {}
                }
                if (feedbackHandler) {
                    try { events.off('viccs:ui:hud:gatherFeedback', feedbackHandler); } catch (_) {}
                }
                if (cancelHandler) {
                    try { events.off('viccs:ui:hud:gatherCancel', cancelHandler); } catch (_) {}
                }
            }
            startHandler = null;
            feedbackHandler = null;
            cancelHandler = null;
            activeFocuses.clear();
            started = false;
        }

        return Object.freeze({
            DEFAULT_INTERVAL_MS,
            DEFAULT_NODE_OFFSET_Z,
            DEFAULT_DURATION_MS,
            MAX_ACTIVE_FOCUSES,
            start,
            stop,
            handleGatherStart,
            handleGatherFeedback,
            handleGatherCancel,
            tick,
            clear,
            isTimerActive: () => projectTimer !== null,
            getStats: () => ({
                started,
                timerActive: projectTimer !== null,
                activeCount: activeFocuses.size,
                intervalMs: safeIntervalMs,
                nodeOffsetZ: safeOffsetZ,
            }),
        });
    }

    return Object.freeze({
        DEFAULT_INTERVAL_MS,
        DEFAULT_NODE_OFFSET_Z,
        DEFAULT_DURATION_MS,
        MAX_ACTIVE_FOCUSES,
        SKILL_COLORS,
        parseJsonSafe,
        resolveRitualMode,
        resolveSkillColor,
        resolveDefaultToolIcon,
        createGatherBridge,
    });
});
