// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Admin & Moderation Client Bridge (V8 + CEF)
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const Hmp = Imports.get('hmp-lib');

const PANEL_URL = 'fw://resources/viccs-admin/ui/panel/index.html';
const RADIAL_VIEW_URL = 'fw://resources/viccs-admin/ui/radial/index.html';
const WALL_URL = 'fw://resources/viccs-admin/ui/wall/index.html';
const LEASE_OWNER = { resource: 'viccs-admin', id: 'panel' };
const RADIAL_LEASE_OWNER = { resource: 'viccs-admin', id: 'radial' };

const DEFAULT_MOVEMENT = {
    forward: 'w',
    back: 's',
    left: 'a',
    right: 'd',
    up: 'space',
    down: 'ctrl',
    boost: 'shift',
    slow: 'alt',
};

let panelView = -1;
let panelReady = false;
let panelOpen = false;
let panelLease = null;
let pendingPanelData = null;

let radialView = -1;
let radialReady = false;
let radialOpen = false;
let radialLease = null;
let pendingRadialOpen = false;

let lastPanelData = {
    house: null,
    players: [],
    maxPlayers: null,
    teleportCatalog: [],
    itemCatalog: [],
    states: {
        godMode: false,
        noclip: false,
        wallLines: false,
        directorCam: false,
    },
};

let wallView = -1;
let wallReady = false;
let wallActive = false;
let wallSettings = {
    fovDeg: 90,
    maxRangeCm: 25000,
    showLabels: true,
    showOffscreenIndicators: true,
};
let wallTargets = [];
let wallRenderTimer = null;

let godActive = false;
let godTimer = null;

let noclipActive = false;
let noclipPos = null;
let noclipCfg = {
    speed: 4500,
    boost: 3,
    slow: 0.25,
    tickMs: 11,
    hideLocal: false,
    movement: { ...DEFAULT_MOVEMENT },
};
let noclipTimer = null;
let noclipLastTick = 0;
let landingTimer = null;
let hiddenLocally = false;

const DEFAULT_DIRECTOR_CFG = {
    fov: 65,
    speed: 2200,
    smoothing: 45,
    hideHud: false,
    invisible: true,
    lockTarget: false,
    targetId: null,
    presetId: null,
};
let directorActive = false;
let directorCfg = { ...DEFAULT_DIRECTOR_CFG };
let directorPos = null;
let directorRot = { pitch: 0, yaw: 0, roll: 0 };
let directorVel = { x: 0, y: 0, z: 0 };
let directorTimer = null;
let directorStartTimer = null;
let directorLastTick = 0;
let directorPrevState = null;
let directorHudSuppressed = false;
let directorTargetPos = null;
let directorPoseOwned = false;

let coordsTimer = null;
let staffState = {
    allowed: false,
    coordsRefreshMs: 250,
    raycastRangeCm: 15000,
    shortcut: { enabled: true, key: 'f4', priority: 45 },
    radialShortcut: { enabled: true, key: 'f6', mode: 'toggle', priority: 46 },
};
const shortcutDisposers = [];

function parseJsonSafe(raw, fallback = {}) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return fallback;
    }
}

function notifyClient(message, tone = 'inform', title = null) {
    const text = String(message || '').trim();
    if (!text) return;
    const normalizedTone = tone === 'info' ? 'inform' : tone;
    try {
        const hmpUi = Imports.get('hmp-ui');
        if (hmpUi && typeof hmpUi.notify === 'function') {
            hmpUi.notify({
                ...(title ? { title } : {}),
                description: text,
                tone: normalizedTone,
            });
            return;
        }
    } catch (_) { }
    try {
        Game?.notify?.(text);
    } catch (_) { }
}

function keyDown(key) {
    try {
        return typeof Key !== 'undefined' && typeof Key.isDown === 'function' ? Boolean(Key.isDown(key)) : false;
    } catch (_) {
        return false;
    }
}

function applyProtectionState() {
    const protectedNow = Boolean(godActive || noclipActive || landingTimer !== null);
    try {
        const si = LocalPlayer?.stateInfo;
        si?.setInvulnerableToDamage?.(protectedNow);
        si?.setGodMode?.(protectedNow);
    } catch (_) { }
}

function restoreAllVitalsLocal() {
    try {
        LocalPlayer?.resetFall?.();
    } catch (_) { }
    try {
        const lp = typeof LocalPlayer !== 'undefined' ? LocalPlayer : null;
        const si = lp?.stateInfo || null;
        if (si) {
            si.setHealthRecovery?.(true);
            si.restoreVitals?.();
            si.resetCooldowns?.();
            if (typeof si.getMaxHealth === 'function' && typeof si.setHealth === 'function') {
                const maxHp = Number(si.getMaxHealth());
                if (Number.isFinite(maxHp) && maxHp > 0) si.setHealth(maxHp);
            }
            if (typeof si.getMaxStamina === 'function' && typeof si.setStamina === 'function') {
                const maxSt = Number(si.getMaxStamina());
                if (Number.isFinite(maxSt) && maxSt > 0) si.setStamina(maxSt);
            }
            if (typeof si.getMaxMana === 'function' && typeof si.setMana === 'function') {
                const maxMn = Number(si.getMaxMana());
                if (Number.isFinite(maxMn) && maxMn > 0) si.setMana(maxMn);
            }
            if (typeof si.getMaxFocus === 'function' && typeof si.setFocus === 'function') {
                const maxFc = Number(si.getMaxFocus());
                if (Number.isFinite(maxFc) && maxFc > 0) si.setFocus(maxFc);
            }
            if (typeof si.setHunger === 'function') si.setHunger(100);
            if (typeof si.setThirst === 'function') si.setThirst(100);
        }
        lp?.restoreVitals?.();
    } catch (_) { }
}

function maintainGodVitals() {
    if (!godActive) return;
    applyProtectionState();
    try {
        const si = typeof LocalPlayer !== 'undefined' ? LocalPlayer?.stateInfo : null;
        si?.setInfiniteStamina?.(true);
        si?.setInfiniteMana?.(true);
    } catch (_) { }
    restoreAllVitalsLocal();
}

function setGodMode(enabled, maintainMs = 250) {
    godActive = Boolean(enabled);
    if (godTimer) {
        clearInterval(godTimer);
        godTimer = null;
    }
    if (godActive) {
        maintainGodVitals();
        godTimer = setInterval(maintainGodVitals, Math.max(100, Math.min(1000, Number(maintainMs) || 250)));
    } else {
        applyProtectionState();
    }
}

function setLocallyHidden(hidden) {
    if (hiddenLocally === hidden) return;
    try {
        LocalPlayer?.setVisibility?.(!hidden);
    } catch (_) { }
    hiddenLocally = hidden;
}

function stopLandingProtection() {
    const hadLanding = landingTimer !== null;
    if (landingTimer) {
        clearInterval(landingTimer);
        landingTimer = null;
    }
    applyProtectionState();
    if (hadLanding && !noclipActive) {
        try { Events.emitServer('viccs:core:noclipLanded', '{}'); } catch (_) { }
    }
}

