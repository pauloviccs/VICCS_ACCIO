// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Shared UI Client Bridge (Parchment, Fade, Alt Eye & Esc Book)
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const Hmp = Imports.get('hmp-lib');

const PARCHMENT_URL = 'fw://resources/viccs-ui/ui/parchment/index.html';
const FADE_URL = 'fw://resources/viccs-ui/ui/fade/index.html';
const EYE_URL = 'fw://resources/viccs-ui/ui/eye/index.html';
const BOOK_URL = 'fw://resources/viccs-ui/ui/book/index.html';
const HUD_URL = 'fw://resources/viccs-ui/ui/hud/index.html';

let parchmentView = -1;
let parchmentReady = false;
let parchmentFocused = false;
let parchmentLease = null;
let pendingParchment = null;

let fadeView = -1;
let fadeReady = false;
let pendingFade = null;
let fadeFallbackTimer = null;

let eyeView = -1;
let eyeReady = false;
let eyeOpen = false;
let eyeHoldPressed = false;
let pendingEye = null;
let lastEyeDownAt = 0;
let lastEyeUpAt = 0;
let eyeConfig = {
    enabled: true,
    key: 'alt',
    mode: 'hold',
    radiusCm: 1800,
    scanIntervalMs: 140,
    syncIntervalMs: 450,
    closeOnTrigger: true,
};
let eyeScanTimer = null;
let eyeKeyPollTimer = null;
let eyeHoldConfirmedDown = false;
let eyeConfirmKeyWasDown = { f: false, enter: false };
let lastEyeConfirmAt = 0;
let eyeFSwallowedByUs = false;
let lastEyeTarget = null;
let lastEyeSignature = '';
let lastEyeEmitAt = 0;
let nativeMapRetryTimer = null;
let nativeMenuWatchTimer = null;
let nativeMenuPendingUntil = 0;

let bookView = -1;
let bookReady = false;
let bookOpen = false;
let bookLease = null;
let pendingBook = null;
let bookPendingTimer = null;
let bookConfig = {
    enabled: true,
    disableNativePauseMenu: true,
    key: 'escape',
    settingsKey: 'f10',
};
let nativeSettingsBypass = false;
let lastNativeMenuToggleAt = 0;
let escapeSwallowedByUs = false;
let nativeMenuPagesSuppressed = false;
let nativeMapWasOpen = false;
const DISABLED_NATIVE_MENU_PAGES = Object.freeze([
    'inventory',
    'gear',
    'talents',
    'quests',
    'mail',
    'collections',
    'challenges',
    'settings',
]);

let currentHouseTheme = 'gryffindor';
const shortcutDisposers = [];

let hudView = -1;
let hudReady = false;
let hudVisible = false;
let hudEditorOpen = false;
let hudEditorLease = null;
let hudLayoutState = { maxSlots: 5, activeSlotIndex: 0, activeSlotName: 'Padrão ACCIO', layout: null, slots: [] };
let hudPollTimer = null;
let lastMinimapPollAt = 0;
let mapCaptureInFlight = false;
let lastCapturedPos = null;
let nativeMapOpenGraceUntil = 0;
let hudConfig = {
    enabled: true,
    hideNativeHudGroups: true,
    reduceMotion: false,
    pollIntervalMs: 180,
    minimapPollMs: 1800,
    minimapCaptureSpanCm: 5500,
    minimapCaptureHeightCm: 1600,
    nativeGroupsToHide: ['*'],
    nativeGroupsKeepVisible: [],
};
let hudMeta = {
    hasCharacter: false,
    house: 'gryffindor',
    houseLabel: 'Hogwarts',
    yearLabel: '1º Ano',
    name: 'Bruxo',
    galleons: null,
};
let hudNeeds = null;
let hudSpells = null;
let hudQuests = null;
let hudMinimapImage = null;
const hudPolicyHiddenGroups = new Set();
let lastHudPolicyEnforceAt = 0;
const hudPolicyTimers = [];

let avatarPreviewId = 0;
let avatarOwner = null;
let avatarViewId = -1;
let avatarFraming = 'body';
let avatarYaw = 14;
let avatarSurround = '#090e17';
let avatarPollTimer = null;
const bookHiddenHudGroups = new Set();

function setBookHudHidden(hidden) {
    if (typeof Hud === 'undefined') return;
    if (hidden) {
        let groups = [];
        try {
            if (typeof Hud.groups === 'function') {
                const detected = Hud.groups();
                if (Array.isArray(detected) && detected.length) groups = detected;
            }
        } catch (_) { }
        if (!groups.length) groups = ['minimap', 'status', 'spellbar', 'reticle', 'quests', 'chat'];
        for (const grp of groups) {
            const key = String(grp || '').trim();
            if (!key || bookHiddenHudGroups.has(key)) continue;
            try {
                if (typeof Hud.hideGroup === 'function') {
                    Hud.hideGroup(key);
                    bookHiddenHudGroups.add(key);
                }
            } catch (_) { }
        }
        return;
    }
    const keepNativePolicy = Boolean(hudConfig.enabled && hudConfig.hideNativeHudGroups !== false && !nativeSettingsBypass);
    if (keepNativePolicy) {
        for (const key of Array.from(bookHiddenHudGroups)) {
            bookHiddenHudGroups.delete(key);
            if (!hudPolicyHiddenGroups.has(key)) {
                try {
                    if (typeof Hud.showGroup === 'function') Hud.showGroup(key);
                } catch (_) { }
            }
        }
        syncNativeHudPolicy(true);
        return;
    }
    for (const key of Array.from(bookHiddenHudGroups)) {
        bookHiddenHudGroups.delete(key);
        try {
            if (typeof Hud.showGroup === 'function') Hud.showGroup(key);
        } catch (_) { }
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

function stopAvatarPoll() {
    if (avatarPollTimer) {
        clearInterval(avatarPollTimer);
        avatarPollTimer = null;
    }
}

function releaseAvatarPreview(ownerFilter = null) {
    if (ownerFilter && avatarOwner && avatarOwner !== ownerFilter) return;
    stopAvatarPoll();
    const prevOwner = avatarOwner;
    const prevView = avatarViewId;
    if (avatarPreviewId > 0) {
        try {
            if (typeof AvatarPreview !== 'undefined' && typeof AvatarPreview.destroy === 'function') {
                AvatarPreview.destroy(avatarPreviewId);
            }
        } catch (_) { }
    }
    avatarPreviewId = 0;
    avatarOwner = null;
    avatarViewId = -1;
    if (prevView >= 0) {
        try {
            Web.emit(prevView, 'viccs:avatar:state', { owner: prevOwner, ok: false, ready: false, visible: false });
        } catch (_) { }
    }
    if (prevOwner) {
        try {
            Events.emit(`viccs:ui:avatar:state:${prevOwner}`, { owner: prevOwner, ok: false, ready: false, visible: false });
        } catch (_) { }
    }
}

function startAvatarPoll() {
    stopAvatarPoll();
    avatarPollTimer = setInterval(() => {
        if (!avatarPreviewId || typeof AvatarPreview === 'undefined' || typeof AvatarPreview.state !== 'function') {
            return;
        }
        try {
            const st = AvatarPreview.state(avatarPreviewId) || {};
            const payload = { owner: avatarOwner, ...st };
            if (avatarViewId >= 0) Web.emit(avatarViewId, 'viccs:avatar:state', payload);
            if (avatarOwner) Events.emit(`viccs:ui:avatar:state:${avatarOwner}`, payload);
        } catch (_) { }
    }, 140);
}

function safeAvatarHexColor(input, fallback = '#090e17') {
    const raw = String(input || '').trim();
    return /^#[0-9a-f]{6}$/i.test(raw) ? raw : fallback;
}

function claimAvatarPreview(owner, viewId, opts = {}) {
    releaseAvatarPreview();
    avatarOwner = String(owner || 'default');
    avatarViewId = Number.isInteger(viewId) && viewId >= 0 ? viewId : -1;
    avatarFraming = String(opts.framing || 'body');
    avatarYaw = Number.isFinite(Number(opts.yaw)) ? Number(opts.yaw) : -15;
    avatarSurround = safeAvatarHexColor(opts.surround, '#090e17');

    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.emotePreview === 'function') {
            LocalPlayer.emotePreview({ show: false });
        }
    } catch (_) { }

    if (avatarViewId < 0 || typeof AvatarPreview === 'undefined' || typeof AvatarPreview.create !== 'function') {
        Events.emit(`viccs:ui:avatar:state:${avatarOwner}`, { owner: avatarOwner, ok: false, ready: false, visible: false, status: 'Indisponível neste cliente' });
        return 0;
    }

    const backdropOption = opts.backdrop === 'none'
        ? 'none'
        : {
            match: opts.backdrop?.match !== false,
            color: safeAvatarHexColor(opts.backdrop?.color || avatarSurround, '#090e17'),
        };

    try {
        avatarPreviewId = AvatarPreview.create({
            subject: 'self',
            anchor: {
                view: avatarViewId,
                rect: { x: 0, y: 0, w: 0, h: 0, visible: false },
            },
            backdrop: backdropOption,
            camera: {
                framing: avatarFraming,
                yaw: avatarYaw,
            },
            light: {
                rig: 'studio',
                scale: 0.9,
            },
            world: {
                scale: 0.22,
                depth: 20,
                margin: 10,
            },
        }) || 0;
        if (avatarPreviewId > 0) {
            if (typeof AvatarPreview.state === 'function') {
                const st = AvatarPreview.state(avatarPreviewId) || {};
                const payload = { owner: avatarOwner, ...st };
                Web.emit(avatarViewId, 'viccs:avatar:state', payload);
                Events.emit(`viccs:ui:avatar:state:${avatarOwner}`, payload);
            }
            startAvatarPoll();
        } else if (typeof AvatarPreview.state === 'function') {
            const failState = AvatarPreview.state(0) || {};
            const failStatus = String(failState.status || 'AvatarPreview.create recusado');
            console.warn(`[viccs-ui] AvatarPreview.create retornou 0 para '${avatarOwner}': ${failStatus}`);
            const failPayload = { owner: avatarOwner, ok: false, ready: false, visible: false, status: failStatus };
            if (avatarViewId >= 0) Web.emit(avatarViewId, 'viccs:avatar:state', failPayload);
            Events.emit(`viccs:ui:avatar:state:${avatarOwner}`, failPayload);
        }
    } catch (err) {
        avatarPreviewId = 0;
        const errMsg = err instanceof Error ? err.message : String(err || 'erro desconhecido');
        console.warn(`[viccs-ui] Erro em AvatarPreview.create (${avatarOwner}): ${errMsg}`);
    }
    return avatarPreviewId;
}

