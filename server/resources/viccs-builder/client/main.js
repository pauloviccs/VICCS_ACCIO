// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Client Entry Point (Studio + Gizmo + Aim)
// Arquivo: client/main.js
// Descrição: Coordena Studio CEF, Overlay 3D Gizmo, Noclip de
//            construção 90Hz com input isolado, arrasto 3D com
//            fallback em ângulo raso, snap estilo HL e diálogo.
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-builder';
const Hmp = Imports.get('hmp-lib');
const GizmoMath = globalThis.ViccsBuilderGizmoMath || {};
const GizmoRenderer = globalThis.__viccsBuilderGizmo || {};
const DialogueClientMod = globalThis.__viccsBuilderDialogueClient || {};
const ShopClientMod = globalThis.__viccsBuilderShopClient || {};

const STUDIO_URL = 'fw://resources/viccs-builder/ui/studio/index.html';
const OVERLAY_URL = 'fw://resources/viccs-builder/ui/overlay.html';
const LEASE_OWNER = { resource: RESOURCE_NAME, id: 'studio' };

let studioView = -1;
let overlayView = -1;
let studioReady = false;
let overlayReady = false;

let studioOpen = false;
let interactionMode = 'panel'; // 'panel' | 'aim' | 'gizmo'
let gizmoMode = 'translate'; // 'translate' | 'rotate' | 'scale'
let gizmoSpace = 'world'; // 'world' | 'local'
let flyModeActive = false;
let snapEnabled = true;
let aimYawOffset = 0;

let currentLease = null;
let currentSnapshot = null;
let selectedProp = null;
let selectedNpc = null;
let dragSession = null;

function setBuilderNametagsSuppressed(suppressed) {
    try {
        Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-builder:panel', open: Boolean(suppressed) }));
    } catch (_) { }
    try {
        if (typeof Nametags !== 'undefined' && typeof Nametags.setVisible === 'function') {
            Nametags.setVisible(!suppressed);
        }
    } catch (_) { }
}

function getActiveSelection() {
    if (selectedProp) {
        return {
            kind: 'prop',
            id: selectedProp.propId,
            label: selectedProp.label || selectedProp.catalogId || selectedProp.propId,
            position: selectedProp.position || { x: 0, y: 0, z: 0 },
            rotation: selectedProp.rotation || { pitch: 0, yaw: 0, roll: 0 },
            scale: selectedProp.scale || { x: 1, y: 1, z: 1 },
            rawProp: selectedProp,
        };
    }
    if (selectedNpc) {
        const s = Math.max(0.25, Math.min(4, Number(selectedNpc.scale || 1)));
        return {
            kind: 'npc',
            id: selectedNpc.npcId,
            label: selectedNpc.title ? `${selectedNpc.name} (${selectedNpc.title})` : (selectedNpc.name || selectedNpc.npcId),
            position: selectedNpc.position || { x: 0, y: 0, z: 0 },
            rotation: { pitch: 0, yaw: Number(selectedNpc.yaw || 0), roll: 0 },
            scale: { x: s, y: s, z: s },
            rawNpc: selectedNpc,
        };
    }
    return null;
}

function getGizmoPivot(active) {
    if (!active?.position) return { x: 0, y: 0, z: 0 };
    if (active.kind === 'npc') {
        const spec = GizmoRenderer.buildNpcBoundsSpec?.(active.rawNpc || active);
        const pz = spec?.pivotOffsetZ ?? (90 * Math.max(0.25, Number(active.scale?.x || 1)));
        return {
            x: Number(active.position.x),
            y: Number(active.position.y),
            z: Number(active.position.z) + pz,
        };
    }
    if (active.kind === 'prop') {
        const spec = GizmoRenderer.buildPropBoundsSpec?.(active.rawProp || active);
        if (spec && GizmoMath.computeBoxCorners) {
            const box = GizmoMath.computeBoxCorners(
                active.position,
                spec.extent,
                active.rotation || {},
                spec.offset,
                active.scale || { x: 1, y: 1, z: 1 },
            );
            if (box?.center) return box.center;
        }
    }
    return { ...active.position };
}

function applySelectionPosition(active, pos) {
    if (!active || !pos) return;
    if (active.kind === 'prop' && selectedProp) {
        selectedProp.position = pos;
    } else if (active.kind === 'npc' && selectedNpc) {
        selectedNpc.position = pos;
    }
}

function applySelectionRotation(active, rot) {
    if (!active || !rot) return;
    if (active.kind === 'prop' && selectedProp) {
        selectedProp.rotation = rot;
    } else if (active.kind === 'npc' && selectedNpc) {
        selectedNpc.yaw = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(Number(rot.yaw || 0)) : Number(rot.yaw || 0);
    }
}

function applySelectionScale(active, scl) {
    if (!active || !scl) return;
    if (active.kind === 'prop' && selectedProp) {
        selectedProp.scale = scl;
    } else if (active.kind === 'npc' && selectedNpc) {
        const avg = Number(scl.x ?? scl.z ?? scl.y ?? 1);
        selectedNpc.scale = Math.max(0.25, Math.min(4, Math.round(avg * 100) / 100));
    }
}

function syncSelectionToStudio(active) {
    if (!active) return;
    if (active.kind === 'prop' && selectedProp) {
        emitView(studioView, 'viccs:builder:ui:selectedProp', { prop: selectedProp });
    } else if (active.kind === 'npc' && selectedNpc) {
        emitView(studioView, 'viccs:builder:ui:selectedNpc', { npc: selectedNpc });
    }
}

let lastAimPoint = null;
let renderTimer = null;
let flyTimer = null;
let flyLandingTimer = null;
let flyPos = null;
let flyLastTick = 0;
let flySpeed = 3800;
let pendingTheme = 'gryffindor';
let lastTransformSentAt = 0;
let hoveredHandle = null;
let cameraHoldActive = false;
const overlayHeldKeys = new Set();
const swallowedFlyKeys = new Set();

const freeCam = {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    pitch: 0,
    yaw: 0,
    fov: 75,
};

const FLY_SWALLOW_KEYS = ['w', 'a', 's', 'd', 'space', 'c', 'e', 'q'];

const dialogueCtrl = DialogueClientMod.createDialogueController
    ? DialogueClientMod.createDialogueController({ Hmp, events: Events })
    : null;
const shopCtrl = ShopClientMod.createShopController
    ? ShopClientMod.createShopController({ Hmp, events: Events })
    : null;

function safeParse(raw) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return {};
    try {
        return JSON.parse(raw);
    } catch (_) {
        return {};
    }
}

function emitView(viewId, eventName, payload) {
    if (viewId < 0 || typeof Web?.emit !== 'function') return;
    try {
        Web.emit(viewId, eventName, payload || {});
    } catch (_) { }
}

let boundOverlayView = -1;
let boundStudioView = -1;

function attachOverlayViewListeners(targetView) {
    if (targetView < 0 || boundOverlayView === targetView) return;
    if (typeof Web === 'undefined' || typeof Web.on !== 'function') return;
    boundOverlayView = targetView;

    Web.on(targetView, 'viccs:builder:overlay:ready', () => {
        overlayReady = true;
        emitView(overlayView, 'viccs:builder:theme', { theme: pendingTheme });
        emitOverlayState();
    });
    Web.on(targetView, 'viccs:builder:ui:setMode', (raw) => {
        const p = safeParse(raw);
        if (p.mode) applyMode(p.mode);
    });
    Web.on(targetView, 'viccs:builder:overlay:hover', (raw) => {
        hoveredHandle = safeParse(raw)?.handleId || null;
    });
    Web.on(targetView, 'viccs:builder:overlay:dragStart', (raw) => handleOverlayDragStart(safeParse(raw)));
    Web.on(targetView, 'viccs:builder:overlay:dragMove', (raw) => handleOverlayDragMove(safeParse(raw)));
    Web.on(targetView, 'viccs:builder:overlay:dragEnd', () => handleOverlayDragEnd());
    Web.on(targetView, 'viccs:builder:overlay:flyKeys', (raw) => {
        const list = safeParse(raw)?.keys;
        overlayHeldKeys.clear();
        if (Array.isArray(list)) {
            for (const k of list) overlayHeldKeys.add(String(k).toLowerCase());
        }
    });
    Web.on(targetView, 'viccs:builder:overlay:cameraHold', (raw) => {
        setCameraHold(Boolean(safeParse(raw)?.active));
    });
    Web.on(targetView, 'viccs:builder:overlay:wheel', (raw) => {
        const p = safeParse(raw);
        const dir = Number(p?.deltaY || 0) < 0 ? 1 : -1;
        if (interactionMode === 'aim' && !lastAimPoint?.target && currentSnapshot?.activeCatalogItem && !p?.shiftKey) {
            aimYawOffset = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(aimYawOffset + dir * 15) : (aimYawOffset + dir * 15);
            emitOverlayState();
            return;
        }
        if (flyModeActive) {
            const mult = dir > 0 ? 1.2 : 0.84;
            flySpeed = Math.round(Math.max(200, Math.min(12000, flySpeed * mult)));
            emitOverlayState();
        }
    });
    Web.on(targetView, 'viccs:builder:overlay:hotkey', (raw) => {
        handleOverlayHotkey(safeParse(raw)?.key);
    });
}