function watchForLanding() {
    stopLandingProtection();
    let lastZ = null;
    let stableTicks = 0;
    let elapsed = 0;
    landingTimer = setInterval(() => {
        elapsed += 100;
        try {
            const current = LocalPlayer?.getPosition?.();
            if (current) {
                stableTicks = lastZ !== null && Math.abs(current.z - lastZ) < 2 ? stableTicks + 1 : 0;
                lastZ = current.z;
            }
        } catch (_) { }
        if (stableTicks >= 5 || elapsed >= 10000) {
            stopLandingProtection();
        }
    }, 100);
    applyProtectionState();
}

function getCameraAngles() {
    try {
        const cap = Camera?.capture?.();
        if (cap?.rotation) {
            return {
                yaw: Number(cap.rotation.yaw) || 0,
                pitch: Number(cap.rotation.pitch) || 0,
            };
        }
    } catch (_) { }
    try {
        const ctrl = LocalPlayer?.getControlRotation?.();
        return {
            yaw: Number(ctrl?.yaw) || 0,
            pitch: Number(ctrl?.pitch) || 0,
        };
    } catch (_) { }
    return { yaw: 0, pitch: 0 };
}

function noclipTick() {
    if (!noclipActive || !noclipPos) return;
    try {
        const now = Date.now();
        const elapsed = noclipLastTick ? Math.min(0.05, (now - noclipLastTick) / 1000) : noclipCfg.tickMs / 1000;
        noclipLastTick = now;

        const { yaw: yawDeg, pitch: pitchDeg } = getCameraAngles();
        const yaw = (yawDeg * Math.PI) / 180;
        const pitch = (pitchDeg * Math.PI) / 180;
        const cosPitch = Math.cos(pitch);
        const forward3D = {
            x: cosPitch * Math.cos(yaw),
            y: cosPitch * Math.sin(yaw),
            z: Math.sin(pitch),
        };
        const right = { x: -Math.sin(yaw), y: Math.cos(yaw), z: 0 };

        let mx = 0;
        let my = 0;
        let mz = 0;
        const move = noclipCfg.movement || DEFAULT_MOVEMENT;

        if (!Game?.areControlsLocked?.()) {
            if (keyDown(move.forward)) {
                mx += forward3D.x;
                my += forward3D.y;
                mz += forward3D.z;
            }
            if (keyDown(move.back)) {
                mx -= forward3D.x;
                my -= forward3D.y;
                mz -= forward3D.z;
            }
            if (keyDown(move.right)) {
                mx += right.x;
                my += right.y;
            }
            if (keyDown(move.left)) {
                mx -= right.x;
                my -= right.y;
            }
            if (keyDown(move.up)) mz += 1;
            if (keyDown(move.down)) mz -= 1;
        }

        const mag = Math.sqrt((mx * mx) + (my * my) + (mz * mz));
        if (mag > 0) {
            const factor = keyDown(move.slow)
                ? noclipCfg.slow
                : (keyDown(move.boost) ? noclipCfg.boost : 1);
            const dist = (noclipCfg.speed * factor * elapsed) / mag;
            noclipPos.x += mx * dist;
            noclipPos.y += my * dist;
            noclipPos.z += mz * dist;
        }

        applyProtectionState();
        LocalPlayer?.resetFall?.();
        LocalPlayer?.clearVelocity?.();
        LocalPlayer?.setPosition?.(noclipPos.x, noclipPos.y, noclipPos.z);
    } catch (error) {
        console.error(`[viccs-admin] Erro no tick NoClip: ${error instanceof Error ? error.message : String(error)}`);
        disableNoClip();
    }
}

function clampNum(raw, min, max, fallback) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

function normalizeAngleDeg(deg) {
    let a = Number(deg) || 0;
    while (a > 180) a -= 360;
    while (a < -180) a += 360;
    return a;
}

function lerpAngleDeg(current, target, alpha) {
    const diff = normalizeAngleDeg(target - current);
    return normalizeAngleDeg(current + (diff * alpha));
}

function getDirectorRuntimeInfo() {
    const cam = typeof Camera !== 'undefined' && Camera ? Camera : null;
    const directFovApi = Boolean(cam && typeof cam.setFov === 'function');
    const cameraPoseApi = Boolean(cam && typeof cam.activate === 'function' && typeof cam.setPose === 'function');
    const fovSupported = directFovApi || cameraPoseApi;
    return {
        fovSupported,
        directFovApi,
        cameraPoseApi,
        warning: fovSupported
            ? null
            : 'Aviso: a API nativa Camera deste cliente não expõe controle direto de FOV em tempo de execução. O restante da Director Cam continua funcionando em modo compatível.',
    };
}

function emitDirectorStatusToPanel() {
    if (panelOpen && panelView >= 0 && panelReady) {
        try {
            Web.emit(panelView, 'viccs:admin:directorStatus', getDirectorRuntimeInfo());
        } catch (_) { }
    }
}

function setDirectorHudHidden(hidden) {
    const next = Boolean(hidden);
    if (directorHudSuppressed === next) return;
    directorHudSuppressed = next;
    try {
        Events.emit('viccs:ui:menuState', JSON.stringify({
            source: 'viccs-admin:director-hud',
            open: next,
        }));
    } catch (_) { }
    try {
        if (typeof Game !== 'undefined' && typeof Game?.setHudVisible === 'function') {
            Game.setHudVisible(!next);
        }
    } catch (_) { }
}

function applyDirectorFovSafe(fovDeg) {
    const clamped = clampNum(fovDeg, 30, 120, 65);
    const cam = typeof Camera !== 'undefined' && Camera ? Camera : null;
    if (cam && typeof cam.setFov === 'function') {
        try {
            cam.setFov(clamped);
            return true;
        } catch (_) { }
    }
    return false;
}

function applyDirectorPoseSafe() {
    if (!directorPoseOwned || !directorPos) return;
    const cam = typeof Camera !== 'undefined' && Camera ? Camera : null;
    if (!cam || typeof cam.setPose !== 'function') return;
    try {
        cam.setPose({
            position: { x: directorPos.x, y: directorPos.y, z: directorPos.z },
            rotation: { pitch: directorRot.pitch, yaw: directorRot.yaw, roll: directorRot.roll },
            lens: { fov: directorCfg.fov },
        });
    } catch (_) { }
}

