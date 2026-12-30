// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Admin & Moderation Client Bridge (V8 + CEF)
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const Hmp = Imports.get('hmp-lib');

const PANEL_URL = 'fw://resources/viccs-admin/ui/panel/index.html';
const WALL_URL = 'fw://resources/viccs-admin/ui/wall/index.html';
const LEASE_OWNER = { resource: 'viccs-admin', id: 'panel' };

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

let coordsTimer = null;
let staffState = {
    allowed: false,
    coordsRefreshMs: 250,
    raycastRangeCm: 15000,
    shortcut: { enabled: true, key: 'f4', priority: 45 },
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
    } catch (_) {}
    try {
        Game?.notify?.(text);
    } catch (_) {}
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
    } catch (_) {}
}

function restoreAllVitalsLocal() {
    try {
        LocalPlayer?.resetFall?.();
    } catch (_) {}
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
    } catch (_) {}
}

function maintainGodVitals() {
    if (!godActive) return;
    applyProtectionState();
    try {
        const si = typeof LocalPlayer !== 'undefined' ? LocalPlayer?.stateInfo : null;
        si?.setInfiniteStamina?.(true);
        si?.setInfiniteMana?.(true);
    } catch (_) {}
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
    } catch (_) {}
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
        try { Events.emitServer('viccs:core:noclipLanded', '{}'); } catch (_) {}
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
        } catch (_) {}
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
    } catch (_) {}
    try {
        const ctrl = LocalPlayer?.getControlRotation?.();
        return {
            yaw: Number(ctrl?.yaw) || 0,
            pitch: Number(ctrl?.pitch) || 0,
        };
    } catch (_) {}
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

function enableNoClip(cmd) {
    let current = null;
    try {
        current = LocalPlayer?.getPosition?.();
    } catch (_) {}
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

    try { LocalPlayer?.setCollision?.(false); } catch (_) {}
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
        try { LocalPlayer?.resetFall?.(); } catch (_) {}
    }
    try { LocalPlayer?.setCollision?.(true); } catch (_) {}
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
    } catch (_) {}
    try {
        localPos = LocalPlayer?.getPosition?.() || null;
    } catch (_) {}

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

    try { playerPos = LocalPlayer?.getPosition?.() || null; } catch (_) {}
    try { playerRot = LocalPlayer?.getRotation?.() || LocalPlayer?.getControlRotation?.() || null; } catch (_) {}
    try {
        if (typeof Blips !== 'undefined' && typeof Blips.waypoint === 'function') {
            waypoint = Blips.waypoint() || null;
        }
    } catch (_) {}
    try {
        const cap = Camera?.capture?.();
        if (cap?.position && cap?.rotation) {
            camera = { position: cap.position, rotation: cap.rotation };
        }
    } catch (_) {}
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
    } catch (_) {}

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
        try { Events.emit('viccs:ui:nativeMenu:toggle', '{}'); } catch (_) {}
    });

    Web.on(panelView, 'action', (raw) => {
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:admin:action', payload);
    });

    return true;
}

function openPanel(data) {
    if (!ensurePanelView() || !panelReady) {
        pendingPanelData = data;
        return;
    }
    if (!panelOpen) {
        panelLease = Hmp.input.controls.acquire(LEASE_OWNER);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-admin:panel', open: true })); } catch (_) {}
        Web.showView(panelView);
        Web.focusView(panelView);
        panelOpen = true;
        startCoordsLoop();
    }
    Web.emit(panelView, 'viccs:admin:open', data || {});
}

function closePanel(notifyServer = false) {
    stopCoordsLoop();
    pendingPanelData = null;
    if (panelView >= 0) {
        try { Web.focusView(panelView, false); } catch (_) {}
        if (panelReady) Web.emit(panelView, 'viccs:admin:close', {});
        Web.hideView(panelView);
    }
    if (panelOpen) {
        panelOpen = false;
        panelLease?.release();
        panelLease = null;
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-admin:panel', open: false })); } catch (_) {}
        try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-admin:panel' })); } catch (_) {}
        if (notifyServer) {
            Events.emitServer('viccs:admin:closed', '{}');
        }
    }
}

