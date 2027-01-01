// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Helper Seguro de Postura (Client)
// Arquivo: client/posture.js
//
// Aplica postura ('ereta' | 'padrao') com fallback limpo quando o
// asset do mod nao estiver presente, deduplicando warning 1x/sessao.
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsPostureClient = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const POSTURE_MODES = Object.freeze(['padrao', 'ereta']);
    const POSTURE_MODE_SET = new Set(POSTURE_MODES);
    const DEFAULT_MODE = 'padrao';

    function normalizeMode(raw) {
        if (typeof raw !== 'string') return null;
        const clean = raw.trim().toLowerCase();
        return POSTURE_MODE_SET.has(clean) ? clean : null;
    }

    function createPostureClient({
        isAssetAvailable = null,
        applyPostureAsset = null,
        applyFallbackPosture = null,
        logger = null,
    } = {}) {
        const emittedWarnings = new Set();
        let currentMode = DEFAULT_MODE;

        function warnOnce(key, message) {
            if (emittedWarnings.has(key)) return false;
            emittedWarnings.add(key);
            const target = logger || (typeof console !== 'undefined' ? console : null);
            if (target && typeof target.warn === 'function') {
                try {
                    target.warn(`[viccs-core][posture] ${message}`);
                } catch (_) {}
            }
            return true;
        }

        function runFallback(mode, context, reason) {
            currentMode = DEFAULT_MODE;
            if (typeof applyFallbackPosture === 'function') {
                try {
                    applyFallbackPosture(DEFAULT_MODE, { ...(context || {}), requestedMode: mode, reason });
                } catch (_) {}
            }
        }

        function checkAvailable(mode, context) {
            if (mode === DEFAULT_MODE) return true;
            if (typeof isAssetAvailable === 'function') {
                try {
                    return Boolean(isAssetAvailable(mode, context));
                } catch (_) {
                    return false;
                }
            }
            return typeof applyPostureAsset === 'function';
        }

        function apply(mode, context = {}) {
            const cleanMode = normalizeMode(mode);
            if (!cleanMode) {
                return {
                    ok: false,
                    requestedMode: mode,
                    appliedMode: currentMode,
                    fallbackUsed: false,
                    warningEmitted: false,
                    reason: 'invalid_mode',
                };
            }

            if (cleanMode === DEFAULT_MODE) {
                runFallback(cleanMode, context, 'default_requested');
                return {
                    ok: true,
                    requestedMode: cleanMode,
                    appliedMode: DEFAULT_MODE,
                    fallbackUsed: false,
                    warningEmitted: false,
                    reason: 'applied',
                };
            }

            const assetReady = checkAvailable(cleanMode, context) && typeof applyPostureAsset === 'function';
            if (!assetReady) {
                const warnKey = `missing_asset:${cleanMode}`;
                const warningEmitted = warnOnce(
                    warnKey,
                    `Asset de postura "${cleanMode}" indisponivel; mantendo fallback "${DEFAULT_MODE}".`,
                );
                runFallback(cleanMode, context, 'asset_missing');
                return {
                    ok: true,
                    requestedMode: cleanMode,
                    appliedMode: DEFAULT_MODE,
                    fallbackUsed: true,
                    warningEmitted,
                    reason: 'asset_missing_fallback',
                };
            }

            try {
                const result = applyPostureAsset(cleanMode, context);
                if (result && typeof result === 'object' && result.ok === false) {
                    const warnKey = `apply_rejected:${cleanMode}`;
                    const warningEmitted = warnOnce(
                        warnKey,
                        `Aplicacao da postura "${cleanMode}" recusada (${result.reason || 'unknown'}); usando fallback "${DEFAULT_MODE}".`,
                    );
                    runFallback(cleanMode, context, result.reason || 'apply_rejected');
                    return {
                        ok: true,
                        requestedMode: cleanMode,
                        appliedMode: DEFAULT_MODE,
                        fallbackUsed: true,
                        warningEmitted,
                        reason: 'apply_rejected_fallback',
                    };
                }
                currentMode = cleanMode;
                return {
                    ok: true,
                    requestedMode: cleanMode,
                    appliedMode: cleanMode,
                    fallbackUsed: false,
                    warningEmitted: false,
                    reason: 'applied',
                };
            } catch (err) {
                const warnKey = `apply_error:${cleanMode}`;
                const warningEmitted = warnOnce(
                    warnKey,
                    `Erro ao aplicar postura "${cleanMode}" (${err && err.message ? err.message : String(err)}); usando fallback "${DEFAULT_MODE}".`,
                );
                runFallback(cleanMode, context, 'apply_error');
                return {
                    ok: true,
                    requestedMode: cleanMode,
                    appliedMode: DEFAULT_MODE,
                    fallbackUsed: true,
                    warningEmitted,
                    reason: 'apply_error_fallback',
                };
            }
        }

        return Object.freeze({
            POSTURE_MODES,
            DEFAULT_MODE,
            apply,
            getCurrentMode: () => currentMode,
            getWarningsEmitted: () => [...emittedWarnings],
            resetSessionWarnings: () => {
                emittedWarnings.clear();
            },
        });
    }

    return {
        POSTURE_MODES,
        DEFAULT_MODE,
        normalizeMode,
        createPostureClient,
    };
});
