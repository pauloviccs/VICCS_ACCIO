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
let pendingEye = null;
let lastEyeDownAt = 0;
let lastEyeUpAt = 0;
let eyeConfig = {
    enabled: true,
    key: 'alt',
    mode: 'toggle',
    radiusCm: 1800,
    scanIntervalMs: 140,
    syncIntervalMs: 450,
};
let eyeScanTimer = null;
let lastEyeTarget = null;
let lastEyeSignature = '';
let lastEyeEmitAt = 0;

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

let currentHouseTheme = 'gryffindor';
const shortcutDisposers = [];

let hudView = -1;
let hudReady = false;
let hudVisible = false;
let hudPollTimer = null;
let hudConfig = {
    enabled: true,
    pollIntervalMs: 900,
};
let hudMeta = {
    hasCharacter: false,
    house: 'gryffindor',
    houseLabel: 'Hogwarts',
    yearLabel: '1º Ano',
    name: 'Bruxo',
    galleons: null,
};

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
        } catch (_) {}
        if (!groups.length) groups = ['minimap', 'status', 'spellbar', 'reticle', 'quests', 'chat'];
        for (const grp of groups) {
            const key = String(grp || '').trim();
            if (!key || bookHiddenHudGroups.has(key)) continue;
            try {
                if (typeof Hud.hideGroup === 'function') {
                    Hud.hideGroup(key);
                    bookHiddenHudGroups.add(key);
                }
            } catch (_) {}
        }
        return;
    }
    for (const key of Array.from(bookHiddenHudGroups)) {
        bookHiddenHudGroups.delete(key);
        try {
            if (typeof Hud.showGroup === 'function') Hud.showGroup(key);
        } catch (_) {}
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
        } catch (_) {}
    }
    avatarPreviewId = 0;
    avatarOwner = null;
    avatarViewId = -1;
    if (prevView >= 0) {
        try {
            Web.emit(prevView, 'viccs:avatar:state', { owner: prevOwner, ok: false, ready: false, visible: false });
        } catch (_) {}
    }
    if (prevOwner) {
        try {
            Events.emit(`viccs:ui:avatar:state:${prevOwner}`, { owner: prevOwner, ok: false, ready: false, visible: false });
        } catch (_) {}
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
        } catch (_) {}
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
    } catch (_) {}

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
    } catch (_) {}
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
        pushHudUpdate();
    });
    return true;
}

function shouldShowHud() {
    if (!hudConfig.enabled || !hudMeta.hasCharacter) return false;
    if (bookOpen || eyeOpen || parchmentFocused || nativeSettingsBypass) return false;
    try {
        if (Hmp.input.controls.held()) return false;
    } catch (_) {}
    return true;
}

function pushHudUpdate() {
    if (hudView < 0 || !hudReady) return;
    const allow = shouldShowHud();
    if (!allow) {
        if (hudVisible) {
            hudVisible = false;
            Web.emit(hudView, 'viccs:ui:hud:hide', {});
            Web.hideView(hudView);
        }
        return;
    }

    let health = null;
    let maxHealth = null;
    let wandEquipped = false;
    try {
        if (typeof LocalPlayer?.gameplayStat === 'function') {
            health = LocalPlayer.gameplayStat('Health');
            maxHealth = LocalPlayer.gameplayStat('Health', 'max');
        }
        if (typeof LocalPlayer?.wand?.isEquipped === 'function') {
            wandEquipped = Boolean(LocalPlayer.wand.isEquipped());
        }
    } catch (_) {}

    if (!hudVisible) {
        hudVisible = true;
        Web.showView(hudView);
    }
    Web.emit(hudView, 'viccs:ui:hud:update', {
        visible: true,
        house: currentHouseTheme || hudMeta.house,
        houseLabel: hudMeta.houseLabel,
        yearLabel: hudMeta.yearLabel,
        name: hudMeta.name,
        galleons: hudMeta.galleons,
        health,
        maxHealth,
        wandEquipped,
    });
}

function startHudPoll() {
    if (hudPollTimer) clearInterval(hudPollTimer);
    const interval = Math.max(450, Number(hudConfig.pollIntervalMs) || 900);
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
    } catch (_) {}
    if (eyeView >= 0 && eyeReady) Web.emit(eyeView, 'viccs:ui:theme', { house: currentHouseTheme });
    if (bookView >= 0 && bookReady) Web.emit(bookView, 'viccs:ui:theme', { house: currentHouseTheme });
    if (hudView >= 0 && hudReady) Web.emit(hudView, 'viccs:ui:theme', { house: currentHouseTheme });
}

function setNativePauseSuppressed(suppressed) {
    try {
        if (typeof Game !== 'undefined' && typeof Game.setPauseMenuEnabled === 'function') {
            Game.setPauseMenuEnabled(!suppressed);
        }
        if (!suppressed && typeof Game !== 'undefined') {
            if (typeof Game.setActionScreenEnabled === 'function') Game.setActionScreenEnabled(true);
            if (typeof Game.setToolWheelEnabled === 'function') Game.setToolWheelEnabled(true);
        }
    } catch (_) {}
}

function applyNativePauseRule() {
    const shouldSuppress = Boolean(bookConfig.enabled && bookConfig.disableNativePauseMenu && !nativeSettingsBypass);
    setNativePauseSuppressed(shouldSuppress);
}

function clearNativeSettingsWatcher() {
    nativeSettingsBypass = false;
}