function directorTick() {
    if (!directorActive || !directorPos) return;
    try {
        const now = Date.now();
        const dt = directorLastTick ? Math.min(0.05, Math.max(0.004, (now - directorLastTick) / 1000)) : 0.016;
        directorLastTick = now;

        const smoothNorm = clampNum(directorCfg.smoothing, 0, 100, 45) / 100;
        const responseRate = smoothNorm <= 0.01 ? 60 : Math.max(2.2, 24 * (1 - (smoothNorm * 0.88)));
        const blend = 1 - Math.exp(-responseRate * dt);

        if (!panelOpen) {
            const cam = typeof Camera !== 'undefined' && Camera ? Camera : null;
            if (cam && typeof cam.getLookInput === 'function' && !directorCfg.lockTarget) {
                const look = cam.getLookInput();
                if (look) {
                    const dy = Number(look.yaw ?? look.x ?? 0);
                    const dp = Number(look.pitch ?? look.y ?? 0);
                    if (Number.isFinite(dy)) directorRot.yaw = normalizeAngleDeg(directorRot.yaw + dy);
                    if (Number.isFinite(dp)) directorRot.pitch = clampNum(directorRot.pitch + dp, -89, 89, directorRot.pitch);
                }
            }

            const yaw = (directorRot.yaw * Math.PI) / 180;
            const pitch = (directorRot.pitch * Math.PI) / 180;
            const cosP = Math.cos(pitch);
            const forward = { x: cosP * Math.cos(yaw), y: cosP * Math.sin(yaw), z: Math.sin(pitch) };
            const right = { x: -Math.sin(yaw), y: Math.cos(yaw), z: 0 };

            let mx = 0;
            let my = 0;
            let mz = 0;
            if (keyDown('w')) { mx += forward.x; my += forward.y; mz += forward.z; }
            if (keyDown('s')) { mx -= forward.x; my -= forward.y; mz -= forward.z; }
            if (keyDown('d')) { mx += right.x; my += right.y; }
            if (keyDown('a')) { mx -= right.x; my -= right.y; }
            if (keyDown('space')) mz += 1;
            if (keyDown('ctrl')) mz -= 1;

            const mag = Math.sqrt((mx * mx) + (my * my) + (mz * mz));
            const speedMult = keyDown('alt') ? 0.35 : (keyDown('shift') ? 2.4 : 1);
            const targetSpeed = clampNum(directorCfg.speed, 250, 10000, 2200) * speedMult;
            const targetVx = mag > 0 ? (mx / mag) * targetSpeed : 0;
            const targetVy = mag > 0 ? (my / mag) * targetSpeed : 0;
            const targetVz = mag > 0 ? (mz / mag) * targetSpeed : 0;

            directorVel.x += (targetVx - directorVel.x) * blend;
            directorVel.y += (targetVy - directorVel.y) * blend;
            directorVel.z += (targetVz - directorVel.z) * blend;

            directorPos.x += directorVel.x * dt;
            directorPos.y += directorVel.y * dt;
            directorPos.z += directorVel.z * dt;
        } else {
            directorVel.x = 0;
            directorVel.y = 0;
            directorVel.z = 0;
        }

        if (directorCfg.lockTarget && directorTargetPos) {
            const dx = Number(directorTargetPos.x) - directorPos.x;
            const dy = Number(directorTargetPos.y) - directorPos.y;
            const dz = (Number(directorTargetPos.z) + 120) - directorPos.z;
            const horiz = Math.sqrt((dx * dx) + (dy * dy));
            if (horiz > 1 || Math.abs(dz) > 1) {
                const desiredYaw = (Math.atan2(dy, dx) * 180) / Math.PI;
                const desiredPitch = clampNum((Math.atan2(dz, Math.max(1, horiz)) * 180) / Math.PI, -85, 85, 0);
                directorRot.yaw = lerpAngleDeg(directorRot.yaw, desiredYaw, blend);
                directorRot.pitch = directorRot.pitch + ((desiredPitch - directorRot.pitch) * blend);
            }
        }

        if (directorPoseOwned) {
            applyDirectorPoseSafe();
        } else {
            applyDirectorFovSafe(directorCfg.fov);
        }
    } catch (err) {
        console.error(`[viccs-admin] Erro no tick Director Cam: ${err instanceof Error ? err.message : String(err)}`);
        disableDirectorCam({ notifyServer: true, reason: 'tick_error' });
    }
}

function updateDirectorSettingsLocal(settings) {
    if (!settings || typeof settings !== 'object') return;
    directorCfg = {
        fov: clampNum(settings.fov ?? directorCfg.fov, 30, 120, 65),
        speed: clampNum(settings.speed ?? directorCfg.speed, 250, 10000, 2200),
        smoothing: clampNum(settings.smoothing ?? directorCfg.smoothing, 0, 100, 45),
        hideHud: settings.hideHud !== undefined ? Boolean(settings.hideHud) : directorCfg.hideHud,
        invisible: settings.invisible !== undefined ? Boolean(settings.invisible) : directorCfg.invisible,
        lockTarget: settings.lockTarget !== undefined ? Boolean(settings.lockTarget) : directorCfg.lockTarget,
        targetId: settings.targetId !== undefined
            ? (Number(settings.targetId) > 0 ? Math.trunc(Number(settings.targetId)) : null)
            : directorCfg.targetId,
        presetId: settings.presetId !== undefined ? (settings.presetId || null) : directorCfg.presetId,
    };

    if (!directorCfg.lockTarget || !directorCfg.targetId) {
        directorTargetPos = null;
    }

    if (directorActive) {
        setDirectorHudHidden(directorCfg.hideHud);
        setLocallyHidden(directorCfg.invisible);
        applyDirectorFovSafe(directorCfg.fov);
        applyDirectorPoseSafe();
        try { Events.emit('viccs:admin:directorState', JSON.stringify({ active: true, hideHud: Boolean(directorCfg.hideHud) })); } catch (_) {}
        emitDirectorStatusToPanel();
    }
}

