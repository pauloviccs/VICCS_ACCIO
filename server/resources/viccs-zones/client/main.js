// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Client V8 + CEF Bridge)
// Arquivo: client/main.js
// Descrição: Gerência do Dashboard /poly (Web.focusView seguro),
//            Modo Desenho ao Vivo, Banner Cinematográfico + Wwise SFX
//            e resposta a groundTraceRequest do servidor.
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-zones';
const Hmp = Imports.get('hmp-lib');
const Debug = globalThis.__viccsZonesDebug || {};

const OVERLAY_URL = 'fw://resources/viccs-zones/ui/overlay.html';
const DASHBOARD_URL = 'fw://resources/viccs-zones/ui/index.html';
const LEASE_OWNER = { resource: RESOURCE_NAME, id: 'dashboard' };

let overlayView = -1;
let overlayReady = false;
let overlayVisible = false;
let dashboardView = -1;
let dashboardReady = false;

let dashboardOpen = false;
let drawModeActive = false;
let flyModeActive = false;
let debugPreviewActive = false;
let nodesInspectorActive = false;
let dashboardLease = null;
let pendingDashboardPayload = null;
let pendingBannerPayload = null;
let currentPreviewZone = null;
let currentProceduralNodes = [];

let flyPos = null;
let flyTimer = null;
let flyLastTick = 0;
let flyLandingTimer = null;
let flySpeed = 3600;

let bannerActive = false;
let bannerHideTimer = null;
let debugRenderTimer = null;
let activeAudioOwner = { resource: RESOURCE_NAME, id: 'zone-banner' };
let activeBannerAudioHandle = null;
let floorPollTimer = null;
let lastReportedFloor = null;
let currentHouseTheme = 'gryffindor';

const shortcutDisposers = [];

function parseJsonSafe(raw, fallback = {}) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw || '{}');
    } catch (_) {
        return fallback;
    }
}

function isNativeMapOrCreatorOpen() {
    try {
        if (typeof Creator !== 'undefined' && typeof Creator.isActive === 'function' && Creator.isActive()) {
            return true;
        }
    } catch (_) {}
    try {
        if (typeof Minimap !== 'undefined' && typeof Minimap.state === 'function') {
            const st = Minimap.state();
            if (String(st?.map || '').trim().toLowerCase() === 'none') {
                return true;
            }
        }
    } catch (_) {}
    return false;
}

function stopZoneBannerAudio() {
    try {
        const audio = Imports.get('hmp-audio');
        if (activeBannerAudioHandle && audio?.sounds?.stop) {
            audio.sounds.stop(activeAudioOwner, activeBannerAudioHandle);
        } else if (audio?.sounds?.release) {
            audio.sounds.release(activeAudioOwner);
        }
    } catch (_) {}
    activeBannerAudioHandle = null;
}

function playZoneBannerAudio(soundEvent) {
    const clean = String(soundEvent || '').trim();
    if (!clean) return;
    stopZoneBannerAudio();
    try {
        const audio = Imports.get('hmp-audio');
        if (audio?.sounds?.play) {
            activeBannerAudioHandle = audio.sounds.play(activeAudioOwner, clean, { duration: 4 });
            return;
        }
    } catch (_) {}
    try {
        if (typeof Audio !== 'undefined' && typeof Audio.playSound === 'function') {
            Audio.playSound(clean);
        }
    } catch (_) {}
}

function isKeyDown(keyName) {
    try {
        return typeof Key !== 'undefined' && typeof Key.isDown === 'function' ? Boolean(Key.isDown(keyName)) : false;
    } catch (_) {
        return false;
    }
}

function getCameraAnglesDeg() {
    try {
        if (typeof Camera !== 'undefined' && typeof Camera.capture === 'function') {
            const cap = Camera.capture();
            if (cap?.rotation) {
                return {
                    yaw: Number(cap.rotation.yaw) || 0,
                    pitch: Number(cap.rotation.pitch) || 0,
                };
            }
        }
    } catch (_) {}
    try {
        const ctrl = LocalPlayer?.getControlRotation?.() || LocalPlayer?.getRotation?.();
        return {
            yaw: Number(ctrl?.yaw) || 0,
            pitch: Number(ctrl?.pitch) || 0,
        };
    } catch (_) {}
    return { yaw: 0, pitch: 0 };
}

