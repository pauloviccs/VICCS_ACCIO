// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Terms, Letter, Gringotts & Quest HUD Sync Client
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-quests';
const Hmp = Imports.get('hmp-lib');
const logger = Hmp.logger.create(RESOURCE_NAME);

let termsView = -1;
let letterView = -1;
let gringottsView = -1;
let rewardView = -1;
let bannerView = -1;
let wandView = -1;
const readyMap = { terms: false, letter: false, gringotts: false, reward: false, banner: false, wand: false };
const pendingMap = { terms: null, letter: null, gringotts: null, reward: null, banner: [], wand: null };
let keyLease = null;
let activeModalKind = null;
let rewardLease = null;
let rewardEscDisposer = null;
let rewardVisible = false;
let rewardFailsafeTimer = null;
let wandCutsceneLease = null;
let wandCutsceneActive = false;
let wandCutscenePlaying = false;
let wandMinigameOpen = false;
let wandCameraActive = false;
let wandMinigameOrbitDeg = 18;
let wandMinigameFraming = 'body';
let wandEscSkipDisposer = null;
const wandCutsceneTimers = [];
const wandCutsceneVfxHandles = [];
const timedVfxHandles = new Set();
let termsShortcutHandle = null;

const WAND_ACQUIRE_CLIP = '/Game/Animation/Human/Hu_BM_Inv_DH_Wand_Acquire_RF_anm.Hu_BM_Inv_DH_Wand_Acquire_RF_anm';
const WAND_FLOURISH_CLIP = '/Game/Animation/Human/Hu_BM_RF_Idle2Cmbt_RF_Wand_Equip_Flourish_anm.Hu_BM_RF_Idle2Cmbt_RF_Wand_Equip_Flourish_anm';
const WAND_WAVE_CLIP = '/Game/Animation/Human/Hu_Spell_Learning_Wand_Wave_anm.Hu_Spell_Learning_Wand_Wave_anm';
const WAND_EQUIP_ABILITY = '/Game/Pawn/Student/Abilities/PartialBody/Wand/ABL_WandEquip.ABL_WandEquip_C';
const DEFAULT_VFX_WAND_MUZZLE = '/Game/VFX/Particles/Magic/Lumos/VFX_NS_Lumos_LensFlare_Muzzle.VFX_NS_Lumos_LensFlare_Muzzle';
const DEFAULT_VFX_SPARKLES = '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies';
const DEFAULT_VFX_COMPLETE = '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE';
const DEFAULT_VFX_MOTES = '/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local';

function disposeTermsShortcut() {
    if (termsShortcutHandle && typeof termsShortcutHandle.dispose === 'function') {
        try { termsShortcutHandle.dispose(); } catch (_) { }
    } else if (typeof termsShortcutHandle === 'function') {
        try { termsShortcutHandle(); } catch (_) { }
    }
    termsShortcutHandle = null;
}

function registerTermsShortcut(shortcutKey = 'f6') {
    disposeTermsShortcut();
    const key = String(shortcutKey || 'f6').toLowerCase();
    try {
        if (Hmp.input?.shortcuts?.register) {
            termsShortcutHandle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'reopen-terms',
                key,
                state: 'down',
                priority: 35,
                when: () => !Hmp.input.controls.held(),
                handler: () => {
                    Events.emitServer('viccs:quests:terms:openRequest');
                },
            });
        }
    } catch (err) {
        logger.warn(`Erro ao registrar atalho dos Termos (${key}): ${err instanceof Error ? err.message : String(err)}`);
    }
}

function parseJsonSafe(raw, fallback = {}) {
    if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (_) { return fallback; }
    }
    return raw && typeof raw === 'object' ? raw : fallback;
}

function acquireModalControls(id) {
    try {
        if (!keyLease && Hmp.input?.controls?.acquire) {
            keyLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id });
        }
        if (typeof Input !== 'undefined' && typeof Input.showCursor === 'function') {
            Input.showCursor(true);
        }
    } catch (err) {
        logger.warn(`Erro ao capturar controles de modal: ${err instanceof Error ? err.message : String(err)}`);
    }
}

function releaseModalControls() {
    try {
        if (typeof Input !== 'undefined' && typeof Input.showCursor === 'function') {
            Input.showCursor(false);
        }
    } catch (_) { }
    if (keyLease) {
        try { keyLease.release(); } catch (_) { }
        keyLease = null;
    }
}

function closeRewardOverlay(hideView = true) {
    rewardVisible = false;
    if (rewardFailsafeTimer) {
        clearTimeout(rewardFailsafeTimer);
        rewardFailsafeTimer = null;
    }
    if (rewardEscDisposer) {
        try {
            if (typeof rewardEscDisposer === 'function') rewardEscDisposer();
            else if (typeof rewardEscDisposer.dispose === 'function') rewardEscDisposer.dispose();
        } catch (_) { }
        rewardEscDisposer = null;
    }
    if (rewardView >= 0) {
        try { Web.focusView(rewardView, false); } catch (_) { }
        if (hideView) {
            try { Web.hideView(rewardView); } catch (_) { }
        }
    }
    if (rewardLease) {
        try { rewardLease.release(); } catch (_) { }
        rewardLease = null;
    }
}

function closeAllModals() {
    activeModalKind = null;
    for (const view of [termsView, letterView, gringottsView]) {
        if (view >= 0) {
            try { Web.focusView(view, false); } catch (_) { }
            try { Web.hideView(view); } catch (_) { }
        }
    }
    closeRewardOverlay(true);
    releaseModalControls();
}