function updateAvatarPreview(owner, patch = {}) {
    if (!avatarPreviewId || (owner && avatarOwner && avatarOwner !== owner)) return;
    if (typeof AvatarPreview === 'undefined' || typeof AvatarPreview.update !== 'function') return;

    if (patch.framing) avatarFraming = String(patch.framing);
    if (Number.isFinite(Number(patch.yaw))) avatarYaw = Number(patch.yaw);

    const payload = {
        camera: { framing: avatarFraming, yaw: avatarYaw },
    };
    if ('visible' in patch && avatarViewId >= 0) {
        payload.anchor = {
            view: avatarViewId,
            rect: {
                x: Math.round(Number(patch.x) || 0),
                y: Math.round(Number(patch.y) || 0),
                w: Math.round(Number(patch.w) || 0),
                h: Math.round(Number(patch.h) || 0),
                visible: Boolean(patch.visible),
            },
        };
    }

    try {
        const updated = AvatarPreview.update(avatarPreviewId, payload);
        if (typeof AvatarPreview.state === 'function') {
            const st = AvatarPreview.state(avatarPreviewId) || {};
            if (updated === false && st.status) {
                console.warn(`[viccs-ui] AvatarPreview.update recusado (${avatarOwner}): ${st.status}`);
            }
            const statePayload = { owner: avatarOwner, ...st };
            if (avatarViewId >= 0) Web.emit(avatarViewId, 'viccs:avatar:state', statePayload);
            if (avatarOwner) Events.emit(`viccs:ui:avatar:state:${avatarOwner}`, statePayload);
        }
    } catch (_) { }
}

function bindAvatarViewHandlers(viewId, defaultOwner) {
    if (viewId < 0) return;
    Web.on(viewId, 'avatar:claim', (raw) => {
        const d = parseJsonSafe(raw, {});
        claimAvatarPreview(d.owner || defaultOwner, viewId, d);
    });
    Web.on(viewId, 'avatar:bounds', (raw) => {
        const d = parseJsonSafe(raw, {});
        updateAvatarPreview(d.owner || defaultOwner, d);
    });
    Web.on(viewId, 'avatar:rotate', (raw) => {
        const d = parseJsonSafe(raw, {});
        updateAvatarPreview(d.owner || defaultOwner, { yaw: d.yaw });
    });
    Web.on(viewId, 'avatar:framing', (raw) => {
        const d = parseJsonSafe(raw, {});
        updateAvatarPreview(d.owner || defaultOwner, { framing: d.framing });
    });
    Web.on(viewId, 'avatar:release', (raw) => {
        const d = parseJsonSafe(raw, {});
        releaseAvatarPreview(d.owner || defaultOwner);
    });
}

function ensureHudView() {
    if (hudView >= 0) return true;
    hudView = Web.createView(HUD_URL, { visible: false, focus: false, zIndex: 40 });
    if (hudView < 0) return false;
    Web.on(hudView, 'ready', () => {
        hudReady = true;
        Web.emit(hudView, 'viccs:ui:hud:layout', hudLayoutState);
        pushHudUpdate();
    });
    Web.on(hudView, 'hud:layout:save', (raw) => {
        const d = parseJsonSafe(raw, {});
        Events.emitServer('viccs:ui:hud:layout:save', JSON.stringify(d));
        closeHudEditor();
    });
    Web.on(hudView, 'hud:layout:load', (raw) => {
        const d = parseJsonSafe(raw, {});
        Events.emitServer('viccs:ui:hud:layout:load', JSON.stringify(d));
    });
    Web.on(hudView, 'hud:layout:rename', (raw) => {
        const d = parseJsonSafe(raw, {});
        Events.emitServer('viccs:ui:hud:layout:rename', JSON.stringify(d));
    });
    Web.on(hudView, 'hud:editor:close', () => {
        closeHudEditor();
    });
    return true;
}

function openHudEditor(stateOverride = null) {
    if (stateOverride && typeof stateOverride === 'object') {
        hudLayoutState = { ...hudLayoutState, ...stateOverride };
    }
    if (!ensureHudView()) return;
    closeEyeOverlay();
    closeParchment();
    closeBookOverlay(true);
    hudEditorOpen = true;
    if (!hudEditorLease) {
        try {
            hudEditorLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'hud-editor' });
        } catch (_) { }
    }
    try {
        if (typeof Input !== 'undefined' && typeof Input.showCursor === 'function') Input.showCursor(true);
    } catch (_) { }
    hudVisible = true;
    Web.showView(hudView);
    Web.focusView(hudView, true);
    pushHudUpdate();
    Web.emit(hudView, 'viccs:ui:hud:editor', {
        open: true,
        ...hudLayoutState,
    });
}

function closeHudEditor() {
    const wasOpen = hudEditorOpen;
    hudEditorOpen = false;
    if (hudView >= 0) {
        try { Web.focusView(hudView, false); } catch (_) { }
        if (hudReady) {
            try { Web.emit(hudView, 'viccs:ui:hud:editor', { open: false }); } catch (_) { }
        }
    }
    try {
        if (typeof Input !== 'undefined' && typeof Input.showCursor === 'function') Input.showCursor(false);
    } catch (_) { }
    if (hudEditorLease) {
        try { hudEditorLease.release(); } catch (_) { }
        hudEditorLease = null;
    }
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.restorePlayerInput === 'function') {
            LocalPlayer.restorePlayerInput();
        }
    } catch (_) { }
    if (wasOpen) {
        pushHudUpdate();
    }
}

function shouldShowHud() {
    if (!hudConfig.enabled || !hudMeta.hasCharacter) return false;
    if (hudEditorOpen) return true;
    if (bookOpen || parchmentFocused || nativeSettingsBypass || isNativeMapOpen() || Date.now() < nativeMapOpenGraceUntil) {
        return false;
    }
    try {
        if (Hmp.input.controls.held()) return false;
    } catch (_) { }
    return true;
}