function attachStudioViewListeners(targetView) {
    if (targetView < 0 || boundStudioView === targetView) return;
    if (typeof Web === 'undefined' || typeof Web.on !== 'function') return;
    boundStudioView = targetView;

    Web.on(targetView, 'viccs:builder:studio:ready', () => {
        studioReady = true;
        if (currentSnapshot) emitView(studioView, 'viccs:builder:studio:data', currentSnapshot);
        emitView(studioView, 'viccs:builder:theme', { theme: pendingTheme });
    });
    Web.on(targetView, 'viccs:builder:ui:close', () => closeStudio());
    Web.on(targetView, 'viccs:builder:ui:setMode', (raw) => {
        const p = safeParse(raw);
        if (p.mode) applyMode(p.mode);
    });
    Web.on(targetView, 'viccs:builder:ui:setGizmo', (raw) => {
        const p = safeParse(raw);
        if (p.gizmoMode) gizmoMode = p.gizmoMode;
        if (p.gizmoSpace) gizmoSpace = p.gizmoSpace;
        emitOverlayState();
    });
    Web.on(targetView, 'viccs:builder:ui:toggleFly', (raw) => {
        const p = safeParse(raw);
        setFlyMode(p.enabled ?? !flyModeActive);
        if (flyModeActive && interactionMode === 'panel') {
            applyMode('aim');
        }
    });
    Web.on(targetView, 'viccs:builder:ui:selectProp', (raw) => {
        const p = safeParse(raw);
        selectedProp = (currentSnapshot?.props || []).find((x) => x.propId === p.propId) || p.prop || null;
        if (selectedProp) selectedNpc = null;
        if (p.openGizmo && selectedProp) applyMode('gizmo');
        else emitOverlayState();
    });
    Web.on(targetView, 'viccs:builder:ui:selectNpc', (raw) => {
        const p = safeParse(raw);
        selectedNpc = (currentSnapshot?.npcs || []).find((x) => x.npcId === p.npcId) || p.npc || null;
        if (selectedNpc) selectedProp = null;
        if (p.openGizmo && selectedNpc) applyMode('gizmo');
        else emitOverlayState();
    });
    Web.on(targetView, 'viccs:builder:ui:selectCatalog', (raw) => {
        if (!currentSnapshot) currentSnapshot = {};
        currentSnapshot.activeCatalogItem = safeParse(raw);
        aimYawOffset = 0;
    });
    Web.on(targetView, 'viccs:builder:ui:placeAim', (raw) => {
        const p = safeParse(raw);
        const point = GizmoRenderer.sampleAimWorldPoint?.(12000, currentSnapshot?.props || [], currentSnapshot?.npcs || []) || lastAimPoint || LocalPlayer?.getPosition?.();
        if (!point) return;
        const previewYaw = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(Number(point.yaw || 0) + aimYawOffset) : Number(point.yaw || 0) + aimYawOffset;
        const boundsSpec = GizmoRenderer.buildPropBoundsSpec?.({ model: p.model, label: p.label, catalogId: p.catalogId }) || null;
        Events.emitServer('viccs:builder:prop:place', JSON.stringify({
            catalogId: p.catalogId,
            model: p.model,
            label: p.label,
            position: { x: point.x, y: point.y, z: point.z },
            rotation: { pitch: 0, yaw: previewYaw, roll: 0 },
            bounds: boundsSpec,
        }));
    });
    Web.on(targetView, 'viccs:builder:ui:snapGround', () => snapSelectedToGround());
    Web.on(targetView, 'viccs:builder:ui:captureMyPose', (raw) => {
        const p = safeParse(raw);
        const pos = LocalPlayer?.getPosition?.();
        const rot = LocalPlayer?.getRotation?.() || LocalPlayer?.getControlRotation?.();
        if (!pos) return;
        const gz = GizmoRenderer.traceGroundZAt?.(pos.x, pos.y, pos.z);
        emitView(studioView, 'viccs:builder:ui:myPose', {
            position: {
                x: Math.round(pos.x * 100) / 100,
                y: Math.round(pos.y * 100) / 100,
                z: Math.round((Number.isFinite(gz) ? gz : pos.z) * 100) / 100,
            },
            yaw: Math.round((Number(rot?.yaw || 0)) * 10) / 10,
            forWaypoint: Boolean(p?.forWaypoint),
        });
    });

    // Forward direto para o servidor
    for (const evName of [
        'catalog:query', 'anim:query', 'items:query', 'fx:preview',
        'prop:place', 'prop:transform',
        'prop:commit', 'prop:remove', 'prop:duplicate', 'prop:undo',
        'prop:redo', 'prop:probe', 'levelObject:claim', 'levelObject:hide',
        'levelObject:restore', 'npc:save', 'npc:transform', 'npc:commit',
        'npc:remove', 'npc:previewAnim', 'npc:captureLook', 'dialogue:save',
        'dialogue:remove', 'dialogue:test', 'shop:save', 'shop:remove', 'shop:test',
        'export', 'studio:refresh',
    ]) {
        Web.on(targetView, `viccs:builder:${evName}`, (raw) => {
            Events.emitServer(`viccs:builder:${evName}`, typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
        });
    }
}

function ensureViews() {
    if (typeof Web === 'undefined' || typeof Web.createView !== 'function') return;
    if (overlayView < 0) {
        overlayView = Web.createView(OVERLAY_URL, { visible: false, focus: false, zIndex: 215 });
        attachOverlayViewListeners(overlayView);
    }
    if (studioView < 0) {
        studioView = Web.createView(STUDIO_URL, { visible: false, focus: false, zIndex: 230 });
        attachStudioViewListeners(studioView);
    }
}

function acquireControls() {
    if (!currentLease && Hmp?.input?.controls?.acquire) {
        try {
            currentLease = Hmp.input.controls.acquire(LEASE_OWNER);
        } catch (_) { }
    }
}

function releaseControls() {
    if (currentLease) {
        try { currentLease.release(); } catch (_) { }
        currentLease = null;
    }
    try { LocalPlayer?.restorePlayerInput?.(); } catch (_) { }
}

function setSwallowedFlyKeys(active) {
    const wants = Boolean(active);
    for (const k of FLY_SWALLOW_KEYS) {
        const has = swallowedFlyKeys.has(k);
        if (wants && !has) {
            try {
                if (typeof Game?.setKeySwallowed === 'function') {
                    Game.setKeySwallowed(k, true);
                    swallowedFlyKeys.add(k);
                }
            } catch (_) { }
        } else if (!wants && has) {
            try {
                if (typeof Game?.setKeySwallowed === 'function') {
                    Game.setKeySwallowed(k, false);
                }
            } catch (_) { }
            swallowedFlyKeys.delete(k);
        }
    }
}

function syncFlyInputSwallow() {
    const needSwallow = Boolean(
        studioOpen
        && (interactionMode === 'aim' ? flyModeActive : (interactionMode === 'gizmo' && cameraHoldActive)),
    );
    setSwallowedFlyKeys(needSwallow);
}

function setMouseLookSwallow(enabled) {
    try {
        if (typeof Game !== 'undefined' && typeof Game.setKeySwallowed === 'function') {
            Game.setKeySwallowed('mouse2', Boolean(enabled));
        }
    } catch (_) { }
}

function ensureFreeCamActive() {
    if (freeCam.active) return true;
    if (typeof Camera === 'undefined' || typeof Camera.activate !== 'function' || typeof Camera.setPose !== 'function') {
        return false;
    }
    try {
        const cap = Camera.capture?.();
        const pos = cap?.position || flyPos || LocalPlayer?.getPosition?.();
        const rot = cap?.rotation || LocalPlayer?.getControlRotation?.() || LocalPlayer?.getRotation?.();
        if (!pos) return false;
        freeCam.x = Number(pos.x || 0);
        freeCam.y = Number(pos.y || 0);
        freeCam.z = Number(pos.z || 0) + (cap?.position ? 0 : 145);
        freeCam.pitch = Math.max(-89, Math.min(89, Number(rot?.pitch || 0)));
        freeCam.yaw = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(Number(rot?.yaw || 0)) : Number(rot?.yaw || 0);
        freeCam.fov = Number(cap?.lens?.fov || cap?.fov || 75);

        Camera.activate(
            {
                position: { x: freeCam.x, y: freeCam.y, z: freeCam.z },
                rotation: { pitch: freeCam.pitch, yaw: freeCam.yaw, roll: 0 },
                lens: { fov: freeCam.fov },
            },
            { duration: 0, curve: 'linear' },
        );
        try { Camera.getLookInput?.(); } catch (_) { }
        freeCam.active = true;
        return true;
    } catch (_) {
        freeCam.active = false;
        return false;
    }
}

function releaseFreeCam(durationSec = 0.14) {
    if (!freeCam.active) return;
    freeCam.active = false;
    try {
        if (Number.isFinite(freeCam.yaw) && typeof LocalPlayer?.setRotation === 'function') {
            LocalPlayer.setRotation(freeCam.yaw);
        }
    } catch (_) { }
    try {
        if (typeof Camera !== 'undefined') {
            try { Camera.clearLookAt?.(); } catch (_) { }
            if (typeof Camera.restore === 'function') {
                if (durationSec > 0) Camera.restore({ duration: durationSec, curve: 'easeInOut' });
                else Camera.restore();
            }
        }
    } catch (_) { }
}

function syncFlightCameraTick() {
    if (!studioOpen) return;
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0.004, (now - flyLastTick) / 1000));
    flyLastTick = now;

    if (cameraHoldActive && (now - cameraHoldStartedAt > 50)) {
        try {
            if (typeof Key !== 'undefined' && typeof Key.isDown === 'function' && !Key.isDown('mouse2')) {
                setCameraHold(false);
                return;
            }
        } catch (_) { }
    }

    const canSteerLook = Boolean(
        (flyModeActive && interactionMode === 'aim')
        || (interactionMode === 'gizmo' && cameraHoldActive),
    );

    if (canSteerLook && ensureFreeCamActive()) {
        try {
            const look = Camera?.getLookInput?.();
            if (look) {
                const dyaw = Number(look.yaw || 0);
                const dpitch = Number(look.pitch || 0);
                if (Math.abs(dyaw) > 1e-4 || Math.abs(dpitch) > 1e-4) {
                    freeCam.yaw = GizmoMath.normalizeAngle
                        ? GizmoMath.normalizeAngle(freeCam.yaw + dyaw)
                        : (freeCam.yaw + dyaw);
                    freeCam.pitch = Math.max(-89, Math.min(89, freeCam.pitch + dpitch));
                }
            }
        } catch (_) { }
    } else if (freeCam.active) {
        // Drena deltas acumulados enquanto cursor esteve solto
        try { Camera?.getLookInput?.(); } catch (_) { }
    }

    if (flyModeActive && (interactionMode === 'aim' || interactionMode === 'gizmo')) {
        const camPose = freeCam.active
            ? { pitch: freeCam.pitch, yaw: freeCam.yaw, roll: 0 }
            : GizmoRenderer.getCameraPose?.();
        const fallbackRot = !camPose ? (LocalPlayer?.getControlRotation?.() || LocalPlayer?.getRotation?.()) : null;
        const activeCamRot = camPose || (fallbackRot ? {
            pitch: Number(fallbackRot.pitch || 0),
            yaw: Number(fallbackRot.yaw || 0),
            roll: Number(fallbackRot.roll || 0),
        } : null);

        const basis = (activeCamRot && GizmoMath.buildCameraBasis)
            ? GizmoMath.buildCameraBasis(activeCamRot)
            : null;

        if (basis && flyPos) {
            const keyDown = (k) => {
                const kl = String(k || '').toLowerCase();
                if (overlayHeldKeys.has(kl)) return true;
                try {
                    return typeof Key !== 'undefined' && typeof Key.isDown === 'function' ? Boolean(Key.isDown(kl)) : false;
                } catch (_) {
                    return false;
                }
            };

            let moveX = 0;
            let moveY = 0;
            let moveZ = 0;
            const addVec = (v, mult) => {
                moveX += v.x * mult;
                moveY += v.y * mult;
                moveZ += v.z * mult;
            };

            let externalControlsLocked = false;
            if (interactionMode === 'aim') {
                try { externalControlsLocked = Boolean(Game?.areControlsLocked?.()); } catch (_) { }
            }
            const allowMoveKeys = !isChatTypingActive()
                && !externalControlsLocked
                && (interactionMode === 'aim' || interactionMode === 'gizmo');

            if (allowMoveKeys) {
                if (keyDown('w')) addVec(basis.forward, 1);
                if (keyDown('s')) addVec(basis.forward, -1);
                if (keyDown('d')) addVec(basis.right, 1);
                if (keyDown('a')) addVec(basis.right, -1);
                if (keyDown('space') || keyDown('e')) moveZ += 1;
                if (keyDown('control') || keyDown('ctrl') || keyDown('q') || keyDown('c')) moveZ -= 1;
            }

            const mag = Math.hypot(moveX, moveY, moveZ);
            if (mag > 0.01) {
                let speed = flySpeed;
                if (keyDown('shift')) speed *= 3;
                if (keyDown('alt')) speed *= 0.25;
                flyPos = {
                    x: flyPos.x + (moveX / mag) * speed * dt,
                    y: flyPos.y + (moveY / mag) * speed * dt,
                    z: flyPos.z + (moveZ / mag) * speed * dt,
                };
            }
        }
    }

    if (freeCam.active) {
        if (flyModeActive && flyPos) {
            freeCam.x = flyPos.x;
            freeCam.y = flyPos.y;
            freeCam.z = flyPos.z;
        }
        try {
            Camera?.setPose?.({
                position: { x: freeCam.x, y: freeCam.y, z: freeCam.z },
                rotation: { pitch: freeCam.pitch, yaw: freeCam.yaw, roll: 0 },
            });
        } catch (_) { }
    }

    if (flyModeActive && flyPos) {
        setFlyProtected(true);
        LocalPlayer?.clearVelocity?.();
        LocalPlayer?.resetFall?.();
        LocalPlayer?.setPosition?.(flyPos.x, flyPos.y, flyPos.z);
        if (freeCam.active) {
            try { LocalPlayer?.setRotation?.(freeCam.yaw); } catch (_) { }
        }
    }
}