function enableDirectorCam(cmd = {}) {
    try {
        if (noclipActive) {
            disableNoClip();
        }

        const cam = typeof Camera !== 'undefined' && Camera ? Camera : null;
        if (!directorActive) {
            let cap = null;
            let prevFirstPerson = false;
            let prevFov = null;
            try { cap = cam?.capture?.() || null; } catch (_) { }
            try {
                if (cam && typeof cam.getFirstPerson === 'function') {
                    prevFirstPerson = Boolean(cam.getFirstPerson());
                }
            } catch (_) { }
            try {
                if (cam && typeof cam.getFov === 'function') {
                    const f = Number(cam.getFov());
                    if (Number.isFinite(f)) prevFov = f;
                } else if (Number.isFinite(Number(cap?.lens?.fov || cap?.fov))) {
                    prevFov = Number(cap?.lens?.fov || cap?.fov);
                }
            } catch (_) { }

            directorPrevState = {
                firstPerson: prevFirstPerson,
                fov: prevFov,
                wasHiddenLocally: hiddenLocally,
            };

            let lpPos = null;
            try { lpPos = LocalPlayer?.getPosition?.() || null; } catch (_) { }
            const startPos = cap?.position || lpPos;
            const startRot = cap?.rotation || (() => {
                try { return LocalPlayer?.getControlRotation?.() || LocalPlayer?.getRotation?.() || null; } catch (_) { return null; }
            })();
            if (!startPos) {
                directorPrevState = null;
                notifyClient('Não foi possível ativar Director Cam: posição indisponível.', 'error', 'Director Cam');
                try { Events.emitServer('viccs:admin:panelAction', JSON.stringify({ action: 'toggle-director', enabled: false, reason: 'no_start_pos' })); } catch (_) { }
                emitDirectorStatusToPanel();
                return;
            }
            const hasPoseApi = Boolean(cam && typeof cam.activate === 'function' && typeof cam.setPose === 'function');
            if (!hasPoseApi) {
                directorPrevState = null;
                notifyClient('Director Cam indisponível neste runtime: Camera.activate/setPose ausente.', 'warning', 'Director Cam');
                try { Events.emitServer('viccs:admin:panelAction', JSON.stringify({ action: 'toggle-director', enabled: false, reason: 'pose_api_unsupported' })); } catch (_) { }
                emitDirectorStatusToPanel();
                return;
            }
            directorPos = {
                x: Number(startPos.x) || 0,
                y: Number(startPos.y) || 0,
                z: Number(startPos.z) + (cap?.position ? 0 : 160),
            };
            directorRot = {
                pitch: clampNum(startRot?.pitch, -89, 89, 0),
                yaw: normalizeAngleDeg(startRot?.yaw),
                roll: 0,
            };
            directorVel = { x: 0, y: 0, z: 0 };

            if (prevFirstPerson && cam && typeof cam.setFirstPerson === 'function') {
                try { cam.setFirstPerson(false); } catch (_) { }
            }
        }

        updateDirectorSettingsLocal(cmd);
        if (panelOpen) {
            closePanel(true);
        }
        directorActive = true;
        directorLastTick = 0;

        if (directorStartTimer) {
            clearTimeout(directorStartTimer);
            directorStartTimer = null;
        }
        if (directorTimer) {
            clearInterval(directorTimer);
            directorTimer = null;
        }

        try { Events.emit('viccs:admin:directorState', JSON.stringify({ active: true, hideHud: Boolean(directorCfg.hideHud) })); } catch (_) { }

        let activatedWithTransition = false;
        if (cam && typeof cam.activate === 'function' && typeof cam.setPose === 'function') {
            try {
                cam.activate(
                    {
                        position: { x: directorPos.x, y: directorPos.y, z: directorPos.z },
                        rotation: { pitch: directorRot.pitch, yaw: directorRot.yaw, roll: 0 },
                        lens: { fov: directorCfg.fov },
                    },
                    { duration: 0.15, curve: 'easeInOut' },
                );
                try { cam.getLookInput?.(); } catch (_) { }
                directorPoseOwned = true;
                activatedWithTransition = true;
            } catch (activateErr) {
                console.error(`[viccs-admin] Falha em Camera.activate: ${activateErr instanceof Error ? activateErr.message : String(activateErr)}`);
                directorPoseOwned = false;
                disableDirectorCam({ notifyServer: true, reason: 'activate_failed' });
                notifyClient('Não foi possível ativar a Director Cam.', 'error', 'Director Cam');
                return;
            }
        } else {
            directorPoseOwned = false;
            disableDirectorCam({ notifyServer: true, reason: 'pose_api_unsupported' });
            return;
        }

        applyDirectorFovSafe(directorCfg.fov);
        setDirectorHudHidden(directorCfg.hideHud);
        setLocallyHidden(directorCfg.invisible);

        if (activatedWithTransition) {
            directorStartTimer = setTimeout(() => {
                directorStartTimer = null;
                if (!directorActive) return;
                directorLastTick = 0;
                if (directorTimer) clearInterval(directorTimer);
                directorTimer = setInterval(directorTick, 16);
            }, 180);
        } else {
            directorTimer = setInterval(directorTick, 16);
        }
        emitDirectorStatusToPanel();
    } catch (err) {
        console.error(`[viccs-admin] Falha ao ativar Director Cam: ${err instanceof Error ? err.message : String(err)}`);
        disableDirectorCam({ notifyServer: true, reason: 'enable_error' });
    }
}

function disableDirectorCam(options = {}) {
    const { notifyServer = false, reason = 'local' } = options && typeof options === 'object' ? options : {};
    const wasActive = directorActive || directorPoseOwned || directorHudSuppressed || directorPrevState !== null;
    directorActive = false;
    directorTargetPos = null;
    directorVel = { x: 0, y: 0, z: 0 };
    if (directorStartTimer) {
        clearTimeout(directorStartTimer);
        directorStartTimer = null;
    }
    if (directorTimer) {
        clearInterval(directorTimer);
        directorTimer = null;
    }

    const prev = directorPrevState;
    directorPrevState = null;

    if (directorPoseOwned) {
        directorPoseOwned = false;
        const cam = typeof Camera !== 'undefined' && Camera ? Camera : null;
        if (cam) {
            try { cam.clearLookAt?.(); } catch (_) { }
            try {
                if (typeof cam.restore === 'function') {
                    cam.restore({ duration: 0.25, curve: 'easeInOut' });
                }
            } catch (_) {
                try { cam.restore?.(); } catch (_2) { }
            }
        }
    }

    if (prev && Number.isFinite(Number(prev.fov))) {
        applyDirectorFovSafe(prev.fov);
    }

    if (prev && prev.firstPerson) {
        const cam = typeof Camera !== 'undefined' && Camera ? Camera : null;
        if (cam && typeof cam.setFirstPerson === 'function') {
            try { cam.setFirstPerson(true); } catch (_) { }
        }
    }

    setDirectorHudHidden(false);
    if (prev) {
        setLocallyHidden(Boolean(prev.wasHiddenLocally));
    } else if (!noclipActive) {
        setLocallyHidden(false);
    }

    if (wasActive) {
        try { Events.emit('viccs:admin:directorState', JSON.stringify({ active: false, hideHud: false })); } catch (_) { }
    }
    if (notifyServer) {
        try { Events.emitServer('viccs:admin:panelAction', JSON.stringify({ action: 'toggle-director', enabled: false, reason })); } catch (_) { }
    }
    emitDirectorStatusToPanel();
}

function enableNoClip(cmd) {
    if (directorActive) {
        disableDirectorCam();
    }
    let current = null;
    try {
        current = LocalPlayer?.getPosition?.();
    } catch (_) { }
    if (!current) {
        notifyClient('Não foi possível ativar NoClip: personagem local indisponível.', 'error', 'Painel Admin');
        return;
    }

    stopLandingProtection();
    noclipCfg = {
        speed: Math.max(100, Number(cmd.speed) || 4500),
        boost: Math.max(1, Number(cmd.boost) || 3),
        slow: Math.max(0.05, Math.min(1, Number(cmd.slow) || 0.25)),
        tickMs: Math.max(5, Math.trunc(Number(cmd.tickMs) || 11)),
        hideLocal: cmd.hideLocal !== false,
        movement: { ...DEFAULT_MOVEMENT, ...(cmd.movement || {}) },
    };
    noclipPos = { x: current.x, y: current.y, z: current.z };
    noclipLastTick = 0;
    noclipActive = true;

    try { LocalPlayer?.setCollision?.(false); } catch (_) { }
    setLocallyHidden(noclipCfg.hideLocal);
    applyProtectionState();

    if (noclipTimer) clearInterval(noclipTimer);
    noclipTimer = setInterval(noclipTick, noclipCfg.tickMs);
}