function setFlyProtected(enabled) {
    const next = Boolean(enabled);
    try {
        const si = LocalPlayer?.stateInfo;
        si?.setInvulnerableToDamage?.(next);
        si?.setGodMode?.(next);
    } catch (_) {}
}

function setFlyLocallyHidden(hidden) {
    try {
        LocalPlayer?.setVisibility?.(!hidden);
    } catch (_) {}
}

function stopFlyLandingGuard() {
    const hadLanding = flyLandingTimer !== null;
    if (flyLandingTimer) {
        clearInterval(flyLandingTimer);
        flyLandingTimer = null;
    }
    setFlyProtected(false);
    if (hadLanding && !flyModeActive) {
        try { Events.emitServer('viccs:core:noclipLanded', '{}'); } catch (_) {}
    }
}

function watchFlyLanding() {
    stopFlyLandingGuard();
    setFlyProtected(true);
    let lastZ = null;
    let stableTicks = 0;
    let elapsed = 0;
    flyLandingTimer = setInterval(() => {
        elapsed += 100;
        const pos = getLocalPlayerPoint();
        if (pos) {
            stableTicks = lastZ !== null && Math.abs(pos.z - lastZ) < 2 ? stableTicks + 1 : 0;
            lastZ = pos.z;
        }
        if (stableTicks >= 5 || elapsed >= 10000) {
            stopFlyLandingGuard();
            Events.emitServer('viccs:zones:flyMode', JSON.stringify({ enabled: false }));
        }
    }, 100);
}

function flyTick() {
    if (!flyModeActive || !flyPos) return;
    try {
        const now = Date.now();
        const elapsed = flyLastTick ? Math.min(0.05, (now - flyLastTick) / 1000) : 0.011;
        flyLastTick = now;

        const { yaw: yawDeg, pitch: pitchDeg } = getCameraAnglesDeg();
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

        if (!Game?.areControlsLocked?.()) {
            if (isKeyDown('w')) { mx += forward3D.x; my += forward3D.y; mz += forward3D.z; }
            if (isKeyDown('s')) { mx -= forward3D.x; my -= forward3D.y; mz -= forward3D.z; }
            if (isKeyDown('d')) { mx += right.x; my += right.y; }
            if (isKeyDown('a')) { mx -= right.x; my -= right.y; }
            if (isKeyDown('space')) mz += 1;
            if (isKeyDown('ctrl') || isKeyDown('control') || isKeyDown('c')) mz -= 1;
        }

        const mag = Math.hypot(mx, my, mz);
        if (mag > 0) {
            const factor = isKeyDown('alt') ? 0.25 : (isKeyDown('shift') ? 3.0 : 1.0);
            const dist = (flySpeed * factor * elapsed) / mag;
            flyPos.x += mx * dist;
            flyPos.y += my * dist;
            flyPos.z += mz * dist;
        }

        LocalPlayer?.resetFall?.();
        LocalPlayer?.clearVelocity?.();
        LocalPlayer?.setPosition?.(flyPos.x, flyPos.y, flyPos.z);
        setFlyProtected(true);
    } catch (_) {
        setFlyMode(false);
    }
}

function setFlyMode(enabled, opts = {}) {
    const want = Boolean(enabled) && dashboardOpen;
    if (want && Number.isFinite(Number(opts.speed))) {
        flySpeed = Math.max(400, Math.min(18000, Number(opts.speed)));
    }

    if (want) {
        const cur = getLocalPlayerPoint();
        if (!cur) return;
        stopFlyLandingGuard();
        if (drawModeActive) drawModeActive = false;
        flyPos = { x: cur.x, y: cur.y, z: cur.z };
        flyLastTick = 0;
        flyModeActive = true;
        debugPreviewActive = true;

        try {
            LocalPlayer?.resetFall?.();
            LocalPlayer?.clearVelocity?.();
            LocalPlayer?.setCollision?.(false);
        } catch (_) {}
        setFlyLocallyHidden(true);
        setFlyProtected(true);
        Events.emitServer('viccs:zones:flyMode', JSON.stringify({ enabled: true }));
        if (flyTimer) clearInterval(flyTimer);
        flyTimer = setInterval(flyTick, 11);

        if (dashboardView >= 0 && dashboardReady) {
            try { Web.focusView(dashboardView, false); } catch (_) {}
            dashboardLease?.release?.();
            dashboardLease = null;
            Web.emit(dashboardView, 'viccs:zones:flyModeChanged', { enabled: true });
        }
    } else {
        const wasFlying = flyModeActive;
        flyModeActive = false;
        flyPos = null;
        if (flyTimer) {
            clearInterval(flyTimer);
            flyTimer = null;
        }
        if (wasFlying) {
            try { LocalPlayer?.resetFall?.(); } catch (_) {}
        }
        try { LocalPlayer?.setCollision?.(true); } catch (_) {}
        setFlyLocallyHidden(false);
        if (wasFlying) {
            watchFlyLanding();
            Events.emitServer('viccs:zones:flyMode', JSON.stringify({ enabled: false }));
        } else {
            setFlyProtected(false);
        }

        if (dashboardView >= 0 && dashboardReady) {
            Web.emit(dashboardView, 'viccs:zones:flyModeChanged', { enabled: false });
            if (dashboardOpen && !opts.closingDashboard) {
                if (!dashboardLease) dashboardLease = Hmp.input.controls.acquire(LEASE_OWNER);
                Web.showView(dashboardView);
                Web.focusView(dashboardView, true);
            }
        }
    }

    updateDebugRenderLoop();
    refreshOverlayVisibility();
}