function refreshCameraFlightTimer() {
    const needTick = Boolean(
        studioOpen
        && (flyModeActive || (interactionMode === 'gizmo' && cameraHoldActive)),
    );
    if (needTick && !flyTimer) {
        flyLastTick = Date.now();
        const tickMs = Math.max(8, Math.min(25, Number(currentSnapshot?.config?.flyMode?.tickMs) || 11));
        flyTimer = setInterval(() => {
            try {
                syncFlightCameraTick();
            } catch (_) {
                setFlyMode(false);
            }
        }, tickMs);
    } else if (!needTick && flyTimer) {
        clearInterval(flyTimer);
        flyTimer = null;
    }
}

function isChatTypingActive() {
    try {
        if (typeof Chat === 'undefined') return false;
        if (typeof Chat.isInputActive === 'function') return Boolean(Chat.isInputActive());
        if (typeof Chat.isTyping === 'function') return Boolean(Chat.isTyping());
        if (typeof Chat.isOpen === 'function') return Boolean(Chat.isOpen());
    } catch (_) { }
    return false;
}

function setFlyProtected(enabled) {
    const next = Boolean(enabled);
    try {
        const si = LocalPlayer?.stateInfo;
        si?.setInvulnerableToDamage?.(next);
        si?.setGodMode?.(next);
        if (next) {
            si?.setHealthRecovery?.(true);
            if (typeof si?.getMaxHealth === 'function' && typeof si?.setHealth === 'function') {
                const maxHp = Number(si.getMaxHealth());
                if (Number.isFinite(maxHp) && maxHp > 0) si.setHealth(maxHp);
            }
        }
    } catch (_) { }
}

function setFlyLocallyHidden(hidden) {
    try {
        LocalPlayer?.setVisibility?.(!hidden);
    } catch (_) { }
}

function stopFlyLandingGuard() {
    const hadLanding = flyLandingTimer !== null;
    if (flyLandingTimer) {
        clearInterval(flyLandingTimer);
        flyLandingTimer = null;
    }
    setFlyProtected(false);
    if (hadLanding && !flyModeActive) {
        try { Events.emitServer('viccs:core:noclipLanded', '{}'); } catch (_) { }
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
        let pos = null;
        try { pos = LocalPlayer?.getPosition?.() || null; } catch (_) { }
        if (pos) {
            stableTicks = lastZ !== null && Math.abs(Number(pos.z) - lastZ) < 2 ? stableTicks + 1 : 0;
            lastZ = Number(pos.z);
        }
        if (stableTicks >= 8 || elapsed >= 12000) {
            stopFlyLandingGuard();
            try { Events.emitServer('viccs:builder:flyMode', JSON.stringify({ enabled: false })); } catch (_) { }
        }
    }, 100);
}

function setFlyMode(enabled, opts = {}) {
    const next = Boolean(enabled) && (opts.force ? true : studioOpen);
    if (next === flyModeActive) {
        if (!next && opts.immediate) stopFlyLandingGuard();
        syncFlyInputSwallow();
        return;
    }

    if (next) {
        let cur = null;
        try { cur = LocalPlayer?.getPosition?.() || null; } catch (_) { }
        if (!cur) return;

        stopFlyLandingGuard();
        flyModeActive = true;
        flyPos = { x: Number(cur.x || 0), y: Number(cur.y || 0), z: Number(cur.z || 0) };
        try {
            const cap = Camera?.capture?.();
            if (cap?.position) {
                flyPos = { x: Number(cap.position.x), y: Number(cap.position.y), z: Number(cap.position.z) };
            }
        } catch (_) { }
        flyLastTick = Date.now();
        try {
            LocalPlayer?.resetFall?.();
            LocalPlayer?.clearVelocity?.();
            LocalPlayer?.setCollision?.(false);
            setFlyLocallyHidden(true);
            setFlyProtected(true);
            Events.emitServer('viccs:builder:flyMode', JSON.stringify({ enabled: true }));
        } catch (_) { }
        if (interactionMode === 'aim' || interactionMode === 'gizmo') {
            ensureFreeCamActive();
        }
        syncFlyInputSwallow();
        refreshCameraFlightTimer();
    } else {
        const wasFlying = flyModeActive;
        flyModeActive = false;
        flyPos = null;
        if (freeCam.active && !cameraHoldActive) {
            releaseFreeCam(0.14);
        }
        refreshCameraFlightTimer();
        syncFlyInputSwallow();
        setFlyLocallyHidden(false);
        try {
            if (wasFlying) {
                LocalPlayer?.resetFall?.();
                LocalPlayer?.clearVelocity?.();
            }
            LocalPlayer?.setCollision?.(true);
        } catch (_) { }
        if (wasFlying && !opts.immediate) {
            watchFlyLanding();
        } else {
            stopFlyLandingGuard();
            try { Events.emitServer('viccs:builder:flyMode', JSON.stringify({ enabled: false, immediate: Boolean(opts.immediate) })); } catch (_) { }
        }
    }
    emitOverlayState();
    emitView(studioView, 'viccs:builder:ui:modeChanged', {
        mode: interactionMode,
        gizmoMode,
        gizmoSpace,
        flyMode: flyModeActive,
    });
}