function syncNativeHudPolicy(shouldHideNative, options = {}) {
    if (typeof Hud === 'undefined') return;
    if (shouldHideNative && hudConfig.hideNativeHudGroups !== false) {
        const force = Boolean(options?.force);
        const now = Date.now();
        const periodicRefreshDue = (now - lastHudPolicyEnforceAt) >= 1200;
        const keepSet = new Set(
            (Array.isArray(hudConfig.nativeGroupsKeepVisible) ? hudConfig.nativeGroupsKeepVisible : [])
                .map((g) => String(g || '').trim().toLowerCase())
                .filter(Boolean),
        );
        let detectedGroups = [];
        try {
            if (typeof Hud.groups === 'function') {
                const list = Hud.groups();
                if (Array.isArray(list) && list.length) {
                    detectedGroups = list;
                }
            }
        } catch (_) { }

        const configured = Array.isArray(hudConfig.nativeGroupsToHide) ? hudConfig.nativeGroupsToHide : ['*'];
        const hideAll = configured.includes('*') || configured.length === 0;

        let targets = [];
        if (hideAll) {
            targets = detectedGroups.length
                ? detectedGroups
                : ['minimap', 'status', 'spellbar', 'reticle', 'quests', 'chat', 'actionring', 'tools'];
        } else {
            const wantLower = new Set(configured.map((g) => String(g || '').trim().toLowerCase()).filter(Boolean));
            targets = detectedGroups.length
                ? detectedGroups.filter((g) => wantLower.has(String(g || '').trim().toLowerCase()))
                : configured;
        }

        let appliedAny = false;
        for (const rawGroup of targets) {
            const grp = String(rawGroup || '').trim();
            if (!grp) continue;
            if (keepSet.has(grp.toLowerCase())) continue;
            if (!force && !periodicRefreshDue && hudPolicyHiddenGroups.has(grp)) continue;
            try {
                if (typeof Hud.hideGroup === 'function') {
                    Hud.hideGroup(grp);
                    hudPolicyHiddenGroups.add(grp);
                    appliedAny = true;
                }
            } catch (_) { }
        }
        if (force || periodicRefreshDue || appliedAny) {
            lastHudPolicyEnforceAt = now;
        }
        return;
    }

    lastHudPolicyEnforceAt = 0;
    for (const grp of Array.from(hudPolicyHiddenGroups)) {
        hudPolicyHiddenGroups.delete(grp);
        try {
            if (typeof Hud.showGroup === 'function') Hud.showGroup(grp);
        } catch (_) { }
    }
}

function clearHudPolicyTimers() {
    while (hudPolicyTimers.length > 0) {
        const t = hudPolicyTimers.pop();
        try { clearTimeout(t); } catch (_) { }
    }
}

function scheduleNativeHudEnforcement() {
    clearHudPolicyTimers();
    const apply = () => {
        if (nativeSettingsBypass || !hudConfig.enabled || hudConfig.hideNativeHudGroups === false) return;
        syncNativeHudPolicy(true, { force: true });
    };
    apply();
    for (const delayMs of [150, 500, 1200, 2500]) {
        hudPolicyTimers.push(setTimeout(apply, delayMs));
    }
}

function readLocalPlayerPosition() {
    try {
        if (typeof LocalPlayer?.getPosition === 'function') {
            const pos = LocalPlayer.getPosition();
            if (pos && Number.isFinite(Number(pos.x))) {
                return { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) };
            }
        }
        if (LocalPlayer?.position && Number.isFinite(Number(LocalPlayer.position.x))) {
            return {
                x: Number(LocalPlayer.position.x),
                y: Number(LocalPlayer.position.y),
                z: Number(LocalPlayer.position.z),
            };
        }
    } catch (_) { }
    return null;
}

function readLocalCameraYaw() {
    try {
        if (typeof Camera?.capture === 'function') {
            const cam = Camera.capture();
            const rotYaw = Number(cam?.rotation?.yaw ?? cam?.yaw);
            if (Number.isFinite(rotYaw)) return rotYaw;
        }
        if (typeof LocalPlayer?.getControlRotation === 'function') {
            const ctrlYaw = Number(LocalPlayer.getControlRotation()?.yaw);
            if (Number.isFinite(ctrlYaw)) return ctrlYaw;
        }
    } catch (_) { }
    return 0;
}

function readLatestMapImage() {
    if (typeof MapCapture?.lastImage !== 'function') return null;
    try {
        const uri = MapCapture.lastImage({ maxBytes: 2097152 });
        if (typeof uri === 'string' && uri.startsWith('data:image/')) return uri;
    } catch (_) { }
    try {
        const fallbackUri = MapCapture.lastImage();
        if (typeof fallbackUri === 'string' && fallbackUri.startsWith('data:image/')) return fallbackUri;
    } catch (_) { }
    return null;
}

function pushHudUpdate() {
    syncNativeMenuEscapeGate();
    if (hudView < 0 || !hudReady) return;
    const allow = shouldShowHud();
    if (!allow) {
        if (isNativeMapOpen() && !nativeMenuWatchTimer) {
            startNativeMenuWatcher(800);
        }
        const keepNativeHidden = Boolean(
            hudConfig.enabled
            && hudConfig.hideNativeHudGroups !== false
            && !nativeSettingsBypass
        );
        syncNativeHudPolicy(keepNativeHidden);
        if (hudVisible) {
            hudVisible = false;
            Web.emit(hudView, 'viccs:ui:hud:hide', {});
            Web.hideView(hudView);
        }
        return;
    }

    syncNativeHudPolicy(true);

    let health = null;
    let maxHealth = null;
    let wandEquipped = false;
    const playerPos = readLocalPlayerPosition();
    const cameraYaw = readLocalCameraYaw();
    let minimapState = null;

    try {
        if (typeof LocalPlayer?.gameplayStat === 'function') {
            health = LocalPlayer.gameplayStat('Health');
            maxHealth = LocalPlayer.gameplayStat('Health', 'max');
        }
        if (typeof LocalPlayer?.wand?.isEquipped === 'function') {
            wandEquipped = Boolean(LocalPlayer.wand.isEquipped());
        }
        if (typeof Minimap?.state === 'function') {
            minimapState = Minimap.state();
        }

        const latestImg = readLatestMapImage();
        if (latestImg) hudMinimapImage = latestImg;

        const now = Date.now();
        const movedDist = (playerPos && lastCapturedPos)
            ? Math.hypot(playerPos.x - lastCapturedPos.x, playerPos.y - lastCapturedPos.y)
            : Infinity;
        const intervalDue = (now - lastMinimapPollAt) >= (Number(hudConfig.minimapPollMs) || 1800);

        if (!mapCaptureInFlight && (intervalDue || movedDist >= 450) && typeof MapCapture?.capture === 'function') {
            lastMinimapPollAt = now;
            if (playerPos) lastCapturedPos = { ...playerPos };
            const heightOffset = Number(hudConfig.minimapCaptureHeightCm) || 1600;
            const spanCm = Number(hudConfig.minimapCaptureSpanCm) || 5500;
            let queued = false;
            try {
                queued = Boolean(playerPos
                    ? MapCapture.capture({
                        x: playerPos.x,
                        y: playerPos.y,
                        z: playerPos.z + heightOffset,
                        span: spanCm,
                        size: 256,
                        yaw: 0,
                        atmosphere: false,
                        name: 'viccs_minimap',
                    })
                    : MapCapture.capture({ span: spanCm, size: 256, atmosphere: false, name: 'viccs_minimap' }));
            } catch (_) {
                try { queued = Boolean(MapCapture.capture()); } catch (_) { }
            }
            if (queued) mapCaptureInFlight = true;
        }
    } catch (_) { }

    if (!hudVisible) {
        hudVisible = true;
        Web.showView(hudView);
    }
    Web.emit(hudView, 'viccs:ui:hud:update', {
        visible: true,
        reduceMotion: Boolean(hudConfig.reduceMotion),
        house: currentHouseTheme || hudMeta.house,
        houseLabel: hudMeta.houseLabel,
        yearLabel: hudMeta.yearLabel,
        name: hudMeta.name,
        galleons: hudMeta.galleons,
        health,
        maxHealth,
        wandEquipped,
        playerPos,
        cameraYaw,
        minimapImage: hudMinimapImage,
        minimapSpanCm: Number(hudConfig.minimapCaptureSpanCm) || 5500,
        minimapState,
        needs: hudNeeds,
        spells: hudSpells,
        quests: hudQuests,
        layout: hudLayoutState?.layout || null,
        editorOpen: hudEditorOpen,
    });
}