function ensureWebViews() {
    if (termsView < 0) {
        termsView = Web.createView('fw://resources/viccs-quests/ui/terms/index.html', { visible: false, focus: false, zIndex: 230 });
        if (termsView >= 0) {
            Web.on(termsView, 'ready', () => {
                readyMap.terms = true;
                if (pendingMap.terms) {
                    const p = pendingMap.terms;
                    pendingMap.terms = null;
                    openModal('terms', termsView, 'viccs:quests:terms:render', p);
                }
            });
            Web.on(termsView, 'viccs:quests:terms:submit', (raw) => {
                const payload = parseJsonSafe(raw, {});
                const accepted = Boolean(payload?.accepted);
                closeAllModals();
                Events.emitServer('viccs:quests:terms:decision', JSON.stringify({ accepted }));
            });
            Web.on(termsView, 'viccs:quests:terms:close', () => closeAllModals());
        }
    }

    if (letterView < 0) {
        letterView = Web.createView('fw://resources/viccs-quests/ui/letter/index.html', { visible: false, focus: false, zIndex: 225 });
        if (letterView >= 0) {
            Web.on(letterView, 'ready', () => {
                readyMap.letter = true;
                if (pendingMap.letter) {
                    const p = pendingMap.letter;
                    pendingMap.letter = null;
                    openModal('letter', letterView, 'viccs:quests:letter:render', p);
                }
            });
            Web.on(letterView, 'viccs:quests:letter:confirm', () => {
                closeAllModals();
                Events.emitServer('viccs:quests:letter:confirmRead');
            });
            Web.on(letterView, 'viccs:quests:letter:close', () => closeAllModals());
        }
    }

    if (gringottsView < 0) {
        gringottsView = Web.createView('fw://resources/viccs-quests/ui/gringotts/index.html', { visible: false, focus: false, zIndex: 225 });
        if (gringottsView >= 0) {
            Web.on(gringottsView, 'ready', () => {
                readyMap.gringotts = true;
                if (pendingMap.gringotts) {
                    const p = pendingMap.gringotts;
                    pendingMap.gringotts = null;
                    openModal('gringotts', gringottsView, 'viccs:quests:gringotts:render', p);
                }
            });
            Web.on(gringottsView, 'viccs:quests:gringotts:claim', () => {
                closeAllModals();
                Events.emitServer('viccs:quests:gringotts:claim');
            });
            Web.on(gringottsView, 'viccs:quests:gringotts:portkey', () => {
                closeAllModals();
                Events.emitServer('viccs:quests:portkey:activate');
            });
            Web.on(gringottsView, 'viccs:quests:gringotts:close', () => closeAllModals());
        }
    }

    if (rewardView < 0) {
        rewardView = Web.createView('fw://resources/viccs-quests/ui/reward/index.html', { visible: false, focus: false, zIndex: 220 });
        if (rewardView >= 0) {
            Web.on(rewardView, 'ready', () => {
                readyMap.reward = true;
                if (pendingMap.reward) {
                    const p = pendingMap.reward;
                    pendingMap.reward = null;
                    showRewardNotification(p);
                }
            });
            Web.on(rewardView, 'viccs:quests:reward:release', () => {
                closeRewardOverlay(false);
            });
            Web.on(rewardView, 'viccs:quests:reward:closed', () => {
                closeRewardOverlay(true);
            });
        }
    }

    if (bannerView < 0) {
        bannerView = Web.createView('fw://resources/viccs-quests/ui/banner/index.html', { visible: false, focus: false, zIndex: 212 });
        if (bannerView >= 0) {
            Web.on(bannerView, 'ready', () => {
                readyMap.banner = true;
                while (pendingMap.banner.length > 0) {
                    const next = pendingMap.banner.shift();
                    showQuestBanner(next);
                }
            });
            Web.on(bannerView, 'viccs:quests:banner:idle', () => {
                if (bannerView >= 0) {
                    try { Web.hideView(bannerView); } catch (_) { }
                }
            });
        }
    }

    if (wandView < 0) {
        wandView = Web.createView('fw://resources/viccs-quests/ui/wand/index.html', { visible: false, focus: false, zIndex: 228 });
        if (wandView >= 0) {
            Web.on(wandView, 'ready', () => {
                readyMap.wand = true;
                if (pendingMap.wand) {
                    const p = pendingMap.wand;
                    pendingMap.wand = null;
                    openWandMinigame(p);
                }
            });
            Web.on(wandView, 'wand:uiTick', () => {
                playLocalSfx('UI_Menu_Select');
            });
            Web.on(wandView, 'wand:previewStyle', (raw) => {
                const body = parseJsonSafe(raw, {});
                const styleId = String(body?.styleId || body?.style || '').trim();
                if (!styleId) return;
                playLocalSfx('UI_Menu_Select');
                try {
                    if (typeof LocalPlayer?.wand?.setStyle === 'function') {
                        LocalPlayer.wand.setStyle(styleId);
                    }
                    if (typeof LocalPlayer?.wand?.equip === 'function') {
                        LocalPlayer.wand.equip();
                        try { Events.emit('viccs:quests:wandEquipped', JSON.stringify({ source: 'ollivanders_preview' })); } catch (_) { }
                    }
                } catch (_) { }
                Events.emitServer('viccs:quests:wandMinigame:previewStyle', JSON.stringify({ styleId }));
            });
            Web.on(wandView, 'wand:cameraRotate', (raw) => {
                const body = parseJsonSafe(raw, {});
                const delta = Number(body?.deltaYaw) || 0;
                wandMinigameOrbitDeg = ((wandMinigameOrbitDeg + delta) % 360 + 360) % 360;
                updateMinigameCamera(0.24);
            });
            Web.on(wandView, 'wand:cameraFraming', (raw) => {
                const body = parseJsonSafe(raw, {});
                wandMinigameFraming = body?.framing === 'hand' ? 'hand' : 'body';
                wandMinigameOrbitDeg = wandMinigameFraming === 'hand' ? 38 : 26;
                updateMinigameCamera(0.32);
            });
            Web.on(wandView, 'wand:flourishPreview', () => {
                drawPlayerWandForCutscene();
                try {
                    if (typeof LocalPlayer?.playClip === 'function') {
                        LocalPlayer.playClip(WAND_ACQUIRE_CLIP, { loop: false, hold: false });
                    }
                } catch (_) { }
            });
            Web.on(wandView, 'wand:confirm', (raw) => {
                const body = parseJsonSafe(raw, {});
                wandMinigameOpen = false;
                playLocalSfx('UI_Menu_Select');
                if (wandView >= 0) {
                    try { Web.focusView(wandView, false); } catch (_) { }
                }
                Events.emitServer('viccs:quests:wandMinigame:confirm', JSON.stringify(body));
            });
            Web.on(wandView, 'wand:cancel', () => {
                wandMinigameOpen = false;
                closeWandView();
                Events.emitServer('viccs:quests:wandMinigame:cancel');
            });
        }
    }
}