let cameraHoldStartedAt = 0;

function setAimInputSwallow(enabled) {
    try {
        if (typeof Game !== 'undefined' && typeof Game.setKeySwallowed === 'function') {
            Game.setKeySwallowed('mouse1', Boolean(enabled));
        }
    } catch (_) { }
}

function setCameraHold(active) {
    const next = Boolean(active) && studioOpen && interactionMode === 'gizmo';
    if (next === cameraHoldActive) return;
    cameraHoldActive = next;
    if (next) {
        cameraHoldStartedAt = Date.now();
        overlayHeldKeys.clear();
        ensureFreeCamActive();
        setMouseLookSwallow(true);
        syncFlyInputSwallow();
        refreshCameraFlightTimer();
        try { Web.focusView?.(overlayView, false); } catch (_) { }
        releaseControls();
    } else if (studioOpen && interactionMode === 'gizmo') {
        setMouseLookSwallow(false);
        acquireControls();
        syncFlyInputSwallow();
        refreshCameraFlightTimer();
        try { Web.focusView?.(overlayView); } catch (_) { }
    } else {
        setMouseLookSwallow(false);
        if (!flyModeActive) releaseFreeCam(0.12);
        syncFlyInputSwallow();
        refreshCameraFlightTimer();
    }
    emitOverlayState();
}

function duplicateSelectedTarget() {
    if (!studioOpen || !selectedProp?.propId) return;
    Events.emitServer('viccs:builder:prop:duplicate', JSON.stringify({
        propId: selectedProp.propId,
        offsetX: 80,
        offsetY: 0,
        offsetZ: 0,
    }));
}

function handleOverlayHotkey(rawKey) {
    if (!studioOpen) return;
    const k = String(rawKey || '').toLowerCase();
    if (k === 'escape') {
        if (interactionMode === 'gizmo') applyMode('aim');
        else if (interactionMode === 'aim') applyMode('panel');
        else closeStudio();
    } else if (k === 'tab') {
        if (interactionMode === 'panel') applyMode('aim');
        else if (interactionMode === 'aim') applyMode(getActiveSelection() ? 'gizmo' : 'panel');
        else applyMode('panel');
    } else if (k === '1' && interactionMode !== 'panel') {
        gizmoMode = 'translate';
        emitOverlayState();
    } else if (k === '2' && interactionMode !== 'panel') {
        gizmoMode = 'rotate';
        emitOverlayState();
    } else if (k === '3' && interactionMode !== 'panel') {
        gizmoMode = 'scale';
        emitOverlayState();
    } else if (k === 'o' && interactionMode !== 'panel') {
        gizmoSpace = gizmoSpace === 'world' ? 'local' : 'world';
        emitOverlayState();
    } else if (k === 'b' && interactionMode !== 'panel') {
        snapEnabled = !snapEnabled;
        emitOverlayState();
    } else if (k === 'r' && interactionMode === 'aim' && !lastAimPoint?.target) {
        aimYawOffset = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(aimYawOffset + 45) : (aimYawOffset + 45);
        emitOverlayState();
    } else if (k === 'g' && interactionMode !== 'panel') {
        snapSelectedToGround();
    } else if (k === 'n' && interactionMode !== 'panel') {
        setFlyMode(!flyModeActive);
    } else if (k === 'enter' && interactionMode === 'aim') {
        triggerAimPrimaryAction();
    } else if (k === 'delete' && interactionMode !== 'panel') {
        triggerDeleteAction();
    } else if (k === 'duplicate' && interactionMode !== 'panel') {
        duplicateSelectedTarget();
    } else if (k === 'undo' && interactionMode !== 'panel') {
        Events.emitServer('viccs:builder:prop:undo', '{}');
    } else if (k === 'redo' && interactionMode !== 'panel') {
        Events.emitServer('viccs:builder:prop:redo', '{}');
    }
}

function triggerAimPrimaryAction() {
    if (!studioOpen || interactionMode !== 'aim') return;
    const point = GizmoRenderer.sampleAimWorldPoint?.(12000, currentSnapshot?.props || [], currentSnapshot?.npcs || []) || lastAimPoint;
    if (!point) return;

    const tgt = point.target;
    if (tgt?.kind === 'builderNpc' && tgt.npc) {
        selectedProp = null;
        selectedNpc = tgt.npc;
        emitView(studioView, 'viccs:builder:ui:selectedNpc', { npc: selectedNpc });
        applyMode('gizmo');
        return;
    }

    if (tgt?.kind === 'builderProp' && tgt.prop) {
        selectedNpc = null;
        selectedProp = tgt.prop;
        emitView(studioView, 'viccs:builder:ui:selectedProp', { prop: selectedProp });
        applyMode('gizmo');
        return;
    }

    if (tgt?.kind === 'levelObject' && tgt.levelObjectKey) {
        if (tgt.editable && tgt.mesh) {
            Events.emitServer('viccs:builder:levelObject:claim', JSON.stringify({
                levelObjectKey: tgt.levelObjectKey,
                mesh: tgt.mesh,
                label: tgt.label,
                actor: tgt.actor,
                level: tgt.level,
                rootPosition: tgt.position || { x: point.x, y: point.y, z: point.z },
                position: tgt.position || { x: point.x, y: point.y, z: point.z },
                bounds: tgt.boundsSpec || null,
                yaw: Number(point.yaw || 0),
                map: currentSnapshot?.scope?.map || tgt.level || 'Overland',
            }));
        } else {
            try { Hmp?.ui?.notify?.({ title: 'Build Mode', message: `'${tgt.label}' não possui StaticMesh editável; pressione DEL para ocultá-lo.`, tone: 'warning' }); } catch (_) { }
        }
        return;
    }

    if (tgt?.kind === 'worldEntity') {
        try {
            Hmp?.ui?.notify?.({
                title: 'Entidade do Mundo',
                message: `'${tgt.label}' (${tgt.entityType}) não pertence ao Builder. Crie ou importe NPCs editáveis na aba NPCs.`,
                tone: 'info',
            });
        } catch (_) { }
        return;
    }

    const cat = currentSnapshot?.activeCatalogItem;
    if (!cat) {
        try { Hmp?.ui?.notify?.({ title: 'Build Mode', message: 'Aponte para um prop/NPC para selecioná-lo ou escolha um item no catálogo.', tone: 'info' }); } catch (_) { }
        return;
    }
    const previewYaw = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(Number(point.yaw || 0) + aimYawOffset) : Number(point.yaw || 0) + aimYawOffset;
    const boundsSpec = GizmoRenderer.buildPropBoundsSpec?.(cat) || null;
    Events.emitServer('viccs:builder:prop:place', JSON.stringify({
        catalogId: cat.id,
        model: cat.model,
        label: cat.label,
        position: { x: point.x, y: point.y, z: point.z },
        rotation: { pitch: 0, yaw: previewYaw, roll: 0 },
        bounds: boundsSpec,
    }));
}

function triggerDeleteAction() {
    if (!studioOpen || interactionMode === 'panel') return;
    if (interactionMode === 'gizmo') {
        if (selectedProp?.propId) {
            Events.emitServer('viccs:builder:prop:remove', JSON.stringify({ propId: selectedProp.propId }));
            return;
        }
        if (selectedNpc?.npcId) {
            Events.emitServer('viccs:builder:npc:remove', JSON.stringify({ npcId: selectedNpc.npcId }));
            return;
        }
    }
    if (interactionMode === 'aim') {
        const point = GizmoRenderer.sampleAimWorldPoint?.(12000, currentSnapshot?.props || [], currentSnapshot?.npcs || []) || lastAimPoint;
        const tgt = point?.target;
        if (tgt?.kind === 'builderNpc' && tgt.npcId) {
            Events.emitServer('viccs:builder:npc:remove', JSON.stringify({ npcId: tgt.npcId }));
        } else if (tgt?.kind === 'builderProp' && tgt.propId) {
            Events.emitServer('viccs:builder:prop:remove', JSON.stringify({ propId: tgt.propId }));
        } else if (tgt?.kind === 'levelObject' && tgt.levelObjectKey) {
            Events.emitServer('viccs:builder:levelObject:hide', JSON.stringify({
                levelObjectKey: tgt.levelObjectKey,
                label: tgt.label,
                actor: tgt.actor,
                level: tgt.level,
                mesh: tgt.mesh,
                position: tgt.position || { x: point.x, y: point.y, z: point.z },
            }));
        }
    }
}