function startHudPoll() {
    if (hudPollTimer) clearInterval(hudPollTimer);
    const interval = Math.max(120, Number(hudConfig.pollIntervalMs) || 180);
    hudPollTimer = setInterval(() => {
        if (hudView >= 0 && hudReady) pushHudUpdate();
    }, interval);
}

function parseJsonSafe(raw, fallback = {}) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return fallback;
    }
}

function publishLocalTheme(house) {
    const normalized = String(house || '').trim().toLowerCase();
    if (!['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(normalized)) return;
    currentHouseTheme = normalized;
    try {
        Events.emit('viccs:theme:changed', { house: currentHouseTheme });
    } catch (_) { }
    if (eyeView >= 0 && eyeReady) Web.emit(eyeView, 'viccs:ui:theme', { house: currentHouseTheme });
    if (bookView >= 0 && bookReady) Web.emit(bookView, 'viccs:ui:theme', { house: currentHouseTheme });
    if (hudView >= 0 && hudReady) Web.emit(hudView, 'viccs:ui:theme', { house: currentHouseTheme });
}

function isNativeMapOpen() {
    try {
        if (typeof Game === 'undefined') return false;
        if (typeof Game._mapState === 'function') {
            const ms = Game._mapState();
            if (ms && (
                ms.mapActive === true
                || ms.uiShown === true
                || ms.inMenuTransition === true
                || ms.fieldGuideTransition === true
                || ms.possessedIsMapPawn === true
                || ms.standInHeld === true
                || (ms.uiManager === true && ms.possessedIsBody === false)
            )) {
                return true;
            }
            const possessedCls = String(ms?.possessedClass || '').trim().toLowerCase();
            if (possessedCls.includes('mappawn')) return true;
            const msMenu = String(ms?.activeMenu || '').trim().toLowerCase();
            if (msMenu && msMenu !== 'none') return true;
        }
        if (typeof Game._menuPagesState === 'function') {
            const st = Game._menuPagesState();
            if (st && (st.open === true || st.uiShown === true || st.inMenuTransition === true || st.fieldGuideTransition === true || st.pauseLock === true)) {
                return true;
            }
            const activeMenu = String(st?.activeMenu || '').trim().toLowerCase();
            if (activeMenu && activeMenu !== 'none') return true;
            if (st?.tabIndex !== null && st?.tabIndex !== undefined && Number.isFinite(Number(st.tabIndex)) && Number(st.tabIndex) >= 0) {
                return true;
            }
        }
        if (typeof Game.menuPageState === 'function') {
            try {
                const legacy = Game.menuPageState('map');
                if (legacy && (legacy.open || legacy.mapActive)) return true;
            } catch (_) { }
        }
    } catch (_) { }
    return false;
}

function stopNativeMenuWatcher() {
    if (nativeMenuWatchTimer) {
        clearInterval(nativeMenuWatchTimer);
        nativeMenuWatchTimer = null;
    }
}

function startNativeMenuWatcher(holdMs = 3500) {
    nativeMenuPendingUntil = Math.max(nativeMenuPendingUntil, Date.now() + Math.max(250, Number(holdMs) || 3500));
    if (nativeMenuWatchTimer) return;
    nativeMenuWatchTimer = setInterval(() => {
        const openNow = isNativeMapOpen();
        const stillWaiting = Date.now() < nativeMenuPendingUntil || Date.now() < nativeMapOpenGraceUntil;
        syncNativeMenuEscapeGate();
        if (openNow) {
            if (hudVisible) {
                hudVisible = false;
                Web.emit(hudView, 'viccs:ui:hud:hide', {});
                Web.hideView(hudView);
            }
        } else if (!stillWaiting) {
            stopNativeMenuWatcher();
            pushHudUpdate();
        }
    }, 50);
}

function setEscapeSwallowed(swallow) {
    const next = Boolean(swallow);
    if (next === escapeSwallowedByUs) return;
    try {
        if (typeof Game !== 'undefined' && typeof Game.setKeySwallowed === 'function') {
            Game.setKeySwallowed('escape', next);
            escapeSwallowedByUs = next;
        }
    } catch (_) { }
}

function syncNativeMenuEscapeGate() {
    const shouldSuppress = Boolean(bookConfig.enabled && bookConfig.disableNativePauseMenu && !nativeSettingsBypass);
    const mapNow = isNativeMapOpen();
    if (!shouldSuppress) {
        nativeMapWasOpen = false;
        setEscapeSwallowed(false);
        return;
    }
    if (typeof Game !== 'undefined' && typeof Game.setMenuPageEnabled === 'function' && typeof Game.setKeySwallowed === 'function') {
        const holdWindow = Date.now() < nativeMenuPendingUntil;
        setEscapeSwallowed(!mapNow && !holdWindow);
    }
    if (mapNow !== nativeMapWasOpen) {
        nativeMapWasOpen = mapNow;
        if (mapNow) {
            startNativeMenuWatcher(800);
        } else {
            syncNativeHudPolicy(Boolean(hudConfig.enabled && hudConfig.hideNativeHudGroups !== false && !nativeSettingsBypass));
        }
    }
}

function ensureNativeMapUnlocked() {
    try {
        if (typeof Game === 'undefined') return;
        if (typeof Game.setPauseMenuEnabled === 'function') {
            Game.setPauseMenuEnabled(true);
        }
        if (typeof Game.setMenuPageEnabled === 'function') {
            Game.setMenuPageEnabled('map', true);
        }
        if (typeof Game.setKeySwallowed === 'function') {
            Game.setKeySwallowed('m', false);
        }
        const st = typeof Game._menuPagesState === 'function' ? Game._menuPagesState() : null;
        if (st && Array.isArray(st.hidden) && st.hidden.includes('map') && typeof Game._menuTabToggle === 'function') {
            Game._menuTabToggle('map', true);
        }
    } catch (_) { }
}

function tryOpenNativeWorldMap() {
    if (nativeMapRetryTimer) {
        clearTimeout(nativeMapRetryTimer);
        nativeMapRetryTimer = null;
    }
    const wasOpen = isNativeMapOpen();
    ensureNativeMapUnlocked();
    setEscapeSwallowed(false);
    if (!wasOpen) {
        nativeMapOpenGraceUntil = Date.now() + 700;
    } else {
        nativeMapOpenGraceUntil = 0;
    }
    startNativeMenuWatcher(wasOpen ? 1600 : 3500);
    if (!wasOpen && hudVisible) {
        hudVisible = false;
        Web.emit(hudView, 'viccs:ui:hud:hide', {});
        Web.hideView(hudView);
    }

    nativeMapRetryTimer = setTimeout(() => {
        nativeMapRetryTimer = null;
        if (wasOpen) {
            if (isNativeMapOpen()) {
                try {
                    if (typeof Game?._closeMap === 'function') {
                        Game._closeMap();
                    }
                } catch (_) { }
            }
            syncNativeMenuEscapeGate();
            pushHudUpdate();
            return;
        }
        if (isNativeMapOpen()) {
            syncNativeMenuEscapeGate();
            pushHudUpdate();
            return;
        }
        try {
            if (typeof Game !== 'undefined') {
                if (typeof Game._menuTabToggle === 'function') {
                    Game._menuTabToggle('map', true);
                }
                if (typeof Game._openMap === 'function') {
                    Game._openMap();
                } else if (typeof Game._menuPageHotkey === 'function') {
                    Game._menuPageHotkey('map');
                }
            }
        } catch (_) { }

        nativeMapRetryTimer = setTimeout(() => {
            nativeMapRetryTimer = null;
            syncNativeMenuEscapeGate();
            pushHudUpdate();
            if (!isNativeMapOpen()) {
                nativeMapOpenGraceUntil = 0;
                nativeMenuPendingUntil = 0;
                stopNativeMenuWatcher();
                syncNativeMenuEscapeGate();
                pushHudUpdate();
                notifyClient('O mapa mundial padrão do jogo não pôde ser aberto nesta área.', 'inform');
            }
        }, 160);
    }, 140);
}

function setNativePauseSuppressed(suppressed) {
    try {
        if (typeof Game !== 'undefined') {
            const hasGranularMenuControl = typeof Game.setMenuPageEnabled === 'function' && typeof Game.setKeySwallowed === 'function';
            if (hasGranularMenuControl) {
                // Mantém o Field Guide acessível para que a tecla M abra o mapa nativo,
                // mas desabilita as páginas substituídas pelo servidor e intercepta ESC fora do mapa.
                if (suppressed) {
                    ensureNativeMapUnlocked();
                    for (const page of DISABLED_NATIVE_MENU_PAGES) {
                        Game.setMenuPageEnabled(page, false);
                    }
                    nativeMenuPagesSuppressed = true;
                    setEscapeSwallowed(!isNativeMapOpen());
                } else {
                    setEscapeSwallowed(false);
                    if (nativeMenuPagesSuppressed) {
                        Game.setMenuPageEnabled('map', true);
                        for (const page of DISABLED_NATIVE_MENU_PAGES) {
                            Game.setMenuPageEnabled(page, true);
                        }
                        nativeMenuPagesSuppressed = false;
                    }
                }
            } else if (typeof Game.setPauseMenuEnabled === 'function') {
                Game.setPauseMenuEnabled(!suppressed);
            }
            if (!suppressed) {
                if (typeof Game.setActionScreenEnabled === 'function') Game.setActionScreenEnabled(true);
                if (typeof Game.setToolWheelEnabled === 'function') Game.setToolWheelEnabled(true);
            }
        }
    } catch (_) { }
}

function applyNativePauseRule() {
    const shouldSuppress = Boolean(bookConfig.enabled && bookConfig.disableNativePauseMenu && !nativeSettingsBypass);
    setNativePauseSuppressed(shouldSuppress);
    if (nativeSettingsBypass) syncNativeHudPolicy(false);
}

function clearNativeSettingsWatcher() {
    nativeSettingsBypass = false;
}

function closeAllCustomOverlaysForNativeMenu() {
    closeHudEditor();
    closeEyeOverlay();
    closeParchment();
    closeBookOverlay(true);
    try {
        Events.emit('viccs:ui:nativeMenu:closeCustom', JSON.stringify({ reason: 'f10', active: true }));
    } catch (_) { }
}

function setNativeMenuMode(enabled, options = {}) {
    const now = Date.now();
    if (!options.force && (now - lastNativeMenuToggleAt) < 250) {
        return nativeSettingsBypass;
    }
    lastNativeMenuToggleAt = now;

    const next = Boolean(enabled);
    if (next) {
        closeAllCustomOverlaysForNativeMenu();
        nativeSettingsBypass = true;
        setNativePauseSuppressed(false);
        registerShortcuts();
        pushHudUpdate();
        if (!options.silent) {
            notifyClient('Modo Menu Nativo ATIVADO: ESC, I, M, G, T e Tab abrem os menus do jogo. Pressione F10 novamente para voltar às UIs do servidor.', 'inform');
        }
    } else {
        nativeSettingsBypass = false;
        applyNativePauseRule();
        registerShortcuts();
        pushHudUpdate();
        if (!options.silent) {
            notifyClient('UIs do servidor reativadas (ESC = Livro do Jogador, F10 = Menu Nativo).', 'inform');
        }
    }
    return nativeSettingsBypass;
}

function toggleNativeMenuMode(forceState = null) {
    const next = typeof forceState === 'boolean' ? forceState : !nativeSettingsBypass;
    return setNativeMenuMode(next);
}

function enterNativeSettingsBypass() {
    return setNativeMenuMode(true);
}

// ── Parchment Modal ─────────────────────────────────────────────
function ensureParchmentView() {
    if (parchmentView >= 0) return true;
    parchmentView = Web.createView(PARCHMENT_URL, { visible: false, focus: false, zIndex: 205 });
    if (parchmentView < 0) return false;

    Web.on(parchmentView, 'ready', () => {
        parchmentReady = true;
        if (pendingParchment) {
            const p = pendingParchment;
            pendingParchment = null;
            openParchment(p);
        }
    });

    Web.on(parchmentView, 'close', () => closeParchment());
    Web.on(parchmentView, 'nativeSettings', () => {
        closeParchment();
        toggleNativeMenuMode();
    });
    return true;
}

function openParchment(data) {
    closeEyeOverlay();
    closeBookOverlay(true);
    if (!ensureParchmentView() || !parchmentReady) {
        pendingParchment = data;
        return;
    }
    if (!parchmentFocused) {
        parchmentLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'parchment' });
        Web.showView(parchmentView);
        Web.focusView(parchmentView);
        parchmentFocused = true;
        pushHudUpdate();
    }
    Web.emit(parchmentView, 'viccs:ui:parchment:open', data || {});
}