function playLocalSfx(eventName) {
    const clean = String(eventName || '').trim();
    if (!clean) return false;
    try {
        if (typeof Audio !== 'undefined' && typeof Audio.playSound === 'function') {
            return Number(Audio.playSound(clean)) > 0;
        }
    } catch (_) { }
    return false;
}

function spawnTimedVfx(assetPath, durationMs = 2600, offsetZ = 55, scale = 1, customPos = null) {
    const pathStr = String(assetPath || '').trim();
    if (!pathStr || typeof Fx === 'undefined' || typeof Fx.spawn !== 'function') return 0;
    const basePos = customPos || (typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : null);
    if (!basePos || !Number.isFinite(Number(basePos.x))) return 0;
    const spawnPos = {
        x: Number(basePos.x),
        y: Number(basePos.y),
        z: Number(basePos.z) + (customPos ? 0 : Number(offsetZ || 0)),
    };
    let handle = 0;
    try {
        handle = Number(Fx.spawn(pathStr, spawnPos, { pitch: 0, yaw: 0, roll: 0, scale: Number(scale || 1) })) || 0;
    } catch (_) {
        try {
            handle = Number(Fx.spawn(pathStr, spawnPos)) || 0;
        } catch (_) {
            handle = 0;
        }
    }
    if (handle > 0) {
        timedVfxHandles.add(handle);
        setTimeout(() => {
            if (!timedVfxHandles.has(handle)) return;
            timedVfxHandles.delete(handle);
            try { Fx.destroy?.(handle); } catch (_) { }
        }, Math.max(600, Math.min(8000, Number(durationMs) || 2600)));
    }
    return handle;
}

function destroyAllTimedVfx() {
    while (wandCutsceneVfxHandles.length > 0) {
        const h = wandCutsceneVfxHandles.pop();
        try { Fx?.destroy?.(h); } catch (_) { }
    }
    for (const h of Array.from(timedVfxHandles)) {
        timedVfxHandles.delete(h);
        try { Fx?.destroy?.(h); } catch (_) { }
    }
}

function showQuestBanner(payload) {
    ensureWebViews();
    if (bannerView < 0) return;
    if (!readyMap.banner) {
        pendingMap.banner.push(payload);
        return;
    }
    try {
        Web.showView(bannerView);
        Web.emit(bannerView, 'viccs:quests:banner:render', payload || {});
    } catch (err) {
        logger.warn(`Erro ao exibir banner de quest: ${err instanceof Error ? err.message : String(err)}`);
    }
}

function showRewardNotification(payload) {
    ensureWebViews();
    if (rewardView < 0) return;
    if (!readyMap.reward) {
        pendingMap.reward = payload;
        return;
    }
    try {
        closeRewardOverlay(false);
        rewardVisible = true;
        Web.showView(rewardView);
        if (!keyLease && !wandCutsceneActive && Hmp.input?.controls?.acquire) {
            try {
                if (!Hmp.input.controls.held?.()) {
                    rewardLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'reward-overlay' });
                }
            } catch (_) { }
        }
        try { Web.focusView(rewardView, true); } catch (_) { }
        if (Hmp.input?.shortcuts?.register) {
            try {
                rewardEscDisposer = Hmp.input.shortcuts.register({
                    resource: RESOURCE_NAME,
                    id: 'reward-overlay-esc',
                    key: 'escape',
                    state: 'down',
                    priority: 75,
                    when: () => rewardVisible,
                    handler: () => {
                        try { Web.emit(rewardView, 'viccs:quests:reward:close', {}); } catch (_) { }
                        closeRewardOverlay(true);
                    },
                });
            } catch (_) { }
        }
        Web.emit(rewardView, 'viccs:quests:reward:render', payload || {});
        const failsafeMs = Math.max(5000, Math.min(16000, (Number(payload?.durationMs) || 6800) + 1500));
        rewardFailsafeTimer = setTimeout(() => {
            if (rewardVisible) closeRewardOverlay(true);
        }, failsafeMs);
    } catch (err) {
        closeRewardOverlay(true);
        logger.warn(`Erro ao exibir recompensa de quest: ${err instanceof Error ? err.message : String(err)}`);
    }
}

function openModal(kind, viewId, eventName, payload) {
    ensureWebViews();
    const resolvedView = kind === 'terms' ? termsView : (kind === 'letter' ? letterView : gringottsView);
    if (resolvedView < 0) return;
    if (!readyMap[kind]) {
        pendingMap[kind] = payload;
        return;
    }
    closeAllModals();
    try {
        activeModalKind = kind;
        Web.showView(resolvedView);
        Web.focusView(resolvedView);
        Web.emit(resolvedView, eventName, payload);
        acquireModalControls(kind);
    } catch (err) {
        activeModalKind = null;
        logger.warn(`Erro ao abrir modal ${kind}: ${err instanceof Error ? err.message : String(err)}`);
    }
}

Events.on('viccs:quests:state', (rawJson) => {
    const parsed = parseJsonSafe(rawJson, null);
    if (parsed) Events.emit('viccs:quests:hudSync', parsed);
});

Events.on('viccs:quests:terms:open', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    openModal('terms', termsView, 'viccs:quests:terms:render', payload);
});

Events.on('viccs:quests:letter:open', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    openModal('letter', letterView, 'viccs:quests:letter:render', payload);
});

Events.on('viccs:quests:gringotts:open', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    openModal('gringotts', gringottsView, 'viccs:quests:gringotts:render', payload);
});

Events.on('viccs:quests:reward:show', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    showRewardNotification(payload);
});