function applyMode(nextMode) {
    interactionMode = ['panel', 'aim', 'gizmo'].includes(nextMode) ? nextMode : 'panel';
    ensureViews();

    if (!studioOpen) return;

    cameraHoldActive = false;
    overlayHeldKeys.clear();
    setMouseLookSwallow(false);

    if (interactionMode === 'panel') {
        setAimInputSwallow(false);
        syncFlyInputSwallow();
        refreshCameraFlightTimer();
        setBuilderNametagsSuppressed(true);
        acquireControls();
        try { Web.showView?.(studioView); } catch (_) { }
        try {
            if (getActiveSelection()) Web.showView?.(overlayView);
            else Web.hideView?.(overlayView);
        } catch (_) { }
        try { Web.focusView?.(overlayView, false); } catch (_) { }
        try { Web.focusView?.(studioView); } catch (_) { }
    } else if (interactionMode === 'aim') {
        setBuilderNametagsSuppressed(false);
        try { Web.hideView?.(studioView); } catch (_) { }
        try { Web.showView?.(overlayView); } catch (_) { }
        try { Web.focusView?.(studioView, false); } catch (_) { }
        try { Web.focusView?.(overlayView, false); } catch (_) { }
        releaseControls(); // Devolve câmera ao jogador
        setAimInputSwallow(true);
        if (flyModeActive) ensureFreeCamActive();
        else if (freeCam.active) releaseFreeCam(0.12);
        syncFlyInputSwallow();
        refreshCameraFlightTimer();
    } else if (interactionMode === 'gizmo') {
        setAimInputSwallow(false);
        if (!getActiveSelection()) {
            applyMode('aim');
            return;
        }
        setBuilderNametagsSuppressed(false);
        acquireControls();
        if (flyModeActive) ensureFreeCamActive();
        syncFlyInputSwallow();
        refreshCameraFlightTimer();
        try { Web.hideView?.(studioView); } catch (_) { }
        try { Web.showView?.(overlayView); } catch (_) { }
        try { Web.focusView?.(studioView, false); } catch (_) { }
        try { Web.focusView?.(overlayView); } catch (_) { }
    }

    emitOverlayState();
    emitView(studioView, 'viccs:builder:ui:modeChanged', {
        mode: interactionMode,
        gizmoMode,
        gizmoSpace,
        flyMode: flyModeActive,
    });
}

function emitOverlayState() {
    if (overlayView < 0 || !overlayReady) return;
    if (interactionMode === 'aim') {
        lastAimPoint = GizmoRenderer.sampleAimWorldPoint?.(12000, currentSnapshot?.props || [], currentSnapshot?.npcs || []) || lastAimPoint;
    }
    const activeTarget = getActiveSelection();
    const payload = GizmoRenderer.buildGizmoOverlayPayload?.({
        mode: interactionMode,
        gizmoMode,
        gizmoSpace,
        selectedProp,
        selectedTarget: activeTarget,
        aimPoint: lastAimPoint,
        aimLabel: currentSnapshot?.activeCatalogItem?.label || '',
        aimPreviewCatalog: currentSnapshot?.activeCatalogItem || null,
        aimPreviewYaw: aimYawOffset,
        snapEnabled,
        flySpeed,
        nearbyProps: currentSnapshot?.props || [],
        nearbyNpcs: currentSnapshot?.npcs || [],
        flyMode: flyModeActive,
        cameraHold: cameraHoldActive,
        hasActiveCatalog: Boolean(currentSnapshot?.activeCatalogItem),
        hoveredHandle,
        activeHandle: dragSession?.handleId || null,
    });
    if (payload) {
        emitView(overlayView, 'viccs:builder:overlay:frame', payload);
    }
}

function startRenderLoop() {
    if (renderTimer) return;
    renderTimer = setInterval(() => {
        if (!studioOpen) return;
        if (cameraHoldActive && (Date.now() - cameraHoldStartedAt > 120)) {
            try {
                if (typeof Key !== 'undefined' && typeof Key.isDown === 'function' && !Key.isDown('mouse2')) {
                    setCameraHold(false);
                }
            } catch (_) { }
        }
        if (interactionMode === 'aim' || interactionMode === 'gizmo' || selectedProp || selectedNpc) {
            emitOverlayState();
        }
    }, 33);
}

function stopRenderLoop() {
    if (renderTimer) {
        clearInterval(renderTimer);
        renderTimer = null;
    }
}

function closeStudio(opts = {}) {
    if (!studioOpen) {
        setFlyMode(false, { immediate: Boolean(opts.immediate) });
        releaseFreeCam(0);
        setMouseLookSwallow(false);
        setSwallowedFlyKeys(false);
        setBuilderNametagsSuppressed(false);
        refreshCameraFlightTimer();
        return;
    }
    studioOpen = false;
    dragSession = null;
    cameraHoldActive = false;
    overlayHeldKeys.clear();
    setAimInputSwallow(false);
    setMouseLookSwallow(false);
    setSwallowedFlyKeys(false);
    setFlyMode(false, { immediate: Boolean(opts.immediate) });
    releaseFreeCam(opts.immediate ? 0 : 0.14);
    refreshCameraFlightTimer();
    stopRenderLoop();
    setBuilderNametagsSuppressed(false);
    try { Web.focusView?.(studioView, false); } catch (_) { }
    try { Web.focusView?.(overlayView, false); } catch (_) { }
    try { Web.hideView?.(studioView); } catch (_) { }
    try { Web.hideView?.(overlayView); } catch (_) { }
    releaseControls();
    try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-builder:panel' })); } catch (_) { }
    try { Events.emitServer('viccs:builder:studio:close', '{}'); } catch (_) { }
}

function snapSelectedToGround() {
    const active = getActiveSelection();
    if (!active?.position) return;
    const z = GizmoRenderer.traceGroundZAt?.(active.position.x, active.position.y, active.position.z);
    if (!Number.isFinite(z)) return;
    const nextPos = { ...active.position, z: Math.round(z * 100) / 100 };
    applySelectionPosition(active, nextPos);
    syncSelectionToStudio(active);
    if (active.kind === 'prop' && selectedProp) {
        Events.emitServer('viccs:builder:prop:commit', JSON.stringify(selectedProp));
    } else if (active.kind === 'npc' && selectedNpc) {
        Events.emitServer('viccs:builder:npc:commit', JSON.stringify({
            npcId: selectedNpc.npcId,
            position: selectedNpc.position,
            yaw: selectedNpc.yaw,
            scale: selectedNpc.scale,
        }));
    }
}

let lastTransformSigSent = '';

function sendThrottledTransform() {
    const active = getActiveSelection();
    if (!active) return;
    const sig = JSON.stringify([
        active.kind,
        active.id,
        active.position,
        active.rotation,
        active.scale,
    ]);
    if (sig === lastTransformSigSent) return;
    const now = Date.now();
    const minIntervalMs = active.kind === 'npc' ? 120 : 65;
    if (now - lastTransformSentAt < minIntervalMs) return;
    lastTransformSentAt = now;
    lastTransformSigSent = sig;
    if (active.kind === 'prop' && selectedProp) {
        Events.emitServer('viccs:builder:prop:transform', JSON.stringify(selectedProp));
    } else if (active.kind === 'npc' && selectedNpc) {
        Events.emitServer('viccs:builder:npc:transform', JSON.stringify({
            npcId: selectedNpc.npcId,
            position: selectedNpc.position,
            yaw: selectedNpc.yaw,
            scale: selectedNpc.scale,
        }));
    }
}

function handleOverlayDragStart({ handleId, normX, normY }) {
    const active = getActiveSelection();
    if (!active || !active.position) return;
    const cam = GizmoRenderer.getCameraPose?.();
    const vp = GizmoRenderer.getViewportSize?.() || { width: 1920, height: 1080 };
    const ray = GizmoRenderer.computeRay?.(normX, normY, cam);
    if (!ray) return;

    const pivot = getGizmoPivot(active);
    const axes = GizmoMath.axesForSpace(gizmoSpace, active.rotation || {});
    const axisKey = handleId.slice(-1); // x | y | z | xy | xz | yz
    const axisDir = axisKey === 'x' ? axes.xAxis : axisKey === 'y' ? axes.yAxis : axes.zAxis;

    let startParam = 0;
    let startPlaneHit = null;

    if (gizmoMode === 'translate') {
        if (handleId.startsWith('axis_')) {
            startParam = GizmoMath.rayLineClosestParam(ray.origin, ray.direction, pivot, axisDir) || 0;
        } else if (handleId.startsWith('plane_')) {
            const normal = handleId === 'plane_xy' ? axes.zAxis : handleId === 'plane_xz' ? axes.yAxis : axes.xAxis;
            startPlaneHit = GizmoMath.rayPlaneIntersection(ray.origin, ray.direction, pivot, normal);
        } else if (handleId === 'center') {
            startPlaneHit = GizmoMath.rayPlaneIntersection(ray.origin, ray.direction, pivot, { x: 0, y: 0, z: 1 });
        }
    } else if (gizmoMode === 'rotate') {
        startPlaneHit = GizmoMath.rayPlaneIntersection(ray.origin, ray.direction, pivot, axisDir);
    }

    const originScreen = GizmoRenderer.projectPoint?.(pivot, cam, vp) || null;
    const axisEndWorld = GizmoMath.add ? GizmoMath.add(pivot, GizmoMath.scale(axisDir, 80)) : pivot;
    const axisEndScreen = GizmoRenderer.projectPoint?.(axisEndWorld, cam, vp) || null;
    let screenAxisDir = { x: 1, y: 0 };
    if (originScreen?.visible && axisEndScreen?.visible) {
        const sdx = axisEndScreen.x - originScreen.x;
        const sdy = axisEndScreen.y - originScreen.y;
        const slen = Math.hypot(sdx, sdy);
        if (slen >= 4) screenAxisDir = { x: sdx / slen, y: sdy / slen };
    }

    dragSession = {
        handleId,
        targetKind: active.kind,
        axisKey,
        axes,
        axisDir,
        startPivot: pivot,
        originScreen,
        screenAxisDir,
        viewport: vp,
        startProp: JSON.parse(JSON.stringify({
            position: active.position,
            rotation: active.rotation,
            scale: active.scale,
        })),
        startParam,
        startPlaneHit,
        startNormX: normX,
        startNormY: normY,
    };
}

