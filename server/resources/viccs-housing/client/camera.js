// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Isometric Camera Controller (TS3 Style)
// Arquivo: client/camera.js
// Descrição: Controla câmera orbital isométrica usando APIs reais do
//            ArcaneMP (Camera.activate/setPose/restore/capture) com
//            fallback seguro para testes/Node e cleanup garantido em stop().
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    function resolveGridMath() {
        if (global && global.ViccsHousingGridMath) return global.ViccsHousingGridMath;
        if (typeof require === 'function') {
            try { return require('../shared/grid-math'); } catch (_) { }
        }
        return null;
    }

    const G = resolveGridMath();

    const DEFAULTS = {
        pitchDeg: G?.CAMERA_DEFAULTS?.pitchDeg ?? -38,
        minPitchDeg: G?.CAMERA_DEFAULTS?.minPitchDeg ?? -72,
        maxPitchDeg: G?.CAMERA_DEFAULTS?.maxPitchDeg ?? -16,
        yawDeg: G?.CAMERA_DEFAULTS?.yawDeg ?? 45,
        distanceCm: G?.CAMERA_DEFAULTS?.distanceCm ?? 760,
        minDistanceCm: G?.CAMERA_DEFAULTS?.minDistanceCm ?? 320,
        maxDistanceCm: G?.CAMERA_DEFAULTS?.maxDistanceCm ?? 1600,
        fov: G?.CAMERA_DEFAULTS?.fov ?? 55,
        panSpeedCmPerSec: 460,
        orbitSpeedDegPerSec: 95,
        mouseOrbitSensitivity: 0.28,
        zoomStepCm: 85,
        tickMs: 16,
    };

    function createIsometricCameraController(options = {}) {
        const cameraApi = options.cameraApi || (typeof Camera !== 'undefined' ? Camera : null);
        const keyApi = options.keyApi || (typeof Key !== 'undefined' ? Key : null);
        const gameApi = options.gameApi || (typeof Game !== 'undefined' ? Game : null);
        const setIntervalFn = options.setIntervalFn || (typeof setInterval === 'function' ? setInterval : null);
        const clearIntervalFn = options.clearIntervalFn || (typeof clearInterval === 'function' ? clearInterval : null);
        const nowFn = options.nowFn || (() => Date.now());
        const onPoseChange = typeof options.onPoseChange === 'function' ? options.onPoseChange : null;

        let bounds = G ? G.normalizeBounds(options.bounds) : (options.bounds || {
            minX: -650, maxX: 650, minY: -550, maxY: 550, minZ: -50, maxZ: 480,
        });

        let initialPivot = { x: 0, y: 0, z: 80 };
        let state = {
            active: false,
            pivot: { ...initialPivot },
            yawDeg: DEFAULTS.yawDeg,
            pitchDeg: DEFAULTS.pitchDeg,
            distanceCm: DEFAULTS.distanceCm,
            fov: DEFAULTS.fov,
            lastPose: null,
            capturedBefore: null,
            timerId: null,
            lastTickAt: 0,
            rmbSwallowed: false,
        };

        function clamp(v, min, max) {
            return Math.min(max, Math.max(min, v));
        }

        function computePose() {
            if (G && typeof G.computeIsometricCameraPose === 'function') {
                return G.computeIsometricCameraPose({
                    pivot: state.pivot,
                    yawDeg: state.yawDeg,
                    pitchDeg: state.pitchDeg,
                    distanceCm: state.distanceCm,
                    fov: state.fov,
                    bounds,
                });
            }
            const yawRad = (state.yawDeg * Math.PI) / 180;
            const pitchRad = (state.pitchDeg * Math.PI) / 180;
            const fx = Math.cos(pitchRad) * Math.cos(yawRad);
            const fy = Math.cos(pitchRad) * Math.sin(yawRad);
            const fz = Math.sin(pitchRad);
            return {
                position: {
                    x: state.pivot.x - fx * state.distanceCm,
                    y: state.pivot.y - fy * state.distanceCm,
                    z: state.pivot.z - fz * state.distanceCm,
                },
                rotation: { pitch: state.pitchDeg, yaw: state.yawDeg, roll: 0 },
                pivot: { ...state.pivot },
                yawDeg: state.yawDeg,
                pitchDeg: state.pitchDeg,
                distanceCm: state.distanceCm,
                lens: { fov: state.fov },
                fov: state.fov,
            };
        }

        function setRmbSwallowed(enabled) {
            const flag = Boolean(enabled);
            if (state.rmbSwallowed === flag) return;
            state.rmbSwallowed = flag;
            try {
                if (gameApi && typeof gameApi.setKeySwallowed === 'function') {
                    gameApi.setKeySwallowed('mouse2', flag);
                }
            } catch (_) { }
        }

        function applyPose(isInitial = false) {
            const pose = computePose();
            state.pivot = { ...pose.pivot };
            state.yawDeg = pose.yawDeg;
            state.pitchDeg = pose.pitchDeg;
            state.distanceCm = pose.distanceCm;
            state.lastPose = pose;

            if (cameraApi) {
                try {
                    const payload = {
                        position: pose.position,
                        rotation: pose.rotation,
                        lens: { fov: pose.fov },
                    };
                    if (isInitial && typeof cameraApi.activate === 'function') {
                        cameraApi.activate(payload, { duration: 0.18, curve: 'easeInOut' });
                    } else if (typeof cameraApi.setPose === 'function') {
                        cameraApi.setPose(payload);
                    } else if (typeof cameraApi.set === 'function') {
                        cameraApi.set(payload.position, payload.rotation, pose.fov);
                    }
                } catch (_) { }
            }

            if (onPoseChange) {
                try { onPoseChange(pose); } catch (_) { }
            }
            return pose;
        }

        function isKeyDown(names) {
            if (!keyApi || typeof keyApi.isDown !== 'function') return false;
            const list = Array.isArray(names) ? names : [names];
            for (const name of list) {
                try {
                    if (keyApi.isDown(name)) return true;
                } catch (_) { }
            }
            return false;
        }

        function pan(forwardInput, rightInput, dtSec = 0.016) {
            const speed = DEFAULTS.panSpeedCmPerSec * Math.max(0.001, dtSec);
            if (G && typeof G.panPivotHorizontal === 'function') {
                state.pivot = G.panPivotHorizontal(state.pivot, state.yawDeg, forwardInput, rightInput, speed, bounds);
            } else {
                const rad = (state.yawDeg * Math.PI) / 180;
                const nx = state.pivot.x + (Math.cos(rad) * forwardInput - Math.sin(rad) * rightInput) * speed;
                const ny = state.pivot.y + (Math.sin(rad) * forwardInput + Math.cos(rad) * rightInput) * speed;
                state.pivot.x = clamp(nx, bounds.minX, bounds.maxX);
                state.pivot.y = clamp(ny, bounds.minY, bounds.maxY);
            }
            return applyPose(false);
        }

        function orbit(deltaYawDeg, deltaPitchDeg = 0) {
            const nextYaw = state.yawDeg + Number(deltaYawDeg || 0);
            state.yawDeg = G ? G.normalizeAngleDeg(nextYaw) : ((nextYaw % 360) + 360) % 360;
            if (deltaPitchDeg) {
                state.pitchDeg = clamp(
                    state.pitchDeg + Number(deltaPitchDeg || 0),
                    DEFAULTS.minPitchDeg,
                    DEFAULTS.maxPitchDeg
                );
            }
            return applyPose(false);
        }

        function zoom(deltaStepsOrCm, isCm = false) {
            const delta = isCm ? Number(deltaStepsOrCm || 0) : Number(deltaStepsOrCm || 0) * DEFAULTS.zoomStepCm;
            state.distanceCm = clamp(
                state.distanceCm + delta,
                DEFAULTS.minDistanceCm,
                DEFAULTS.maxDistanceCm
            );
            return applyPose(false);
        }

        function reset() {
            state.pivot = { ...initialPivot };
            state.yawDeg = DEFAULTS.yawDeg;
            state.pitchDeg = DEFAULTS.pitchDeg;
            state.distanceCm = DEFAULTS.distanceCm;
            state.fov = DEFAULTS.fov;
            return applyPose(false);
        }

        function tick() {
            if (!state.active) return;
            const now = nowFn();
            const dt = Math.min(0.05, Math.max(0.004, (now - state.lastTickAt) / 1000));
            state.lastTickAt = now;

            let changed = false;
            const fwd = (isKeyDown(['w', 'W', 'ArrowUp']) ? 1 : 0) - (isKeyDown(['s', 'S', 'ArrowDown']) ? 1 : 0);
            const right = (isKeyDown(['d', 'D', 'ArrowRight']) ? 1 : 0) - (isKeyDown(['a', 'A', 'ArrowLeft']) ? 1 : 0);
            if (fwd !== 0 || right !== 0) {
                const speed = DEFAULTS.panSpeedCmPerSec * dt;
                state.pivot = G
                    ? G.panPivotHorizontal(state.pivot, state.yawDeg, fwd, right, speed, bounds)
                    : state.pivot;
                changed = true;
            }

            const yawDir = (isKeyDown(['e', 'E']) ? 1 : 0) - (isKeyDown(['q', 'Q']) ? 1 : 0);
            if (yawDir !== 0) {
                const next = state.yawDeg + yawDir * DEFAULTS.orbitSpeedDegPerSec * dt;
                state.yawDeg = G ? G.normalizeAngleDeg(next) : ((next % 360) + 360) % 360;
                changed = true;
            }

            const rmbDown = isKeyDown(['mouse2', 'MouseRight']);
            setRmbSwallowed(rmbDown);
            if (rmbDown && cameraApi && typeof cameraApi.getLookInput === 'function') {
                try {
                    const look = cameraApi.getLookInput();
                    const dx = Number(look?.x ?? look?.yaw ?? 0);
                    const dy = Number(look?.y ?? look?.pitch ?? 0);
                    if (dx !== 0 || dy !== 0) {
                        const nextYaw = state.yawDeg + dx * DEFAULTS.mouseOrbitSensitivity;
                        state.yawDeg = G ? G.normalizeAngleDeg(nextYaw) : ((nextYaw % 360) + 360) % 360;
                        state.pitchDeg = clamp(
                            state.pitchDeg - dy * DEFAULTS.mouseOrbitSensitivity * 0.65,
                            DEFAULTS.minPitchDeg,
                            DEFAULTS.maxPitchDeg
                        );
                        changed = true;
                    }
                } catch (_) { }
            }

            if (changed) {
                applyPose(false);
            }
        }

        function start(startOptions = {}) {
            if (state.active) stop({ restoreDuration: 0 });

            if (startOptions.bounds) {
                bounds = G ? G.normalizeBounds(startOptions.bounds) : startOptions.bounds;
            }
            if (startOptions.pivot) {
                initialPivot = {
                    x: Number(startOptions.pivot.x || 0),
                    y: Number(startOptions.pivot.y || 0),
                    z: Number(startOptions.pivot.z ?? 80),
                };
            } else if (cameraApi && typeof cameraApi.capture === 'function') {
                try {
                    const cap = cameraApi.capture();
                    state.capturedBefore = cap || null;
                    if (cap?.position) {
                        initialPivot = {
                            x: Number(cap.position.x || 0),
                            y: Number(cap.position.y || 0),
                            z: Number(cap.position.z || 80),
                        };
                    }
                } catch (_) { }
            }

            state.pivot = { ...initialPivot };
            if (Number.isFinite(Number(startOptions.yawDeg))) state.yawDeg = Number(startOptions.yawDeg);
            if (Number.isFinite(Number(startOptions.pitchDeg))) state.pitchDeg = Number(startOptions.pitchDeg);
            if (Number.isFinite(Number(startOptions.distanceCm))) state.distanceCm = Number(startOptions.distanceCm);
            if (Number.isFinite(Number(startOptions.fov))) state.fov = Number(startOptions.fov);

            state.active = true;
            state.lastTickAt = nowFn();
            const pose = applyPose(true);

            if (setIntervalFn && startOptions.autoTick !== false) {
                state.timerId = setIntervalFn(tick, DEFAULTS.tickMs);
            }
            return pose;
        }

        function stop(stopOptions = {}) {
            const wasActive = state.active;
            state.active = false;

            if (state.timerId !== null && clearIntervalFn) {
                try { clearIntervalFn(state.timerId); } catch (_) { }
            }
            state.timerId = null;
            setRmbSwallowed(false);

            if (wasActive && cameraApi) {
                const duration = Number.isFinite(Number(stopOptions.restoreDuration))
                    ? Number(stopOptions.restoreDuration)
                    : 0.16;
                try {
                    if (typeof cameraApi.clearLookAt === 'function') {
                        cameraApi.clearLookAt();
                    }
                } catch (_) { }
                try {
                    if (typeof cameraApi.restore === 'function') {
                        if (duration > 0) cameraApi.restore({ duration, curve: 'easeInOut' });
                        else cameraApi.restore();
                    } else if (typeof cameraApi.release === 'function') {
                        cameraApi.release();
                    }
                } catch (_) { }
            }
            state.capturedBefore = null;
            return true;
        }

        function setBounds(nextBounds) {
            bounds = G ? G.normalizeBounds(nextBounds) : nextBounds;
            if (state.active) applyPose(false);
        }

        function getState() {
            return {
                active: state.active,
                pivot: { ...state.pivot },
                yawDeg: state.yawDeg,
                pitchDeg: state.pitchDeg,
                distanceCm: state.distanceCm,
                fov: state.fov,
                bounds: { ...bounds },
                lastPose: state.lastPose ? JSON.parse(JSON.stringify(state.lastPose)) : null,
            };
        }

        return {
            start,
            stop,
            reset,
            pan,
            orbit,
            zoom,
            tick,
            setBounds,
            getState,
            isActive: () => state.active,
        };
    }

    const api = Object.freeze({
        DEFAULTS,
        createIsometricCameraController,
    });

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global && typeof global === 'object') {
        global.ViccsHousingCamera = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