function closeParchment() {
    if (parchmentView >= 0) {
        try { Web.focusView(parchmentView, false); } catch (_) { }
        Web.emit(parchmentView, 'viccs:ui:parchment:close', {});
        Web.hideView(parchmentView);
    }
    if (parchmentFocused) {
        parchmentFocused = false;
        parchmentLease?.release();
        parchmentLease = null;
        pushHudUpdate();
    }
}

// ── Fade Curtain ────────────────────────────────────────────────
function ensureFadeView() {
    if (fadeView >= 0) return true;
    fadeView = Web.createView(FADE_URL, { visible: false, focus: false, zIndex: 240 });
    if (fadeView < 0) return false;

    Web.on(fadeView, 'ready', () => {
        fadeReady = true;
        if (pendingFade) {
            const f = pendingFade;
            pendingFade = null;
            applyFade(f);
        }
    });
    return true;
}

function applyFade(data) {
    if (fadeFallbackTimer) {
        clearTimeout(fadeFallbackTimer);
        fadeFallbackTimer = null;
    }
    if (!ensureFadeView() || !fadeReady) {
        pendingFade = data;
        return;
    }
    Web.showView(fadeView);
    Web.emit(fadeView, 'viccs:ui:fade', data || {});
    if (data?.direction === 'out') {
        const waitMs = Math.max(200, Math.min(2000, Number(data.durationMs) || 550)) + 80;
        fadeFallbackTimer = setTimeout(() => {
            if (fadeView >= 0) Web.hideView(fadeView);
        }, waitMs);
    } else {
        // Garantia anti-travamento caso o callback de saída nunca dispare
        fadeFallbackTimer = setTimeout(() => {
            if (fadeView >= 0) Web.hideView(fadeView);
        }, 4500);
    }
}