function handleOverlayDragMove({ normX, normY, shiftKey, ctrlKey }) {
    const active = getActiveSelection();
    if (!dragSession || !active || active.kind !== dragSession.targetKind) return;
    const cam = GizmoRenderer.getCameraPose?.();
    const ray = GizmoRenderer.computeRay?.(normX, normY, cam);
    if (!ray) return;

    const s = dragSession;
    const base = s.startProp;
    const useSnap = snapEnabled || ctrlKey || shiftKey;
    const snapPos = !useSnap ? 0 : (ctrlKey ? 25 : shiftKey ? 1 : 5);
    const snapDeg = !useSnap ? 0 : (ctrlKey ? 15 : shiftKey ? 1 : 5);
    const snapScl = !useSnap ? 0 : (ctrlKey ? 0.1 : shiftKey ? 0.01 : 0.05);

    if (gizmoMode === 'translate') {
        if (s.handleId.startsWith('axis_')) {
            const curParam = GizmoMath.rayLineClosestParam(ray.origin, ray.direction, s.startPivot, s.axisDir);
            if (curParam !== null) {
                let delta = curParam - s.startParam;
                if (snapPos > 0) delta = GizmoMath.snapValue(delta, snapPos);
                applySelectionPosition(active, {
                    x: Math.round((base.position.x + s.axisDir.x * delta) * 100) / 100,
                    y: Math.round((base.position.y + s.axisDir.y * delta) * 100) / 100,
                    z: Math.round((base.position.z + s.axisDir.z * delta) * 100) / 100,
                });
            }
        } else if (s.startPlaneHit) {
            const normal = s.handleId === 'plane_xy' || s.handleId === 'center'
                ? (s.handleId === 'center' ? { x: 0, y: 0, z: 1 } : s.axes.zAxis)
                : s.handleId === 'plane_xz' ? s.axes.yAxis : s.axes.xAxis;
            const curHit = GizmoMath.rayPlaneIntersection(ray.origin, ray.direction, s.startPivot, normal);
            if (curHit) {
                let dx = curHit.x - s.startPlaneHit.x;
                let dy = curHit.y - s.startPlaneHit.y;
                let dz = curHit.z - s.startPlaneHit.z;
                if (snapPos > 0) {
                    dx = GizmoMath.snapValue(dx, snapPos);
                    dy = GizmoMath.snapValue(dy, snapPos);
                    dz = GizmoMath.snapValue(dz, snapPos);
                }
                applySelectionPosition(active, {
                    x: Math.round((base.position.x + dx) * 100) / 100,
                    y: Math.round((base.position.y + dy) * 100) / 100,
                    z: Math.round((base.position.z + dz) * 100) / 100,
                });
            }
        }
    } else if (gizmoMode === 'rotate') {
        let deg = null;
        if (s.startPlaneHit) {
            const curHit = GizmoMath.rayPlaneIntersection(ray.origin, ray.direction, s.startPivot, s.axisDir);
            if (curHit) {
                const v0 = GizmoMath.sub(s.startPlaneHit, s.startPivot);
                const v1 = GizmoMath.sub(curHit, s.startPivot);
                deg = GizmoMath.signedAngleAroundAxis(v0, v1, s.axisDir);
            }
        }
        // Fallback suave 2D quando câmera olha em ângulo raso paralelo ao anel
        if (deg === null || !Number.isFinite(deg)) {
            if (s.originScreen?.visible && GizmoMath.signedAngleScreen2D) {
                const vw = s.viewport?.width || 1920;
                const vh = s.viewport?.height || 1080;
                deg = GizmoMath.signedAngleScreen2D(
                    s.originScreen.x,
                    s.originScreen.y,
                    s.startNormX * vw,
                    s.startNormY * vh,
                    normX * vw,
                    normY * vh,
                );
            } else {
                deg = (normX - s.startNormX) * 240;
            }
        }
        if (snapDeg > 0) deg = GizmoMath.snapValue(deg, snapDeg);
        const propField = active.kind === 'npc'
            ? 'yaw'
            : (s.axisKey === 'x' ? 'roll' : s.axisKey === 'y' ? 'pitch' : 'yaw');
        applySelectionRotation(active, {
            ...base.rotation,
            [propField]: GizmoMath.normalizeAngle(Number(base.rotation?.[propField] || 0) + deg),
        });
    } else if (gizmoMode === 'scale') {
        const vw = s.viewport?.width || 1920;
        const vh = s.viewport?.height || 1080;
        const dxPx = (normX - s.startNormX) * vw;
        const dyPx = (normY - s.startNormY) * vh;

        let factorDelta = 0;
        if (s.handleId === 'center' || active.kind === 'npc') {
            factorDelta = (-dyPx + dxPx * 0.5) / 140;
        } else {
            factorDelta = (dxPx * s.screenAxisDir.x + dyPx * s.screenAxisDir.y) / 110;
        }
        let factor = Math.max(0.1, 1 + factorDelta);
        if (snapScl > 0) factor = Math.max(0.1, GizmoMath.snapValue(factor, snapScl));
        const nextAxis = (v) => Math.max(0.1, Math.min(10, Math.round(Number(v || 1) * factor * 100) / 100));
        if (s.handleId === 'center' || active.kind === 'npc') {
            const uni = nextAxis(base.scale?.x);
            applySelectionScale(active, { x: uni, y: uni, z: uni });
        } else {
            applySelectionScale(active, {
                ...base.scale,
                [s.axisKey]: nextAxis(base.scale?.[s.axisKey]),
            });
        }
    }

    emitOverlayState();
    syncSelectionToStudio(getActiveSelection());
    sendThrottledTransform();
}

function handleOverlayDragEnd() {
    const active = getActiveSelection();
    if (!dragSession || !active) return;
    dragSession = null;
    if (active.kind === 'prop' && selectedProp) {
        Events.emitServer('viccs:builder:prop:commit', JSON.stringify(selectedProp));
    } else if (active.kind === 'npc' && selectedNpc) {
        Events.emitServer('viccs:builder:npc:commit', JSON.stringify({
            npcId: selectedNpc.npcId,
            position: selectedNpc.position,
            yaw: selectedNpc.yaw,
            scale: selectedNpc.scale,
        }));
    }
}

function collectSnapshotAudioCues(snapshot) {
    const cues = [];
    if (!snapshot || typeof snapshot !== 'object') return cues;
    for (const s of (snapshot.catalogs?.sfx || [])) {
        if (s?.id) cues.push(s.id);
    }
    for (const n of (snapshot.npcs || [])) {
        if (n?.audio?.onOpenCue) cues.push(n.audio.onOpenCue);
        if (n?.audio?.onCloseCue) cues.push(n.audio.onCloseCue);
        if (n?.audio?.onTradeCue) cues.push(n.audio.onTradeCue);
    }
    for (const s of (snapshot.shops || [])) {
        if (s?.openCue) cues.push(s.openCue);
        if (s?.buyCue) cues.push(s.buyCue);
        if (s?.sellCue) cues.push(s.sellCue);
        if (s?.errorCue) cues.push(s.errorCue);
    }
    for (const d of (snapshot.dialogues || [])) {
        for (const node of Object.values(d?.nodes || {})) {
            if (node?.audioCue) cues.push(node.audioCue);
        }
    }
    return cues;
}

// Eventos vindos do Servidor
Events.on('viccs:builder:studio:open', (raw) => {
    ensureViews();
    currentSnapshot = safeParse(raw);
    flySpeed = Number(currentSnapshot?.config?.flyMode?.speed) || 3800;
    studioOpen = true;
    startRenderLoop();
    shopCtrl?.preloadSfxBanks?.(collectSnapshotAudioCues(currentSnapshot));
    emitView(studioView, 'viccs:builder:studio:data', currentSnapshot);
    emitView(studioView, 'viccs:builder:theme', { theme: pendingTheme });
    emitView(overlayView, 'viccs:builder:theme', { theme: pendingTheme });
    applyMode('panel');
});

Events.on('viccs:builder:studio:snapshot', (raw) => {
    currentSnapshot = safeParse(raw);
    shopCtrl?.preloadSfxBanks?.(collectSnapshotAudioCues(currentSnapshot));
    if (!dragSession) {
        if (selectedProp && Array.isArray(currentSnapshot.props)) {
            const refreshed = currentSnapshot.props.find((p) => p.propId === selectedProp.propId);
            if (refreshed) selectedProp = refreshed;
        }
        if (selectedNpc && Array.isArray(currentSnapshot.npcs)) {
            const refreshedNpc = currentSnapshot.npcs.find((n) => n.npcId === selectedNpc.npcId);
            if (refreshedNpc) selectedNpc = refreshedNpc;
        }
    }
    emitView(studioView, 'viccs:builder:studio:data', currentSnapshot);
    emitOverlayState();
});

Events.on('viccs:builder:studio:forceClose', () => closeStudio());

Events.on('viccs:builder:feedback', (raw) => {
    emitView(studioView, 'viccs:builder:ui:feedback', safeParse(raw));
});