function refreshOverlayVisibility() {
    if (overlayView < 0 || !overlayReady) return;
    const shouldShow = Boolean(bannerActive || debugPreviewActive || drawModeActive || flyModeActive || nodesInspectorActive);
    if (shouldShow) {
        if (!overlayVisible) {
            Web.showView(overlayView);
            try { Web.focusView(overlayView, false); } catch (_) {}
            overlayVisible = true;
            if (dashboardOpen && !drawModeActive && !flyModeActive && dashboardView >= 0) {
                try { Web.focusView(dashboardView, true); } catch (_) {}
            }
        }
    } else if (overlayVisible) {
        Web.hideView(overlayView);
        overlayVisible = false;
    }
}

function ensureOverlayView() {
    if (overlayView >= 0) return true;
    overlayView = Web.createView(OVERLAY_URL, { visible: false, focus: false, zIndex: 235 });
    if (overlayView < 0) return false;

    Web.on(overlayView, 'ready', () => {
        overlayReady = true;
        Web.emit(overlayView, 'viccs:zones:theme', { house: currentHouseTheme });
        if (pendingBannerPayload) {
            const p = pendingBannerPayload;
            pendingBannerPayload = null;
            showZoneBanner(p);
        }
        refreshOverlayVisibility();
    });
    return true;
}

