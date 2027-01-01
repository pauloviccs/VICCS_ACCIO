// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Camera 1ª / 3ª Pessoa Controller (ArcaneMP 1.20.3)
// Arquivo: client/camera-controller.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const MIN_DISTANCE_SCALE = 0.5;
const MAX_DISTANCE_SCALE = 4.0;
const MIN_FOV = 30;
const MAX_FOV = 120;
const DEFAULT_FOV = 75;

const DISTANCE_PRESETS = Object.freeze([
    { id: 'close', label: 'Próxima', scale: 0.75 },
    { id: 'default', label: 'Padrão', scale: 1.0 },
    { id: 'wide', label: 'Ampla', scale: 1.8 },
    { id: 'epic', label: 'Cinematográfica', scale: 3.0 },
]);

const CAMERA_PRESETS = Object.freeze([
    {
        id: 'first_person_clean',
        label: '1ª Pessoa Limpa',
        firstPerson: true,
        fov: 82,
        smooth: false,
    },
    { id: 'close', label: 'Próxima', firstPerson: false, scale: 0.75, fov: 65, smooth: true },
    { id: 'default', label: 'Padrão', firstPerson: false, scale: 1.0, fov: 75, smooth: true },
    { id: 'wide', label: 'Ampla', firstPerson: false, scale: 1.8, fov: 85, smooth: true },
    { id: 'epic', label: 'Cinematográfica', firstPerson: false, scale: 3.0, fov: 90, smooth: true },
    { id: 'portrait', label: 'Retrato', firstPerson: false, scale: 0.8, fov: 45, smooth: true },
    { id: 'medium', label: 'Plano Médio', firstPerson: false, scale: 1.2, fov: 60, smooth: true },
    { id: 'aerial', label: 'Aérea', firstPerson: false, scale: 2.8, fov: 85, smooth: true },
    { id: 'duel', label: 'Duelo', firstPerson: false, scale: 1.5, fov: 72, smooth: false },
]);

function clampDistanceScale(raw) {
    const num = Number(raw);
    if (!Number.isFinite(num)) return 1.0;
    return Math.round(Math.max(MIN_DISTANCE_SCALE, Math.min(MAX_DISTANCE_SCALE, num)) * 100) / 100;
}

function clampFov(raw) {
    const num = Number(raw);
    if (!Number.isFinite(num)) return DEFAULT_FOV;
    return Math.round(Math.max(MIN_FOV, Math.min(MAX_FOV, num)) * 10) / 10;
}