Events.on('viccs:builder:catalog:result', (raw) => {
    emitView(studioView, 'viccs:builder:ui:catalogResult', safeParse(raw));
});

function schedulePropVisibilityCheck(prop) {
    if (!prop?.propId || !prop?.position || !prop?.model) return;
    const modelStr = String(prop.model || '');
    const isRiskyAsset = /\/Levels\/|SUB_|_C$/i.test(modelStr)
        || Boolean((currentSnapshot?.catalog?.list || []).find((c) => c.model === modelStr && c.renderRisk));
    if (!isRiskyAsset || prop.collision === false) return;
    setTimeout(() => {
        try {
            if (!selectedProp || selectedProp.propId !== prop.propId) return;
            if (typeof World === 'undefined' || typeof World.lineTrace !== 'function') return;
            const p = prop.position;
            const rays = [
                [{ x: p.x - 45, y: p.y - 45, z: p.z + 65 }, { x: p.x + 45, y: p.y + 45, z: p.z + 20 }],
                [{ x: p.x + 45, y: p.y - 45, z: p.z + 65 }, { x: p.x - 45, y: p.y + 45, z: p.z + 20 }],
            ];
            let hasMeshHit = false;
            for (const [start, end] of rays) {
                const hit = World.lineTrace(start, end);
                const loc = hit?.location || hit?.impactPoint || hit?.point;
                if (hit?.hit && loc) {
                    const dz = Math.abs(Number(loc.z) - Number(p.z));
                    if (dz <= 220) {
                        hasMeshHit = true;
                        break;
                    }
                }
            }
            if (!hasMeshHit) {
                const msg = `Aviso: '${prop.label || prop.catalogId || modelStr}' pertence a um subnível/Blueprint específico do jogo e pode estar invisível neste mapa. Prefira itens marcados como "Pronto".`;
                emitView(studioView, 'viccs:builder:ui:feedback', { ok: false, warning: true, message: msg });
                try { Hmp?.ui?.notify?.({ title: 'Build Mode', message: msg, tone: 'warning' }); } catch (_) { }
            }
        } catch (_) { }
    }, 550);
}

Events.on('viccs:builder:anim:result', (raw) => {
    emitView(studioView, 'viccs:builder:ui:animResult', safeParse(raw));
});

Events.on('viccs:builder:prop:placed', (raw) => {
    const data = safeParse(raw);
    if (data?.prop) {
        selectedNpc = null;
        selectedProp = data.prop;
        if (data.prop.model && data.prop.bounds) {
            GizmoRenderer.cacheModelBounds?.(data.prop.model, data.prop.bounds);
        }
        if (!currentSnapshot) currentSnapshot = { props: [] };
        currentSnapshot.props = [data.prop, ...(currentSnapshot.props || []).filter((p) => p.propId !== data.prop.propId)];
        if (data.override) {
            currentSnapshot.levelOverrides = [
                data.override,
                ...(currentSnapshot.levelOverrides || []).filter((o) => o.overrideKey !== data.override.overrideKey),
            ];
        }
        emitView(studioView, 'viccs:builder:ui:propPlaced', data);
        schedulePropVisibilityCheck(data.prop);
        if (interactionMode === 'aim' || data.autoGizmo) {
            applyMode('gizmo');
        } else {
            emitOverlayState();
        }
    }
});

Events.on('viccs:builder:world:syncProp', (raw) => {
    const data = safeParse(raw);
    if (!data?.prop) return;
    if (!currentSnapshot) currentSnapshot = { props: [] };
    currentSnapshot.props = [data.prop, ...(currentSnapshot.props || []).filter((p) => p.propId !== data.prop.propId)];
    if (selectedProp?.propId === data.prop.propId && !dragSession) {
        selectedProp = data.prop;
        emitView(studioView, 'viccs:builder:ui:selectedProp', { prop: data.prop });
    }
    if (data.override) {
        currentSnapshot.levelOverrides = [
            data.override,
            ...(currentSnapshot.levelOverrides || []).filter((o) => o.overrideKey !== data.override.overrideKey),
        ];
    }
    emitView(studioView, 'viccs:builder:ui:worldSync', { props: currentSnapshot.props, levelOverrides: currentSnapshot.levelOverrides || [] });
    emitOverlayState();
});

Events.on('viccs:builder:levelObject:hidden', (raw) => {
    const data = safeParse(raw);
    if (!data?.override) return;
    if (!currentSnapshot) currentSnapshot = { props: [], levelOverrides: [] };
    currentSnapshot.levelOverrides = [
        data.override,
        ...(currentSnapshot.levelOverrides || []).filter((o) => o.overrideKey !== data.override.overrideKey),
    ];
    emitView(studioView, 'viccs:builder:ui:worldSync', { props: currentSnapshot.props || [], levelOverrides: currentSnapshot.levelOverrides });
    emitOverlayState();
});

Events.on('viccs:builder:levelObject:restored', (raw) => {
    const data = safeParse(raw);
    if (currentSnapshot?.levelOverrides) {
        currentSnapshot.levelOverrides = currentSnapshot.levelOverrides.filter((o) => o.overrideKey !== data?.overrideKey);
    }
    if (data?.propId && currentSnapshot?.props) {
        currentSnapshot.props = currentSnapshot.props.filter((p) => p.propId !== data.propId);
        if (selectedProp?.propId === data.propId) {
            selectedProp = null;
            if (interactionMode === 'gizmo') applyMode('aim');
        }
    }
    emitView(studioView, 'viccs:builder:ui:worldSync', { props: currentSnapshot?.props || [], levelOverrides: currentSnapshot?.levelOverrides || [] });
    emitOverlayState();
});

Events.on('viccs:builder:prop:committed', (raw) => {
    const data = safeParse(raw);
    if (data?.prop) {
        if (currentSnapshot?.props) {
            currentSnapshot.props = currentSnapshot.props.map((p) => (p.propId === data.prop.propId ? data.prop : p));
        }
        if (selectedProp?.propId === data.prop.propId && !dragSession) {
            selectedProp = data.prop;
            emitView(studioView, 'viccs:builder:ui:selectedProp', { prop: data.prop });
        }
    }
});

Events.on('viccs:builder:prop:removed', (raw) => {
    const data = safeParse(raw);
    const wasSelected = selectedProp?.propId === data?.propId;
    if (wasSelected) selectedProp = null;
    if (currentSnapshot?.props) {
        currentSnapshot.props = currentSnapshot.props.filter((p) => p.propId !== data?.propId);
    }
    emitView(studioView, 'viccs:builder:ui:propRemoved', data);
    if (wasSelected && studioOpen && interactionMode === 'gizmo') {
        applyMode('aim');
    } else {
        emitOverlayState();
    }
});

Events.on('viccs:builder:npc:saved', (raw) => {
    const data = safeParse(raw);
    if (Array.isArray(data?.npcs)) {
        if (!currentSnapshot) currentSnapshot = {};
        currentSnapshot.npcs = data.npcs;
    } else if (data?.npc) {
        if (!currentSnapshot) currentSnapshot = { npcs: [] };
        currentSnapshot.npcs = [data.npc, ...(currentSnapshot.npcs || []).filter((n) => n.npcId !== data.npc.npcId)];
    }
    if (data?.npc && selectedNpc?.npcId === data.npc.npcId && !dragSession) {
        selectedNpc = data.npc;
    }
    emitView(studioView, 'viccs:builder:ui:npcSaved', data);
    emitOverlayState();
});

Events.on('viccs:builder:npc:committed', (raw) => {
    const data = safeParse(raw);
    if (data?.npc) {
        if (!currentSnapshot) currentSnapshot = { npcs: [] };
        currentSnapshot.npcs = [data.npc, ...(currentSnapshot.npcs || []).filter((n) => n.npcId !== data.npc.npcId)];
        if (selectedNpc?.npcId === data.npc.npcId) {
            if (!dragSession) {
                selectedNpc = data.npc;
                emitView(studioView, 'viccs:builder:ui:selectedNpc', { npc: data.npc });
            } else {
                selectedNpc.entityId = data.npc.entityId;
                selectedNpc.rev = data.npc.rev;
            }
        }
        emitOverlayState();
    }
});

Events.on('viccs:builder:world:syncNpc', (raw) => {
    const data = safeParse(raw);
    if (!data?.npc) return;
    if (!currentSnapshot) currentSnapshot = { npcs: [] };
    currentSnapshot.npcs = [data.npc, ...(currentSnapshot.npcs || []).filter((n) => n.npcId !== data.npc.npcId)];
    if (selectedNpc?.npcId === data.npc.npcId && !dragSession) {
        selectedNpc = data.npc;
        emitView(studioView, 'viccs:builder:ui:selectedNpc', { npc: data.npc });
    }
    emitView(studioView, 'viccs:builder:ui:npcSaved', { npc: data.npc, npcs: currentSnapshot.npcs });
    emitOverlayState();
});

Events.on('viccs:builder:npc:removed', (raw) => {
    const data = safeParse(raw);
    const wasSelected = selectedNpc?.npcId === data?.npcId;
    if (wasSelected) selectedNpc = null;
    if (Array.isArray(data?.npcs)) {
        if (!currentSnapshot) currentSnapshot = {};
        currentSnapshot.npcs = data.npcs;
    } else if (currentSnapshot?.npcs && data?.npcId) {
        currentSnapshot.npcs = currentSnapshot.npcs.filter((n) => n.npcId !== data.npcId);
    }
    emitView(studioView, 'viccs:builder:ui:npcRemoved', data);
    if (wasSelected && studioOpen && interactionMode === 'gizmo') {
        applyMode('aim');
    } else {
        emitOverlayState();
    }
});