function ensureDashboardView() {
    if (dashboardView >= 0) return true;
    dashboardView = Web.createView(DASHBOARD_URL, { visible: false, focus: false, zIndex: 230 });
    if (dashboardView < 0) return false;

    Web.on(dashboardView, 'ready', () => {
        dashboardReady = true;
        Web.emit(dashboardView, 'viccs:zones:theme', { house: currentHouseTheme });
        if (pendingDashboardPayload) {
            const data = pendingDashboardPayload;
            pendingDashboardPayload = null;
            openDashboard(data);
        }
    });

    Web.on(dashboardView, 'close', () => {
        closeDashboard(true);
    });

    Web.on(dashboardView, 'action', (raw) => {
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:zones:dashboard:action', payload);
    });

    Web.on(dashboardView, 'previewZone', (raw) => {
        const data = parseJsonSafe(raw, {});
        currentPreviewZone = data.zone || null;
        debugPreviewActive = Boolean(data.enabled && currentPreviewZone);
        if (data.showNodes !== undefined) {
            const wantNodes = Boolean(data.showNodes);
            if (wantNodes !== nodesInspectorActive) {
                nodesInspectorActive = wantNodes;
                Events.emitServer('viccs:zones:setNodesInspector', JSON.stringify({
                    enabled: nodesInspectorActive,
                    zoneId: data.nodesZoneFilter || null,
                }));
            }
        }
        updateDebugRenderLoop();
        refreshOverlayVisibility();
    });

    Web.on(dashboardView, 'setDrawMode', (raw) => {
        const data = parseJsonSafe(raw, {});
        if (data.zone) currentPreviewZone = data.zone;
        setDrawMode(Boolean(data.enabled));
    });

    Web.on(dashboardView, 'setFlyMode', (raw) => {
        const data = parseJsonSafe(raw, {});
        if (data.zone) currentPreviewZone = data.zone;
        setFlyMode(Boolean(data.enabled), { speed: data.speed });
    });

    Web.on(dashboardView, 'setNodesInspector', (raw) => {
        const data = parseJsonSafe(raw, {});
        nodesInspectorActive = Boolean(data.enabled);
        if (!nodesInspectorActive) currentProceduralNodes = [];
        Events.emitServer('viccs:zones:setNodesInspector', JSON.stringify({
            enabled: nodesInspectorActive,
            zoneId: data.zoneId || null,
        }));
        ensureOverlayView();
        updateDebugRenderLoop();
        refreshOverlayVisibility();
    });

    Web.on(dashboardView, 'sampleSelfPos', () => {
        const pos = getLocalPlayerPoint();
        if (pos && dashboardView >= 0 && dashboardReady) {
            Web.emit(dashboardView, 'viccs:zones:sampledPoint', { source: 'player', point: pos });
        }
    });

    Web.on(dashboardView, 'autoAdjustZ', (raw) => {
        const data = parseJsonSafe(raw, {});
        const pos = getLocalPlayerPoint();
        const refX = pos?.x ?? (Number.isFinite(Number(data.x)) ? Number(data.x) : 0);
        const refY = pos?.y ?? (Number.isFinite(Number(data.y)) ? Number(data.y) : 0);
        const refZ = pos?.z ?? 0;
        const traced = Number.isFinite(refX) && Number.isFinite(refY) && Debug.traceGroundZAt
            ? Debug.traceGroundZAt(refX, refY, refZ + 180, refZ - 15000)
            : null;
        const floorZ = traced !== null && Number.isFinite(Number(traced))
            ? Number(traced)
            : refZ;
        if (dashboardView >= 0 && dashboardReady) {
            Web.emit(dashboardView, 'viccs:zones:zBoundsAdjusted', {
                minZ: Math.round((floorZ - 250) * 100) / 100,
                maxZ: Math.round((floorZ + 1200) * 100) / 100,
                floorId: Debug.readCurrentFloorId ? Debug.readCurrentFloorId(floorZ) : null,
            });
        }
    });

    Web.on(dashboardView, 'readFloor', () => {
        const pos = getLocalPlayerPoint();
        const floorId = Debug.readCurrentFloorId ? Debug.readCurrentFloorId(pos?.z ?? 0) : null;
        if (dashboardView >= 0 && dashboardReady) {
            Web.emit(dashboardView, 'viccs:zones:floorRead', { floorId });
        }
    });

    return true;
}

function getLocalPlayerPoint() {
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.getPosition === 'function') {
            const p = LocalPlayer.getPosition();
            if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) {
                return {
                    x: Math.round(Number(p.x) * 100) / 100,
                    y: Math.round(Number(p.y) * 100) / 100,
                    z: Math.round((Number(p.z) || 0) * 100) / 100,
                };
            }
        }
    } catch (_) {}
    return null;
}

function pushDebugFrameOnce() {
    if (overlayView < 0 || !overlayReady) return;
    try {
        const aim = drawModeActive && Debug.sampleAimWorldPoint
            ? Debug.sampleAimWorldPoint(25000)
            : null;
        const zoneForFrame = (debugPreviewActive || drawModeActive || flyModeActive) ? currentPreviewZone : null;
        const nodesForFrame = nodesInspectorActive ? currentProceduralNodes : [];
        const frame = Debug.buildProjectedDebugFrame
            ? Debug.buildProjectedDebugFrame(zoneForFrame, aim, null, nodesForFrame)
            : { active: false };
        Web.emit(overlayView, 'viccs:zones:debugFrame', frame);
    } catch (_) {}
}

function updateDebugRenderLoop() {
    if (debugRenderTimer) {
        clearInterval(debugRenderTimer);
        debugRenderTimer = null;
    }

    if (!debugPreviewActive && !drawModeActive && !flyModeActive && !nodesInspectorActive) {
        if (overlayView >= 0 && overlayReady) {
            Web.emit(overlayView, 'viccs:zones:debugFrame', { active: false });
        }
        return;
    }

    pushDebugFrameOnce();
    debugRenderTimer = setInterval(pushDebugFrameOnce, 50);
}