function disableNoClip() {
    const wasActive = noclipActive;
    noclipActive = false;
    noclipPos = null;
    if (noclipTimer) {
        clearInterval(noclipTimer);
        noclipTimer = null;
    }
    if (wasActive) {
        try { LocalPlayer?.resetFall?.(); } catch (_) { }
    }
    try { LocalPlayer?.setCollision?.(true); } catch (_) { }
    setLocallyHidden(false);
    if (wasActive) watchForLanding();
    else applyProtectionState();
}

function ensureWallView() {
    if (wallView >= 0) return true;
    wallView = Web.createView(WALL_URL, { visible: false, focus: false, zIndex: 185 });
    if (wallView < 0) return false;

    Web.on(wallView, 'ready', () => {
        wallReady = true;
        if (wallActive) {
            Web.showView(wallView);
            Web.emit(wallView, 'viccs:admin:wall:config', wallSettings);
        }
    });
    return true;
}

function renderWallFrame() {
    if (!wallActive || wallView < 0 || !wallReady) return;
    let camera = null;
    let localPos = null;
    try {
        if (typeof Camera !== 'undefined' && typeof Camera.capture === 'function') {
            const cap = Camera.capture();
            if (cap?.position && cap?.rotation) {
                camera = { position: cap.position, rotation: cap.rotation };
            }
        }
    } catch (_) { }
    try {
        localPos = LocalPlayer?.getPosition?.() || null;
    } catch (_) { }

    Web.emit(wallView, 'viccs:admin:wall:render', {
        camera,
        localPos,
        targets: wallTargets,
        settings: wallSettings,
    });
}

function setWallLinesState(payload) {
    wallActive = payload?.enabled === true;
    wallSettings = {
        fovDeg: Math.max(55, Math.min(130, Number(payload?.fovDeg) || wallSettings.fovDeg || 90)),
        maxRangeCm: Number(payload?.maxRangeCm) || wallSettings.maxRangeCm || 25000,
        showLabels: payload?.showLabels !== undefined ? Boolean(payload.showLabels) : wallSettings.showLabels,
        showOffscreenIndicators: payload?.showOffscreenIndicators !== undefined
            ? Boolean(payload.showOffscreenIndicators)
            : wallSettings.showOffscreenIndicators,
    };

    if (wallRenderTimer) {
        clearInterval(wallRenderTimer);
        wallRenderTimer = null;
    }

    if (!wallActive) {
        wallTargets = [];
        if (wallView >= 0) {
            if (wallReady) Web.emit(wallView, 'viccs:admin:wall:clear', {});
            Web.hideView(wallView);
        }
        return;
    }

    if (ensureWallView() && wallReady) {
        Web.showView(wallView);
        Web.emit(wallView, 'viccs:admin:wall:config', wallSettings);
    }
    wallRenderTimer = setInterval(renderWallFrame, 33);
}

function captureCoordsTelemetry() {
    let playerPos = null;
    let playerRot = null;
    let camera = null;
    let traceHit = null;
    let waypoint = null;

    try { playerPos = LocalPlayer?.getPosition?.() || null; } catch (_) { }
    try { playerRot = LocalPlayer?.getRotation?.() || LocalPlayer?.getControlRotation?.() || null; } catch (_) { }
    try {
        if (typeof Blips !== 'undefined' && typeof Blips.waypoint === 'function') {
            waypoint = Blips.waypoint() || null;
        }
    } catch (_) { }
    try {
        const cap = Camera?.capture?.();
        if (cap?.position && cap?.rotation) {
            camera = { position: cap.position, rotation: cap.rotation };
        }
    } catch (_) { }
    try {
        if (camera && typeof World !== 'undefined' && typeof World.lineTrace === 'function') {
            const pitch = (Number(camera.rotation.pitch) || 0) * (Math.PI / 180);
            const yaw = (Number(camera.rotation.yaw) || 0) * (Math.PI / 180);
            const cosP = Math.cos(pitch);
            const range = Number(staffState.raycastRangeCm) || 15000;
            const start = camera.position;
            const end = {
                x: start.x + (cosP * Math.cos(yaw) * range),
                y: start.y + (cosP * Math.sin(yaw) * range),
                z: start.z + (Math.sin(pitch) * range),
            };
            const hit = World.lineTrace(start, end, { channel: 'visibility', ignoreLocalPlayer: true });
            if (hit) {
                traceHit = {
                    position: hit.position || hit.hitPoint || null,
                    actor: hit.actor?.name ? { name: hit.actor.name } : null,
                    levelObjectKey: hit.levelObjectKey || null,
                };
            }
        }
    } catch (_) { }

    return { playerPos, playerRot, camera, traceHit, waypoint };
}

function startCoordsLoop() {
    stopCoordsLoop();
    const intervalMs = Math.max(150, Math.min(1000, Number(staffState.coordsRefreshMs) || 250));
    coordsTimer = setInterval(() => {
        if (!panelOpen) return;
        Events.emitServer('viccs:admin:coords:telemetry', JSON.stringify(captureCoordsTelemetry()));
    }, intervalMs);
}

function stopCoordsLoop() {
    if (coordsTimer) {
        clearInterval(coordsTimer);
        coordsTimer = null;
    }
}

function ensurePanelView() {
    if (panelView >= 0) return true;
    panelView = Web.createView(PANEL_URL, { visible: false, focus: false, zIndex: 225 });
    if (panelView < 0) return false;

    Web.on(panelView, 'ready', () => {
        panelReady = true;
        if (pendingPanelData) {
            const data = pendingPanelData;
            pendingPanelData = null;
            openPanel(data);
        }
    });

    Web.on(panelView, 'close', () => {
        closePanel(true);
    });

    Web.on(panelView, 'nativeSettings', () => {
        closePanel(true);
        try { Events.emit('viccs:ui:nativeMenu:toggle', '{}'); } catch (_) { }
    });

    Web.on(panelView, 'action', (raw) => {
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:admin:action', payload);
    });

    return true;
}

function resetCachedPanelData() {
    lastPanelData = {
        house: null,
        selfCharacterId: null,
        players: [],
        maxPlayers: null,
        teleportCatalog: [],
        itemCatalog: [],
        states: {
            godMode: false,
            noclip: false,
            wallLines: false,
            directorCam: false,
        },
    };
}

function getCurrentStates() {
    return {
        godMode: godActive,
        noclip: noclipActive,
        wallLines: wallActive,
        directorCam: directorActive,
    };
}

function resolveSelfPlayerId() {
    const direct = Number(staffState.playerId ?? lastPanelData.selfPlayerId ?? 0);
    if (Number.isSafeInteger(direct) && direct > 0) return direct;
    if (Array.isArray(lastPanelData.players)) {
        const selfRow = lastPanelData.players.find((p) => p && p.isSelf);
        const rowId = Number(selfRow?.playerId);
        if (Number.isSafeInteger(rowId) && rowId > 0) return rowId;
    }
    try {
        const localId = Number(typeof LocalPlayer !== 'undefined' ? LocalPlayer?.id : 0);
        if (Number.isSafeInteger(localId) && localId > 0) return localId;
    } catch (_) { }
    return null;
}

