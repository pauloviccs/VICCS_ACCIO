// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Client Bridge de Glifo de Mobs (Server + Cosmético)
// Arquivo: client/mob-glyph-bridge.js
// Descrição: Projeta glifos server-spawned (`viccs:ui:hud:mobGlyphs`)
//            em 20Hz somente quando há glifos ativos e oferece bridge
//            COSMÉTICA client-side via `OnActorDamaged` para mobs
//            selvagens/nativos — ZERO autoridade de HP/XP, ZERO
//            emissão ao servidor, TTL curto (20s), cap 32 entradas.
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsMobGlyphBridge = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DEFAULT_INTERVAL_MS = 50; // 20Hz
    const DEFAULT_COSMETIC_TTL_MS = 20_000; // 20s
    const DEFAULT_COSMETIC_MAX_ENTRIES = 32;
    const DEFAULT_COSMETIC_MAX_HP = 150;
    const WOUNDED_RATIO = 0.35;
    const CRITICAL_RATIO = 0.15;

    function toFiniteNumber(value) {
        if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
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

    function defaultResolveActorPos(targetNpcId) {
        const idNum = Number(targetNpcId);
        if (!Number.isFinite(idNum) || idNum <= 0) return null;
        try {
            if (typeof NPC !== 'undefined' && typeof NPC.getById === 'function') {
                const npc = NPC.getById(idNum);
                const pos = npc && (typeof npc.getPosition === 'function' ? npc.getPosition() : npc.position);
                const norm = normalizePos(pos);
                if (norm) return norm;
            }
        } catch (_) {}
        try {
            if (typeof World !== 'undefined' && typeof World.getEntity === 'function') {
                const ent = World.getEntity(idNum);
                const pos = ent && (typeof ent.getPosition === 'function' ? ent.getPosition() : ent.position);
                const norm = normalizePos(pos);
                if (norm) return norm;
            }
        } catch (_) {}
        return null;
    }

    function createMobGlyphBridge({
        events = typeof Events !== 'undefined' ? Events : null,
        camera = typeof Camera !== 'undefined' ? Camera : null,
        localPlayer = typeof LocalPlayer !== 'undefined' ? LocalPlayer : null,
        emitToHud = null,
        isHudReady = () => true,
        resolveActorPos = defaultResolveActorPos,
        now = () => Date.now(),
        setIntervalFn = (fn, ms) => setInterval(fn, ms),
        clearIntervalFn = (id) => clearInterval(id),
        intervalMs = DEFAULT_INTERVAL_MS,
        cosmeticTtlMs = DEFAULT_COSMETIC_TTL_MS,
        cosmeticMaxEntries = DEFAULT_COSMETIC_MAX_ENTRIES,
        cosmeticDefaultMaxHp = DEFAULT_COSMETIC_MAX_HP,
    } = {}) {
        const safeIntervalMs = Math.max(33, Math.trunc(Number(intervalMs) || DEFAULT_INTERVAL_MS));
        const safeTtlMs = Math.max(1_000, Math.trunc(Number(cosmeticTtlMs) || DEFAULT_COSMETIC_TTL_MS));
        const safeMaxEntries = Math.max(1, Math.trunc(Number(cosmeticMaxEntries) || DEFAULT_COSMETIC_MAX_ENTRIES));
        const safeCosmeticMaxHp = Math.max(1, Number(cosmeticDefaultMaxHp) || DEFAULT_COSMETIC_MAX_HP);

        let serverEntries = [];
        const cosmeticEntries = new Map();
        let projectTimer = null;
        let serverHandler = null;
        let actorDamagedHandler = null;
        let started = false;

        function stopTimer() {
            if (projectTimer !== null) {
                try { clearIntervalFn(projectTimer); } catch (_) {}
                projectTimer = null;
            }
        }

        function pruneCosmetic(ts = now()) {
            const cutoff = ts - safeTtlMs;
            let removed = 0;
            for (const [key, entry] of cosmeticEntries.entries()) {
                if (entry.updatedAt <= cutoff) {
                    cosmeticEntries.delete(key);
                    removed += 1;
                }
            }
            return removed;
        }

        function evictCosmeticIfNeeded() {
            while (cosmeticEntries.size > safeMaxEntries) {
                let oldestKey = null;
                let oldestTs = Infinity;
                for (const [key, entry] of cosmeticEntries.entries()) {
                    if (entry.updatedAt < oldestTs) {
                        oldestTs = entry.updatedAt;
                        oldestKey = key;
                    }
                }
                if (oldestKey === null) break;
                cosmeticEntries.delete(oldestKey);
            }
        }

        function buildServerIdSet() {
            const ids = new Set();
            for (const entry of serverEntries) {
                const id = String(entry?.npcId ?? '').trim();
                if (id) ids.add(id);
            }
            return ids;
        }

        function classifyCosmeticState(accumulatedDamage, maxHp) {
            const ratio = Math.max(0, Math.min(1, (maxHp - accumulatedDamage) / maxHp));
            if (ratio < CRITICAL_RATIO) return 'critical';
            if (ratio < WOUNDED_RATIO) return 'wounded';
            return 'normal';
        }

        function hasAnyActiveSource(ts = now()) {
            pruneCosmetic(ts);
            if (serverEntries.length > 0) return true;
            const serverIds = buildServerIdSet();
            for (const [key, entry] of cosmeticEntries.entries()) {
                if (serverIds.has(key)) continue;
                if (entry.pos && (entry.state === 'wounded' || entry.state === 'critical')) {
                    return true;
                }
            }
            return false;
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

        function resolveRefCamera() {
            let captured = null;
            try {
                if (camera && typeof camera.capture === 'function') {
                    captured = camera.capture();
                }
            } catch (_) {}
            let refPos = null;
            try {
                refPos = (localPlayer && typeof localPlayer.getPosition === 'function' ? localPlayer.getPosition() : null)
                    || captured?.position
                    || null;
            } catch (_) {
                refPos = captured?.position || null;
            }
            return { captured, refPos: normalizePos(refPos) };
        }

        function projectEntry(entry, refPos) {
            if (!entry || typeof entry !== 'object') return null;
            const pos = normalizePos(entry.pos);
            const next = { ...entry, pos };
            if (!pos) {
                next.visible = false;
                return next;
            }
            if (refPos) {
                const distCm = Math.hypot(pos.x - refPos.x, pos.y - refPos.y, pos.z - refPos.z);
                if (Number.isFinite(distCm)) next.distanceMeters = distCm / 100;
            }
            if (camera && typeof camera.worldToScreen === 'function') {
                try {
                    const screen = camera.worldToScreen(pos);
                    if (!screen || screen.visible === false) {
                        next.visible = false;
                        delete next.screenX;
                        delete next.screenY;
                        delete next.normalized;
                        return next;
                    }
                    const sx = toFiniteNumber(screen.x);
                    const sy = toFiniteNumber(screen.y);
                    if (sx !== null && sy !== null) {
                        next.screenX = sx;
                        next.screenY = sy;
                        next.normalized = true;
                        next.visible = true;
                    } else {
                        next.visible = false;
                        delete next.screenX;
                        delete next.screenY;
                        delete next.normalized;
                    }
                } catch (_) {
                    next.visible = false;
                    delete next.screenX;
                    delete next.screenY;
                    delete next.normalized;
                }
            }
            return next;
        }

        function collectMergedEntries(ts = now()) {
            pruneCosmetic(ts);
            const merged = [];
            const serverIds = new Set();

            for (const entry of serverEntries) {
                if (!entry || typeof entry !== 'object') continue;
                const id = String(entry.npcId ?? '').trim();
                if (id) serverIds.add(id);
                merged.push({ ...entry, source: 'server' });
            }

            // Bridge cosmética: nunca sobrescreve server-authoritative e exige posição real
            for (const [key, entry] of cosmeticEntries.entries()) {
                if (serverIds.has(key)) continue;
                if (entry.state !== 'wounded' && entry.state !== 'critical') continue;
                if (!entry.pos) continue;
                merged.push({
                    npcId: entry.npcId,
                    state: entry.state,
                    pos: { ...entry.pos },
                    updatedAt: entry.updatedAt,
                    source: 'client_cosmetic',
                    targetClass: entry.targetClass || null,
                });
            }

            return merged;
        }

        function safeEmit(payload) {
            if (typeof emitToHud !== 'function') return;
            try {
                emitToHud('viccs:hud:mobGlyphs', payload);
            } catch (_) {}
        }

        function projectAndEmit(force = false) {
            if (!isHudReady()) return { emitted: false, count: 0 };
            const ts = now();
            const merged = collectMergedEntries(ts);
            if (!merged.length) {
                safeEmit({ entries: [], force: true });
                stopTimer();
                return { emitted: true, count: 0 };
            }
            const { captured, refPos } = resolveRefCamera();
            const projected = [];
            for (const entry of merged) {
                const next = projectEntry(entry, refPos);
                if (next) projected.push(next);
            }
            safeEmit({ entries: projected, camera: captured, force: Boolean(force) });
            return { emitted: true, count: projected.length, entries: projected };
        }

        function syncTimerState(ts = now()) {
            if (hasAnyActiveSource(ts)) {
                ensureTimer();
            } else {
                stopTimer();
            }
        }

        function setServerEntries(entries, { force = false } = {}) {
            serverEntries = Array.isArray(entries) ? entries.filter((e) => e && typeof e === 'object') : [];
            // Limpa duplicatas cosméticas cujo npcId passou a ser server-authoritative
            const serverIds = buildServerIdSet();
            for (const id of serverIds) {
                cosmeticEntries.delete(id);
            }
            const res = projectAndEmit(Boolean(force));
            syncTimerState();
            return res;
        }

        function handleActorDamaged(damage, targetClass, targetNpcId, targetIsLocal) {
            if (targetIsLocal === true) return { ignored: true, reason: 'local_player' };
            const dmg = toFiniteNumber(damage);
            if (dmg === null || dmg <= 0) return { ignored: true, reason: 'invalid_damage' };

            const npcIdNum = toFiniteNumber(targetNpcId);
            const hasNpcId = npcIdNum !== null && npcIdNum > 0;
            const cleanClass = String(targetClass ?? '').trim();
            const key = hasNpcId ? String(Math.trunc(npcIdNum)) : (cleanClass ? `native:${cleanClass}` : '');
            if (!key) return { ignored: true, reason: 'missing_target' };

            // Server-authoritative tem precedência absoluta
            if (hasNpcId && buildServerIdSet().has(key)) {
                return { ignored: true, reason: 'server_authoritative' };
            }

            const ts = now();
            pruneCosmetic(ts);

            let livePos = null;
            if (typeof resolveActorPos === 'function') {
                try {
                    livePos = normalizePos(resolveActorPos(hasNpcId ? Math.trunc(npcIdNum) : 0, cleanClass));
                } catch (_) {
                    livePos = null;
                }
            }

            const existing = cosmeticEntries.get(key);
            const accumulatedDamage = (existing ? existing.accumulatedDamage : 0) + dmg;
            const maxHp = existing ? existing.maxHp : safeCosmeticMaxHp;
            const state = classifyCosmeticState(accumulatedDamage, maxHp);
            const pos = livePos || existing?.pos || null;

            // Sem posição real -> não inventar coordenadas falsas
            if (!pos) {
                if (existing) cosmeticEntries.delete(key);
                return { ignored: true, reason: 'no_real_position', accumulatedDamage, state };
            }

            cosmeticEntries.set(key, {
                npcId: key,
                targetClass: cleanClass || null,
                accumulatedDamage,
                maxHp,
                state,
                pos,
                updatedAt: ts,
            });
            evictCosmeticIfNeeded();

            if (state === 'wounded' || state === 'critical') {
                projectAndEmit(false);
                ensureTimer();
            }
            return {
                ignored: false,
                npcId: key,
                state,
                accumulatedDamage,
                maxHp,
                hasPosition: true,
            };
        }

        function start() {
            if (started) return;
            started = true;
            if (events && typeof events.on === 'function') {
                serverHandler = (raw) => {
                    const payload = parseJsonSafe(raw, { entries: [] });
                    setServerEntries(payload?.entries, { force: Boolean(payload?.force) });
                };
                actorDamagedHandler = (damage, targetClass, targetNpcId, targetIsLocal) => {
                    handleActorDamaged(damage, targetClass, targetNpcId, targetIsLocal);
                };
                events.on('viccs:ui:hud:mobGlyphs', serverHandler);
                events.on('OnActorDamaged', actorDamagedHandler);
            }
        }

        function stop() {
            stopTimer();
            if (events && typeof events.off === 'function') {
                if (serverHandler) {
                    try { events.off('viccs:ui:hud:mobGlyphs', serverHandler); } catch (_) {}
                }
                if (actorDamagedHandler) {
                    try { events.off('OnActorDamaged', actorDamagedHandler); } catch (_) {}
                }
            }
            serverHandler = null;
            actorDamagedHandler = null;
            serverEntries = [];
            cosmeticEntries.clear();
            started = false;
        }

        return Object.freeze({
            DEFAULT_INTERVAL_MS,
            DEFAULT_COSMETIC_TTL_MS,
            DEFAULT_COSMETIC_MAX_ENTRIES,
            start,
            stop,
            setServerEntries,
            handleActorDamaged,
            projectAndEmit,
            pruneCosmetic,
            isTimerActive: () => projectTimer !== null,
            getStats: () => ({
                started,
                timerActive: projectTimer !== null,
                serverCount: serverEntries.length,
                cosmeticCount: cosmeticEntries.size,
                intervalMs: safeIntervalMs,
                cosmeticTtlMs: safeTtlMs,
                cosmeticMaxEntries: safeMaxEntries,
            }),
        });
    }

    return Object.freeze({
        DEFAULT_INTERVAL_MS,
        DEFAULT_COSMETIC_TTL_MS,
        DEFAULT_COSMETIC_MAX_ENTRIES,
        DEFAULT_COSMETIC_MAX_HP,
        createMobGlyphBridge,
        parseJsonSafe,
    });
});