function clearWandCutsceneTimers() {
    while (wandCutsceneTimers.length > 0) {
        const timer = wandCutsceneTimers.pop();
        try { clearTimeout(timer); } catch (_) { }
    }
}

function disposeWandEscSkip() {
    if (wandEscSkipDisposer) {
        try {
            if (typeof wandEscSkipDisposer === 'function') wandEscSkipDisposer();
            else if (typeof wandEscSkipDisposer.dispose === 'function') wandEscSkipDisposer.dispose();
        } catch (_) { }
        wandEscSkipDisposer = null;
    }
}

function closeWandView() {
    wandMinigameOpen = false;
    pendingMap.wand = null;
    if (wandView >= 0) {
        try { Web.focusView(wandView, false); } catch (_) { }
        if (readyMap.wand) {
            try { Web.emit(wandView, 'viccs:quests:wandMinigame:close', {}); } catch (_) { }
        }
        try { Web.hideView(wandView); } catch (_) { }
    }
}

function emitCutsceneSubtitle(visible, speaker = '', text = '') {
    if (wandView < 0 || !readyMap.wand) return;
    try {
        if (visible) {
            Web.showView(wandView);
            Web.focusView(wandView, false);
        }
        Web.emit(wandView, 'viccs:quests:wandCutscene:subtitle', {
            visible: Boolean(visible),
            speaker,
            text,
        });
    } catch (_) { }
}

function setCutsceneHudHidden(hidden) {
    try { Events.emit(hidden ? 'viccs:ui:hud:hide' : 'viccs:quests:hudSync:refresh'); } catch (_) { }
    if (typeof Hud === 'undefined') return;
    const groups = ['minimap', 'status', 'spellbar', 'reticle', 'quests', 'chat', 'actionring', 'tools'];
    for (const grp of groups) {
        try {
            if (hidden && typeof Hud.hideGroup === 'function') Hud.hideGroup(grp);
            else if (!hidden && typeof Hud.showGroup === 'function') Hud.showGroup(grp);
        } catch (_) { }
    }
}

function restoreCameraSafely(transition = { duration: 0.28, curve: 'easeInOut' }) {
    try { if (typeof Camera?.clearLookAt === 'function') Camera.clearLookAt(); } catch (_) { }
    try { if (typeof Camera?.stop === 'function') Camera.stop(); } catch (_) { }
    if (typeof Camera?.restore !== 'function') return;
    try {
        if (transition && typeof transition === 'object') {
            Camera.restore(transition);
        } else {
            Camera.restore();
        }
        return;
    } catch (err) {
        logger.warn(`Camera.restore(transition) falhou: ${err instanceof Error ? err.message : String(err)}`);
    }
    try {
        Camera.restore();
    } catch (err2) {
        logger.warn(`Camera.restore() falhou: ${err2 instanceof Error ? err2.message : String(err2)}`);
    }
}

function cleanupWandCutscene() {
    clearWandCutsceneTimers();
    disposeWandEscSkip();
    wandCutsceneActive = false;
    wandCutscenePlaying = false;
    closeWandView();
    while (wandCutsceneVfxHandles.length > 0) {
        const h = wandCutsceneVfxHandles.pop();
        try { Fx?.destroy?.(h); } catch (_) { }
    }
    try { if (typeof LocalPlayer?.stopEmote === 'function') LocalPlayer.stopEmote(); } catch (_) { }
    try { if (typeof LocalPlayer?.restorePlayerInput === 'function') LocalPlayer.restorePlayerInput(); } catch (_) { }
    if (wandCameraActive) {
        wandCameraActive = false;
        restoreCameraSafely({ duration: 0.28, curve: 'easeInOut' });
        setTimeout(() => {
            if (!wandCutsceneActive) {
                restoreCameraSafely();
            }
        }, 360);
    }
    try { if (typeof Camera?.stopFade === 'function') Camera.stopFade(); } catch (_) { }
    setCutsceneHudHidden(false);
    if (wandCutsceneLease) {
        try { wandCutsceneLease.release(); } catch (_) { }
        wandCutsceneLease = null;
    }
}

function runCameraLineTrace(start, end) {
    if (typeof World?.lineTrace !== 'function') return null;
    try {
        return World.lineTrace(start, end, { channel: 'camera', ignoreSelf: true });
    } catch (_) {
        try {
            return World.lineTrace(start, end);
        } catch (_2) {
            return null;
        }
    }
}

function extractTraceHitDistance(hit, start) {
    if (!hit) return null;
    const d = Number(hit.distance);
    if (Number.isFinite(d) && d >= 0) return d;
    const pt = hit.impactPoint || hit.location || hit.position;
    if (pt && Number.isFinite(Number(pt.x)) && Number.isFinite(Number(pt.y))) {
        const pz = Number(pt.z);
        return Math.hypot(
            Number(pt.x) - Number(start.x),
            Number(pt.y) - Number(start.y),
            Number.isFinite(pz) ? pz - Number(start.z) : 0
        );
    }
    if (hit.hit) return 0;
    return null;
}

function computeLookRotation(from, to) {
    const dx = Number(to.x) - Number(from.x);
    const dy = Number(to.y) - Number(from.y);
    const dz = Number(to.z) - Number(from.z);
    const flatDist = Math.max(0.001, Math.hypot(dx, dy));
    return {
        pitch: Math.max(-45, Math.min(45, (Math.atan2(dz, flatDist) * 180) / Math.PI)),
        yaw: (Math.atan2(dy, dx) * 180) / Math.PI,
        roll: 0,
    };
}

/**
 * Resolve pose de camera segura no centro da capsula (pz ~90cm do chao: peito = pz + 24..36, rosto = pz + 56).
 * Nunca posiciona a camera acima da testa quando o alvo esta na altura do peito.
 */