function resolveSelfCharacterId() {
    const direct = Number(lastPanelData.selfCharacterId ?? 0);
    if (Number.isSafeInteger(direct) && direct > 0) return direct;
    if (Array.isArray(lastPanelData.players)) {
        const selfRow = lastPanelData.players.find((p) => p && p.isSelf);
        const rowCharId = Number(selfRow?.characterId ?? 0);
        if (Number.isSafeInteger(rowCharId) && rowCharId > 0) return rowCharId;
    }
    return null;
}

function buildRadialStatePayload() {
    const caps = Array.isArray(staffState.capabilities) ? staffState.capabilities : [];
    const canGiveItems = caps.includes('*') || caps.includes('admin.items.give');
    const radialShortcut = staffState.radialShortcut || { enabled: true, key: 'f6', mode: 'toggle', priority: 46 };
    const house = lastPanelData.house || null;
    return {
        allowed: Boolean(staffState.allowed),
        roleKey: staffState.roleKey || 'user',
        roleLabel: staffState.roleLabel || null,
        isBootstrapped: Boolean(staffState.isBootstrapped),
        selfPlayerId: resolveSelfPlayerId(),
        selfCharacterId: resolveSelfCharacterId(),
        capabilities: caps,
        radialActions: Array.isArray(staffState.radialActions) ? staffState.radialActions : [],
        radialShortcut,
        radialKey: String(radialShortcut.key || 'f6').toUpperCase(),
        shortcut: staffState.shortcut || { enabled: true, key: 'f4', priority: 45 },
        house,
        theme: house,
        states: getCurrentStates(),
        players: Array.isArray(lastPanelData.players) ? lastPanelData.players : [],
        maxPlayers: lastPanelData.maxPlayers ?? null,
        teleportCatalog: Array.isArray(lastPanelData.teleportCatalog) ? lastPanelData.teleportCatalog : [],
        itemCatalog: canGiveItems && Array.isArray(lastPanelData.itemCatalog) ? lastPanelData.itemCatalog : [],
    };
}

function emitRadialSnapshotIfOpen() {
    if (radialOpen && radialView >= 0 && radialReady) {
        const snap = buildRadialStatePayload();
        Web.emit(radialView, 'viccs:admin:radial:state', snap);
    }
}

function releaseRadialLease() {
    if (radialLease) {
        try { radialLease.release(); } catch (_) { }
        radialLease = null;
    }
}

function handleRadialAction(raw) {
    const payload = parseJsonSafe(raw, {});
    if (!staffState.allowed) {
        destroyRadialView();
        return;
    }
    const action = String(payload?.action || '').trim();
    if (!action) return;

    if (action === 'open-panel-f4' || action === 'open-panel') {
        closeRadial();
        Events.emitServer('viccs:admin:toggle', '{}');
        return;
    }

    if (action === 'open-builder' && !String(payload?.pin || '').trim()) {
        closeRadial();
        Events.emitServer('viccs:admin:toggle', '{}');
        notifyClient('Digite o PIN do Build Mode no painel F4.', 'inform', 'Radial Admin');
        return;
    }

    if (action === 'open-polyzone' || action === 'open-quests-editor' || action === 'open-builder') {
        closeRadial();
    }

    const forward = { ...payload, action };
    if (forward.self === true && !(Number(forward.targetId) > 0)) {
        const selfId = resolveSelfPlayerId();
        if (selfId) forward.targetId = selfId;
    }
    Events.emitServer('viccs:admin:panelAction', JSON.stringify(forward));
}

function ensureRadialView() {
    if (!staffState.allowed) return false;
    if (radialView >= 0) return true;
    radialView = Web.createView(RADIAL_VIEW_URL, { visible: false, focus: false, zIndex: 230 });
    if (radialView < 0) return false;

    Web.on(radialView, 'ready', () => {
        radialReady = true;
        if (!staffState.allowed) {
            destroyRadialView();
            return;
        }
        if (pendingRadialOpen) {
            pendingRadialOpen = false;
            openRadial();
        }
    });

    Web.on(radialView, 'close', () => {
        closeRadial();
    });

    Web.on(radialView, 'refresh', () => {
        if (!staffState.allowed) {
            destroyRadialView();
            return;
        }
        Events.emitServer('viccs:admin:panelAction', JSON.stringify({ action: 'radial-sync' }));
    });

    Web.on(radialView, 'action', (raw) => {
        handleRadialAction(raw);
    });

    return true;
}