function setDrawMode(enabled) {
    const next = Boolean(enabled) && dashboardOpen;
    drawModeActive = next;

    if (dashboardView >= 0 && dashboardReady) {
        Web.emit(dashboardView, 'viccs:zones:drawModeChanged', { enabled: next });
        if (next) {
            try { Web.focusView(dashboardView, false); } catch (_) {}
            dashboardLease?.release?.();
            dashboardLease = null;
            try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-zones:dashboard', open: false })); } catch (_) {}
            debugPreviewActive = true;
        } else if (dashboardOpen) {
            if (!dashboardLease) dashboardLease = Hmp.input.controls.acquire(LEASE_OWNER);
            try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-zones:dashboard', open: true })); } catch (_) {}
            Web.focusView(dashboardView, true);
        }
    }

    updateDebugRenderLoop();
    refreshOverlayVisibility();
}

function openDashboard(data) {
    if (!ensureDashboardView() || !dashboardReady) {
        pendingDashboardPayload = data;
        return;
    }
    ensureOverlayView();

    if (!dashboardOpen) {
        dashboardLease = Hmp.input.controls.acquire(LEASE_OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-zones:dashboard', open: true })); } catch (_) {}
        Web.showView(dashboardView);
        Web.focusView(dashboardView, true);
        dashboardOpen = true;
    } else if (drawModeActive) {
        setDrawMode(false);
    }

    Web.emit(dashboardView, 'viccs:zones:openDashboard', data || {});
}

function closeDashboard(clearPreview = false) {
    drawModeActive = false;
    if (flyModeActive) {
        setFlyMode(false, { closingDashboard: true });
    }
    pendingDashboardPayload = null;
    if (clearPreview) {
        debugPreviewActive = false;
        currentPreviewZone = null;
    }
    if (dashboardView >= 0) {
        try { Web.focusView(dashboardView, false); } catch (_) {}
        if (dashboardReady) Web.emit(dashboardView, 'viccs:zones:closeDashboard', {});
        Web.hideView(dashboardView);
    }
    if (dashboardOpen) {
        dashboardOpen = false;
        dashboardLease?.release?.();
        dashboardLease = null;
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-zones:dashboard', open: false })); } catch (_) {}
        try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-zones:dashboard' })); } catch (_) {}
    }
    updateDebugRenderLoop();
    refreshOverlayVisibility();
}

function showZoneBanner(payload) {
    if (!payload) return;
    if (isNativeMapOrCreatorOpen()) return;

    if (!ensureOverlayView() || !overlayReady) {
        pendingBannerPayload = payload;
        return;
    }

    if (bannerHideTimer) {
        clearTimeout(bannerHideTimer);
        bannerHideTimer = null;
    }

    bannerActive = true;
    refreshOverlayVisibility();

    if (payload.soundEvent) {
        playZoneBannerAudio(payload.soundEvent);
    }

    Web.emit(overlayView, 'viccs:zones:banner:show', payload);

    const dur = Math.max(1500, Math.min(15000, Number(payload.durationMs) || 4500));
    bannerHideTimer = setTimeout(() => {
        bannerHideTimer = null;
        bannerActive = false;
        if (overlayView >= 0 && overlayReady) {
            Web.emit(overlayView, 'viccs:zones:banner:hide', {});
        }
        refreshOverlayVisibility();
    }, dur + 550);
}

function registerShortcuts() {
    while (shortcutDisposers.length > 0) {
        const dispose = shortcutDisposers.pop();
        try { if (typeof dispose === 'function') dispose(); } catch (_) {}
    }

    const escDispose = Hmp.input.shortcuts.register({
        resource: RESOURCE_NAME,
        id: 'poly-esc-close',
        key: 'escape',
        state: 'down',
        priority: 72,
        when: () => dashboardOpen,
        handler: () => {
            if (flyModeActive) {
                setFlyMode(false);
            } else if (drawModeActive) {
                setDrawMode(false);
            } else {
                closeDashboard(true);
            }
        },
    });
    if (typeof escDispose === 'function') shortcutDisposers.push(escDispose);

    const flyReturnDispose = Hmp.input.shortcuts.register({
        resource: RESOURCE_NAME,
        id: 'poly-fly-return-dashboard',
        key: 'tab',
        state: 'down',
        priority: 67,
        when: () => dashboardOpen && flyModeActive,
        handler: () => {
            setFlyMode(false);
        },
    });
    if (typeof flyReturnDispose === 'function') shortcutDisposers.push(flyReturnDispose);

    const flyToggleNodesDispose = Hmp.input.shortcuts.register({
        resource: RESOURCE_NAME,
        id: 'poly-fly-toggle-nodes',
        key: 'n',
        state: 'down',
        priority: 64,
        when: () => dashboardOpen && flyModeActive,
        handler: () => {
            nodesInspectorActive = !nodesInspectorActive;
            if (!nodesInspectorActive) currentProceduralNodes = [];
            Events.emitServer('viccs:zones:setNodesInspector', JSON.stringify({ enabled: nodesInspectorActive }));
            if (dashboardView >= 0 && dashboardReady) {
                Web.emit(dashboardView, 'viccs:zones:nodesInspectorState', { enabled: nodesInspectorActive });
            }
            updateDebugRenderLoop();
            refreshOverlayVisibility();
        },
    });
    if (typeof flyToggleNodesDispose === 'function') shortcutDisposers.push(flyToggleNodesDispose);

    const aimAddDispose = Hmp.input.shortcuts.register({
        resource: RESOURCE_NAME,
        id: 'poly-draw-aim-point',
        key: 'e',
        state: 'down',
        priority: 65,
        when: () => dashboardOpen && drawModeActive,
        handler: () => {
            const pt = Debug.sampleAimWorldPoint ? Debug.sampleAimWorldPoint(25000) : getLocalPlayerPoint();
            if (pt && dashboardView >= 0 && dashboardReady) {
                Web.emit(dashboardView, 'viccs:zones:sampledPoint', { source: 'aim', point: pt });
            }
        },
    });
    if (typeof aimAddDispose === 'function') shortcutDisposers.push(aimAddDispose);

    const playerAddDispose = Hmp.input.shortcuts.register({
        resource: RESOURCE_NAME,
        id: 'poly-draw-player-point',
        key: 'p',
        state: 'down',
        priority: 65,
        when: () => dashboardOpen && drawModeActive,
        handler: () => {
            const pt = getLocalPlayerPoint();
            if (pt && dashboardView >= 0 && dashboardReady) {
                Web.emit(dashboardView, 'viccs:zones:sampledPoint', { source: 'player', point: pt });
            }
        },
    });
    if (typeof playerAddDispose === 'function') shortcutDisposers.push(playerAddDispose);

    const undoDispose = Hmp.input.shortcuts.register({
        resource: RESOURCE_NAME,
        id: 'poly-draw-undo',
        key: 'z',
        state: 'down',
        priority: 65,
        when: () => dashboardOpen && drawModeActive,
        handler: () => {
            if (dashboardView >= 0 && dashboardReady) {
                Web.emit(dashboardView, 'viccs:zones:undoPoint', {});
            }
        },
    });
    if (typeof undoDispose === 'function') shortcutDisposers.push(undoDispose);

    const focusToggleDispose = Hmp.input.shortcuts.register({
        resource: RESOURCE_NAME,
        id: 'poly-draw-return-dashboard',
        key: 'tab',
        state: 'down',
        priority: 66,
        when: () => dashboardOpen && drawModeActive,
        handler: () => {
            setDrawMode(false);
        },
    });
    if (typeof focusToggleDispose === 'function') shortcutDisposers.push(focusToggleDispose);
}

function startFloorHintPolling() {
    if (floorPollTimer) clearInterval(floorPollTimer);
    floorPollTimer = setInterval(() => {
        const pos = getLocalPlayerPoint();
        if (!pos || !Debug.readCurrentFloorId) return;
        const floor = Debug.readCurrentFloorId(pos.z);
        if (floor !== lastReportedFloor) {
            lastReportedFloor = floor;
            Events.emitServer('viccs:zones:floorHint', JSON.stringify({ floorId: floor }));
        }
    }, 900);
}

Events.on('viccs:zones:openDashboard', (raw) => {
    openDashboard(parseJsonSafe(raw, {}));
});

Events.on('viccs:zones:dashboard:sync', (raw) => {
    if (dashboardView >= 0 && dashboardReady) {
        Web.emit(dashboardView, 'viccs:zones:dashboard:sync', parseJsonSafe(raw, {}));
    }
});

Events.on('viccs:zones:dashboard:feedback', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (dashboardView >= 0 && dashboardReady) {
        Web.emit(dashboardView, 'viccs:zones:dashboard:feedback', data);
    }
});