// ── Olho Mágico (Alt — Retícula pura de observação no mundo) ───
function captureAimSnapshot() {
    let camera = null;
    let playerPos = null;
    let traceHit = null;

    try {
        if (typeof Camera !== 'undefined' && typeof Camera.capture === 'function') {
            const cam = Camera.capture();
            if (cam?.position && cam?.rotation) {
                camera = { position: cam.position, rotation: cam.rotation };
            }
        }
    } catch (_) { }

    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.getPosition === 'function') {
            playerPos = LocalPlayer.getPosition();
        }
    } catch (_) { }

    try {
        if (camera && typeof World !== 'undefined' && typeof World.lineTrace === 'function') {
            const pitch = (Number(camera.rotation.pitch) || 0) * (Math.PI / 180);
            const yaw = (Number(camera.rotation.yaw) || 0) * (Math.PI / 180);
            const cosP = Math.cos(pitch);
            const fx = cosP * Math.cos(yaw);
            const fy = cosP * Math.sin(yaw);
            const fz = Math.sin(pitch);
            const range = Number(eyeConfig.radiusCm) || 1800;
            const start = camera.position;
            const end = {
                x: start.x + (fx * range),
                y: start.y + (fy * range),
                z: start.z + (fz * range),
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

    return { camera, playerPos, traceHit };
}

function buildScanSignature(scan) {
    const hitKey = scan.traceHit?.levelObjectKey || scan.traceHit?.actor?.name || '';
    const camYaw = scan.camera?.rotation ? Math.round((Number(scan.camera.rotation.yaw) || 0) / 8) : 0;
    const camPitch = scan.camera?.rotation ? Math.round((Number(scan.camera.rotation.pitch) || 0) / 8) : 0;
    const px = scan.playerPos ? Math.round((Number(scan.playerPos.x) || 0) / 80) : 0;
    const py = scan.playerPos ? Math.round((Number(scan.playerPos.y) || 0) / 80) : 0;
    return `${hitKey}|${camYaw},${camPitch}|${px},${py}`;
}

function ensureEyeView() {
    if (eyeView >= 0) return true;
    eyeView = Web.createView(EYE_URL, { visible: false, focus: false, zIndex: 215 });
    if (eyeView < 0) return false;

    Web.on(eyeView, 'ready', () => {
        eyeReady = true;
        if (pendingEye) {
            const e = pendingEye;
            pendingEye = null;
            openEyeOverlay(e);
        }
    });
    return true;
}

function isPhysicalKeyDown(keyName) {
    try {
        return typeof Key !== 'undefined' && typeof Key.isDown === 'function' && Boolean(Key.isDown(keyName));
    } catch (_) {
        return false;
    }
}

function isEyeHoldKeyPhysicallyDown() {
    const configured = String(eyeConfig.key || 'alt').trim().toLowerCase() || 'alt';
    if (configured === 'alt') {
        return isPhysicalKeyDown('alt') || isPhysicalKeyDown('lalt') || isPhysicalKeyDown('ralt');
    }
    return isPhysicalKeyDown(configured);
}

function setEyeFSwallowed(swallow) {
    const next = Boolean(swallow);
    if (next === eyeFSwallowedByUs) return;
    try {
        if (typeof Game !== 'undefined' && typeof Game.setKeySwallowed === 'function') {
            Game.setKeySwallowed('f', next);
            eyeFSwallowedByUs = next;
        }
    } catch (_) { }
}

function syncStandaloneInteractPrompt() {
    const standalone = !eyeConfig.enabled || nativeSettingsBypass;
    try {
        Events.emit('hmp-interact:standalone', standalone);
    } catch (_) { }
    try {
        const interactApi = Imports.get('hmp-interact');
        interactApi?.setStandalonePrompt?.(standalone);
    } catch (_) { }
}

function stopEyeScanLoop() {
    if (eyeScanTimer) {
        clearInterval(eyeScanTimer);
        eyeScanTimer = null;
    }
    if (eyeKeyPollTimer) {
        clearInterval(eyeKeyPollTimer);
        eyeKeyPollTimer = null;
    }
    eyeConfirmKeyWasDown = { f: false, enter: false };
    eyeHoldConfirmedDown = false;
    lastEyeSignature = '';
    lastEyeEmitAt = 0;
}

function startEyeScanLoop() {
    stopEyeScanLoop();
    const intervalMs = Math.max(100, Math.min(400, Number(eyeConfig.scanIntervalMs) || 140));
    const syncMs = Math.max(250, Math.min(1200, Number(eyeConfig.syncIntervalMs) || 450));

    eyeHoldConfirmedDown = isEyeHoldKeyPhysicallyDown();
    eyeConfirmKeyWasDown = {
        f: isPhysicalKeyDown('f'),
        enter: isPhysicalKeyDown('enter') || isPhysicalKeyDown('return'),
    };

    eyeScanTimer = setInterval(() => {
        if (!eyeOpen) return;
        const scan = captureAimSnapshot();
        const sig = buildScanSignature(scan);
        const now = Date.now();
        if (sig !== lastEyeSignature || (now - lastEyeEmitAt) >= syncMs) {
            lastEyeSignature = sig;
            lastEyeEmitAt = now;
            Events.emitServer('viccs:ui:eye:scan', JSON.stringify(scan));
        }
    }, intervalMs);

    // Polling de baixa latência para ALT+F: no Windows, segurar ALT gera WM_SYSKEYDOWN
    // e pode não disparar Key.bind('f'), então monitoramos Key.isDown('f') enquanto eyeOpen.
    eyeKeyPollTimer = setInterval(() => {
        if (!eyeOpen || bookOpen || parchmentFocused || nativeSettingsBypass) return;
        if (eyeConfig.mode === 'hold' && eyeHoldPressed) {
            const heldNow = isEyeHoldKeyPhysicallyDown();
            if (heldNow) eyeHoldConfirmedDown = true;
            else if (eyeHoldConfirmedDown || (Date.now() - lastEyeDownAt) >= 160) {
                closeEyeOverlay();
                return;
            }
        }
        const fNow = isPhysicalKeyDown('f');
        const enterNow = isPhysicalKeyDown('enter') || isPhysicalKeyDown('return');
        const fEdge = fNow && !eyeConfirmKeyWasDown.f;
        const enterEdge = enterNow && !eyeConfirmKeyWasDown.enter;
        eyeConfirmKeyWasDown.f = fNow;
        eyeConfirmKeyWasDown.enter = enterNow;
        if (fEdge || enterEdge) {
            confirmCurrentEyeTarget();
        }
    }, 40);
}

function openEyeOverlay(data, options = {}) {
    if (bookOpen || parchmentFocused || nativeSettingsBypass) return;
    if (!options.localPreview && Hmp.input.controls.held()) return;
    if (eyeConfig.mode === 'hold' && !eyeHoldPressed && !options.forceOpen) return;
    if (!ensureEyeView() || !eyeReady) {
        pendingEye = data;
        return;
    }
    lastEyeTarget = data?.target || null;
    if (!eyeOpen) {
        // IMPORTANTE: Nunca adquire Hmp.input.controls nem Web.focusView para manter câmera livre e HUD visível
        setEyeFSwallowed(true);
        Web.showView(eyeView);
        eyeOpen = true;
        startEyeScanLoop();
    }
    Web.emit(eyeView, 'viccs:ui:eye:open', {
        house: currentHouseTheme,
        ...(data || {}),
    });
}

function closeEyeOverlay(options = {}) {
    if (options.clearHold !== false) {
        eyeHoldPressed = false;
    }
    setEyeFSwallowed(false);
    stopEyeScanLoop();
    lastEyeTarget = null;
    pendingEye = null;
    if (eyeView >= 0) {
        Web.emit(eyeView, 'viccs:ui:eye:close', {});
        Web.hideView(eyeView);
    }
    eyeOpen = false;
}

function confirmCurrentEyeTarget() {
    const now = Date.now();
    if ((now - lastEyeConfirmAt) < 240) return;
    if (!eyeOpen || !lastEyeTarget) {
        if (eyeView >= 0 && eyeReady) {
            Web.emit(eyeView, 'viccs:ui:eye:feedback', {
                reason: 'Mire em um alvo do mundo para interagir.',
            });
        }
        return;
    }
    lastEyeConfirmAt = now;
    const targetSnapshot = lastEyeTarget;
    const scan = captureAimSnapshot();
    Events.emitServer('viccs:ui:eye:trigger', JSON.stringify({
        id: targetSnapshot.id,
        kind: targetSnapshot.kind,
        providerId: targetSnapshot.providerId,
        ...scan,
    }));
    if (eyeConfig.closeOnTrigger !== false && targetSnapshot.state === 'available') {
        closeEyeOverlay({ clearHold: false });
    }
}

// ── Livro do Jogador (Esc — Hub Pessoal Único) ──────────────────
function ensureBookView() {
    if (bookView >= 0) return true;
    bookView = Web.createView(BOOK_URL, { visible: false, focus: false, zIndex: 220 });
    if (bookView < 0) return false;

    Web.on(bookView, 'ready', () => {
        bookReady = true;
        if (bookPendingTimer) {
            clearTimeout(bookPendingTimer);
            bookPendingTimer = null;
        }
        if (pendingBook) {
            const b = pendingBook;
            pendingBook = null;
            openBookOverlay(b);
        }
    });

    Web.on(bookView, 'close', () => {
        closeBookOverlay(false);
        Events.emitServer('viccs:ui:book:closed', '{}');
    });

    Web.on(bookView, 'action', (raw) => {
        const parsed = parseJsonSafe(raw, {});
        if (parsed?.action === 'open-native-settings') {
            toggleNativeMenuMode(true);
            return;
        }
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:ui:book:action', payload);
    });

    Web.on(bookView, 'nativeSettings', () => toggleNativeMenuMode(true));

    bindAvatarViewHandlers(bookView, 'book');

    return true;
}

function clearBookPendingTimer() {
    if (bookPendingTimer) {
        clearTimeout(bookPendingTimer);
        bookPendingTimer = null;
    }
}

function openBookOverlay(data) {
    closeEyeOverlay();
    if (!ensureBookView() || !bookReady) {
        pendingBook = data;
        clearBookPendingTimer();
        bookPendingTimer = setTimeout(() => {
            bookPendingTimer = null;
            if (!bookReady && pendingBook) {
                pendingBook = null;
                notifyClient('Não foi possível inicializar o Livro do Jogador. Pressione ESC novamente.', 'error');
            }
        }, 3000);
        return;
    }
    clearBookPendingTimer();
    if (!bookOpen) {
        bookLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'player-book' });
        setBookHudHidden(true);
        Web.showView(bookView);
        Web.focusView(bookView);
        bookOpen = true;
        pushHudUpdate();
    }
    Web.emit(bookView, 'viccs:ui:book:open', data || {});
}

