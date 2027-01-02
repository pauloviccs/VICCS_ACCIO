// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Recipe Locks Client Runtime
// Arquivo: server/resources/viccs-housing/client/sanctuary-locks.js
// Escuta viccs:housing:syncRecipeLocks e reaplica locks no cliente
// via Doors.setLock(lockId, locked). Não persiste nada no cliente.
// ═══════════════════════════════════════════════════════════════

'use strict';

(function initViccsSanctuaryLocksClient(globalScope) {
    const SYNC_LOCKS_EVENT = 'viccs:housing:syncRecipeLocks';

    function parsePayload(raw) {
        if (!raw) return {};
        if (typeof raw === 'object') return raw;
        try {
            const parsed = JSON.parse(String(raw));
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_) {
            return {};
        }
    }

    function createSanctuaryLocksClient({
        getDoors = () => (typeof Doors !== 'undefined' ? Doors : globalScope?.Doors),
        events = typeof Events !== 'undefined' ? Events : globalScope?.Events,
        logger = null,
    } = {}) {
        const appliedLocks = new Map(); // lockId -> boolean (true = trancado, false = liberado)

        function resolveLockEntries(payload) {
            const entries = [];
            if (payload && payload.locks && typeof payload.locks === 'object' && !Array.isArray(payload.locks)) {
                for (const [lockId, isLocked] of Object.entries(payload.locks)) {
                    const cleanId = String(lockId || '').trim();
                    if (!cleanId) continue;
                    entries.push([cleanId, Boolean(isLocked)]);
                }
                return entries;
            }
            if (Array.isArray(payload?.lockedLocks)) {
                for (const lockId of payload.lockedLocks) {
                    const cleanId = String(lockId || '').trim();
                    if (cleanId) entries.push([cleanId, true]);
                }
            }
            if (Array.isArray(payload?.unlockedLocks)) {
                for (const lockId of payload.unlockedLocks) {
                    const cleanId = String(lockId || '').trim();
                    if (cleanId) entries.push([cleanId, false]);
                }
            }
            return entries;
        }

        function applyLocks(rawPayload) {
            const payload = parsePayload(rawPayload);
            const entries = resolveLockEntries(payload);
            const doors = getDoors();

            if (!doors || typeof doors.setLock !== 'function') {
                return {
                    ok: false,
                    code: 'doors_unavailable',
                    applied: 0,
                    tracked: appliedLocks.size,
                };
            }

            let applied = 0;
            for (const [lockId, isLocked] of entries) {
                try {
                    doors.setLock(lockId, isLocked);
                    appliedLocks.set(lockId, isLocked);
                    applied += 1;
                } catch (err) {
                    logger?.warn?.(`[viccs-housing][locks] Falha ao aplicar lock ${lockId}: ${err?.message || err}`);
                }
            }

            return {
                ok: true,
                applied,
                tracked: appliedLocks.size,
                persistent: false,
            };
        }

        function clearAppliedLocks() {
            const count = appliedLocks.size;
            appliedLocks.clear();
            return count;
        }

        function bindEvents() {
            if (!events || typeof events.on !== 'function') return false;
            events.on(SYNC_LOCKS_EVENT, (raw) => applyLocks(raw));
            events.on('resourceStop', () => clearAppliedLocks());
            events.on('disconnect', () => clearAppliedLocks());
            return true;
        }

        return {
            SYNC_LOCKS_EVENT,
            appliedLocks,
            applyLocks,
            clearAppliedLocks,
            bindEvents,
            getAppliedLocksSnapshot: () => Object.fromEntries(appliedLocks.entries()),
        };
    }

    const api = {
        SYNC_LOCKS_EVENT,
        createSanctuaryLocksClient,
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (globalScope && typeof globalScope === 'object') {
        globalScope.ViccsSanctuaryLocks = api;
    }

    // No runtime ArcaneMP, auto-registra os handlers imediatamente.
    if (typeof Events !== 'undefined' && typeof Events.on === 'function' && typeof module === 'undefined') {
        const instance = createSanctuaryLocksClient();
        instance.bindEvents();
        if (globalScope && typeof globalScope === 'object') {
            globalScope.ViccsSanctuaryLocksInstance = instance;
        }
    }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