function createCameraController({ cameraApi = null, logger = { info() {}, warn() {}, debug() {} } } = {}) {
    let lastFirstPerson = false;
    let lastDistanceScale = 1.0;
    let lastFov = DEFAULT_FOV;
    let smoothEnabled = true;
    let directorActive = false;
    let activePresetId = 'default';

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

    function supportsFov(cam = resolveCamera()) {
        return Boolean(cam && typeof cam.setFov === 'function');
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

    function readFov(cam = resolveCamera()) {
        if (!cam) return lastFov;
        if (typeof cam.getFov === 'function') {
            try {
                const value = Number(cam.getFov());
                if (Number.isFinite(value)) lastFov = clampFov(value);
            } catch (_) { }
        }
        return lastFov;
    }

    function getState() {
        const cam = resolveCamera();
        const fpSupported = supportsFirstPerson(cam);
        const distSupported = supportsDistanceScale(cam);
        const fovSupported = supportsFov(cam);
        const firstPerson = fpSupported ? readFirstPerson(cam) : lastFirstPerson;
        const fov = fovSupported ? readFov(cam) : lastFov;
        return {
            supported: fpSupported,
            distanceSupported: distSupported,
            fovSupported,
            firstPerson,
            distanceScale: lastDistanceScale,
            fov,
            minFov: MIN_FOV,
            maxFov: MAX_FOV,
            smoothEnabled,
            directorActive,
            activePresetId,
            minDistanceScale: MIN_DISTANCE_SCALE,
            maxDistanceScale: MAX_DISTANCE_SCALE,
            presets: DISTANCE_PRESETS.map((p) => ({ ...p })),
            cameraPresets: CAMERA_PRESETS.map((p) => ({ ...p })),
        };
    }

    function setDirectorActive(enabled) {
        directorActive = Boolean(enabled);
        return {
            ok: true,
            reason: null,
            ...getState(),
        };
    }

    function isDirectorActive() {
        return directorActive;
    }

    function setSmoothEnabled(enabled) {
        smoothEnabled = Boolean(enabled);
        const cam = resolveCamera();
        if (cam && typeof cam.setSmoothing === 'function') {
            try {
                cam.setSmoothing(smoothEnabled);
            } catch (err) {
                logger?.warn?.(`[camera-controller] Falha ao ajustar suavização: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return {
            ok: true,
            reason: null,
            ...getState(),
        };
    }

    function isSmoothEnabled() {
        return smoothEnabled;
    }

    function setFov(deg) {
        const clamped = clampFov(deg);
        lastFov = clamped;
        const cam = resolveCamera();
        if (!supportsFov(cam)) {
            logger?.warn?.('[camera-controller] Camera.setFov indisponível neste runtime.');
            return {
                ok: false,
                reason: 'fov_unsupported',
                ...getState(),
            };
        }
        try {
            cam.setFov(clamped);
            if (typeof cam.getFov === 'function') {
                const readBack = Number(cam.getFov());
                if (Number.isFinite(readBack)) lastFov = clampFov(readBack);
            }
            return {
                ok: true,
                reason: null,
                ...getState(),
            };
        } catch (err) {
            logger?.warn?.(`[camera-controller] Falha ao ajustar FOV: ${err instanceof Error ? err.message : String(err)}`);
            return {
                ok: false,
                reason: 'set_fov_failed',
                ...getState(),
            };
        }
    }

    function setFirstPerson(enabled) {
        if (directorActive) {
            logger?.debug?.('[camera-controller] Alternância de 1ª pessoa bloqueada enquanto Director Cam está ativa.');
            return {
                ok: false,
                reason: 'director_cam_active',
                ...getState(),
            };
        }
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
            if (lastFirstPerson) {
                activePresetId = 'first_person_clean';
            }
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
        if (directorActive) {
            logger?.debug?.('[camera-controller] Toggle de 1ª pessoa ignorado enquanto Director Cam está ativa.');
            return {
                ok: false,
                reason: 'director_cam_active',
                ...getState(),
            };
        }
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
        if (directorActive) {
            return {
                ok: false,
                reason: 'director_cam_active',
                ...getState(),
            };
        }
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
        if (directorActive) {
            return {
                ok: false,
                reason: 'director_cam_active',
                ...getState(),
            };
        }
        const key = String(presetId || '').trim().toLowerCase();
        const distancePreset = DISTANCE_PRESETS.find((p) => p.id === key);
        const cameraPreset = CAMERA_PRESETS.find((p) => p.id === key);
        if (!distancePreset && !cameraPreset) {
            return { ok: false, reason: 'unknown_preset', ...getState() };
        }

        const resolved = cameraPreset || distancePreset;
        if (typeof resolved.smooth === 'boolean') {
            setSmoothEnabled(resolved.smooth);
        }

        if (resolved.firstPerson === true) {
            const fpResult = setFirstPerson(true);
            if (!fpResult.ok) return fpResult;
            if (Number.isFinite(Number(resolved.fov))) {
                setFov(resolved.fov);
            }
            activePresetId = resolved.id;
            return { ok: true, reason: null, ...getState() };
        }

        if (lastFirstPerson) {
            setFirstPerson(false);
        }

        activePresetId = resolved.id;
        let result = { ok: true, reason: null, ...getState() };
        if (Number.isFinite(Number(resolved.scale))) {
            result = setDistanceScale(resolved.scale);
        }
        if (Number.isFinite(Number(resolved.fov)) && supportsFov()) {
            setFov(resolved.fov);
        }
        return {
            ...result,
            ...getState(),
        };
    }

    return Object.freeze({
        getState,
        setFirstPerson,
        toggleFirstPerson,
        setDistanceScale,
        applyPreset,
        setDirectorActive,
        isDirectorActive,
        setSmoothEnabled,
        isSmoothEnabled,
        setFov,
        supportsFirstPerson: () => supportsFirstPerson(),
        supportsDistanceScale: () => supportsDistanceScale(),
        supportsFov: () => supportsFov(),
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        MIN_DISTANCE_SCALE,
        MAX_DISTANCE_SCALE,
        MIN_FOV,
        MAX_FOV,
        DEFAULT_FOV,
        DISTANCE_PRESETS,
        CAMERA_PRESETS,
        clampDistanceScale,
        clampFov,
        createCameraController,
    };
}
if (typeof globalThis !== 'undefined') {
    globalThis.ViccsCameraController = {
        MIN_DISTANCE_SCALE,
        MAX_DISTANCE_SCALE,
        MIN_FOV,
        MAX_FOV,
        DEFAULT_FOV,
        DISTANCE_PRESETS,
        CAMERA_PRESETS,
        clampDistanceScale,
        clampFov,
        createCameraController,
    };
}
