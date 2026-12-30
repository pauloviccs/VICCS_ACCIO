// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Camera 1ª / 3ª Pessoa Controller (ArcaneMP 1.20.3)
// Arquivo: client/camera-controller.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const MIN_DISTANCE_SCALE = 0.5;
const MAX_DISTANCE_SCALE = 4.0;

const DISTANCE_PRESETS = Object.freeze([
    { id: 'close', label: 'Próxima', scale: 0.75 },
    { id: 'default', label: 'Padrão', scale: 1.0 },
    { id: 'wide', label: 'Ampla', scale: 1.8 },
    { id: 'epic', label: 'Cinematográfica', scale: 3.0 },
]);

function clampDistanceScale(raw) {
    const num = Number(raw);
    if (!Number.isFinite(num)) return 1.0;
    return Math.round(Math.max(MIN_DISTANCE_SCALE, Math.min(MAX_DISTANCE_SCALE, num)) * 100) / 100;
}

function createCameraController({ cameraApi = null, logger = { info() {}, warn() {}, debug() {} } } = {}) {
    let lastFirstPerson = false;
    let lastDistanceScale = 1.0;

    function resolveCamera() {
        if (cameraApi && typeof cameraApi === 'object') return cameraApi;
        if (typeof Camera !== 'undefined' && Camera) return Camera;
        return null;
    }

    function supportsFirstPerson(cam = resolveCamera()) {
        return Boolean(cam && typeof cam.setFirstPerson === 'function');
    }

    function supportsDistanceScale(cam = resolveCamera()) {
        return Boolean(cam && typeof cam.setDistanceScale === 'function');
    }

    function readFirstPerson(cam = resolveCamera()) {
        if (!cam) return lastFirstPerson;
        if (typeof cam.getFirstPerson === 'function') {
            try {
                lastFirstPerson = Boolean(cam.getFirstPerson());
            } catch (_) { }
        }
        return lastFirstPerson;
    }

    function getState() {
        const cam = resolveCamera();
        const fpSupported = supportsFirstPerson(cam);
        const distSupported = supportsDistanceScale(cam);
        const firstPerson = fpSupported ? readFirstPerson(cam) : lastFirstPerson;
        return {
            supported: fpSupported,
            distanceSupported: distSupported,
            firstPerson,
            distanceScale: lastDistanceScale,
            minDistanceScale: MIN_DISTANCE_SCALE,
            maxDistanceScale: MAX_DISTANCE_SCALE,
            presets: DISTANCE_PRESETS.map((p) => ({ ...p })),
        };
    }

    function setFirstPerson(enabled) {
        const cam = resolveCamera();
        if (!supportsFirstPerson(cam)) {
            logger?.warn?.('[camera-controller] Camera.setFirstPerson indisponível neste runtime.');
            return {
                ok: false,
                reason: 'first_person_unsupported',
                ...getState(),
            };
        }
        const target = Boolean(enabled);
        try {
            cam.setFirstPerson(target);
            lastFirstPerson = typeof cam.getFirstPerson === 'function' ? Boolean(cam.getFirstPerson()) : target;
            return {
                ok: true,
                reason: null,
                ...getState(),
            };
        } catch (err) {
            logger?.warn?.(`[camera-controller] Falha ao alternar 1ª/3ª pessoa: ${err instanceof Error ? err.message : String(err)}`);
            return {
                ok: false,
                reason: 'set_first_person_failed',
                ...getState(),
            };
        }
    }

    function toggleFirstPerson() {
        const cam = resolveCamera();
        if (!supportsFirstPerson(cam)) {
            return {
                ok: false,
                reason: 'first_person_unsupported',
                ...getState(),
            };
        }
        const current = readFirstPerson(cam);
        return setFirstPerson(!current);
    }

    function setDistanceScale(scale) {
        const clamped = clampDistanceScale(scale);
        const cam = resolveCamera();
        lastDistanceScale = clamped;
        if (!supportsDistanceScale(cam)) {
            return {
                ok: false,
                reason: 'distance_scale_unsupported',
                ...getState(),
            };
        }
        try {
            cam.setDistanceScale(clamped);
            return {
                ok: true,
                reason: null,
                ...getState(),
            };
        } catch (err) {
            logger?.warn?.(`[camera-controller] Falha ao ajustar escala de câmera: ${err instanceof Error ? err.message : String(err)}`);
            return {
                ok: false,
                reason: 'set_distance_scale_failed',
                ...getState(),
            };
        }
    }

    function applyPreset(presetId) {
        const found = DISTANCE_PRESETS.find((p) => p.id === String(presetId || '').toLowerCase());
        if (!found) {
            return { ok: false, reason: 'unknown_preset', ...getState() };
        }
        if (lastFirstPerson) {
            setFirstPerson(false);
        }
        return setDistanceScale(found.scale);
    }

    return Object.freeze({
        getState,
        setFirstPerson,
        toggleFirstPerson,
        setDistanceScale,
        applyPreset,
        supportsFirstPerson: () => supportsFirstPerson(),
        supportsDistanceScale: () => supportsDistanceScale(),
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        MIN_DISTANCE_SCALE,
        MAX_DISTANCE_SCALE,
        DISTANCE_PRESETS,
        clampDistanceScale,
        createCameraController,
    };
}
if (typeof globalThis !== 'undefined') {
    globalThis.ViccsCameraController = {
        MIN_DISTANCE_SCALE,
        MAX_DISTANCE_SCALE,
        DISTANCE_PRESETS,
        clampDistanceScale,
        createCameraController,
    };
}