function registerShortcuts() {
    while (shortcutDisposers.length > 0) {
        const dispose = shortcutDisposers.pop();
        try {
            if (typeof dispose === 'function') dispose();
        } catch (_) {}
    }

    if (staffState.allowed && staffState.shortcut?.enabled !== false) {
        const key = String(staffState.shortcut?.key || 'f4').trim().toLowerCase() || 'f4';
        const toggleDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-admin',
            id: 'staff-panel-toggle',
            key,
            state: 'down',
            priority: Number(staffState.shortcut?.priority) || 45,
            when: () => staffState.allowed && (!Hmp.input.controls.held() || panelOpen),
            handler: () => {
                Events.emitServer('viccs:admin:toggle', '{}');
            },
        });
        if (typeof toggleDispose === 'function') shortcutDisposers.push(toggleDispose);
    }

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
}

Events.on('viccs:admin:permissions', (raw) => {
    const next = parseJsonSafe(raw, {});
    staffState = {
        ...staffState,
        ...next,
        allowed: Boolean(next.allowed),
    };
    if (!staffState.allowed) {
        setGodMode(false);
        disableNoClip();
        setWallLinesState({ enabled: false });
        closePanel(false);
    }
    registerShortcuts();
});

Events.on('viccs:admin:open', (raw) => openPanel(parseJsonSafe(raw, {})));
Events.on('viccs:admin:close', () => closePanel(false));
Events.on('viccs:ui:nativeMenu:closeCustom', () => closePanel(true));

Events.on('viccs:admin:players', (raw) => {
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:players', parseJsonSafe(raw, {}));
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
    if (panelOpen && panelView >= 0 && panelReady) {
        Web.emit(panelView, 'viccs:admin:feedback', data);
    } else if (data?.message) {
        notifyClient(data.message, data.ok === false ? 'error' : 'inform', 'Painel Admin');
    }
});

Events.on('viccs:admin:god', (raw) => {
    const cmd = parseJsonSafe(raw, { enabled: false });
    setGodMode(cmd.enabled === true, cmd.maintainMs);
});

Events.on('viccs:admin:revive', () => {
    restoreAllVitalsLocal();
});

Events.on('viccs:admin:noclip', (raw) => {
    const cmd = parseJsonSafe(raw, { enabled: false });
    if (cmd.enabled) enableNoClip(cmd);
    else disableNoClip();
});

Events.on('viccs:admin:noclip:syncPosition', (raw) => {
    const pos = parseJsonSafe(raw, null);
    if (noclipActive && pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)) && Number.isFinite(Number(pos.z))) {
        noclipPos = { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) };
    }
});

Events.on('viccs:admin:wall:state', (raw) => {
    setWallLinesState(parseJsonSafe(raw, { enabled: false }));
});

Events.on('viccs:admin:wall:data', (raw) => {
    const data = parseJsonSafe(raw, { targets: [] });
    wallTargets = Array.isArray(data.targets) ? data.targets : [];
});

Events.on('viccs:theme:changed', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (panelView >= 0 && panelReady && data?.house) {
        Web.emit(panelView, 'viccs:admin:theme', { house: data.house });
    }
});

Events.on('worldReady', () => {
    if (noclipActive) {
        disableNoClip();
    } else {
        setLocallyHidden(false);
    }
    closePanel(false);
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
        } catch (_) {}
    }
    setGodMode(false);
    disableNoClip();
    stopLandingProtection();
    setWallLinesState({ enabled: false });
    closePanel(false);
    if (panelView >= 0) Web.destroyView(panelView);
    if (wallView >= 0) Web.destroyView(wallView);
    panelView = -1;
    wallView = -1;
    panelReady = false;
    wallReady = false;
});

registerShortcuts();

