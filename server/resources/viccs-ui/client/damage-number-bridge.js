// ===============================================================
// VICCS Accio - Floating Damage Number Client Bridge
// File: client/damage-number-bridge.js
// Description: Listens to 'viccs:ui:hud:damageNumber' and
//              'viccs:ui:damageNumbers:prefs', maintains active
//              floating numbers (TTL 1100ms, cap 24), projects
//              world coordinates via Camera.worldToScreen, and
//              ticks ONLY while active items exist (zero idle CPU).
// ===============================================================

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsDamageNumberBridge = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DEFAULT_INTERVAL_MS = 33; // ~30Hz while active
    const DEFAULT_TTL_MS = 1100;
    const DEFAULT_MAX_ENTRIES = 24;
    const DEFAULT_HEAD_OFFSET_Z = 140;
    const STACK_WINDOW_MS = 400;
    const STACK_CLUSTER_RADIUS_CM = 120;
    const STACK_SLOTS = Object.freeze([
        Object.freeze({ x: 0, y: 0, driftX: 0 }),
        Object.freeze({ x: -46, y: -24, driftX: -12 }),
        Object.freeze({ x: 46, y: -24, driftX: 12 }),
        Object.freeze({ x: -24, y: -52, driftX: -8 }),
        Object.freeze({ x: 24, y: -52, driftX: 8 }),
    ]);
    const MIN_SIZE = 0.6;
    const MAX_SIZE = 1.8;
    const MAX_LABEL_LEN = 36;
    const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

    function normalizeKind(rawKind, incomingFlag) {
        if (rawKind === 'loot' || rawKind === 'xp') return rawKind;
        if (rawKind === 'incoming' || incomingFlag === true) return 'incoming';
        return 'dealt';
    }

    function sanitizeLabel(raw) {
        if (typeof raw !== 'string') return '';
        return raw
            .replace(/<[^>]*>/g, '')
            .replace(/[\x00-\x1F\x7F]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, MAX_LABEL_LEN);
    }

    const DEFAULT_PREFS = Object.freeze({
        enabled: true,
        size: 1.0,
        color: '#F5D276',
        critColor: '#FF5A5F',
        incomingColor: '#E06C75',
        showIncoming: true,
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

    function normalizePrefs(raw, base = DEFAULT_PREFS) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const fallback = base && typeof base === 'object' ? base : DEFAULT_PREFS;
        const sizeNum = toFiniteNumber(src.size);
        const size = sizeNum === null
            ? (toFiniteNumber(fallback.size) ?? DEFAULT_PREFS.size)
            : Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(sizeNum * 100) / 100));

        return {
            enabled: typeof src.enabled === 'boolean' ? src.enabled : Boolean(fallback.enabled),
            size,
            color: normalizeHexColor(src.color, fallback.color || DEFAULT_PREFS.color),
            critColor: normalizeHexColor(src.critColor, fallback.critColor || DEFAULT_PREFS.critColor),
            incomingColor: normalizeHexColor(src.incomingColor, fallback.incomingColor || DEFAULT_PREFS.incomingColor),
            showIncoming: typeof src.showIncoming === 'boolean' ? src.showIncoming : Boolean(fallback.showIncoming),
        };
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

    function createDamageNumberBridge({
        events = typeof Events !== 'undefined' ? Events : null,
        camera = typeof Camera !== 'undefined' ? Camera : null,
        emitToHud = null,
        isHudReady = () => true,
        now = () => Date.now(),
        setIntervalFn = (fn, ms) => setInterval(fn, ms),
        clearIntervalFn = (id) => clearInterval(id),
        intervalMs = DEFAULT_INTERVAL_MS,
        ttlMs = DEFAULT_TTL_MS,
        maxEntries = DEFAULT_MAX_ENTRIES,
        headOffsetZ = DEFAULT_HEAD_OFFSET_Z,
        initialPrefs = DEFAULT_PREFS,
    } = {}) {
        const safeIntervalMs = Math.max(16, Math.trunc(Number(intervalMs) || DEFAULT_INTERVAL_MS));
        const safeTtlMs = Math.max(200, Math.trunc(Number(ttlMs) || DEFAULT_TTL_MS));
        const safeMaxEntries = Math.max(1, Math.min(64, Math.trunc(Number(maxEntries) || DEFAULT_MAX_ENTRIES)));
        const safeHeadOffsetZ = toFiniteNumber(headOffsetZ) ?? DEFAULT_HEAD_OFFSET_Z;

        let prefs = normalizePrefs(initialPrefs, DEFAULT_PREFS);
        let activeItems = [];
        let projectTimer = null;
        let damageHandler = null;
        let prefsHandler = null;
        let started = false;
        let localSeq = 0;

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

        function safeEmit(payload) {
            if (typeof emitToHud !== 'function') return;
            try {
                emitToHud('viccs:hud:damageNumbers', payload);
            } catch (_) {}
        }

        function pruneExpired(ts = now()) {
            if (!activeItems.length) return 0;
            const before = activeItems.length;
            activeItems = activeItems.filter((item) => item && ts < item.expiresAt);
            return before - activeItems.length;
        }

        function computeScatter(seq, kind) {
            const slots = [-0.06, 0.06, -0.03, 0.085, 0.0, -0.085, 0.03];
            const jitterX = slots[seq % slots.length];
            const baseY = kind === 'incoming' ? 0.54 : 0.42;
            const jitterY = ((seq % 3) - 1) * 0.035;
            return { x: 0.5 + jitterX, y: baseY + jitterY };
        }

        function computeStackPlacement(targetKey, pos, ts) {
            const usedSlots = new Set();
            let clusterCount = 0;

            for (const existing of activeItems) {
                if (!existing || ts - existing.createdAt > STACK_WINDOW_MS) continue;
                let sameCluster = existing.targetKey === targetKey;
                if (!sameCluster && pos && existing.pos) {
                    const dist = Math.hypot(
                        existing.pos.x - pos.x,
                        existing.pos.y - pos.y,
                        existing.pos.z - pos.z,
                    );
                    if (Number.isFinite(dist) && dist <= STACK_CLUSTER_RADIUS_CM) {
                        sameCluster = true;
                    }
                }
                if (sameCluster) {
                    clusterCount += 1;
                    if (Number.isInteger(existing.stackSlot)) {
                        usedSlots.add(existing.stackSlot % STACK_SLOTS.length);
                    }
                }
            }

            let slotIndex = clusterCount % STACK_SLOTS.length;
            for (let i = 0; i < STACK_SLOTS.length; i += 1) {
                if (!usedSlots.has(i)) {
                    slotIndex = i;
                    break;
                }
            }

            const tier = Math.min(3, Math.floor(clusterCount / STACK_SLOTS.length));
            const slot = STACK_SLOTS[slotIndex];
            return {
                stackSlot: slotIndex,
                stackOffsetX: slot.x,
                stackOffsetY: slot.y - tier * 26,
                seedX: slot.driftX,
            };
        }

        function projectItem(item, ts) {
            const progress = Math.max(0, Math.min(1, (ts - item.createdAt) / item.ttlMs));
            const out = {
                id: item.id,
                kind: item.kind,
                targetType: item.targetType,
                targetId: item.targetId,
                amount: item.amount,
                crit: item.crit,
                progress,
                seedX: item.seedX,
                stackSlot: item.stackSlot,
                stackOffsetX: item.stackOffsetX,
                stackOffsetY: item.stackOffsetY,
                normalized: true,
                visible: false,
            };
            if (item.label) out.label = item.label;
            if (item.color) out.color = item.color;

            if (item.pos && camera && typeof camera.worldToScreen === 'function') {
                try {
                    const screen = camera.worldToScreen({
                        x: item.pos.x,
                        y: item.pos.y,
                        z: item.pos.z + safeHeadOffsetZ,
                    });
                    if (screen && screen.visible !== false) {
                        const sx = toFiniteNumber(screen.x);
                        const sy = toFiniteNumber(screen.y);
                        if (sx !== null && sy !== null) {
                            const isNormalized = screen.normalized === true
                                || (screen.normalized !== false && Math.abs(sx) <= 1.5 && Math.abs(sy) <= 1.5);
                            out.screenX = sx;
                            out.screenY = sy;
                            out.normalized = isNormalized;
                            out.visible = true;
                            return out;
                        }
                    }
                    if (item.kind !== 'incoming') {
                        return out;
                    }
                } catch (_) {
                    if (item.kind !== 'incoming') {
                        return out;
                    }
                }
            }

            // Graceful fallback when world position is absent (always visible for incoming)
            out.screenX = item.fallbackX;
            out.screenY = item.fallbackY;
            out.normalized = true;
            out.fallbackCenter = true;
            out.visible = true;
            return out;
        }

        function tick(force = false) {
            const ts = now();
            pruneExpired(ts);
            if (!isHudReady()) {
                if (activeItems.length === 0) stopTimer();
                return { emitted: false, count: 0 };
            }

            if (!prefs.enabled || activeItems.length === 0) {
                safeEmit({ items: [], prefs: { ...prefs }, ts, force: true });
                stopTimer();
                return { emitted: true, count: 0 };
            }

            const projected = [];
            for (const item of activeItems) {
                if (item.kind === 'incoming' && !prefs.showIncoming) continue;
                const next = projectItem(item, ts);
                if (next.visible) projected.push(next);
            }

            safeEmit({ items: projected, prefs: { ...prefs }, ts, force: Boolean(force) });
            return { emitted: true, count: projected.length, items: projected };
        }

        function handleDamageNumber(raw) {
            const payload = parseJsonSafe(raw, null);
            if (!payload || typeof payload !== 'object') return { accepted: false, reason: 'invalid_payload' };
            if (!prefs.enabled) return { accepted: false, reason: 'disabled' };

            const label = sanitizeLabel(payload.label);
            const hasLabel = label.length > 0;
            const rawAmount = toFiniteNumber(payload.amount);
            const amount = hasLabel ? (rawAmount ?? 0) : rawAmount;
            if (amount === null || (hasLabel ? amount < 0 : amount <= 0)) {
                return { accepted: false, reason: 'invalid_amount' };
            }

            const kind = normalizeKind(payload.kind, payload.incoming);
            if (kind === 'incoming' && !prefs.showIncoming) {
                return { accepted: false, reason: 'incoming_hidden' };
            }

            const color = normalizeHexColor(payload.color, '');

            const ts = now();
            pruneExpired(ts);

            localSeq += 1;
            const targetType = payload.targetType === 'player' ? 'player' : 'npc';
            const targetId = payload.targetId !== undefined ? payload.targetId : null;
            const pos = normalizePos(payload.pos);
            const targetKey = targetId !== null ? `${targetType}:${String(targetId)}` : `${kind}:no_target`;
            const stack = computeStackPlacement(targetKey, pos, ts);
            const scatter = computeScatter(localSeq, kind);
            const itemTtl = Math.max(200, Math.trunc(toFiniteNumber(payload.ttlMs) || safeTtlMs));
            const entry = {
                id: payload.id ? String(payload.id) : `dmg_local_${localSeq}`,
                kind,
                targetType,
                targetId,
                targetKey,
                amount,
                crit: kind === 'loot' || kind === 'xp' ? false : Boolean(payload.crit),
                label: hasLabel ? label : '',
                color,
                pos,
                createdAt: ts,
                ttlMs: itemTtl,
                expiresAt: ts + itemTtl,
                seedX: stack.seedX,
                stackSlot: stack.stackSlot,
                stackOffsetX: stack.stackOffsetX,
                stackOffsetY: stack.stackOffsetY,
                fallbackX: scatter.x,
                fallbackY: scatter.y,
            };

            activeItems.push(entry);
            while (activeItems.length > safeMaxEntries) {
                activeItems.shift();
            }

            tick(true);
            ensureTimer();
            return { accepted: true, id: entry.id, activeCount: activeItems.length };
        }

        function handlePrefs(raw) {
            const parsed = parseJsonSafe(raw, null);
            if (!parsed || typeof parsed !== 'object') return { updated: false, prefs: { ...prefs } };
            prefs = normalizePrefs(parsed, prefs);

            if (!prefs.enabled) {
                activeItems = [];
                stopTimer();
                safeEmit({ items: [], prefs: { ...prefs }, ts: now(), force: true });
                return { updated: true, prefs: { ...prefs } };
            }

            if (!prefs.showIncoming) {
                activeItems = activeItems.filter((item) => item.kind !== 'incoming');
            }

            if (activeItems.length === 0) {
                stopTimer();
                safeEmit({ items: [], prefs: { ...prefs }, ts: now(), force: true });
            } else {
                tick(true);
            }
            return { updated: true, prefs: { ...prefs } };
        }

        function clear() {
            activeItems = [];
            stopTimer();
            safeEmit({ items: [], prefs: { ...prefs }, ts: now(), force: true });
        }

        function start() {
            if (started) return;
            started = true;
            if (events && typeof events.on === 'function') {
                damageHandler = (raw) => { handleDamageNumber(raw); };
                prefsHandler = (raw) => { handlePrefs(raw); };
                events.on('viccs:ui:hud:damageNumber', damageHandler);
                events.on('viccs:ui:damageNumbers:prefs', prefsHandler);
            }
        }

        function stop() {
            stopTimer();
            if (events && typeof events.off === 'function') {
                if (damageHandler) {
                    try { events.off('viccs:ui:hud:damageNumber', damageHandler); } catch (_) {}
                }
                if (prefsHandler) {
                    try { events.off('viccs:ui:damageNumbers:prefs', prefsHandler); } catch (_) {}
                }
            }
            damageHandler = null;
            prefsHandler = null;
            activeItems = [];
            started = false;
        }

        return Object.freeze({
            DEFAULT_INTERVAL_MS,
            DEFAULT_TTL_MS,
            DEFAULT_MAX_ENTRIES,
            DEFAULT_HEAD_OFFSET_Z,
            DEFAULT_PREFS,
            start,
            stop,
            handleDamageNumber,
            handlePrefs,
            tick,
            clear,
            isTimerActive: () => projectTimer !== null,
            getPrefs: () => ({ ...prefs }),
            getStats: () => ({
                started,
                timerActive: projectTimer !== null,
                activeCount: activeItems.length,
                intervalMs: safeIntervalMs,
                ttlMs: safeTtlMs,
                maxEntries: safeMaxEntries,
            }),
        });
    }

    return Object.freeze({
        DEFAULT_INTERVAL_MS,
        DEFAULT_TTL_MS,
        DEFAULT_MAX_ENTRIES,
        DEFAULT_HEAD_OFFSET_Z,
        DEFAULT_PREFS,
        normalizePrefs,
        parseJsonSafe,
        createDamageNumberBridge,
    });
});