function openRadial() {
    if (!staffState.allowed) {
        destroyRadialView();
        return false;
    }
    if (panelOpen) {
        closePanel(true);
    }
    if (!ensureRadialView() || !radialReady) {
        pendingRadialOpen = true;
        return false;
    }
    pendingRadialOpen = false;
    if (!radialOpen) {
        radialLease = Hmp.input.controls.acquire(RADIAL_LEASE_OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-admin:radial', open: true })); } catch (_) { }
        Web.showView(radialView);
        Web.focusView(radialView);
        radialOpen = true;
    }
    const payload = buildRadialStatePayload();
    Web.emit(radialView, 'viccs:admin:radial:open', payload);
    if (payload.house) {
        Web.emit(radialView, 'viccs:admin:theme', { house: payload.house });
    }
    Events.emitServer('viccs:admin:panelAction', JSON.stringify({ action: 'radial-sync' }));
    return true;
}

function closeRadial() {
    pendingRadialOpen = false;
    if (radialView >= 0) {
        try { Web.focusView(radialView, false); } catch (_) { }
        if (radialReady) {
            try { Web.emit(radialView, 'viccs:admin:radial:close', {}); } catch (_) { }
        }
        try { Web.hideView(radialView); } catch (_) { }
    }
    const wasOpen = radialOpen;
    radialOpen = false;
    releaseRadialLease();
    if (wasOpen) {
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-admin:radial', open: false })); } catch (_) { }
        try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-admin:radial' })); } catch (_) { }
    }
}

function destroyRadialView() {
    closeRadial();
    if (radialView >= 0) {
        const viewId = radialView;
        radialView = -1;
        radialReady = false;
        try { Web.destroyView(viewId); } catch (_) { }
    } else {
        radialReady = false;
    }
}

function openPanel(data) {
    if (radialOpen) {
        closeRadial();
    }
    if (data && typeof data === 'object') {
        if (data.house) lastPanelData.house = data.house;
        if (Array.isArray(data.players)) lastPanelData.players = data.players;
        if (data.maxPlayers !== undefined) lastPanelData.maxPlayers = data.maxPlayers;
        if (Array.isArray(data.teleportCatalog)) lastPanelData.teleportCatalog = data.teleportCatalog;
        if (Array.isArray(data.itemCatalog)) lastPanelData.itemCatalog = data.itemCatalog;
        if (data.states && typeof data.states === 'object') {
            lastPanelData.states = { ...lastPanelData.states, ...data.states };
        }
    }
    if (!ensurePanelView() || !panelReady) {
        pendingPanelData = data;
        return;
    }
    if (!panelOpen) {
        panelLease = Hmp.input.controls.acquire(LEASE_OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-admin:panel', open: true })); } catch (_) { }
        Web.showView(panelView);
        Web.focusView(panelView);
        panelOpen = true;
        startCoordsLoop();
    }
    Web.emit(panelView, 'viccs:admin:open', {
        ...(data || {}),
        directorRuntime: getDirectorRuntimeInfo(),
    });
}

function closePanel(notifyServer = false) {
    stopCoordsLoop();
    pendingPanelData = null;
    if (panelView >= 0) {
        try { Web.focusView(panelView, false); } catch (_) { }
        if (panelReady) Web.emit(panelView, 'viccs:admin:close', {});
        Web.hideView(panelView);
    }
    if (panelOpen) {
        panelOpen = false;
        panelLease?.release();
        panelLease = null;
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-admin:panel', open: false })); } catch (_) { }
        try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-admin:panel' })); } catch (_) { }
        if (notifyServer) {
            Events.emitServer('viccs:admin:closed', '{}');
        }
    }
}

function resolveRadialShortcutKey() {
    const raw = staffState.radialShortcut?.key || staffState.shortcut?.radialKey || 'f6';
    return String(raw).trim().toLowerCase() || 'f6';
}

function registerShortcuts() {
    while (shortcutDisposers.length > 0) {
        const dispose = shortcutDisposers.pop();
        try {
            if (typeof dispose === 'function') dispose();
        } catch (_) { }
    }

    if (staffState.allowed && staffState.shortcut?.enabled !== false) {
        const key = String(staffState.shortcut?.key || 'f4').trim().toLowerCase() || 'f4';
        const toggleDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-admin',
            id: 'staff-panel-toggle',
            key,
            state: 'down',
            priority: Number(staffState.shortcut?.priority) || 45,
            when: () => staffState.allowed && (!Hmp.input.controls.held() || panelOpen || radialOpen),
            handler: () => {
                if (radialOpen) closeRadial();
                Events.emitServer('viccs:admin:toggle', '{}');
            },
        });
        if (typeof toggleDispose === 'function') shortcutDisposers.push(toggleDispose);
    }

    if (staffState.allowed && staffState.radialShortcut?.enabled !== false) {
        const radialKey = resolveRadialShortcutKey();
        const radialToggleDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-admin',
            id: 'staff-radial-toggle',
            key: radialKey,
            state: 'down',
            priority: Number(staffState.radialShortcut?.priority) || 46,
            when: () => staffState.allowed && (!Hmp.input.controls.held() || radialOpen || panelOpen),
            handler: () => {
                if (!staffState.allowed) return;
                if (radialOpen) {
                    closeRadial();
                    return;
                }
                if (panelOpen) {
                    closePanel(true);
                }
                openRadial();
            },
        });
        if (typeof radialToggleDispose === 'function') shortcutDisposers.push(radialToggleDispose);

        const radialEscDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-admin',
            id: 'staff-radial-esc-close',
            key: 'escape',
            state: 'down',
            priority: 74,
            when: () => radialOpen,
            handler: () => {
                if (radialView >= 0 && radialReady) {
                    try {
                        Web.emit(radialView, 'viccs:admin:radial:esc', {});
                        return;
                    } catch (_) { }
                }
                closeRadial();
            },
        });
        if (typeof radialEscDispose === 'function') shortcutDisposers.push(radialEscDispose);

        const escCloseDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-admin',
            id: 'staff-panel-esc-close',
            key: 'escape',
            state: 'down',
            priority: 68,
            when: () => panelOpen,
            handler: () => closePanel(true),
        });
        if (typeof escCloseDispose === 'function') shortcutDisposers.push(escCloseDispose);

        const escDirectorDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-admin',
            id: 'director-cam-esc-exit',
            key: 'escape',
            state: 'down',
            priority: 72,
            when: () => directorActive && !panelOpen && !radialOpen,
            handler: () => disableDirectorCam({ notifyServer: true, reason: 'esc_key' }),
        });
        if (typeof escDirectorDispose === 'function') shortcutDisposers.push(escDirectorDispose);
    }
}

Events.on('viccs:admin:permissions', (raw) => {
    const next = parseJsonSafe(raw, {});
    const allowed = Boolean(next.allowed);
    if (allowed) {
        const nextCaps = Array.isArray(next.capabilities)
            ? next.capabilities
            : (Array.isArray(staffState.capabilities) ? staffState.capabilities : []);
        const canGiveItems = nextCaps.includes('*') || nextCaps.includes('admin.items.give');
        const nextRadialShortcut = next.radialShortcut
            ? { ...next.radialShortcut }
            : (next.shortcut?.radialKey
                ? {
                    enabled: next.shortcut.enabled !== false,
                    key: next.shortcut.radialKey,
                    mode: next.shortcut.radialMode || 'toggle',
                    priority: Number(staffState.radialShortcut?.priority) || 46,
                }
                : (staffState.radialShortcut || { enabled: true, key: 'f6', mode: 'toggle', priority: 46 }));
        staffState = {
            ...staffState,
            ...next,
            allowed: true,
            capabilities: nextCaps,
            radialShortcut: nextRadialShortcut,
        };
        if (canGiveItems && Array.isArray(next.itemCatalog)) {
            lastPanelData.itemCatalog = next.itemCatalog;
        } else if (!canGiveItems) {
            lastPanelData.itemCatalog = [];
        }
        emitRadialSnapshotIfOpen();
    } else {
        staffState = {
            allowed: false,
            roleKey: 'user',
            roleLabel: null,
            capabilities: [],
            radialActions: [],
            coordsRefreshMs: Number(next.coordsRefreshMs ?? staffState.coordsRefreshMs) || 250,
            raycastRangeCm: Number(next.raycastRangeCm ?? staffState.raycastRangeCm) || 15000,
            shortcut: next.shortcut || staffState.shortcut,
            radialShortcut: next.radialShortcut || staffState.radialShortcut,
        };
        resetCachedPanelData();
        setGodMode(false);
        disableNoClip();
        disableDirectorCam();
        setWallLinesState({ enabled: false });
        closePanel(false);
        destroyRadialView();
    }
    registerShortcuts();
});

Events.on('viccs:admin:open', (raw) => openPanel(parseJsonSafe(raw, {})));
Events.on('viccs:admin:close', () => closePanel(false));
Events.on('viccs:ui:nativeMenu:closeCustom', () => {
    closePanel(true);
    closeRadial();
});

Events.on('viccs:admin:players', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (Array.isArray(data.players)) lastPanelData.players = data.players;
    if (data.maxPlayers !== undefined) lastPanelData.maxPlayers = data.maxPlayers;
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:players', data);
    }
    emitRadialSnapshotIfOpen();
});