function buildCollisionSafeWandPose(pos, rot, {
    targetForwardCm = 0,
    targetRightCm = 0,
    targetZOffset = 22,
    camZOffset = 18,
    dist = 180,
    minDist = 110,
    angleOffsetDeg = 22,
    lateralShiftCm = 0,
    fov = 56,
} = {}) {
    const px = Number(pos?.x) || 0;
    const py = Number(pos?.y) || 0;
    const pz = Number(pos?.z) || 0;
    const baseYaw = Number(rot?.yaw) || 0;
    const baseRad = (baseYaw * Math.PI) / 180;

    // Sistema UE Left-Handed Z-up: Forward = (+cos, +sin), Right = (-sin, +cos)
    const fwdVec = { x: Math.cos(baseRad), y: Math.sin(baseRad) };
    const rightVec = { x: -Math.sin(baseRad), y: Math.cos(baseRad) };

    // Deslocamento lateral no plano XY perpendicular ao olhar da camera para enquadrar personagem a direita durante o minigame.
    const primaryYawDeg = baseYaw + Number(angleOffsetDeg || 0);
    const primaryRad = (primaryYawDeg * Math.PI) / 180;
    const camToPlayerDir = { x: -Math.cos(primaryRad), y: -Math.sin(primaryRad) };
    const screenLeftVec = { x: camToPlayerDir.y, y: -camToPlayerDir.x };

    const lookAtTarget = {
        x: px + fwdVec.x * Number(targetForwardCm || 0) + rightVec.x * Number(targetRightCm || 0) + screenLeftVec.x * Number(lateralShiftCm || 0),
        y: py + fwdVec.y * Number(targetForwardCm || 0) + rightVec.y * Number(targetRightCm || 0) + screenLeftVec.y * Number(lateralShiftCm || 0),
        z: pz + Number(targetZOffset),
    };

    const candidateOffsets = [
        Number(angleOffsetDeg || 0),
        Number(angleOffsetDeg || 0) - 14,
        Number(angleOffsetDeg || 0) + 14,
        0,
        -22,
        22,
        -42,
        42,
    ];

    const nearMargin = 24;
    let bestCamPos = {
        x: px + Math.cos(primaryRad) * dist,
        y: py + Math.sin(primaryRad) * dist,
        z: pz + Number(camZOffset),
    };
    let bestClearance = -Infinity;

    if (typeof World?.lineTrace === 'function') {
        for (const offset of candidateOffsets) {
            const yawDeg = baseYaw + offset;
            const rad = (yawDeg * Math.PI) / 180;
            const probeEnd = {
                x: lookAtTarget.x + Math.cos(rad) * (dist + nearMargin),
                y: lookAtTarget.y + Math.sin(rad) * (dist + nearMargin),
                z: pz + Number(camZOffset),
            };
            const hit = runCameraLineTrace(lookAtTarget, probeEnd);
            const hitDist = extractTraceHitDistance(hit, lookAtTarget);
            if (hitDist === null) {
                bestCamPos = {
                    x: lookAtTarget.x + Math.cos(rad) * dist,
                    y: lookAtTarget.y + Math.sin(rad) * dist,
                    z: pz + Number(camZOffset),
                };
                bestClearance = dist;
                break;
            }
            if (hitDist > bestClearance) {
                bestClearance = hitDist;
                const safeDist = Math.max(minDist, Math.min(dist, hitDist * 0.72));
                bestCamPos = {
                    x: lookAtTarget.x + Math.cos(rad) * safeDist,
                    y: lookAtTarget.y + Math.sin(rad) * safeDist,
                    z: pz + Number(camZOffset),
                };
            }
        }
    }

    return {
        position: bestCamPos,
        rotation: computeLookRotation(bestCamPos, lookAtTarget),
        lookAtTarget,
        lens: { fov: Number(fov) || 44 },
    };
}

function animateOrPathCamera(fromPose, toPose, durationSec = 1.8) {
    if (!toPose) return false;
    const view = { position: toPose.position, rotation: toPose.rotation, lens: toPose.lens };
    const dur = Math.max(0.15, Number(durationSec) || 1.8);
    if (typeof Camera?.animateTo === 'function') {
        try {
            Camera.animateTo(view, { duration: dur, curve: 'easeInOut' });
            return true;
        } catch (_) { }
    }
    if (typeof Camera?.playPath === 'function' && fromPose) {
        try {
            Camera.playPath([
                { position: fromPose.position, rotation: fromPose.rotation, lens: fromPose.lens, time: 0 },
                { position: toPose.position, rotation: toPose.rotation, lens: toPose.lens, time: dur },
            ], { loop: false, pingPong: false });
            return true;
        } catch (_) { }
    }
    if (typeof Camera?.activate === 'function') {
        try {
            Camera.activate(view, { duration: dur, curve: 'easeInOut' });
            return true;
        } catch (_) { }
    }
    return false;
}

function updateMinigameCamera(transitionSec = 0.25) {
    const pos = typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : null;
    const rot = typeof LocalPlayer?.getRotation === 'function' ? LocalPlayer.getRotation() : null;
    if (!pos || !Number.isFinite(Number(pos.x))) return false;
    const isHand = wandMinigameFraming === 'hand';
    const pose = buildCollisionSafeWandPose(pos, rot, {
        targetForwardCm: isHand ? 18 : 0,
        targetRightCm: isHand ? 20 : 0,
        targetZOffset: isHand ? -12 : 16,
        camZOffset: isHand ? -4 : 14,
        dist: isHand ? 98 : 225,
        minDist: isHand ? 70 : 165,
        angleOffsetDeg: wandMinigameOrbitDeg,
        lateralShiftCm: isHand ? 20 : 44,
        fov: isHand ? 48 : 58,
    });
    const view = { position: pose.position, rotation: pose.rotation, lens: pose.lens };
    try {
        if (!wandCameraActive && typeof Camera?.activate === 'function') {
            Camera.activate(view, { duration: transitionSec, curve: 'easeInOut' });
            wandCameraActive = true;
        } else if (typeof Camera?.animateTo === 'function') {
            Camera.animateTo(view, { duration: transitionSec, curve: 'easeInOut' });
        } else if (typeof Camera?.activate === 'function') {
            Camera.activate(view, { duration: transitionSec, curve: 'easeInOut' });
        }
        if (typeof Camera?.lookAt === 'function') {
            try { Camera.lookAt(pose.lookAtTarget, true); } catch (_) { }
        }
        return true;
    } catch (_) {
        return false;
    }
}