function closeBookOverlay(notifyServer = false) {
    clearBookPendingTimer();
    pendingBook = null;
    releaseAvatarPreview('book');
    if (bookView >= 0) {
        try { Web.focusView(bookView, false); } catch (_) { }
        Web.emit(bookView, 'viccs:ui:book:close', {});
        Web.hideView(bookView);
    }
    if (bookOpen) {
        bookOpen = false;
        bookLease?.release();
        bookLease = null;
        setBookHudHidden(false);
        pushHudUpdate();
        if (notifyServer) {
            Events.emitServer('viccs:ui:book:closed', '{}');
        }
    }
}

function normalizeShortcutState(physicalKeyOrEvent, maybeState) {
    if (physicalKeyOrEvent && typeof physicalKeyOrEvent === 'object' && 'state' in physicalKeyOrEvent) {
        return String(physicalKeyOrEvent.state || '').toLowerCase();
    }
    return String(maybeState || '').toLowerCase();
}

function handleEyeShortcutInput(mode, state) {
    const now = Date.now();
    if (state === 'down') {
        if ((now - lastEyeDownAt) < 80) return;
        lastEyeDownAt = now;
        if (mode === 'toggle') {
            if (eyeOpen) closeEyeOverlay();
            else Events.emitServer('viccs:ui:eye:query', JSON.stringify(captureAimSnapshot()));
        } else {
            const wasHeld = eyeHoldPressed;
            eyeHoldPressed = true;
            if (!eyeOpen && !wasHeld) {
                openEyeOverlay({ target: null, nearbyPoints: [] }, { localPreview: true });
                Events.emitServer('viccs:ui:eye:query', JSON.stringify(captureAimSnapshot()));
            }
        }
        return;
    }
    if (state === 'up') {
        if (mode === 'hold') {
            if ((now - lastEyeUpAt) < 80 && !eyeHoldPressed && !eyeOpen) return;
            lastEyeUpAt = now;
            eyeHoldPressed = false;
            if (eyeOpen || pendingEye) {
                closeEyeOverlay();
            }
        }
    }
}

// ── Atalhos Únicos e Sem Conflito (Alt vs Esc) ─────────────────
function registerShortcuts() {
    while (shortcutDisposers.length > 0) {
        const dispose = shortcutDisposers.pop();
        try {
            if (typeof dispose === 'function') dispose();
        } catch (_) { }
    }

    if (eyeConfig.enabled && !nativeSettingsBypass) {
        const mode = eyeConfig.mode === 'toggle' ? 'toggle' : 'hold';
        const configuredEyeKey = String(eyeConfig.key || 'alt').trim().toLowerCase() || 'alt';
        const eyeKeys = configuredEyeKey === 'alt' ? ['alt', 'lalt', 'ralt'] : [configuredEyeKey];

        for (const keyName of eyeKeys) {
            const eyeDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: keyName === configuredEyeKey ? 'magic-eye' : `magic-eye-${keyName}`,
                key: keyName,
                state: 'both',
                priority: 50,
                when: () => eyeConfig.enabled && !nativeSettingsBypass && !bookOpen && !parchmentFocused && (!Hmp.input.controls.held() || eyeOpen || eyeHoldPressed),
                handler: (physicalKey, state) => {
                    handleEyeShortcutInput(mode, normalizeShortcutState(physicalKey, state));
                },
            });
            if (typeof eyeDispose === 'function') shortcutDisposers.push(eyeDispose);
        }

        for (const confirmKey of ['f', 'enter']) {
            const confirmDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: `magic-eye-confirm-${confirmKey}`,
                key: confirmKey,
                state: 'down',
                priority: 60,
                when: () => eyeOpen && !bookOpen && !parchmentFocused && !nativeSettingsBypass && !Hmp.input.controls.held(),
                handler: () => confirmCurrentEyeTarget(),
            });
            if (typeof confirmDispose === 'function') shortcutDisposers.push(confirmDispose);
        }

        const escCloseEyeDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'magic-eye-close-esc',
            key: 'escape',
            state: 'down',
            priority: 65,
            when: () => eyeOpen && !bookOpen && !nativeSettingsBypass,
            handler: () => closeEyeOverlay(),
        });
        if (typeof escCloseEyeDispose === 'function') shortcutDisposers.push(escCloseEyeDispose);
    }

    const mapOpenDispose = Hmp.input.shortcuts.register({
        resource: 'viccs-ui',
        id: 'native-world-map-open',
        key: 'm',
        state: 'down',
        priority: 35,
        when: () => bookConfig.enabled && !eyeOpen && !bookOpen && !parchmentFocused && !nativeSettingsBypass && !Hmp.input.controls.held(),
        handler: () => tryOpenNativeWorldMap(),
    });
    if (typeof mapOpenDispose === 'function') shortcutDisposers.push(mapOpenDispose);

    syncStandaloneInteractPrompt();

    if (bookConfig.enabled) {
        if (!nativeSettingsBypass) {
            const escOpenBookDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'player-book-open',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 40,
                when: () => bookConfig.enabled && !eyeOpen && !parchmentFocused && !nativeSettingsBypass && !isNativeMapOpen() && Date.now() >= nativeMenuPendingUntil && !Hmp.input.controls.held(),
                handler: () => {
                    Events.emitServer('viccs:ui:book:toggle', '{}');
                },
            });
            if (typeof escOpenBookDispose === 'function') shortcutDisposers.push(escOpenBookDispose);

            const escCloseBookDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'player-book-close',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 66,
                when: () => bookOpen,
                handler: () => closeBookOverlay(true),
            });
            if (typeof escCloseBookDispose === 'function') shortcutDisposers.push(escCloseBookDispose);

            const escCloseHudEditorDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'hud-editor-close',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 68,
                when: () => hudEditorOpen,
                handler: () => closeHudEditor(),
            });
            if (typeof escCloseHudEditorDispose === 'function') shortcutDisposers.push(escCloseHudEditorDispose);
        }

        const settingsDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'native-settings-bypass',
            key: bookConfig.settingsKey || 'f10',
            state: 'down',
            priority: 950,
            when: () => bookConfig.enabled !== false,
            handler: () => toggleNativeMenuMode(),
        });
        if (typeof settingsDispose === 'function') shortcutDisposers.push(settingsDispose);
    }
}

// ── Server Event Bindings ───────────────────────────────────────
Events.on('viccs:ui:parchment:open', (raw) => openParchment(parseJsonSafe(raw, {})));
Events.on('viccs:ui:parchment:close', () => closeParchment());
Events.on('viccs:ui:fade', (raw) => applyFade(parseJsonSafe(raw, {})));
Events.on('viccs:ui:theme', (raw) => publishLocalTheme(parseJsonSafe(raw, {}).house));

Events.on('viccs:ui:eye:open', (raw) => openEyeOverlay(parseJsonSafe(raw, {})));
Events.on('viccs:ui:eye:update', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (eyeConfig.mode === 'hold' && !eyeHoldPressed) return;
    lastEyeTarget = data?.target || null;
    if (eyeOpen && eyeView >= 0 && eyeReady) {
        Web.emit(eyeView, 'viccs:ui:eye:update', data);
    }
});
Events.on('viccs:ui:eye:feedback', (raw) => {
    const data = parseJsonSafe(raw, {});
    if (data?.ok && data?.closeOnTrigger !== false) {
        closeEyeOverlay();
        return;
    }
    if (eyeView >= 0 && eyeReady && eyeOpen) {
        Web.emit(eyeView, 'viccs:ui:eye:feedback', data);
    } else if (data?.reason) {
        notifyClient(data.reason, data.ok ? 'inform' : 'error');
    }
});
Events.on('viccs:ui:eye:close', () => closeEyeOverlay());
Events.on('viccs:ui:eye:config', (raw) => {
    const cfg = parseJsonSafe(raw, null);
    if (!cfg) return;
    eyeConfig = { ...eyeConfig, ...cfg };
    if (eyeConfig.enabled) ensureEyeView();
    syncStandaloneInteractPrompt();
    registerShortcuts();
});