Events.on('viccs:admin:radial:sync', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (data && data.allowed === false) {
        staffState = {
            ...staffState,
            allowed: false,
            roleKey: 'user',
            roleLabel: null,
            capabilities: [],
            radialActions: [],
        };
        resetCachedPanelData();
        destroyRadialView();
        registerShortcuts();
        return;
    }
    if (!data || typeof data !== 'object') return;
    if (data.allowed !== undefined) {
        staffState = {
            ...staffState,
            allowed: Boolean(data.allowed),
            roleKey: data.roleKey ?? staffState.roleKey,
            roleLabel: data.roleLabel ?? staffState.roleLabel,
            capabilities: Array.isArray(data.capabilities) ? data.capabilities : (staffState.capabilities || []),
            radialActions: Array.isArray(data.radialActions) ? data.radialActions : (staffState.radialActions || []),
            shortcut: data.shortcut || staffState.shortcut,
            radialShortcut: data.radialShortcut || staffState.radialShortcut,
        };
    }
    const syncCaps = Array.isArray(staffState.capabilities) ? staffState.capabilities : [];
    const canGiveItemsSync = syncCaps.includes('*') || syncCaps.includes('admin.items.give');
    if (Array.isArray(data.players)) lastPanelData.players = data.players;
    if (data.maxPlayers !== undefined) lastPanelData.maxPlayers = data.maxPlayers;
    if (Array.isArray(data.teleportCatalog)) lastPanelData.teleportCatalog = data.teleportCatalog;
    if (Array.isArray(data.itemCatalog)) {
        lastPanelData.itemCatalog = canGiveItemsSync ? data.itemCatalog : [];
    } else if (!canGiveItemsSync) {
        lastPanelData.itemCatalog = [];
    }
    if ('isBootstrapped' in data) staffState.isBootstrapped = Boolean(data.isBootstrapped);
    if ('selfCharacterId' in data) lastPanelData.selfCharacterId = Number(data.selfCharacterId || 0) || null;
    if (data.states && typeof data.states === 'object') {
        lastPanelData.states = { ...lastPanelData.states, ...data.states };
    }
    if (data.house) lastPanelData.house = data.house;
    emitRadialSnapshotIfOpen();
    if (panelOpen && panelView >= 0 && panelReady && Array.isArray(data.players)) {
        Web.emit(panelView, 'viccs:admin:players', { players: data.players, maxPlayers: lastPanelData.maxPlayers });
    }
});

Events.on('viccs:admin:itemCatalog', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (Array.isArray(data.items)) {
        lastPanelData.itemCatalog = data.items;
    }
    emitRadialSnapshotIfOpen();
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:itemCatalog', data);
    }
});

Events.on('viccs:admin:coords', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:coords', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:waypoint', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:waypoint', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:inspect', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:inspect', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:gringottsList', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:gringottsList', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:gringottsDetail', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:gringottsDetail', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:blips', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:blips', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:playerSpells', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:playerSpells', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:builderRequests', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:builderRequests', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:myBuilderRequest', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:myBuilderRequest', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:schoolData', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:schoolData', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:admin:feedback', (raw) => {
    const data = parseJsonSafe(raw, {});
    let delivered = false;
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:feedback', data);
        delivered = true;
    }
    if (radialOpen && radialView >= 0 && radialReady) {
        Web.emit(radialView, 'viccs:admin:radial:feedback', data);
        delivered = true;
    }
    if (!delivered && data?.message) {
        notifyClient(data.message, data.ok === false ? 'error' : 'inform', 'Painel Admin');
    }
});

Events.on('viccs:admin:god', (raw) => {
    const cmd = parseJsonSafe(raw, { enabled: false });
    setGodMode(cmd.enabled === true, cmd.maintainMs);
    lastPanelData.states.godMode = godActive;
    emitRadialSnapshotIfOpen();
});

Events.on('viccs:admin:revive', () => {
    restoreAllVitalsLocal();
});

Events.on('viccs:admin:noclip', (raw) => {
    const cmd = parseJsonSafe(raw, { enabled: false });
    if (cmd.enabled) enableNoClip(cmd);
    else disableNoClip();
    lastPanelData.states.noclip = noclipActive;
    emitRadialSnapshotIfOpen();
});

Events.on('viccs:admin:director', (raw) => {
    const cmd = parseJsonSafe(raw, { enabled: false });
    if (cmd.enabled) enableDirectorCam(cmd);
    else disableDirectorCam();
    lastPanelData.states.directorCam = directorActive;
    emitRadialSnapshotIfOpen();
});

Events.on('viccs:admin:director:update', (raw) => {
    const settings = parseJsonSafe(raw, {});
    updateDirectorSettingsLocal(settings);
});

Events.on('viccs:admin:director:target', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data && Number.isFinite(Number(data.x)) && Number.isFinite(Number(data.y)) && Number.isFinite(Number(data.z))) {
        directorTargetPos = { x: Number(data.x), y: Number(data.y), z: Number(data.z) };
    } else {
        directorTargetPos = null;
    }
});

Events.on('viccs:admin:noclip:syncPosition', (raw) => {
    const pos = parseJsonSafe(raw, null);
    if (noclipActive && pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)) && Number.isFinite(Number(pos.z))) {
        noclipPos = { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) };
    }
});

Events.on('viccs:admin:wall:state', (raw) => {
    setWallLinesState(parseJsonSafe(raw, { enabled: false }));
    lastPanelData.states.wallLines = wallActive;
    emitRadialSnapshotIfOpen();
});

Events.on('viccs:admin:wall:data', (raw) => {
    const data = parseJsonSafe(raw, { targets: [] });
    wallTargets = Array.isArray(data.targets) ? data.targets : [];
});

Events.on('viccs:theme:changed', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (data?.house) {
        lastPanelData.house = data.house;
        if (panelView >= 0 && panelReady) {
            Web.emit(panelView, 'viccs:admin:theme', { house: data.house });
        }
        if (radialOpen && radialView >= 0 && radialReady) {
            Web.emit(radialView, 'viccs:admin:theme', { house: data.house });
        }
    }
});

Events.on('worldReady', () => {
    if (directorActive) {
        disableDirectorCam({ notifyServer: true, reason: 'world_ready' });
    }
    if (noclipActive) {
        disableNoClip();
    } else {
        setLocallyHidden(false);
    }
    closePanel(false);
    closeRadial();
    ensurePanelView();
    ensureWallView();
    registerShortcuts();
});

Events.on('resourceStop', (name) => {
    if (name && name !== 'viccs-admin') return;
    while (shortcutDisposers.length > 0) {
        const dispose = shortcutDisposers.pop();
        try {
            if (typeof dispose === 'function') dispose();
        } catch (_) { }
    }
    setGodMode(false);
    disableNoClip();
    disableDirectorCam();
    stopLandingProtection();
    setWallLinesState({ enabled: false });
    closePanel(false);
    destroyRadialView();
    if (panelView >= 0) Web.destroyView(panelView);
    if (wallView >= 0) Web.destroyView(wallView);
    panelView = -1;
    wallView = -1;
    panelReady = false;
    wallReady = false;
});

registerShortcuts();