function drawPlayerWandForCutscene() {
    try {
        if (typeof LocalPlayer?.wand?.equip === 'function') {
            LocalPlayer.wand.equip();
            try { Events.emit('viccs:quests:wandEquipped', JSON.stringify({ source: 'ollivanders_cutscene' })); } catch (_) { }
        }
    } catch (_) { }
    try {
        if (typeof LocalPlayer?.playAbility === 'function') {
            LocalPlayer.playAbility(WAND_EQUIP_ABILITY, 'PartialBody');
        }
    } catch (_) { }
}

function collectLocalWandStyles() {
    let currentStyle = '';
    let styles = [];
    try {
        if (typeof LocalPlayer !== 'undefined' && LocalPlayer.wand) {
            currentStyle = typeof LocalPlayer.wand.style === 'function' ? String(LocalPlayer.wand.style() || '') : '';
            const rawList = typeof LocalPlayer.wand.styles === 'function' ? LocalPlayer.wand.styles() : [];
            styles = Array.isArray(rawList) ? rawList.map((s) => String(s || '').trim()).filter(Boolean) : [];
        }
    } catch (_) { }
    return { currentStyle, styles };
}

function ensureWandControlsAcquired() {
    try {
        if (!wandCutsceneLease && Hmp.input?.controls?.acquire) {
            wandCutsceneLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'wand-cutscene' });
        }
    } catch (_) { }
    try {
        if (typeof LocalPlayer?.stopPlayerInput === 'function') LocalPlayer.stopPlayerInput();
    } catch (_) { }
    setCutsceneHudHidden(true);
}

function openWandMinigame(payload = {}) {
    ensureWebViews();
    if (wandView < 0) return;
    if (!readyMap.wand) {
        pendingMap.wand = payload;
        return;
    }

    wandCutsceneActive = true;
    wandMinigameOpen = true;
    wandMinigameOrbitDeg = 26;
    wandMinigameFraming = 'body';
    ensureWandControlsAcquired();

    const localStyles = collectLocalWandStyles();
    const activeStyle = String(payload?.initial?.styleId || localStyles.currentStyle || '').trim();
    if (activeStyle) {
        try { LocalPlayer?.wand?.setStyle?.(activeStyle); } catch (_) { }
    }
    drawPlayerWandForCutscene();
    updateMinigameCamera(0.2);

    try {
        Web.showView(wandView);
        Web.focusView(wandView, true);
        Web.emit(wandView, 'viccs:quests:wandMinigame:render', {
            ...(payload || {}),
            currentStyle: localStyles.currentStyle,
            styles: localStyles.styles,
        });
    } catch (err) {
        logger.warn(`Erro ao abrir minigame do Olivaras: ${err instanceof Error ? err.message : String(err)}`);
    }

    try {
        if (typeof Camera?.stopFade === 'function') Camera.stopFade();
        if (typeof Camera?.fade === 'function') {
            Camera.fade({ from: 1, to: 0, duration: 0.36, hold: false, fadeAudio: false });
        }
    } catch (_) { }
}

function finishCutsceneToServer() {
    if (!wandCutscenePlaying) return;
    wandCutscenePlaying = false;
    clearWandCutsceneTimers();
    disposeWandEscSkip();
    emitCutsceneSubtitle(false);
    Events.emitServer('viccs:quests:wandCutscene:finished');
}