Events.on('viccs:ui:book:open', (raw) => openBookOverlay(parseJsonSafe(raw, {})));
Events.on('viccs:ui:book:update', (raw) => {
    if (bookOpen && bookView >= 0 && bookReady) {
        Web.emit(bookView, 'viccs:ui:book:update', parseJsonSafe(raw, {}));
    }
});
Events.on('viccs:ui:book:feedback', (raw) => {
    if (bookOpen && bookView >= 0 && bookReady) {
        Web.emit(bookView, 'viccs:ui:book:feedback', parseJsonSafe(raw, {}));
    }
});
Events.on('viccs:ui:book:close', () => closeBookOverlay(false));
Events.on('viccs:ui:book:nativeSettings', () => toggleNativeMenuMode(true));
Events.on('viccs:ui:nativeMenu:toggle', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (typeof data?.enabled === 'boolean') toggleNativeMenuMode(data.enabled);
    else toggleNativeMenuMode();
});
Events.on('viccs:ui:book:config', (raw) => {
    const cfg = parseJsonSafe(raw, null);
    if (!cfg) return;
    bookConfig = { ...bookConfig, ...cfg };
    if (bookConfig.enabled) ensureBookView();
    applyNativePauseRule();
    registerShortcuts();
    scheduleNativeHudEnforcement();
});

Events.on('loadingFinished', () => {
    scheduleNativeHudEnforcement();
});

Events.on('hmp-spawn:complete', () => {
    scheduleNativeHudEnforcement();
});

Events.on('playerMapTravelComplete', () => {
    scheduleNativeHudEnforcement();
});

Events.on('hmp-characters:close', () => {
    scheduleNativeHudEnforcement();
});

Events.on('mapCaptured', (raw) => {
    mapCaptureInFlight = false;
    const res = parseJsonSafe(raw, null);
    if (res && res.ok === false) return;
    const uri = readLatestMapImage();
    if (uri) {
        hudMinimapImage = uri;
        pushHudUpdate();
    }
});

Events.on('viccs:ui:hud:config', (raw) => {
    const cfg = parseJsonSafe(raw, null);
    if (!cfg) return;
    hudConfig = { ...hudConfig, ...cfg };
    if (hudConfig.enabled) {
        ensureHudView();
        startHudPoll();
    } else if (hudPollTimer) {
        clearInterval(hudPollTimer);
        hudPollTimer = null;
    }
    pushHudUpdate();
});

Events.on('viccs:ui:hud:meta', (raw) => {
    const meta = parseJsonSafe(raw, null);
    if (!meta) return;
    hudMeta = { ...hudMeta, ...meta };
    if (meta.house) publishLocalTheme(meta.house);
    scheduleNativeHudEnforcement();
    if (hudConfig.enabled) {
        ensureHudView();
        startHudPoll();
    }
    pushHudUpdate();
});

Events.on('viccs:ui:hud:needs', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudNeeds = data;
        pushHudUpdate();
    }
});
Events.on('viccs:needs:state', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudNeeds = data;
        pushHudUpdate();
    }
});

Events.on('viccs:ui:hud:spells', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudSpells = data;
        pushHudUpdate();
    }
});
Events.on('viccs:spells:hudSync', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudSpells = data;
        pushHudUpdate();
    }
});

Events.on('viccs:ui:hud:quests', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudQuests = data;
        pushHudUpdate();
    }
});
Events.on('viccs:quests:hudSync', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudQuests = data;
        pushHudUpdate();
    }
});
Events.on('viccs:quests:hudSync:refresh', () => {
    pushHudUpdate();
});

Events.on('viccs:ui:hud:layout', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    hudLayoutState = { ...hudLayoutState, ...data };
    if (hudView >= 0 && hudReady) {
        Web.emit(hudView, 'viccs:ui:hud:layout', hudLayoutState);
    }
    pushHudUpdate();
});

Events.on('viccs:ui:hud:editor:open', (raw) => {
    const data = parseJsonSafe(raw, {});
    openHudEditor(data);
});

// Coordenação cross-resource do único AvatarPreview permitido por cliente
Events.on('viccs:ui:avatar:claim', (raw) => {
    const d = parseJsonSafe(raw, {});
    claimAvatarPreview(d.owner || 'external', d.viewId, d);
});
Events.on('viccs:ui:avatar:bounds', (raw) => {
    const d = parseJsonSafe(raw, {});
    updateAvatarPreview(d.owner || 'external', d);
});
Events.on('viccs:ui:avatar:rotate', (raw) => {
    const d = parseJsonSafe(raw, {});
    updateAvatarPreview(d.owner || 'external', { yaw: d.yaw });
});
Events.on('viccs:ui:avatar:framing', (raw) => {
    const d = parseJsonSafe(raw, {});
    updateAvatarPreview(d.owner || 'external', { framing: d.framing });
});
Events.on('viccs:ui:avatar:release', (raw) => {
    const d = parseJsonSafe(raw, {});
    releaseAvatarPreview(d.owner || null);
});

Events.on('worldReady', () => {
    ensureFadeView();
    if (fadeView >= 0 && !pendingFade) {
        if (fadeFallbackTimer) {
            clearTimeout(fadeFallbackTimer);
            fadeFallbackTimer = null;
        }
        try { Web.hideView(fadeView); } catch (_) { }
    }
    if (eyeConfig.enabled) ensureEyeView();
    if (bookConfig.enabled) ensureBookView();
    if (hudConfig.enabled) {
        ensureHudView();
        startHudPoll();
    }
    applyNativePauseRule();
    syncStandaloneInteractPrompt();
    registerShortcuts();
    scheduleNativeHudEnforcement();
});

Events.on('loadingFinished', () => {
    ensureNativeMapUnlocked();
    syncStandaloneInteractPrompt();
    scheduleNativeHudEnforcement();
});

Events.on('hmp-spawn:complete', () => {
    ensureNativeMapUnlocked();
    syncStandaloneInteractPrompt();
    scheduleNativeHudEnforcement();
});

Events.on('playerMapTravelComplete', () => {
    ensureNativeMapUnlocked();
    syncStandaloneInteractPrompt();
    scheduleNativeHudEnforcement();
});

Events.on('hmp-characters:close', () => {
    ensureNativeMapUnlocked();
    scheduleNativeHudEnforcement();
});

Events.on('resourceStop', (name) => {
    if (!name || name === 'viccs-ui') {
        clearBookPendingTimer();
        stopAvatarPoll();
        releaseAvatarPreview();
        stopNativeMenuWatcher();
        if (nativeMapRetryTimer) {
            clearTimeout(nativeMapRetryTimer);
            nativeMapRetryTimer = null;
        }
        setEyeFSwallowed(false);
        if (hudPollTimer) {
            clearInterval(hudPollTimer);
            hudPollTimer = null;
        }
        while (shortcutDisposers.length > 0) {
            const dispose = shortcutDisposers.pop();
            try {
                if (typeof dispose === 'function') dispose();
            } catch (_) { }
        }
        clearNativeSettingsWatcher();
        clearHudPolicyTimers();
        setNativePauseSuppressed(false);
        if (fadeFallbackTimer) {
            clearTimeout(fadeFallbackTimer);
            fadeFallbackTimer = null;
        }
        closeParchment();
        closeHudEditor();
        closeEyeOverlay();
        closeBookOverlay(false);
        setBookHudHidden(false);
        syncNativeHudPolicy(false);
        if (parchmentView >= 0) Web.destroyView(parchmentView);
        if (fadeView >= 0) Web.destroyView(fadeView);
        if (eyeView >= 0) Web.destroyView(eyeView);
        if (bookView >= 0) Web.destroyView(bookView);
        if (hudView >= 0) Web.destroyView(hudView);
        parchmentView = -1;
        fadeView = -1;
        eyeView = -1;
        bookView = -1;
        hudView = -1;
        parchmentReady = false;
        fadeReady = false;
        eyeReady = false;
        bookReady = false;
        hudReady = false;
        hudVisible = false;
    }
});

registerShortcuts();
applyNativePauseRule();