Events.on('viccs:zones:showBanner', (raw) => {
    showZoneBanner(parseJsonSafe(raw, null));
});

Events.on('viccs:zones:groundTraceRequest', (raw) => {
    const req = parseJsonSafe(raw, {});
    const points = Array.isArray(req.points) ? req.points : [];
    const zValues = points.map((pt) => {
        if (!pt || !Number.isFinite(Number(pt.x)) || !Number.isFinite(Number(pt.y))) return null;
        const startZ = Number.isFinite(Number(pt.z)) ? Number(pt.z) : 15000;
        const endZ = Number.isFinite(Number(pt.endZ)) ? Number(pt.endZ) : (startZ - 30000);
        return Debug.traceGroundZAt ? Debug.traceGroundZAt(pt.x, pt.y, startZ, endZ) : null;
    });
    Events.emitServer('viccs:zones:groundTraceResult', JSON.stringify({
        requestId: req.requestId || '',
        zValues,
    }));
});

Events.on('viccs:zones:enforceNoFly', () => {
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.dismount === 'function') {
            LocalPlayer.dismount();
        }
    } catch (_) {}
});

Events.on('viccs:zones:nodesSnapshot', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (data.enabled === false) {
        currentProceduralNodes = [];
    } else {
        currentProceduralNodes = Array.isArray(data.nodes) ? data.nodes : [];
    }
    if (dashboardOpen && dashboardView >= 0 && dashboardReady) {
        Web.emit(dashboardView, 'viccs:zones:nodesSnapshot', {
            ts: data.ts || Date.now(),
            count: currentProceduralNodes.length,
        });
    }
});