function closeAllCustomOverlaysForNativeMenu() {
    closeEyeOverlay();
    closeParchment();
    closeBookOverlay(true);
    try {
        Events.emit('viccs:ui:nativeMenu:closeCustom', JSON.stringify({ reason: 'f10', active: true }));
    } catch (_) {}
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
    } catch (_) {}

    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.getPosition === 'function') {
            playerPos = LocalPlayer.getPosition();
        }
    } catch (_) {}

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
    } catch (_) {}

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

function stopEyeScanLoop() {
    if (eyeScanTimer) {
        clearInterval(eyeScanTimer);
        eyeScanTimer = null;
    }
    lastEyeSignature = '';
    lastEyeEmitAt = 0;
}

function startEyeScanLoop() {
    stopEyeScanLoop();
    const intervalMs = Math.max(100, Math.min(400, Number(eyeConfig.scanIntervalMs) || 140));
    const syncMs = Math.max(250, Math.min(1200, Number(eyeConfig.syncIntervalMs) || 450));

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
}

function openEyeOverlay(data) {
    if (bookOpen || parchmentFocused || Hmp.input.controls.held()) return;
    if (!ensureEyeView() || !eyeReady) {
        pendingEye = data;
        return;
    }
    lastEyeTarget = data?.target || null;
    if (!eyeOpen) {
        // IMPORTANTE: Nunca adquire Hmp.input.controls nem Web.focusView para manter câmera 100% livre
        Web.showView(eyeView);
        eyeOpen = true;
        pushHudUpdate();
        startEyeScanLoop();
    }
    Web.emit(eyeView, 'viccs:ui:eye:open', {
        house: currentHouseTheme,
        ...(data || {}),
    });
}

function closeEyeOverlay() {
    stopEyeScanLoop();
    lastEyeTarget = null;
    pendingEye = null;
    if (eyeView >= 0) {
        Web.emit(eyeView, 'viccs:ui:eye:close', {});
        Web.hideView(eyeView);
    }
    const wasOpen = eyeOpen;
    eyeOpen = false;
    if (wasOpen) pushHudUpdate();
}

function confirmCurrentEyeTarget() {
    if (!eyeOpen || !lastEyeTarget) {
        if (eyeView >= 0 && eyeReady) {
            Web.emit(eyeView, 'viccs:ui:eye:feedback', {
                reason: 'Mire em um alvo do mundo para interagir.',
            });
        }
        return;
    }
    const scan = captureAimSnapshot();
    Events.emitServer('viccs:ui:eye:trigger', JSON.stringify({
        id: lastEyeTarget.id,
        kind: lastEyeTarget.kind,
        providerId: lastEyeTarget.providerId,
        ...scan,
    }));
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
        } else if (!eyeOpen) {
            Events.emitServer('viccs:ui:eye:query', JSON.stringify(captureAimSnapshot()));
        }
        return;
    }
    if (state === 'up') {
        if ((now - lastEyeUpAt) < 80) return;
        lastEyeUpAt = now;
        if (mode === 'hold' && eyeOpen) {
            closeEyeOverlay();
        }
    }
}

// ── Atalhos Únicos e Sem Conflito (Alt vs Esc) ─────────────────
function registerShortcuts() {
    while (shortcutDisposers.length > 0) {
        const dispose = shortcutDisposers.pop();
        try {
            if (typeof dispose === 'function') dispose();
        } catch (_) {}
    }

    if (eyeConfig.enabled && !nativeSettingsBypass) {
        const mode = eyeConfig.mode === 'hold' ? 'hold' : 'toggle';
        const configuredEyeKey = String(eyeConfig.key || 'alt').trim().toLowerCase() || 'alt';
        const eyeKeys = configuredEyeKey === 'alt' ? ['alt', 'lalt', 'ralt'] : [configuredEyeKey];

        for (const keyName of eyeKeys) {
            const eyeDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: keyName === configuredEyeKey ? 'magic-eye' : `magic-eye-${keyName}`,
                key: keyName,
                state: 'both',
                priority: 50,
                when: () => eyeConfig.enabled && !nativeSettingsBypass && !bookOpen && !parchmentFocused && (!Hmp.input.controls.held() || eyeOpen),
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

    if (bookConfig.enabled) {
        if (!nativeSettingsBypass) {
            const escOpenBookDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'player-book-open',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 40,
                when: () => bookConfig.enabled && !eyeOpen && !parchmentFocused && !nativeSettingsBypass && !Hmp.input.controls.held(),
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
    if (hudConfig.enabled) {
        ensureHudView();
        startHudPoll();
    }
    pushHudUpdate();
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
        try { Web.hideView(fadeView); } catch (_) {}
    }
    if (eyeConfig.enabled) ensureEyeView();
    if (bookConfig.enabled) ensureBookView();
    if (hudConfig.enabled) {
        ensureHudView();
        startHudPoll();
    }
    applyNativePauseRule();
    registerShortcuts();
});

Events.on('resourceStop', (name) => {
    if (!name || name === 'viccs-ui') {
        clearBookPendingTimer();
        stopAvatarPoll();
        releaseAvatarPreview();
        if (hudPollTimer) {
            clearInterval(hudPollTimer);
            hudPollTimer = null;
        }
        while (shortcutDisposers.length > 0) {
            const dispose = shortcutDisposers.pop();
            try {
                if (typeof dispose === 'function') dispose();
            } catch (_) {}
        }
        clearNativeSettingsWatcher();
        setNativePauseSuppressed(false);
        if (fadeFallbackTimer) {
            clearTimeout(fadeFallbackTimer);
            fadeFallbackTimer = null;
        }
        closeParchment();
        closeEyeOverlay();
        closeBookOverlay(false);
        setBookHudHidden(false);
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