Events.on('viccs:builder:npc:lookCaptured', (raw) => emitView(studioView, 'viccs:builder:ui:lookCaptured', safeParse(raw)));
Events.on('viccs:builder:dialogue:saved', (raw) => emitView(studioView, 'viccs:builder:ui:dialogueSaved', safeParse(raw)));
Events.on('viccs:builder:dialogue:removed', (raw) => emitView(studioView, 'viccs:builder:ui:dialogueRemoved', safeParse(raw)));
Events.on('viccs:builder:items:result', (raw) => emitView(studioView, 'viccs:builder:ui:itemsResult', safeParse(raw)));
Events.on('viccs:builder:shop:saved', (raw) => {
    const data = safeParse(raw);
    if (Array.isArray(data?.shops)) {
        if (!currentSnapshot) currentSnapshot = {};
        currentSnapshot.shops = data.shops;
    }
    emitView(studioView, 'viccs:builder:ui:shopSaved', data);
});
Events.on('viccs:builder:shop:removed', (raw) => {
    const data = safeParse(raw);
    if (Array.isArray(data?.shops)) {
        if (!currentSnapshot) currentSnapshot = {};
        currentSnapshot.shops = data.shops;
    }
    emitView(studioView, 'viccs:builder:ui:shopRemoved', data);
});

// Diálogo e Loja do jogador
Events.on('viccs:builder:dialogue:node', (raw) => {
    setBuilderNametagsSuppressed(true);
    dialogueCtrl?.showNode?.(safeParse(raw));
});
Events.on('viccs:builder:dialogue:close', () => {
    dialogueCtrl?.close?.(false);
    if (!studioOpen || interactionMode !== 'panel') setBuilderNametagsSuppressed(false);
});
Events.on('viccs:builder:shop:open', (raw) => {
    setBuilderNametagsSuppressed(true);
    shopCtrl?.showShop?.(safeParse(raw));
});
Events.on('viccs:builder:shop:update', (raw) => {
    shopCtrl?.updateShop?.(safeParse(raw));
});
Events.on('viccs:builder:shop:error', (raw) => {
    shopCtrl?.showError?.(safeParse(raw));
});
Events.on('viccs:builder:shop:close', () => {
    shopCtrl?.close?.(false);
    if (!studioOpen || interactionMode !== 'panel') setBuilderNametagsSuppressed(false);
});
Events.on('viccs:builder:shop:fx', (raw) => {
    shopCtrl?.playWorldEffects?.(safeParse(raw));
});

Events.on('viccs:theme:changed', (raw) => {
    const p = safeParse(raw);
    if (p?.theme) {
        pendingTheme = p.theme;
        emitView(studioView, 'viccs:builder:theme', { theme: pendingTheme });
        emitView(overlayView, 'viccs:builder:theme', { theme: pendingTheme });
        dialogueCtrl?.setTheme?.(pendingTheme);
        shopCtrl?.setTheme?.(pendingTheme);
    }
});

dialogueCtrl?.registerBindings?.();

// Atalhos globais de teclado dentro do Studio e Diálogo
const shortcutDisposers = [];

function registerShortcuts() {
    while (shortcutDisposers.length > 0) {
        const d = shortcutDisposers.pop();
        try { if (typeof d === 'function') d(); } catch (_) { }
    }
    if (!Hmp?.input?.shortcuts?.register) return;
    const regKey = (key, cb, priority = 70) => {
        try {
            const dispose = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: `builder-${key}`,
                key,
                state: 'down',
                priority,
                when: () => studioOpen || Boolean(dialogueCtrl?.isOpen?.()) || Boolean(shopCtrl?.isOpen?.()),
                handler: cb,
            });
            if (typeof dispose === 'function') shortcutDisposers.push(dispose);
        } catch (_) { }
    };

    regKey('escape', () => {
        if (shopCtrl?.isOpen?.()) {
            shopCtrl.close(true);
            setBuilderNametagsSuppressed(studioOpen && interactionMode === 'panel');
            return;
        }
        if (dialogueCtrl?.isOpen?.()) {
            dialogueCtrl.close(true);
            setBuilderNametagsSuppressed(studioOpen && interactionMode === 'panel');
            return;
        }
        if (!studioOpen) return;
        if (interactionMode === 'gizmo') applyMode('aim');
        else if (interactionMode === 'aim') applyMode('panel');
        else closeStudio();
    }, 85);

    regKey('tab', () => {
        if (!studioOpen) return;
        if (interactionMode === 'panel') applyMode('aim');
        else if (interactionMode === 'aim') applyMode(getActiveSelection() ? 'gizmo' : 'panel');
        else applyMode('panel');
    }, 80);

    regKey('1', () => { if (studioOpen && interactionMode !== 'panel') { gizmoMode = 'translate'; emitOverlayState(); } }, 75);
    regKey('2', () => { if (studioOpen && interactionMode !== 'panel') { gizmoMode = 'rotate'; emitOverlayState(); } }, 75);
    regKey('3', () => { if (studioOpen && interactionMode !== 'panel') { gizmoMode = 'scale'; emitOverlayState(); } }, 75);
    regKey('o', () => { if (studioOpen && interactionMode !== 'panel') { gizmoSpace = gizmoSpace === 'world' ? 'local' : 'world'; emitOverlayState(); } }, 75);
    regKey('b', () => { if (studioOpen && interactionMode !== 'panel') { snapEnabled = !snapEnabled; emitOverlayState(); } }, 75);
    regKey('r', () => {
        if (studioOpen && interactionMode === 'aim' && !lastAimPoint?.target) {
            aimYawOffset = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(aimYawOffset + 45) : (aimYawOffset + 45);
            emitOverlayState();
        }
    }, 75);
    regKey('g', () => { if (studioOpen && interactionMode !== 'panel') snapSelectedToGround(); }, 75);
    regKey('n', () => { if (studioOpen && interactionMode !== 'panel') setFlyMode(!flyModeActive); }, 75);
    regKey('wheelup', () => {
        if (!studioOpen || interactionMode !== 'aim') return;
        if (!lastAimPoint?.target && currentSnapshot?.activeCatalogItem) {
            aimYawOffset = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(aimYawOffset + 15) : (aimYawOffset + 15);
            emitOverlayState();
        } else if (flyModeActive) {
            flySpeed = Math.round(Math.min(12000, flySpeed * 1.2));
            emitOverlayState();
        }
    }, 72);
    regKey('wheeldown', () => {
        if (!studioOpen || interactionMode !== 'aim') return;
        if (!lastAimPoint?.target && currentSnapshot?.activeCatalogItem) {
            aimYawOffset = GizmoMath.normalizeAngle ? GizmoMath.normalizeAngle(aimYawOffset - 15) : (aimYawOffset - 15);
            emitOverlayState();
        } else if (flyModeActive) {
            flySpeed = Math.round(Math.max(200, flySpeed * 0.84));
            emitOverlayState();
        }
    }, 72);
    regKey('enter', () => {
        triggerAimPrimaryAction();
    }, 75);
    regKey('e', () => {
        if (studioOpen && interactionMode === 'aim') triggerAimPrimaryAction();
    }, 75);
    regKey('mouse1', () => {
        if (studioOpen && interactionMode === 'aim') triggerAimPrimaryAction();
    }, 75);
    regKey('delete', () => {
        triggerDeleteAction();
    }, 75);
}

registerShortcuts();

const CURATED_DEFAULT_CUES = [
    'UI_Notification_General',
    'UI_Menu_Open',
    'UI_Menu_Select',
    'UI_Menu_Close',
    'UI_OwlMail_Envelope_Open',
    'UI_Location_Discover_Safe',
    'UI_Location_Discover_Danger',
    'UI_Region_Discover_Dark',
    'UI_Vendor_Not_Enough_Money',
    'fgb_magic_item_pickup_Play',
    'COM_38_Chest_Appearing_Stinger',
];

setTimeout(() => {
    shopCtrl?.preloadSfxBanks?.(CURATED_DEFAULT_CUES);
}, 1400);

Events.on('worldReady', () => {
    closeStudio({ immediate: true });
    setFlyLocallyHidden(false);
    stopFlyLandingGuard();
    try { LocalPlayer?.setCollision?.(true); } catch (_) { }
    dialogueCtrl?.close?.(false);
    shopCtrl?.close?.(false);
    shopCtrl?.preloadSfxBanks?.(CURATED_DEFAULT_CUES);
    registerShortcuts();
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    while (shortcutDisposers.length > 0) {
        const d = shortcutDisposers.pop();
        try { if (typeof d === 'function') d(); } catch (_) { }
    }
    closeStudio({ immediate: true });
    setFlyLocallyHidden(false);
    stopFlyLandingGuard();
    dialogueCtrl?.destroy?.();
    shopCtrl?.destroy?.();
    if (studioView >= 0 && typeof Web?.destroyView === 'function') {
        try { Web.destroyView(studioView); } catch (_) { }
    }
    if (overlayView >= 0 && typeof Web?.destroyView === 'function') {
        try { Web.destroyView(overlayView); } catch (_) { }
    }
    studioView = -1;
    overlayView = -1;
    boundStudioView = -1;
    boundOverlayView = -1;
    studioReady = false;
    overlayReady = false;
});