function playOllivandersWandCutscene(payload = {}) {
    if (wandCutscenePlaying) return;
    closeAllModals();
    clearWandCutsceneTimers();
    disposeWandEscSkip();

    wandCutsceneActive = true;
    wandCutscenePlaying = true;
    wandMinigameOpen = false;
    ensureWandControlsAcquired();

    if (Hmp.input?.shortcuts?.register) {
        try {
            wandEscSkipDisposer = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'wand-cutscene-skip',
                key: 'escape',
                state: 'down',
                priority: 82,
                when: () => wandCutscenePlaying,
                handler: () => finishCutsceneToServer(),
            });
        } catch (_) { }
    }

    const pos = typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : null;
    const rot = typeof LocalPlayer?.getRotation === 'function' ? LocalPlayer.getRotation() : null;
    const yawRad = ((Number(rot?.yaw) || 0) * Math.PI) / 180;
    const rightHandTipPos = pos && Number.isFinite(Number(pos.x))
        ? {
            x: Number(pos.x) + Math.cos(yawRad) * 38 - Math.sin(yawRad) * 20,
            y: Number(pos.y) + Math.sin(yawRad) * 38 + Math.cos(yawRad) * 20,
            z: Number(pos.z) + 42,
        }
        : null;

    // Momento 1 (frames 262s-269.5s do video): plano medio completo (cabelo ate cintura/varinha erguida, fov horizontal 56deg)
    const pose1Start = (pos && Number.isFinite(Number(pos.x)))
        ? buildCollisionSafeWandPose(pos, rot, {
            targetZOffset: 30,
            camZOffset: 24,
            dist: 180,
            minDist: 130,
            angleOffsetDeg: 22,
            fov: 56,
        })
        : null;
    const pose1Glide = (pos && Number.isFinite(Number(pos.x)))
        ? buildCollisionSafeWandPose(pos, rot, {
            targetZOffset: 32,
            camZOffset: 22,
            dist: 164,
            minDist: 125,
            angleOffsetDeg: 14,
            fov: 54,
        })
        : null;
    // Momento 2 (frames 271.5s-274.5s do video): push-in heroico de baixo para cima preservando rosto + braco + aura
    const pose2Hero = (pos && Number.isFinite(Number(pos.x)))
        ? buildCollisionSafeWandPose(pos, rot, {
            targetZOffset: 34,
            camZOffset: 10,
            dist: 160,
            minDist: 120,
            angleOffsetDeg: 18,
            fov: 55,
        })
        : null;

    const vfxCfg = payload?.vfx || {};
    const audioCfg = payload?.audio || {};

    drawPlayerWandForCutscene();
    if (pose1Start && typeof Camera?.activate === 'function') {
        try {
            Camera.activate(
                { position: pose1Start.position, rotation: pose1Start.rotation, lens: pose1Start.lens },
                { duration: 0.35, curve: 'easeInOut' }
            );
            if (typeof Camera?.lookAt === 'function') {
                try { Camera.lookAt(pose1Start.lookAtTarget, true); } catch (_) { }
            }
            wandCameraActive = true;
        } catch (err) {
            logger.warn(`Camera.activate falhou no Olivaras: ${err instanceof Error ? err.message : String(err)}`);
            wandCameraActive = false;
        }
    }

    try {
        if (typeof Camera?.stopFade === 'function') Camera.stopFade();
        if (typeof Camera?.fade === 'function') {
            Camera.fade({ from: 1, to: 0, duration: 0.35, hold: false, fadeAudio: false });
        }
    } catch (_) { }

    try {
        if (typeof LocalPlayer?.playClip === 'function') {
            LocalPlayer.playClip(WAND_ACQUIRE_CLIP, { loop: false, hold: false });
        }
    } catch (_) { }

    if (pose1Glide) {
        wandCutsceneTimers.push(setTimeout(() => {
            if (!wandCutscenePlaying) return;
            animateOrPathCamera(pose1Start, pose1Glide, 2.3);
        }, 120));
    }

    // Legenda diegetica 1 (sem bloquear a cena)
    wandCutsceneTimers.push(setTimeout(() => {
        if (!wandCutscenePlaying) return;
        emitCutsceneSubtitle(true, 'Gerbold Olivaras', 'Curioso... Experimente esta aqui. O que acha?');
    }, 400));

    // Momento 2a: Erguer varinha + fagulhas douradas na ponta (2700ms)
    wandCutsceneTimers.push(setTimeout(() => {
        if (!wandCutscenePlaying) return;
        drawPlayerWandForCutscene();
        playLocalSfx(audioCfg.wandPickup || 'fgb_magic_item_pickup_Play');
        try {
            if (typeof LocalPlayer?.playClip === 'function') {
                const ok = LocalPlayer.playClip(WAND_FLOURISH_CLIP, { loop: false, hold: false });
                if (!ok) LocalPlayer.playClip(WAND_WAVE_CLIP, { loop: false, hold: false });
            }
        } catch (_) { }
        const hTip = spawnTimedVfx(vfxCfg.wandAcquireVfx || DEFAULT_VFX_WAND_MUZZLE, 3400, 40, 1.05, rightHandTipPos);
        if (hTip > 0) wandCutsceneVfxHandles.push(hTip);
    }, 2700));

    // Momento 2b: Climax — Push-in heroico + onda luminosa azul-dourada + stinger + fala Olivaras (3100ms)
    wandCutsceneTimers.push(setTimeout(() => {
        if (!wandCutscenePlaying) return;
        if (pose2Hero) {
            if (typeof Camera?.lookAt === 'function') {
                try { Camera.lookAt(pose2Hero.lookAtTarget, true); } catch (_) { }
            }
            animateOrPathCamera(pose1Glide || pose1Start, pose2Hero, 1.95);
        }
        const hWave = spawnTimedVfx(vfxCfg.questCompleteVfx || DEFAULT_VFX_COMPLETE, 3200, 18, 1.1);
        const hSparks = spawnTimedVfx(vfxCfg.wandSparkleVfx || DEFAULT_VFX_SPARKLES, 3400, 24, 1.25);
        const hMotes = spawnTimedVfx(vfxCfg.questBannerVfx || DEFAULT_VFX_MOTES, 3400, 20, 1.15);
        for (const h of [hWave, hSparks, hMotes]) {
            if (h > 0) wandCutsceneVfxHandles.push(h);
        }
        playLocalSfx(audioCfg.wandAcquired || 'COM_38_Chest_Appearing_Stinger');
        emitCutsceneSubtitle(true, 'Gerbold Olivaras', 'Extraordinário... Uma combinação poderosa. A varinha escolheu o bruxo!');
    }, 3100));

    // Momento 2c: Movimento final suave da varinha (4650ms)
    wandCutsceneTimers.push(setTimeout(() => {
        if (!wandCutscenePlaying) return;
        try {
            if (typeof LocalPlayer?.playClip === 'function') {
                LocalPlayer.playClip(WAND_WAVE_CLIP, { loop: false, hold: false });
            }
        } catch (_) { }
    }, 4650));

    // Encerramento da cutscene: sinaliza ao servidor para restaurar mundo/posicao com fade suave (6500ms)
    wandCutsceneTimers.push(setTimeout(() => {
        finishCutsceneToServer();
    }, 6500));

    // Failsafe absoluto caso o servidor nao responda wandExperience:done
    wandCutsceneTimers.push(setTimeout(() => {
        if (wandCutsceneActive || wandCameraActive || wandCutsceneLease) {
            cleanupWandCutscene();
        }
    }, 15000));
}

Events.on('viccs:quests:terms:requestOpen', () => {
    Events.emitServer('viccs:quests:terms:openRequest');
});

Events.on('viccs:quests:wandExperience:prepare', (rawJson) => {
    const p = parseJsonSafe(rawJson, {});
    closeAllModals();
    clearWandCutsceneTimers();
    wandCutsceneActive = true;
    ensureWandControlsAcquired();
    try {
        const durSec = Math.max(0.15, Math.min(1.0, (Number(p?.fadeDurationMs) || 280) / 1000));
        if (typeof Camera?.fade === 'function') {
            Camera.fade({ from: 0, to: 1, duration: durSec, hold: true, fadeAudio: false });
        }
    } catch (_) { }
});

Events.on('viccs:quests:wandMinigame:open', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    openWandMinigame(payload);
});

Events.on('viccs:quests:wandCutscene', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    playOllivandersWandCutscene(payload);
});