Events.on('viccs:zones:nodesInspectorState', (raw) => {
    const data = parseJsonSafe(raw, {});
    nodesInspectorActive = Boolean(data.enabled);
    if (!nodesInspectorActive) currentProceduralNodes = [];
    ensureOverlayView();
    if (dashboardOpen && dashboardView >= 0 && dashboardReady) {
        Web.emit(dashboardView, 'viccs:zones:nodesInspectorState', { enabled: nodesInspectorActive });
    }
    updateDebugRenderLoop();
    refreshOverlayVisibility();
});

Events.on('worldReady', () => {
    if (flyModeActive) {
        flyModeActive = false;
        flyPos = null;
        if (flyTimer) {
            clearInterval(flyTimer);
            flyTimer = null;
        }
        try { LocalPlayer?.setCollision?.(true); } catch (_) {}
        setFlyLocallyHidden(false);
        setFlyProtected(false);
        try { Events.emitServer('viccs:zones:flyMode', JSON.stringify({ enabled: false, immediate: true })); } catch (_) {}
    } else {
        setFlyLocallyHidden(false);
    }
    ensureOverlayView();
    ensureDashboardView();
    registerShortcuts();
    startFloorHintPolling();
    setTimeout(refreshOverlayVisibility, 250);
});

Events.on('viccs:theme:changed', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (!data?.house) return;
    currentHouseTheme = String(data.house).toLowerCase();
    if (overlayView >= 0 && overlayReady) Web.emit(overlayView, 'viccs:zones:theme', { house: currentHouseTheme });
    if (dashboardView >= 0 && dashboardReady) Web.emit(dashboardView, 'viccs:zones:theme', { house: currentHouseTheme });
});

Events.on('worldReady', () => {
    ensureOverlayView();
    ensureDashboardView();
    registerShortcuts();
    startFloorHintPolling();
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    while (shortcutDisposers.length > 0) {
        const dispose = shortcutDisposers.pop();
        try { if (typeof dispose === 'function') dispose(); } catch (_) {}
    }
    if (bannerHideTimer) clearTimeout(bannerHideTimer);
    if (debugRenderTimer) clearInterval(debugRenderTimer);
    if (floorPollTimer) clearInterval(floorPollTimer);
    if (flyTimer) clearInterval(flyTimer);
    stopFlyLandingGuard();
    bannerHideTimer = null;
    debugRenderTimer = null;
    floorPollTimer = null;
    flyTimer = null;
    stopZoneBannerAudio();
    closeDashboard(true);
    try { LocalPlayer?.setCollision?.(true); } catch (_) {}
    setFlyLocallyHidden(false);
    setFlyProtected(false);
    if (overlayView >= 0) Web.destroyView(overlayView);
    if (dashboardView >= 0) Web.destroyView(dashboardView);
    overlayView = -1;
    dashboardView = -1;
    overlayReady = false;
    dashboardReady = false;
});

registerShortcuts();