Events.on('viccs:quests:wandExperience:restore', (rawJson) => {
    const p = parseJsonSafe(rawJson, {});
    emitCutsceneSubtitle(false);
    closeWandView();
    try {
        const durSec = Math.max(0.15, Math.min(1.0, (Number(p?.fadeDurationMs) || 280) / 1000));
        if (typeof Camera?.fade === 'function') {
            Camera.fade({ from: 0, to: 1, duration: durSec, hold: true, fadeAudio: false });
        }
    } catch (_) { }
});

Events.on('viccs:quests:wandExperience:done', (rawJson) => {
    const p = parseJsonSafe(rawJson, {});
    cleanupWandCutscene();
    if (!p?.immediate) {
        try {
            const durSec = Math.max(0.2, Math.min(1.2, (Number(p?.fadeDurationMs) || 380) / 1000));
            if (typeof Camera?.fade === 'function') {
                Camera.fade({ from: 1, to: 0, duration: durSec, hold: false, fadeAudio: false });
            }
        } catch (_) { }
    }
});

Events.on('viccs:quests:banner', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    showQuestBanner(payload);
});

Events.on('viccs:quests:sfx', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    playLocalSfx(payload?.event);
});

Events.on('viccs:quests:vfx', (rawJson) => {
    const payload = parseJsonSafe(rawJson, {});
    spawnTimedVfx(payload?.assetPath || DEFAULT_VFX_COMPLETE, payload?.durationMs || 2600, 55, 1.0);
});

Events.on('worldReady', () => {
    closeAllModals();
    cleanupWandCutscene();
    if (bannerView >= 0) {
        try { Web.emit(bannerView, 'viccs:quests:banner:clear', {}); } catch (_) { }
    }
    disposeTermsShortcut();
    registerTermsShortcut('f6');
});

Events.on('playerMapTravelComplete', () => {
    if (rewardVisible) {
        closeRewardOverlay(true);
    }
    if (!activeModalKind && !wandCutsceneActive && !rewardVisible && keyLease) {
        releaseModalControls();
    }
});

Events.on('viccs:ui:nativeMenu:closeCustom', () => {
    const hadActiveSession = Boolean(wandCutsceneActive || wandCutscenePlaying || wandMinigameOpen);
    closeAllModals();
    cleanupWandCutscene();
    if (hadActiveSession) {
        try { Events.emitServer('viccs:quests:wandMinigame:cancel'); } catch (_) { }
    }
    if (bannerView >= 0) {
        try { Web.emit(bannerView, 'viccs:quests:banner:clear', {}); } catch (_) { }
    }
});

let questEditorView = -1;
let questEditorReady = false;
let questEditorOpen = false;
let questEditorLease = null;

function closeQuestEditor() {
    if (!questEditorOpen) return;
    questEditorOpen = false;
    try {
        if (questEditorView >= 0) {
            Web.emit(questEditorView, 'viccs:quests:editor:close', {});
            Web.focusView(questEditorView, false);
            Web.hideView(questEditorView);
        }
    } finally {
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-quests:editor', open: false })); } catch (_) {}
        try {
            if (typeof questEditorLease === 'function') questEditorLease();
            else questEditorLease?.release?.();
        } catch (_) {}
        questEditorLease = null;
        try { Events.emit('viccs:ui:overlayClosed', { owner: 'quests-editor' }); } catch (_) {}
    }
}

function ensureQuestEditorView() {
    if (questEditorView >= 0) return questEditorView;
    questEditorView = Web.createView('fw://resources/viccs-quests/ui/editor/index.html', {
        visible: false,
        focus: false,
        zIndex: 235,
    });
    if (questEditorView < 0) return -1;
    Web.on(questEditorView, 'ready', () => { questEditorReady = true; });
    Web.on(questEditorView, 'close', () => closeQuestEditor());
    Web.on(questEditorView, 'action', (raw) => {
        const msg = parseJsonSafe(raw, {});
        if (!msg.event) return;
        Events.emitServer(String(msg.event), JSON.stringify(msg.payload || {}));
    });
    return questEditorView;
}

Events.on('viccs:quests:editor:open', (rawJson) => {
    const data = parseJsonSafe(rawJson, {});
    const v = ensureQuestEditorView();
    if (v < 0) return;
    questEditorOpen = true;
    try {
        if (!questEditorLease && typeof Hmp?.input?.controls?.acquire === 'function') {
            questEditorLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'quests-editor' });
        }
    } catch (_) {}
    try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-quests:editor', open: true })); } catch (_) {}
    Web.showView(v);
    Web.focusView(v, true);
    const push = () => Web.emit(v, 'viccs:quests:editor:state', data);
    if (questEditorReady) push();
    else setTimeout(push, 180);
});
Events.on('viccs:quests:editor:state', (rawJson) => {
    if (questEditorView >= 0 && questEditorReady) {
        Web.emit(questEditorView, 'viccs:quests:editor:state', parseJsonSafe(rawJson, {}));
    }
});
Events.on('viccs:quests:editor:feedback', (rawJson) => {
    if (questEditorView >= 0 && questEditorReady) {
        Web.emit(questEditorView, 'viccs:quests:editor:feedback', parseJsonSafe(rawJson, {}));
    }
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    closeQuestEditor();
    if (questEditorView >= 0) {
        try { Web.destroyView(questEditorView); } catch (_) {}
        questEditorView = -1;
        questEditorReady = false;
    }
    disposeTermsShortcut();
    closeAllModals();
    cleanupWandCutscene();
    destroyAllTimedVfx();
    for (const view of [termsView, letterView, gringottsView, rewardView, bannerView, wandView]) {
        if (view >= 0) {
            try { Web.destroyView(view); } catch (_) { }
        }
    }
    termsView = -1;
    letterView = -1;
    gringottsView = -1;
    rewardView = -1;
    bannerView = -1;
    wandView = -1;
    readyMap.terms = false;
    readyMap.letter = false;
    readyMap.gringotts = false;
    readyMap.reward = false;
    readyMap.banner = false;
    readyMap.wand = false;
});

ensureWebViews();
registerTermsShortcut('f6');
Events.emitServer('viccs:quests:state:request');
