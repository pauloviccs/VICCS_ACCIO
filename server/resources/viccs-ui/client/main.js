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
const LOGOUT_URL = 'fw://resources/viccs-ui/ui/logout/index.html';
const WORLDMAP_URL = 'fw://resources/viccs-ui/ui/worldmap/index.html';
const GRINGOTTES_URL = 'fw://resources/viccs-ui/ui/gringottes/index.html';
const MARKET_URL = 'fw://resources/viccs-ui/ui/market/index.html';
const RADIAL_URL = 'fw://resources/viccs-ui/ui/radial/index.html';

let gringottesView = -1;
let gringottesReady = false;
let gringottesOpen = false;
let gringottesLease = null;
let pendingGringottesOpen = null;
let pendingGringottesState = null;
let gringottesReadyWatchdog = null;

let marketView = -1;
let marketReady = false;
let marketOpen = false;
let marketLease = null;
let pendingMarketOpen = null;
let pendingMarketState = null;
let marketReadyWatchdog = null;

let radialView = -1;
let radialReady = false;
let radialLease = null;
let radialCtrl = null;
let radialKeyHeld = false;
let radialEnabled = true;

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
let seatingConfig = {
    enabled: true,
    scanRadiusCm: 900,
    interactRadiusCm: 260,
    scanLimit: 32,
    includeProplessSeats: true,
    allowFallbackMeshScan: true,
    lockSpellsWhileSeated: true,
    alignCameraOnSit: false,
    standKeys: ['space', 'w'],
    standGraceMs: 850,
    excludePropTypes: [],
    models: {},
    propTypes: {},
    patterns: [],
};
let activeSeatingState = null;
let nextSeatSessionId = 1;
let seatingStandKeyWasDown = {};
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
    settingsKey: '',
};
let nativeSettingsBypass = false;
let allowNativeMenuToggle = false;
let lastNativeMenuToggleAt = 0;
let escapeSwallowedByUs = false;
let pauseMenuDisabledByUs = false;
let inventoryKeySwallowedByUs = false;
let spellKeySwallowedByUs = false;
let mapKeySwallowedByUs = false;
let nativeMenuPagesSuppressed = false;
let nativeMapWasOpen = false;

function setSpellScreenKeySwallowed(swallow) {
    const next = Boolean(swallow);
    if (next === spellKeySwallowedByUs) return;
    if (typeof Game !== 'undefined' && typeof Game.setKeySwallowed === 'function') {
        Game.setKeySwallowed('t', next);
        spellKeySwallowedByUs = next;
    }
}

function setMapScreenKeySwallowed(swallow) {
    const next = Boolean(swallow);
    if (next === mapKeySwallowedByUs) return;
    if (typeof Game !== 'undefined' && typeof Game.setKeySwallowed === 'function') {
        Game.setKeySwallowed('m', next);
        mapKeySwallowedByUs = next;
    }
}

const DISABLED_NATIVE_MENU_PAGES = Object.freeze([
    'map',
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
let logoutView = -1;
let logoutReady = false;
let pendingLogoutState = null;
let logoutRitualActive = false;
let logoutRitualCompleting = false;
let logoutWakeInProgress = false;
let logoutPendingWakeData = null;
let logoutWakeTimeout = null;
let logoutWakeTimers = [];
let logoutControlLease = null;
let logoutMoveCheckTimer = null;
let logoutTickTimer = null;
let logoutPhaseTimer = null;
let logoutCompleteTimer = null;
let logoutHideTimer = null;
let logoutStartPos = null;
let logoutStartAt = 0;
let logoutRemainingSeconds = 0;
let logoutActiveConfig = null;
let logoutVfxHandles = [];
let logoutConfig = {
    enabled: true,
    countdownSeconds: 10,
    closeGameOnComplete: true,
    moveCancelDistanceCm: 35,
    fadeOutMs: 650,
    hudFadeInMs: 700,
    standUpHoldMs: 2200,
    vfxSpawnAsset: '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE',
    vfxAuraAsset: '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
    vfxFinishAsset: '/Game/VFX/Particles/Magic/Apparition/P_Disapparate.P_Disapparate',
    sfxStart: 'UI_Menu_Open',
    sfxTick: 'UI_Menu_Select',
    sfxCancel: 'UI_Menu_Close',
    sfxComplete: 'fgb_magic_item_pickup_Play',
    sfxWake: 'fgb_magic_item_pickup_Play',
    sitMaleEnterClip: '/Game/Animation/Human/Stations/Sitting/HUM_STN_SIT_RelaxOnFloor_Enter_ANM.HUM_STN_SIT_RelaxOnFloor_Enter_ANM',
    sitMaleLoopClip: '/Game/Animation/Human/Stations/Sitting/HUM_STN_SIT_RelaxOnFloor_Loop_ANM.HUM_STN_SIT_RelaxOnFloor_Loop_ANM',
    sitMaleExitClip: '/Game/Animation/Human/Stations/Sitting/HUM_STN_SIT_RelaxOnFloor_Exit_ANM.HUM_STN_SIT_RelaxOnFloor_Exit_ANM',
    sitFemaleEnterClip: '/Game/Animation/Human/Stations/Sitting/HUF_STN_SIT_RelaxOnFloor_Enter_ANM.HUF_STN_SIT_RelaxOnFloor_Enter_ANM',
    sitFemaleLoopClip: '/Game/Animation/Human/Stations/Sitting/HUF_STN_SIT_RelaxOnFloor_Loop_ANM.HUF_STN_SIT_RelaxOnFloor_Loop_ANM',
    sitFemaleExitClip: '/Game/Animation/Human/Stations/Sitting/HUF_STN_SIT_RelaxOnFloor_Exit_ANM.HUF_STN_SIT_RelaxOnFloor_Exit_ANM',
    sitFallbackClip: '/Game/Animation/Human/Hu_Sit_RelaxOnFloor_ForFloo_anm.Hu_Sit_RelaxOnFloor_ForFloo_anm',
    standFallbackAbility: '/Game/Pawn/Student/Abilities/Reactions/ABL_Getup.ABL_Getup',
};
let hudLayoutState = { maxSlots: 5, activeSlotIndex: 0, activeSlotName: 'Padrão ACCIO', layout: null, slots: [] };
let hudPollTimer = null;
let lastMinimapPollAt = 0;
let suppressMinimapCaptureUntil = 0;
let mapCaptureInFlight = false;
let lastCapturedPos = null;
let spawnTeleportActive = false;
let spawnTeleportTimer = null;
let nativeMapOpenGraceUntil = 0;
let nativeMapCloseGraceUntil = 0;
let nativeMapSessionActive = false;
let nativeMapConfirmedOpen = false;
let hadMinimapBeforeMap = false;
let mapSessionOpenedAt = 0;
let mapSessionOriginPos = null;
let mapOpeningTransitionSeen = false;
let mapOpeningTransitionCleared = false;
let mapClosingTransitionSeen = false;
let hudHideFadeTimer = null;
const activeExternalOverlays = new Set();
let externalOverlayGraceUntil = 0;
let worldMapView = -1;
let worldMapReady = false;
let worldMapOpen = false;
let worldMapLease = null;
let pendingWorldMapOpen = false;
let worldMapPollTimer = null;
let worldMapCloseGraceUntil = 0;
let worldMapConfig = {
    enabled: true,
    key: 'm',
    showNativeMapIcons: false,
    showLocations: true,
    showQuests: true,
    showCustomBlips: true,
    showNpcs: true,
    hideTacticalGrid: true,
    defaultMapId: 'overland',
};
let worldMapsConfig = null;

function isCustomWorldMapActive() {
    return worldMapConfig.enabled !== false && !nativeSettingsBypass;
}

function isGenericDungeonTagClient(val) {
    const low = String(val || '').trim().toLowerCase();
    if (!low) return false;
    const aliases = Array.isArray(worldMapsConfig?.genericDungeonAliases)
        ? worldMapsConfig.genericDungeonAliases
        : ['dungeon', 'dungeonmap', 'interior', 'san_dungeon', 'none', 'unknown', 'tactical_grid'];
    return aliases.includes(low) || low === 'tactical_grid';
}

function matchBoxClient(pos, box) {
    if (!pos || !box) return false;
    const x = Number(pos.x);
    const y = Number(pos.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY) return false;
    const z = Number(pos.z);
    if (Number.isFinite(z)) {
        if (Number.isFinite(box.minZ) && z < box.minZ) return false;
        if (Number.isFinite(box.maxZ) && z > box.maxZ) return false;
    }
    return true;
}

function resolveAreaFromConfigMaps(descriptor, pos = null) {
    const low = String(descriptor || '').trim().toLowerCase();
    const mapsObj = worldMapsConfig?.maps && typeof worldMapsConfig.maps === 'object' ? worldMapsConfig.maps : null;
    if (mapsObj && low && !isGenericDungeonTagClient(low)) {
        for (const spec of Object.values(mapsObj)) {
            if (!spec || spec.hidden) continue;
            if (low === String(spec.id || '').toLowerCase()) return spec;
            for (const p of (spec.mapPaths || [])) {
                const lp = String(p || '').toLowerCase();
                const seg = lp.split('/').pop() || lp;
                if (low === lp || low === seg || (lp && (low.includes(lp) || lp.includes(low)))) return spec;
            }
            for (const a of (spec.areaIds || [])) {
                const la = String(a || '').toLowerCase();
                if (low === la || (la && low.includes(la))) return spec;
            }
            for (const al of (spec.aliases || [])) {
                const lal = String(al || '').toLowerCase();
                if (low === lal || (lal && low.includes(lal))) return spec;
            }
        }
    }
    if (!mapsObj && low && !isGenericDungeonTagClient(low)) {
        if (low.includes('londondungeon') || low.includes('diagon') || low.includes('london')) {
            return { id: 'diagon_alley', areaIds: ['Sil_LondonDungeon_DungeonMap'] };
        }
        if (low.includes('overland') || low.includes('highlands') || low === 'hogwarts' || low === 'hogsmeade') {
            return { id: 'overland', areaIds: ['Overland'] };
        }
    }
    if (pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y))) {
        if (mapsObj) {
            const list = Object.values(mapsObj).filter((s) => s && !s.hidden);
            const ordered = [
                ...list.filter((m) => m.id !== 'overland' && m.parentMapId === 'overland'),
                ...list.filter((m) => m.id !== 'overland' && m.parentMapId !== 'overland'),
                ...list.filter((m) => m.id === 'overland'),
            ];
            for (const spec of ordered) {
                const zone = spec.geofence || spec.matchBounds || spec.bounds;
                const matched = Array.isArray(zone)
                    ? zone.some((b) => matchBoxClient(pos, b))
                    : matchBoxClient(pos, zone);
                if (matched) return spec;
            }
        } else {
            if (matchBoxClient(pos, { minX: -15000, maxX: 30000, minY: -15000, maxY: 35000, minZ: -8000, maxZ: 8000 })) {
                return { id: 'diagon_alley', areaIds: ['Sil_LondonDungeon_DungeonMap'] };
            }
            if (matchBoxClient(pos, { minX: 150000, maxX: 680000, minY: -680000, maxY: 40000 })) {
                return { id: 'overland', areaIds: ['Overland'] };
            }
        }
    }
    return null;
}

function resolveEffectiveAreaId(minimapState = null, location = null, pos = null) {
    const locMap = String(location?.map || location?.level || location?.world || '').trim();
    if (locMap) {
        const matched = resolveAreaFromConfigMaps(locMap, pos);
        if (matched) return matched.areaIds?.[0] || (matched.id === 'diagon_alley' ? 'Sil_LondonDungeon_DungeonMap' : matched.id);
    }

    const locArea = String(location?.areaId || '').trim();
    if (locArea && !isGenericDungeonTagClient(locArea)) return locArea;

    const mmArea = String(minimapState?.areaId || '').trim();
    if (mmArea && !isGenericDungeonTagClient(mmArea)) return mmArea;

    const mmMap = String(minimapState?.map || '').trim();
    if (mmMap && !isGenericDungeonTagClient(mmMap)) return mmMap;

    const mmRegion = String(minimapState?.region || '').trim();
    if (mmRegion && !isGenericDungeonTagClient(mmRegion)) return mmRegion;

    const byPos = resolveAreaFromConfigMaps('', pos);
    if (byPos) {
        return byPos.areaIds?.[0] || (byPos.id === 'diagon_alley' ? 'Sil_LondonDungeon_DungeonMap' : byPos.id);
    }

    if (isGenericDungeonTagClient(locArea) || isGenericDungeonTagClient(mmArea) || isGenericDungeonTagClient(mmMap) || isGenericDungeonTagClient(mmRegion)) {
        const fbId = String(worldMapsConfig?.dungeonFallbackMapId || 'diagon_alley').toLowerCase();
        const fbSpec = worldMapsConfig?.maps?.[fbId];
        if (fbSpec?.areaIds?.[0]) return fbSpec.areaIds[0];
        return fbId === 'diagon_alley' ? 'Sil_LondonDungeon_DungeonMap' : 'Overland';
    }

    return 'Overland';
}

let worldMapState = {
    isStaff: false,
    locations: [],
    custom: [],
    npcs: [],
    players: [],
    zones: [],
    waypoint: null,
    discoveredNodeIds: [],
};
const activeToggleSpells = new Set();

let hudConfig = {
    enabled: true,
    hideNativeHudGroups: true,
    reduceMotion: false,
    pollIntervalMs: 180,
    minimapPollMs: 1800,
    minimapSpellSuppressMs: 2800,
    useNativeMinimap: false,
    useMapCapture: false,
    radarSpanCm: 9500,
    compassNpcRangeCm: 30000,
    compassMaxMarkers: 12,
    wandToggleKey: 'f5',
    minimapStyle: 'illustrated',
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
    level: null,
    xpCurrent: null,
    xpNextLevel: null,
    xpPercent: null,
};
let hudNeeds = null;
let hudSpells = null;
let hudQuests = null;
let hudMinimapImage = null;
let lastWandToggleAt = 0;
let lastKnownWandEquipped = false;
let wandRevertBlockedUntil = 0;
let wandSyncTimers = [];
const WAND_STATES = Object.freeze({
    GUARDADA: 'GUARDADA',
    SACANDO: 'SACANDO',
    NA_MAO: 'NA_MAO',
    GUARDANDO: 'GUARDANDO',
    BLOQUEADA_MANA: 'BLOQUEADA_MANA',
});
const WAND_TRANSITION_TIMEOUT_MS = 2400;
const WAND_BUFFER_TTL_MS = 1800;
const WAND_BT_REVERT_WINDOW_MS = 1200; // ~60 ticks em 50Hz
const WAND_BT_BACKOFF_BASE_MS = 1800;
const WAND_BT_MAX_BACKOFF_MS = 12000;
const WAND_FIZZLE_THROTTLE_MS = 900;
const WAND_FIZZLE_VFX = '/Game/VFX/Particles/Magic/BasicCast/VFX_P_BasicCast_Fizzle.VFX_P_BasicCast_Fizzle';
let wandFizzleVfxDisabled = false;
let wandFizzleWarnedOnce = false;

let wandFsmState = WAND_STATES.GUARDADA;
let wandBtCombatOwned = false;
let wandManaLocked = false;
let wandBtRetryAttempt = 0;
let wandBtRetryTimer = null;
let wandTransitionTimer = null;
let wandTransitionStartedAt = 0;
let wandPendingStowVerifyUntil = 0;
let wandStowConfirmedFalse = false;
let wandToggleSeq = 0;
let wandBufferedBasicCast = null;
let wandCastingHeldByFsm = false;
let wandLastFizzleAt = 0;
let wandLastToggleDenyAt = 0;
const WAND_FSM_LOG_DEDUPE_MS = 1200;
const WAND_FSM_LOG_REPEAT_THROTTLE_MS = 450;
const wandFsmLastLogByKey = new Map();

function logWandFsm(fromState, toState, cause, extra = '') {
    if (typeof console === 'undefined' || typeof console.info !== 'function') return;
    const now = Date.now();
    const from = String(fromState || wandFsmState);
    const to = String(toState || wandFsmState);
    const why = String(cause || 'unknown');
    const suffix = extra ? ` ${String(extra).trim()}` : '';
    const windowMs = from !== to ? WAND_FSM_LOG_REPEAT_THROTTLE_MS : WAND_FSM_LOG_DEDUPE_MS;
    const key = `${from}|${to}|${why}|${wandManaLocked ? 1 : 0}|${wandBtCombatOwned ? 1 : 0}`;
    const lastAt = wandFsmLastLogByKey.get(key) || 0;
    if (lastAt > 0 && (now - lastAt) < windowMs) return;
    wandFsmLastLogByKey.set(key, now);
    if (wandFsmLastLogByKey.size > 64) {
        for (const [k, ts] of wandFsmLastLogByKey) {
            if ((now - ts) > WAND_FSM_LOG_DEDUPE_MS * 4) wandFsmLastLogByKey.delete(k);
        }
    }
    try {
        const canCast = wandFsmState === WAND_STATES.NA_MAO && !wandManaLocked;
        const hasBuf = Boolean(wandBufferedBasicCast && now <= wandBufferedBasicCast.expiresAt);
        console.info(
            `[viccs-ui][wand-fsm] ${from} -> ${to} cause=${why} manaLocked=${Boolean(wandManaLocked)} bt=${Boolean(wandBtCombatOwned)} cast=${canCast} eq=${Boolean(lastKnownWandEquipped)} buf=${hasBuf}${suffix}`,
        );
    } catch (_) { }
}
const hudPolicyHiddenGroups = new Set();

function getWandManaUnlockPct() {
    const raw = Number(hudConfig?.wandManaUnlockPct ?? 10);
    return Number.isFinite(raw) ? Math.max(1, Math.min(100, raw)) : 10;
}

function readLocalWandEquippedSafe() {
    try {
        if (typeof LocalPlayer?.wand?.isEquipped === 'function') {
            const val = LocalPlayer.wand.isEquipped();
            if (typeof val === 'boolean') return val;
            if (val === null || val === undefined) return null;
            return Boolean(val);
        }
    } catch (_) { }
    return null;
}

function clearWandTransitionTimer() {
    if (wandTransitionTimer) {
        try { clearTimeout(wandTransitionTimer); } catch (_) { }
        wandTransitionTimer = null;
    }
    wandTransitionStartedAt = 0;
}

function clearWandBtRetryTimer() {
    if (wandBtRetryTimer) {
        try { clearTimeout(wandBtRetryTimer); } catch (_) { }
        wandBtRetryTimer = null;
    }
}

function clearWandToggleState({ releaseCastingLock = false } = {}) {
    while (wandSyncTimers.length > 0) {
        try { clearTimeout(wandSyncTimers.pop()); } catch (_) { }
    }
    clearWandTransitionTimer();
    clearWandBtRetryTimer();
    lastWandToggleAt = 0;
    wandRevertBlockedUntil = 0;
    wandPendingStowVerifyUntil = 0;
    wandStowConfirmedFalse = false;
    wandBufferedBasicCast = null;
    const prevResetState = wandFsmState;
    const hadResetFlags = prevResetState !== WAND_STATES.GUARDADA || wandManaLocked || wandBtCombatOwned;
    wandBtRetryAttempt = 0;
    wandBtCombatOwned = false;
    wandManaLocked = false;
    wandFsmState = WAND_STATES.GUARDADA;
    wandFsmLastLogByKey.clear();
    if (hadResetFlags) {
        logWandFsm(prevResetState, WAND_STATES.GUARDADA, 'resource_stop_reset');
    }
    if (releaseCastingLock && wandCastingHeldByFsm) {
        wandCastingHeldByFsm = false;
        try {
            if (typeof LocalPlayer?.setCastingEnabled === 'function') {
                LocalPlayer.setCastingEnabled(true);
            }
        } catch (_) { }
    }
}

function syncWandCastingLock() {
    const allowCast = wandFsmState === WAND_STATES.NA_MAO && !wandManaLocked;
    const shouldHold = !allowCast;
    if (shouldHold === wandCastingHeldByFsm) return;
    if (typeof LocalPlayer?.setCastingEnabled === 'function') {
        try {
            LocalPlayer.setCastingEnabled(allowCast);
            wandCastingHeldByFsm = shouldHold;
        } catch (_) { }
    } else {
        wandCastingHeldByFsm = shouldHold;
    }
}

function getWandFsmSnapshot(reason = '') {
    const canCast = wandFsmState === WAND_STATES.NA_MAO && !wandManaLocked;
    return {
        state: wandFsmState,
        equipped: Boolean(lastKnownWandEquipped),
        manaLocked: Boolean(wandManaLocked),
        btCombatOwned: Boolean(wandBtCombatOwned),
        canCast,
        canToggle: canCast,
        hasBufferedCast: Boolean(wandBufferedBasicCast && Date.now() <= wandBufferedBasicCast.expiresAt),
        reason: String(reason || ''),
    };
}

function emitWandFsmState(prevState, reason = '') {
    try {
        Events.emit('viccs:ui:wand:fsmState', JSON.stringify({
            ...getWandFsmSnapshot(reason),
            prevState,
        }));
    } catch (_) { }
}

function setWandFsmState(nextState, reason = '', detail = '') {
    const prevState = wandFsmState;
    wandFsmState = nextState;
    if (nextState !== WAND_STATES.SACANDO && nextState !== WAND_STATES.GUARDANDO) {
        clearWandTransitionTimer();
    }
    syncWandCastingLock();
    logWandFsm(prevState, nextState, reason, detail);
    if (prevState !== nextState || reason === 'bt_revert' || reason === 'mana_blocked') {
        emitWandFsmState(prevState, reason);
    }
}

function triggerWandFizzle(reason = 'mana_depleted', message = '') {
    const now = Date.now();
    if ((now - wandLastFizzleAt) < WAND_FIZZLE_THROTTLE_MS) return;
    wandLastFizzleAt = now;
    logWandFsm(wandFsmState, wandFsmState, `fizzle:${reason}`);
    try {
        if (typeof Audio !== 'undefined' && typeof Audio.playSound === 'function') {
            Audio.playSound('UI_Menu_Close');
        }
    } catch (_) { }
    try {
        const pos = typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : null;
        if (!wandFizzleVfxDisabled && pos && typeof Fx !== 'undefined' && typeof Fx.spawn === 'function') {
            const spawned = Fx.spawn(WAND_FIZZLE_VFX, {
                x: Number(pos.x) || 0,
                y: Number(pos.y) || 0,
                z: (Number(pos.z) || 0) + 55,
            });
            if (spawned === false || spawned === null || spawned === -1) {
                wandFizzleVfxDisabled = true;
                if (!wandFizzleWarnedOnce) {
                    wandFizzleWarnedOnce = true;
                    console.warn(`[viccs-ui] VFX ausente silenciado nesta sessão: ${WAND_FIZZLE_VFX}`);
                }
            }
        }
    } catch (_) {
        wandFizzleVfxDisabled = true;
    }
    try {
        Events.emit('viccs:ui:wand:fizzle', JSON.stringify({ reason, state: wandFsmState }));
    } catch (_) { }
    if (message) {
        notifyClient(message, 'warning', 'Varinha');
    }
}

function stopActiveTogglesForManaDepleted() {
    activeToggleSpells.clear();
    try {
        Events.emit('viccs:ui:wand:stopToggles', JSON.stringify({ reason: 'mana_depleted' }));
    } catch (_) { }
    try {
        Events.emitServer('viccs:ui:wand:stopToggles', JSON.stringify({ reason: 'mana_depleted' }));
    } catch (_) { }
}

function isToggleAllowedByWandFsm() {
    pollWandFsmLiveState();
    if (wandManaLocked || wandFsmState === WAND_STATES.BLOQUEADA_MANA) {
        return { ok: false, code: 'WAND_MANA_LOCKED', reason: 'Sem mana para manter este feitiço contínuo.' };
    }
    if (wandFsmState !== WAND_STATES.NA_MAO) {
        return { ok: false, code: 'WAND_NOT_DRAWN', reason: 'Saque a varinha (F5) antes de usar feitiços contínuos.' };
    }
    return { ok: true, code: 'OK', reason: '' };
}

function flushBufferedBasicCast() {
    if (!wandBufferedBasicCast) return false;
    const now = Date.now();
    if (now > wandBufferedBasicCast.expiresAt || wandManaLocked || wandFsmState !== WAND_STATES.NA_MAO) {
        const waitedMs = Math.max(0, now - wandBufferedBasicCast.requestedAt);
        if (now > wandBufferedBasicCast.expiresAt) {
            wandBufferedBasicCast = null;
            logWandFsm(wandFsmState, wandFsmState, 'mouse1_buffer_expired', `waitedMs=${waitedMs}`);
        } else if (wandManaLocked) {
            wandBufferedBasicCast = null;
            logWandFsm(wandFsmState, wandFsmState, 'mouse1_buffer_dropped_mana', `waitedMs=${waitedMs}`);
        }
        return false;
    }
    const buffered = wandBufferedBasicCast;
    wandBufferedBasicCast = null;
    const waitedMs = Math.max(0, now - buffered.requestedAt);
    logWandFsm(wandFsmState, wandFsmState, 'mouse1_refired', `src=${buffered.source || 'mouse1'} waitedMs=${waitedMs}`);
    try {
        Events.emit('viccs:ui:wand:bufferedCast', JSON.stringify({
            source: buffered.source || 'mouse1',
            waitedMs,
        }));
    } catch (_) { }
    try {
        if (typeof Spells !== 'undefined' && typeof Spells._castBasic === 'function') {
            Spells._castBasic();
        }
    } catch (_) { }
    return true;
}

function scheduleWandSyncPushes() {
    while (wandSyncTimers.length > 0) {
        try { clearTimeout(wandSyncTimers.pop()); } catch (_) { }
    }
    pushHudUpdate();
    wandSyncTimers.push(setTimeout(() => pushHudUpdate(), 140));
    wandSyncTimers.push(setTimeout(() => pushHudUpdate(), 360));
}

function scheduleWandTransitionTimeout(expectedState) {
    clearWandTransitionTimer();
    wandTransitionStartedAt = Date.now();
    wandTransitionTimer = setTimeout(() => {
        wandTransitionTimer = null;
        if (wandFsmState !== expectedState) return;
        const live = readLocalWandEquippedSafe();
        if (typeof live === 'boolean') {
            lastKnownWandEquipped = live;
        }
        if (wandManaLocked) {
            setWandFsmState(WAND_STATES.BLOQUEADA_MANA, 'transition_timeout_mana');
            if (lastKnownWandEquipped) {
                scheduleWandBtStowRetry('timeout_still_drawn');
            }
            pushHudUpdate();
            return;
        }
        if (expectedState === WAND_STATES.SACANDO) {
            if (lastKnownWandEquipped) {
                setWandFsmState(WAND_STATES.NA_MAO, 'draw_confirmed_timeout');
                flushBufferedBasicCast();
            } else {
                const hadBuf = Boolean(wandBufferedBasicCast);
                wandBufferedBasicCast = null;
                setWandFsmState(WAND_STATES.GUARDADA, 'draw_timeout');
                if (hadBuf) {
                    logWandFsm(WAND_STATES.GUARDADA, WAND_STATES.GUARDADA, 'mouse1_buffer_dropped_timeout');
                }
            }
        } else if (expectedState === WAND_STATES.GUARDANDO) {
            if (!lastKnownWandEquipped) {
                setWandFsmState(WAND_STATES.GUARDADA, 'stow_confirmed_timeout');
            } else {
                handleWandBtRevert('stow_timeout_still_drawn');
            }
        }
        pushHudUpdate();
    }, WAND_TRANSITION_TIMEOUT_MS);
}

function scheduleWandBtStowRetry(reason = 'bt_revert') {
    if (!wandManaLocked) return;
    clearWandBtRetryTimer();
    const baseMs = Math.max(400, Number(hudConfig?.wandBtBackoffBaseMs) || WAND_BT_BACKOFF_BASE_MS);
    const maxMs = Math.max(baseMs, Number(hudConfig?.wandBtMaxBackoffMs) || WAND_BT_MAX_BACKOFF_MS);
    const exponent = Math.min(wandBtRetryAttempt, 4);
    const delayMs = Math.min(maxMs, baseMs * (2 ** exponent));
    wandBtRetryAttempt += 1;
    wandRevertBlockedUntil = Date.now() + delayMs;
    logWandFsm(wandFsmState, wandFsmState, `bt_backoff:${reason}`, `delayMs=${delayMs} attempt=${wandBtRetryAttempt}`);
    wandBtRetryTimer = setTimeout(() => {
        wandBtRetryTimer = null;
        if (!wandManaLocked) return;
        const live = readLocalWandEquippedSafe();
        if (live === false) {
            lastKnownWandEquipped = false;
            wandBtCombatOwned = false;
            wandBtRetryAttempt = 0;
            logWandFsm(wandFsmState, wandFsmState, 'bt_retry_cleared_stowed');
            pushHudUpdate();
            return;
        }
        requestWandStow({ emitServer: true, source: `mana_retry:${reason}`, bypassBackoff: true });
    }, delayMs);
}

function handleWandBtRevert(source = 'bt_revert', explicitBackoffMs = 0) {
    wandBtCombatOwned = true;
    const now = Date.now();
    const baseMs = Math.max(400, Number(hudConfig?.wandBtBackoffBaseMs) || WAND_BT_BACKOFF_BASE_MS);
    const backoffMs = explicitBackoffMs > 0 ? explicitBackoffMs : Math.min(
        Math.max(baseMs, Number(hudConfig?.wandBtMaxBackoffMs) || WAND_BT_MAX_BACKOFF_MS),
        baseMs * (2 ** Math.min(wandBtRetryAttempt, 4)),
    );
    wandRevertBlockedUntil = Math.max(wandRevertBlockedUntil, now + backoffMs);
    wandPendingStowVerifyUntil = 0;
    wandStowConfirmedFalse = false;
    lastKnownWandEquipped = true;
    const btDetail = `src=${source} backoffMs=${backoffMs} attempt=${wandBtRetryAttempt}`;
    if (wandManaLocked) {
        wandBufferedBasicCast = null;
        setWandFsmState(WAND_STATES.BLOQUEADA_MANA, 'bt_revert', btDetail);
        scheduleWandBtStowRetry(source);
    } else {
        setWandFsmState(WAND_STATES.NA_MAO, 'bt_revert', btDetail);
    }
}

function requestWandDraw({ emitServer = true, source = 'f5' } = {}) {
    if (wandManaLocked || wandFsmState === WAND_STATES.BLOQUEADA_MANA) {
        wandBufferedBasicCast = null;
        setWandFsmState(WAND_STATES.BLOQUEADA_MANA, 'mana_blocked');
        triggerWandFizzle('mana_depleted', 'Sem mana para sacar ou conjurar com a varinha.');
        pushHudUpdate();
        return false;
    }

    lastWandToggleAt = Date.now();
    setWandFsmState(WAND_STATES.SACANDO, source);
    try {
        if (typeof LocalPlayer?.wand?.equip === 'function') {
            LocalPlayer.wand.equip();
        }
    } catch (_) { }

    const liveAfter = readLocalWandEquippedSafe();
    if (liveAfter === true) {
        lastKnownWandEquipped = true;
        wandPendingStowVerifyUntil = 0;
        setWandFsmState(WAND_STATES.NA_MAO, `${source}_confirmed`);
        flushBufferedBasicCast();
    } else {
        lastKnownWandEquipped = false;
        scheduleWandTransitionTimeout(WAND_STATES.SACANDO);
    }

    if (emitServer) {
        try {
            wandToggleSeq += 1;
            Events.emitServer('viccs:ui:wand:toggle', JSON.stringify({ equipped: true, clientApplied: true, seq: wandToggleSeq }));
        } catch (_) { }
    }
    scheduleWandSyncPushes();
    return true;
}

function requestWandStow({ emitServer = true, source = 'f5', bypassBackoff = false } = {}) {
    const now = Date.now();
    if (!bypassBackoff && now < wandRevertBlockedUntil) {
        // Respeita backoff após WAND_REVERTED para não disparar unequip() em loop em combate.
        logWandFsm(wandFsmState, wandFsmState, `stow_skipped_backoff:${source}`, `remainingMs=${Math.max(0, wandRevertBlockedUntil - now)}`);
        pushHudUpdate();
        return false;
    }

    lastWandToggleAt = now;
    wandPendingStowVerifyUntil = now + WAND_BT_REVERT_WINDOW_MS;
    wandStowConfirmedFalse = false;
    if (!wandManaLocked) {
        setWandFsmState(WAND_STATES.GUARDANDO, source);
    } else {
        syncWandCastingLock();
    }

    try {
        if (typeof LocalPlayer?.wand?.unequip === 'function') {
            LocalPlayer.wand.unequip();
        }
    } catch (_) { }

    const liveAfter = readLocalWandEquippedSafe();
    if (liveAfter === false) {
        lastKnownWandEquipped = false;
        wandStowConfirmedFalse = true;
        wandBtCombatOwned = false;
        wandBtRetryAttempt = 0;
        clearWandBtRetryTimer();
        setWandFsmState(wandManaLocked ? WAND_STATES.BLOQUEADA_MANA : WAND_STATES.GUARDADA, `${source}_confirmed`);
    } else {
        lastKnownWandEquipped = true;
        if (!wandManaLocked) {
            scheduleWandTransitionTimeout(WAND_STATES.GUARDANDO);
        }
    }

    if (emitServer) {
        try {
            wandToggleSeq += 1;
            Events.emitServer('viccs:ui:wand:toggle', JSON.stringify({ equipped: false, clientApplied: true, seq: wandToggleSeq }));
        } catch (_) { }
    }
    scheduleWandSyncPushes();
    return true;
}

function toggleLocalWandEquipped() {
    if (!hudConfig.enabled || !hudMeta.hasCharacter) return;
    const now = Date.now();
    if (now - lastWandToggleAt < 280) return;

    const live = readLocalWandEquippedSafe();
    if (typeof live === 'boolean') {
        lastKnownWandEquipped = live;
    }

    const currentlyEquipped = wandFsmState === WAND_STATES.SACANDO
        ? true
        : (wandFsmState === WAND_STATES.GUARDANDO ? false : Boolean(lastKnownWandEquipped));
    const nextEquipped = !currentlyEquipped;

    if (wandManaLocked || wandFsmState === WAND_STATES.BLOQUEADA_MANA) {
        if (nextEquipped) {
            wandBufferedBasicCast = null;
            logWandFsm(wandFsmState, wandFsmState, 'f5_mana_blocked');
            triggerWandFizzle('mana_depleted', 'Sem mana para sacar ou conjurar com a varinha.');
            pushHudUpdate();
            return;
        }
        requestWandStow({ emitServer: true, source: 'f5_mana_stow' });
        return;
    }

    if (nextEquipped) {
        requestWandDraw({ emitServer: true, source: 'f5' });
    } else {
        wandBufferedBasicCast = null;
        requestWandStow({ emitServer: true, source: 'f5' });
    }
}

function handleBasicAttackMouseClick() {
    if (!hudConfig.enabled || !hudMeta.hasCharacter) return;
    const now = Date.now();

    const live = readLocalWandEquippedSafe();
    if (typeof live === 'boolean') {
        lastKnownWandEquipped = live;
    }

    if (wandManaLocked || wandFsmState === WAND_STATES.BLOQUEADA_MANA) {
        wandBufferedBasicCast = null;
        logWandFsm(wandFsmState, wandFsmState, 'mouse1_mana_blocked');
        triggerWandFizzle('mana_depleted');
        return;
    }

    if (wandFsmState === WAND_STATES.NA_MAO) {
        if (live === false) {
            // Host desincronizado (guardada externamente): protege invariante, saca e buffera.
            wandBufferedBasicCast = { requestedAt: now, expiresAt: now + WAND_BUFFER_TTL_MS, source: 'mouse1' };
            logWandFsm(wandFsmState, wandFsmState, 'mouse1_buffered_sync_draw');
            requestWandDraw({ emitServer: true, source: 'mouse1_sync_draw' });
        }
        return;
    }

    if (wandFsmState === WAND_STATES.GUARDADA || wandFsmState === WAND_STATES.GUARDANDO) {
        wandBufferedBasicCast = { requestedAt: now, expiresAt: now + WAND_BUFFER_TTL_MS, source: 'mouse1' };
        logWandFsm(wandFsmState, wandFsmState, 'mouse1_buffered');
        if (wandFsmState === WAND_STATES.GUARDADA) {
            requestWandDraw({ emitServer: true, source: 'mouse1_buffer' });
        }
        return;
    }

    if (wandFsmState === WAND_STATES.SACANDO) {
        wandBufferedBasicCast = { requestedAt: now, expiresAt: now + WAND_BUFFER_TTL_MS, source: 'mouse1' };
        logWandFsm(wandFsmState, wandFsmState, 'mouse1_buffered_while_drawing');
    }
}

function absorbExternalWandEquip(source = 'ollivanders') {
    const live = readLocalWandEquippedSafe();
    if (typeof live === 'boolean') {
        lastKnownWandEquipped = live;
    } else {
        lastKnownWandEquipped = true;
    }
    if (wandManaLocked || wandFsmState === WAND_STATES.BLOQUEADA_MANA) {
        wandBufferedBasicCast = null;
        wandBtCombatOwned = false;
        setWandFsmState(WAND_STATES.BLOQUEADA_MANA, `external_equip_blocked:${source}`);
        if (lastKnownWandEquipped) {
            requestWandStow({ emitServer: false, source: `mana_stow:${source}`, bypassBackoff: true });
        }
        pushHudUpdate();
        return;
    }
    wandPendingStowVerifyUntil = 0;
    if (live === false) {
        setWandFsmState(WAND_STATES.SACANDO, `external_equip:${source}`);
        scheduleWandTransitionTimeout(WAND_STATES.SACANDO);
    } else {
        setWandFsmState(WAND_STATES.NA_MAO, `external_equip:${source}`);
        flushBufferedBasicCast();
    }
    pushHudUpdate();
}

function enterWandManaLock(reason = 'mana_depleted', detail = '') {
    const wasLocked = wandManaLocked;
    wandManaLocked = true;
    wandBufferedBasicCast = null;
    stopActiveTogglesForManaDepleted();
    const lockDetail = `src=${reason} wasLocked=${wasLocked}${detail ? ` ${detail}` : ''}`;
    setWandFsmState(WAND_STATES.BLOQUEADA_MANA, 'mana_blocked', lockDetail);
    if (!wasLocked) {
        triggerWandFizzle(reason, 'Mana esgotada! Feitiços encerrados e varinha guardada.');
    }
    const live = readLocalWandEquippedSafe();
    const isOut = live !== null ? live : Boolean(lastKnownWandEquipped);
    lastKnownWandEquipped = isOut;
    if (isOut) {
        requestWandStow({ emitServer: true, source: 'mana_depleted_auto_stow' });
    } else {
        clearWandBtRetryTimer();
        wandBtCombatOwned = false;
        wandBtRetryAttempt = 0;
    }
}

function exitWandManaLock(reason = 'mana_recovered', detail = '') {
    if (!wandManaLocked) return;
    wandManaLocked = false;
    clearWandBtRetryTimer();
    wandBtRetryAttempt = 0;
    wandRevertBlockedUntil = 0;
    const live = readLocalWandEquippedSafe();
    const isOut = live !== null ? live : Boolean(lastKnownWandEquipped);
    lastKnownWandEquipped = isOut;
    // Ao recuperar acima da histerese, nunca re-saca sozinha:
    // vai para GUARDADA (ou NA_MAO se a BT já estiver segurando ela sacada).
    setWandFsmState(isOut ? WAND_STATES.NA_MAO : WAND_STATES.GUARDADA, reason, detail);
}

function evaluateWandManaState(needsData) {
    if (!needsData || typeof needsData !== 'object') return;
    const manaMax = Math.max(1, Number(needsData.manaMax) || 100);
    const manaRaw = needsData.manaExact !== undefined ? Number(needsData.manaExact) : Number(needsData.mana);
    if (!Number.isFinite(manaRaw)) return;
    const manaPct = (Math.max(0, manaRaw) / manaMax) * 100;
    const unlockPct = getWandManaUnlockPct();

    const manaDetail = `mana=${manaRaw.toFixed(2)}/${manaMax} pct=${manaPct.toFixed(1)} unlockPct=${unlockPct}`;
    if (!wandManaLocked && manaRaw <= 0.01) {
        enterWandManaLock('mana_depleted', manaDetail);
    } else if (wandManaLocked && manaPct >= unlockPct) {
        exitWandManaLock('mana_recovered', manaDetail);
    }
}

function pollWandFsmLiveState() {
    const now = Date.now();
    if (wandBufferedBasicCast && now > wandBufferedBasicCast.expiresAt) {
        const waitedMs = Math.max(0, now - wandBufferedBasicCast.requestedAt);
        wandBufferedBasicCast = null;
        logWandFsm(wandFsmState, wandFsmState, 'mouse1_buffer_expired', `waitedMs=${waitedMs}`);
    }

    const live = readLocalWandEquippedSafe();
    if (typeof live === 'boolean') {
        if (live === false && wandPendingStowVerifyUntil > now) {
            wandStowConfirmedFalse = true;
        }
        // Detecta re-saque da Behaviour Tree logo após um unequip confirmado (janela ~60 ticks)
        if (wandStowConfirmedFalse && wandPendingStowVerifyUntil > now && live === true && (wandFsmState === WAND_STATES.GUARDADA || wandFsmState === WAND_STATES.BLOQUEADA_MANA)) {
            handleWandBtRevert('bt_window_redraw');
            return true;
        }
        if (wandPendingStowVerifyUntil > 0 && now >= wandPendingStowVerifyUntil) {
            wandPendingStowVerifyUntil = 0;
            wandStowConfirmedFalse = false;
        }
        lastKnownWandEquipped = live;
    }

    if (wandFsmState === WAND_STATES.SACANDO && live === true) {
        setWandFsmState(WAND_STATES.NA_MAO, 'draw_settled');
        flushBufferedBasicCast();
    } else if (wandFsmState === WAND_STATES.GUARDANDO && live === false) {
        wandBtCombatOwned = false;
        wandBtRetryAttempt = 0;
        clearWandBtRetryTimer();
        setWandFsmState(WAND_STATES.GUARDADA, 'stow_settled');
        if (wandBufferedBasicCast && now <= wandBufferedBasicCast.expiresAt && !wandManaLocked) {
            requestWandDraw({ emitServer: true, source: 'mouse1_after_stow' });
        }
    } else if (wandFsmState === WAND_STATES.BLOQUEADA_MANA && live === false) {
        wandBtCombatOwned = false;
        wandBtRetryAttempt = 0;
        clearWandBtRetryTimer();
    } else if (wandFsmState === WAND_STATES.GUARDADA && live === true) {
        setWandFsmState(WAND_STATES.NA_MAO, 'external_draw');
    } else if (wandFsmState === WAND_STATES.NA_MAO && live === false) {
        setWandFsmState(WAND_STATES.GUARDADA, 'external_stow');
    }

    syncWandCastingLock();
    return Boolean(lastKnownWandEquipped);
}
let lastHudPolicyEnforceAt = 0;
const hudPolicyTimers = [];

let userVoicePttOverride = null;
let voiceConfig = {
    enabled: true,
    pushToTalkKey: 'v',
    cycleTierKey: 'f3',
    muteToggleKey: 'f8',
    transmitMode: 'pushToTalk',
    releaseDelayMs: 180,
    noiseSuppression: true,
    defaultVolume: 1,
    defaultTier: 1,
    showNametagIndicator: true,
    tiers: {
        0: { id: 'whisper', label: 'Sussurro', shortLabel: 'Sussurro', rangeCm: 300, rangeMeters: 3 },
        1: { id: 'normal', label: 'Voz Normal', shortLabel: 'Normal', rangeCm: 700, rangeMeters: 7 },
        2: { id: 'shout', label: 'Gritar', shortLabel: 'Grito', rangeCm: 1500, rangeMeters: 15 },
    },
};
let voiceState = {
    initialized: false,
    supported: true,
    hasMicrophone: true,
    clientEnabled: true,
    selfMuted: false,
    serverMuted: false,
    serverDeaf: false,
    tier: 1,
    talking: false,
    inputLevel: 0,
    tierSwitchUntil: 0,
};
let voiceLevelPollTimer = null;
let lastVoiceLevelPushAt = 0;
const peerVoiceNametags = new Set();
const hiddenNoclipPeers = new Set();
let localNoclipHidden = false;

let avatarPreviewId = 0;
let avatarOwner = null;
let avatarViewId = -1;
let avatarCrossResource = false;
let avatarFraming = 'body';
let avatarYaw = -15;
let avatarSurround = '#0A0808';
let avatarPollTimer = null;
let avatarSessionSeq = 0;
let avatarLastSlabWarnKey = '';
const avatarSlabWarnedKeys = new Set();
let avatarLastDestroyAt = 0;
let avatarLastDiagLogAt = 0;
let avatarLastDiagSig = '';
let avatarLastTransitionSig = '';
let avatarBoundsUpdateCount = 0;
let avatarPendingClaimTimer = null;
const localAvatarViews = new Set();
const AVATAR_DESTROY_COOLDOWN_MS = 280;
const AVATAR_DIAG_THROTTLE_MS = 1500;
const AVATAR_DEFAULT_BACKDROP_MATCH = false; // variável única testável (mantém world.depth: 120)
const ALLOWED_AVATAR_FRAMINGS = Object.freeze(['full', 'body', 'head']);
const bookHiddenHudGroups = new Set();
const menuNametagSuppressors = new Set();
const nametagsConfig = {
    showPlayerNametags: false,
};
let nametagsPolicyExplicitlySet = false;
const NPC_TAG_SMALL_BEASTS = new Set([
    'niffler', 'niffleroffspring', 'puffskein', 'puffskeinoffspring',
    'mooncalf', 'mooncalfoffspring', 'kneazle', 'kneazleoffspring',
    'diricawl', 'diricawloffspring', 'fwooper', 'fwooperoffspring',
    'jobberknoll', 'jobberknolloffspring', 'giantpurpletoad', 'giantpurpletoadoffspring',
]);
const NPC_TAG_LARGE_BEASTS = new Set([
    'hippogriff', 'thestral', 'unicorn', 'graphorn', 'phoenix', 'dragon_greenwelsh', 'troll_forest',
]);
let lastAppliedNametagsVisible = null;
let publicNpcNametags = [];
let npcTagPollTimer = null;
const npcOcclusionCache = new Map(); // npcId -> { occluded, checkedAt }

function isAnyMenuSuppressingNametags() {
    if (menuNametagSuppressors.size > 0) return true;
    if (bookOpen || parchmentFocused || hudEditorOpen || logoutRitualActive || nativeSettingsBypass) return true;
    try {
        if (isNativeMapOpen() || Date.now() < nativeMapOpenGraceUntil) return true;
    } catch (_) { }
    try {
        if (Hmp?.input?.controls?.held?.()) return true;
    } catch (_) { }
    try {
        if (typeof Game !== 'undefined' && typeof Game.areControlsLocked === 'function' && Game.areControlsLocked()) return true;
    } catch (_) { }
    return false;
}

function computeDesiredNametagsVisible() {
    if (nametagsConfig.showPlayerNametags !== true) return false;
    return !isAnyMenuSuppressingNametags();
}

function emitNametagsState(desiredVisible, shouldHide) {
    try {
        Events.emit('viccs:ui:nametags:state', JSON.stringify({
            owner: 'viccs-ui',
            visible: Boolean(desiredVisible),
            showPlayerNametags: nametagsConfig.showPlayerNametags === true,
            suppressed: Boolean(shouldHide),
            suppressors: [...menuNametagSuppressors],
        }));
    } catch (_) { }
}

function syncMenuNametags(force = false) {
    const shouldHide = isAnyMenuSuppressingNametags();
    const desiredVisible = computeDesiredNametagsVisible();
    if (!force && lastAppliedNametagsVisible === desiredVisible) return;
    lastAppliedNametagsVisible = desiredVisible;
    try {
        if (typeof Nametags !== 'undefined' && typeof Nametags.setVisible === 'function') {
            Nametags.setVisible(desiredVisible);
        }
    } catch (_) { }
    emitNametagsState(desiredVisible, shouldHide);
}

function applyNametagsPolicy(rawPolicy) {
    const p = rawPolicy && typeof rawPolicy === 'object' ? rawPolicy : {};
    nametagsConfig.showPlayerNametags = p.showPlayerNametags === true;
    nametagsPolicyExplicitlySet = true;
    if (!nametagsConfig.showPlayerNametags) {
        clearPeerVoiceNametags();
    }
    syncMenuNametags(true);
}

function setMenuNametagSuppressed(source, suppressed) {
    const key = String(source || 'menu');
    if (suppressed) menuNametagSuppressors.add(key);
    else menuNametagSuppressors.delete(key);
    syncMenuNametags(false);
}

const NPC_TAG_SHORT_HUMANOIDS = new Set([
    'ragnok', 'ranrok', 'lodgok', 'garnuff', 'arn', 'bragbor',
    'deek', 'scrope', 'genericgoblinmale', 'generichouseelf',
    'goblin_grunt', 'goblin_assassin', 'goblin_sniper', 'goblin_mage', 'goblin_chieftain',
    'sortinghat', 'howler',
]);

function getNpcHeadOffsetZ(npc) {
    const s = Math.max(0.25, Math.min(4, Number(npc?.scale || 1)));
    const key = String(npc?.modelId || '').toLowerCase();
    if (npc?.engine === 'beast') {
        if (NPC_TAG_SMALL_BEASTS.has(key)) return 64 * s;
        if (NPC_TAG_LARGE_BEASTS.has(key)) return 165 * s;
        return 108 * s;
    }
    if (NPC_TAG_SHORT_HUMANOIDS.has(key) || /goblin|elf/i.test(key)) {
        return 72 * s;
    }
    return 104 * s;
}

function isNpcTagOccluded(npcId, camPos, targetPos, distCm) {
    if (distCm <= 115 || typeof World?.lineTrace !== 'function') return false;
    const now = Date.now();
    const cached = npcOcclusionCache.get(npcId);
    if (cached && (now - cached.checkedAt) < 180) {
        return cached.occluded;
    }
    let occluded = false;
    try {
        const hit = World.lineTrace(camPos, targetPos, { traceComplex: false, channel: 'visibility', ignoreLocalPlayer: true });
        if (hit && hit.hit) {
            const entType = String(hit?.entity?.type || '').toLowerCase();
            if (!['character', 'npc', 'beast', 'player'].includes(entType)) {
                const hp = hit.impactPoint || hit.location || hit.position;
                if (hp && Number.isFinite(Number(hp.x))) {
                    const hitDist = Math.hypot(Number(hp.x) - camPos.x, Number(hp.y) - camPos.y, Number(hp.z) - camPos.z);
                    if (hitDist < distCm - 95) occluded = true;
                }
            }
        }
    } catch (_) { }
    npcOcclusionCache.set(npcId, { occluded, checkedAt: now });
    return occluded;
}

function collectVisibleNpcNametags() {
    if (!hudVisible || hudEditorOpen || isAnyMenuSuppressingNametags()) return [];
    if (!Array.isArray(publicNpcNametags) || publicNpcNametags.length === 0) return [];
    if (typeof Camera === 'undefined' || typeof Camera.worldToScreen !== 'function') return [];

    let refPos = null;
    let camPos = null;
    let camForward = null;
    try {
        const cap = Camera.capture?.();
        if (cap?.position && cap?.rotation) {
            camPos = cap.position;
            const pitchRad = Number(cap.rotation.pitch || 0) * Math.PI / 180;
            const yawRad = Number(cap.rotation.yaw || 0) * Math.PI / 180;
            const cp = Math.cos(pitchRad);
            camForward = { x: cp * Math.cos(yawRad), y: cp * Math.sin(yawRad), z: Math.sin(pitchRad) };
        }
    } catch (_) { }
    try { refPos = LocalPlayer?.getPosition?.() || camPos; } catch (_) { refPos = camPos; }
    if (!refPos || !camPos) return [];

    const maxDistCm = 800;
    const out = [];
    for (const npc of publicNpcNametags) {
        if (!npc || npc.enabled === false || !npc.name || !npc.position) continue;
        const headPos = {
            x: Number(npc.position.x),
            y: Number(npc.position.y),
            z: Number(npc.position.z) + getNpcHeadOffsetZ(npc),
        };
        const distCm = Math.hypot(headPos.x - refPos.x, headPos.y - refPos.y, Number(npc.position.z) - refPos.z);
        if (!Number.isFinite(distCm) || distCm > maxDistCm) continue;
        if (camForward) {
            const camDist = ((headPos.x - camPos.x) * camForward.x)
                + ((headPos.y - camPos.y) * camForward.y)
                + ((headPos.z - camPos.z) * camForward.z);
            if (camDist <= 20) continue;
        }
        const screen = Camera.worldToScreen(headPos);
        if (!screen || !Number.isFinite(Number(screen.x)) || !Number.isFinite(Number(screen.y))) continue;
        if (screen.x < 0.02 || screen.x > 0.98 || screen.y < 0.04 || screen.y > 0.94) continue;
        if (isNpcTagOccluded(npc.npcId, camPos, headPos, Math.hypot(headPos.x - camPos.x, headPos.y - camPos.y, headPos.z - camPos.z))) {
            continue;
        }
        const fadeStart = Math.round(maxDistCm * 0.55);
        const alpha = distCm <= fadeStart ? 0.96 : Math.max(0.28, 1 - ((distCm - fadeStart) / Math.max(1, maxDistCm - fadeStart)));
        out.push({
            npcId: npc.npcId,
            name: npc.name,
            title: npc.title || '',
            x: Math.round(Number(screen.x) * 10000) / 10000,
            y: Math.round(Number(screen.y) * 10000) / 10000,
            alpha: Math.round(alpha * 100) / 100,
            distCm,
        });
    }
    out.sort((a, b) => a.distCm - b.distCm);
    return out.slice(0, 14);
}

function pushNpcNametagsFrame() {
    if (hudView < 0 || !hudReady) return;
    syncMenuNametags(false);
    if (!hudVisible || hudEditorOpen || isAnyMenuSuppressingNametags()) {
        return;
    }
    try {
        Web.emit(hudView, 'viccs:ui:hud:npcTags', { items: collectVisibleNpcNametags() });
    } catch (_) { }
}

function refreshNpcTagRenderLoop() {
    const needLoop = Boolean(hudConfig.enabled && Array.isArray(publicNpcNametags) && publicNpcNametags.length > 0);
    if (needLoop && !npcTagPollTimer) {
        npcTagPollTimer = setInterval(pushNpcNametagsFrame, 33);
    } else if (!needLoop && npcTagPollTimer) {
        clearInterval(npcTagPollTimer);
        npcTagPollTimer = null;
        if (hudView >= 0 && hudReady) {
            try { Web.emit(hudView, 'viccs:ui:hud:npcTags', { items: [] }); } catch (_) { }
        }
    }
}

function setBookHudHidden(hidden) {
    setMenuNametagSuppressed('book', Boolean(hidden));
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

function normalizeAvatarFraming(input, fallback = 'body') {
    const raw = String(input || '').trim().toLowerCase();
    if (ALLOWED_AVATAR_FRAMINGS.includes(raw)) return raw;
    return ALLOWED_AVATAR_FRAMINGS.includes(fallback) ? fallback : 'body';
}

function normalizeAvatarYaw(input, fallback = -15) {
    const raw = Number(input);
    if (!Number.isFinite(raw)) return fallback;
    let next = raw;
    while (next > 180) next -= 360;
    while (next < -180) next += 360;
    return Math.round(next * 10) / 10;
}

function normalizeAvatarBackdrop(rawBackdrop, surroundColor) {
    if (rawBackdrop === 'none') return 'none';
    if (typeof rawBackdrop === 'string') {
        return {
            match: AVATAR_DEFAULT_BACKDROP_MATCH,
            color: safeAvatarHexColor(rawBackdrop, surroundColor),
        };
    }
    const obj = rawBackdrop && typeof rawBackdrop === 'object' ? rawBackdrop : {};
    const normalized = {
        match: typeof obj.match === 'boolean' ? obj.match : AVATAR_DEFAULT_BACKDROP_MATCH,
        color: safeAvatarHexColor(obj.color || surroundColor, '#0A0808'),
    };
    if (obj.gradient !== undefined && obj.gradient !== null) {
        normalized.gradient = safeAvatarHexColor(obj.gradient, normalized.color);
    }
    return normalized;
}

function isLocalAvatarView(targetOwner, targetViewId) {
    if (!Number.isInteger(targetViewId) || targetViewId < 0) return false;
    if (localAvatarViews.has(targetViewId)) return true;
    // Compatibilidade estrita p/ testes standalone que disparam claim de 'book' sem ensureBookView().
    return targetOwner === 'book' && bookView < 0;
}

function resolveAvatarStateRoute(targetOwner, targetViewId, forceCrossResource) {
    if (targetViewId < 0) return 'events';
    if (typeof forceCrossResource === 'boolean') return forceCrossResource ? 'events' : 'web';
    if (avatarCrossResource && targetOwner === avatarOwner && targetViewId === avatarViewId) return 'events';
    return isLocalAvatarView(targetOwner, targetViewId) ? 'web' : 'events';
}

function logAvatarTransition(reason, owner, viewId, route, extra = {}) {
    const safeOwner = String(owner || 'unknown');
    const safeRoute = route || resolveAvatarStateRoute(safeOwner, viewId);
    const sig = `${reason}|${safeOwner}|${viewId}|${safeRoute}|${extra.framing || ''}|${extra.waitMs ?? ''}|${extra.status || ''}`;
    if (reason !== 'claim' && reason !== 'release' && reason !== 'ready' && reason !== 'dead' && sig === avatarLastTransitionSig) {
        return;
    }
    avatarLastTransitionSig = sig;
    try {
        console.info(`[viccs-ui] avatar:tx ${reason} (${safeOwner}) ${JSON.stringify({
            viewId: Number.isInteger(viewId) ? viewId : -1,
            route: safeRoute,
            ...extra,
        })}`);
    } catch (_) { }
}

function emitAvatarStatePayload(targetOwner, targetViewId, payload, forceCrossResource) {
    const route = resolveAvatarStateRoute(targetOwner, targetViewId, forceCrossResource);
    // ArcaneMP 1.19.3: Web.emit() pertence apenas ao resource dono da view.
    // Views cross-resource (ex.: hmp-inventory / viccs-characters) recebem via Events.emit().
    if (route === 'web' && targetViewId >= 0) {
        try { Web.emit(targetViewId, 'viccs:avatar:state', payload); } catch (_) { }
        return;
    }
    if (targetOwner) {
        try { Events.emit(`viccs:ui:avatar:state:${targetOwner}`, payload); } catch (_) { }
    }
}

function logAvatarDiagThrottled(owner, st, force = false, forceCrossResource) {
    if (!st || typeof st !== 'object') return;
    const now = Date.now();
    const matchStatus = String(st.match?.status || 'off');
    const route = resolveAvatarStateRoute(owner, avatarViewId, forceCrossResource);
    const sig = `${owner}|${route}|${st.ok}|${st.ready}|${st.visible}|${st.backdrop}|${st.slab}|${matchStatus}|${st.debug ? Boolean(st.debug.slab) : 'n'}`;
    if (!force && sig === avatarLastDiagSig && (now - avatarLastDiagLogAt) < AVATAR_DIAG_THROTTLE_MS) return;
    if (!force && (now - avatarLastDiagLogAt) < AVATAR_DIAG_THROTTLE_MS) return;
    avatarLastDiagSig = sig;
    avatarLastDiagLogAt = now;
    try {
        console.info(`[viccs-ui] avatar:diag (${owner}) ${JSON.stringify({
            route,
            ok: st.ok,
            ready: st.ready,
            visible: st.visible,
            backdrop: st.backdrop ?? null,
            slab: st.slab ?? null,
            match: matchStatus,
            matchErr: st.match?.error ?? null,
            rect: st.rect ?? null,
            dbgSlab: st.debug ? Boolean(st.debug.slab) : null,
            boundsUpdates: avatarBoundsUpdateCount,
        })}`);
    } catch (_) { }
}

function warnAvatarSlabIssue(owner, st) {
    if (!st || (st.backdrop !== false && st.slab !== false)) return;
    const matchStatus = String(st.match?.status || 'off');
    const note = String(st.status || '');
    const key = `${owner}:${matchStatus}:${note}`;
    if (key === avatarLastSlabWarnKey || avatarSlabWarnedKeys.has(key)) return;
    avatarLastSlabWarnKey = key;
    avatarSlabWarnedKeys.add(key);
    console.warn(`[viccs-ui] AvatarPreview slab inativo (${owner}): backdrop=${st.backdrop} slab=${st.slab} match=${matchStatus} status=${note || 'aguardando fundo'}`);
}

function releaseAvatarPreview(ownerFilter = null) {
    if (ownerFilter && avatarOwner && avatarOwner !== ownerFilter) return;
    if (avatarPendingClaimTimer) {
        try { clearTimeout(avatarPendingClaimTimer); } catch (_) { }
        avatarPendingClaimTimer = null;
    }
    stopAvatarPoll();
    avatarSessionSeq += 1;
    avatarLastSlabWarnKey = '';
    avatarLastDiagSig = '';
    avatarBoundsUpdateCount = 0;
    const prevOwner = avatarOwner;
    const prevView = avatarViewId;
    const prevCross = avatarCrossResource;
    const prevId = avatarPreviewId;
    avatarPreviewId = 0;
    avatarOwner = null;
    avatarViewId = -1;
    avatarCrossResource = false;
    if (prevId > 0) {
        avatarLastDestroyAt = Date.now();
        try {
            if (typeof AvatarPreview !== 'undefined' && typeof AvatarPreview.destroy === 'function') {
                AvatarPreview.destroy(prevId);
            }
        } catch (_) { }
    }
    if (prevOwner || prevView >= 0) {
        const prevRoute = prevCross ? 'events' : 'web';
        logAvatarTransition('release', prevOwner, prevView, prevRoute, { hadPreview: prevId > 0 });
        emitAvatarStatePayload(prevOwner, prevView, { owner: prevOwner, ok: false, ready: false, visible: false }, prevCross);
    }
}

function startAvatarPoll() {
    stopAvatarPoll();
    const mySeq = avatarSessionSeq;
    avatarPollTimer = setInterval(() => {
        if (mySeq !== avatarSessionSeq || !avatarPreviewId) {
            stopAvatarPoll();
            return;
        }
        if (typeof AvatarPreview === 'undefined' || typeof AvatarPreview.state !== 'function') {
            return;
        }
        try {
            const st = AvatarPreview.state(avatarPreviewId) || {};
            if (st.ok === false) {
                const deadOwner = avatarOwner;
                const deadView = avatarViewId;
                const deadCross = avatarCrossResource;
                const deadStatus = String(st.status || 'AvatarPreview encerrado pelo host');
                stopAvatarPoll();
                avatarPreviewId = 0;
                avatarOwner = null;
                avatarViewId = -1;
                avatarCrossResource = false;
                avatarLastSlabWarnKey = '';
                avatarLastDiagSig = '';
                logAvatarTransition('dead', deadOwner, deadView, deadCross ? 'events' : 'web', { status: deadStatus });
                emitAvatarStatePayload(deadOwner, deadView, { owner: deadOwner, ...st, ok: false, ready: false, visible: false, status: deadStatus }, deadCross);
                return;
            }
            logAvatarDiagThrottled(avatarOwner, st, false, avatarCrossResource);
            warnAvatarSlabIssue(avatarOwner, st);
            emitAvatarStatePayload(avatarOwner, avatarViewId, { owner: avatarOwner, ...st }, avatarCrossResource);
        } catch (_) { }
    }, 140);
}

function safeAvatarHexColor(input, fallback = '#0A0808') {
    const raw = String(input || '').trim();
    return /^#[0-9a-f]{6}$/i.test(raw) ? raw : fallback;
}

function claimAvatarPreview(owner, viewId, opts = {}) {
    const nextOwner = String(owner || 'default');
    const nextViewId = Number.isInteger(viewId) && viewId >= 0 ? viewId : -1;
    const nextCrossResource = typeof opts.__crossResource === 'boolean'
        ? opts.__crossResource
        : !isLocalAvatarView(nextOwner, nextViewId);
    const nextRoute = nextCrossResource ? 'events' : 'web';
    const nextFraming = normalizeAvatarFraming(opts.framing, 'body');
    const nextYaw = normalizeAvatarYaw(opts.yaw, -15);
    const nextSurround = safeAvatarHexColor(opts.surround, '#0A0808');

    // Graceful degradation: não destrua uma preview ativa saudável por causa de um claim inválido.
    if (nextViewId < 0) {
        logAvatarTransition('invalid_view', nextOwner, nextViewId, 'events', { status: 'View inválida para AvatarPreview' });
        emitAvatarStatePayload(nextOwner, nextViewId, { owner: nextOwner, ok: false, ready: false, visible: false, status: 'View inválida para AvatarPreview' }, true);
        return 0;
    }

    // Perceived latency + anti-duplicação: se o mesmo dono/view reclamar enquanto ativo,
    // reutiliza o ator vivo via update() em vez de destruir e recriar na mesma tick.
    if (avatarPreviewId > 0 && avatarOwner === nextOwner && avatarViewId === nextViewId && typeof AvatarPreview !== 'undefined' && typeof AvatarPreview.update === 'function') {
        avatarCrossResource = nextCrossResource;
        avatarFraming = nextFraming;
        avatarYaw = nextYaw;
        avatarSurround = nextSurround;
        try {
            if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.emotePreview === 'function') {
                LocalPlayer.emotePreview({ show: false });
            }
        } catch (_) { }
        try {
            const updated = AvatarPreview.update(avatarPreviewId, {
                camera: { framing: avatarFraming, yaw: avatarYaw },
                backdrop: normalizeAvatarBackdrop(opts.backdrop, avatarSurround),
            });
            if (typeof AvatarPreview.state === 'function') {
                const st = AvatarPreview.state(avatarPreviewId) || {};
                if (st.ok !== false && updated !== false) {
                    logAvatarTransition('reuse', avatarOwner, avatarViewId, nextRoute, { framing: avatarFraming });
                    logAvatarDiagThrottled(avatarOwner, st, false, avatarCrossResource);
                    warnAvatarSlabIssue(avatarOwner, st);
                    emitAvatarStatePayload(avatarOwner, avatarViewId, { owner: avatarOwner, ...st }, avatarCrossResource);
                    return avatarPreviewId;
                }
            } else if (updated !== false) {
                logAvatarTransition('reuse', avatarOwner, avatarViewId, nextRoute, { framing: avatarFraming });
                return avatarPreviewId;
            }
        } catch (_) { }
    }

    const hadLivePreview = avatarPreviewId > 0;
    releaseAvatarPreview();
    avatarOwner = nextOwner;
    avatarViewId = nextViewId;
    avatarCrossResource = nextCrossResource;
    avatarFraming = nextFraming;
    avatarYaw = nextYaw;
    avatarSurround = nextSurround;
    avatarLastSlabWarnKey = '';
    avatarLastDiagSig = '';
    avatarBoundsUpdateCount = 0;

    const elapsedSinceDestroy = avatarLastDestroyAt > 0 ? (Date.now() - avatarLastDestroyAt) : Infinity;
    if ((hadLivePreview || elapsedSinceDestroy < AVATAR_DESTROY_COOLDOWN_MS) && !opts.__afterCooldown) {
        const waitMs = Math.max(16, AVATAR_DESTROY_COOLDOWN_MS - Math.max(0, elapsedSinceDestroy));
        const scheduledSeq = avatarSessionSeq;
        logAvatarTransition('cooldown', nextOwner, nextViewId, nextRoute, { waitMs });
        avatarPendingClaimTimer = setTimeout(() => {
            avatarPendingClaimTimer = null;
            if (scheduledSeq !== avatarSessionSeq) return;
            claimAvatarPreview(nextOwner, nextViewId, { ...opts, __crossResource: nextCrossResource, __afterCooldown: true });
        }, waitMs);
        return 0;
    }

    logAvatarTransition('claim', avatarOwner, avatarViewId, nextRoute, { framing: avatarFraming });

    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.emotePreview === 'function') {
            LocalPlayer.emotePreview({ show: false });
        }
    } catch (_) { }

    if (typeof AvatarPreview === 'undefined' || typeof AvatarPreview.create !== 'function') {
        logAvatarTransition('unavailable', avatarOwner, avatarViewId, nextRoute, { status: 'Indisponível neste cliente' });
        emitAvatarStatePayload(avatarOwner, avatarViewId, { owner: avatarOwner, ok: false, ready: false, visible: false, status: 'Indisponível neste cliente' }, avatarCrossResource);
        return 0;
    }

    const backdropOption = normalizeAvatarBackdrop(opts.backdrop, avatarSurround);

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
                scale: 0.95,
            },
            world: {
                scale: 1.0,
                depth: 120,
                margin: 16,
                isolate: true,
            },
        }) || 0;
        if (avatarPreviewId > 0) {
            if (typeof AvatarPreview.state === 'function') {
                const st = AvatarPreview.state(avatarPreviewId) || {};
                if (st.ok === false) {
                    const failStatus = String(st.status || 'AvatarPreview recusado após create');
                    console.warn(`[viccs-ui] AvatarPreview.create retornou handle morto (${avatarOwner}): ${failStatus}`);
                    releaseAvatarPreview(avatarOwner);
                    logAvatarTransition('dead', nextOwner, nextViewId, nextRoute, { status: failStatus });
                    emitAvatarStatePayload(nextOwner, nextViewId, { owner: nextOwner, ...st, ok: false, ready: false, visible: false, status: failStatus }, nextCrossResource);
                    return 0;
                }
                warnAvatarSlabIssue(avatarOwner, st);
                logAvatarDiagThrottled(avatarOwner, st, true, avatarCrossResource);
                emitAvatarStatePayload(avatarOwner, avatarViewId, { owner: avatarOwner, ...st }, avatarCrossResource);
            }
            startAvatarPoll();
        } else if (typeof AvatarPreview.state === 'function') {
            const failState = AvatarPreview.state(0) || {};
            const failStatus = String(failState.status || 'AvatarPreview.create recusado');
            console.warn(`[viccs-ui] AvatarPreview.create retornou 0 para '${avatarOwner}': ${failStatus}`);
            logAvatarTransition('dead', avatarOwner, avatarViewId, nextRoute, { status: failStatus });
            emitAvatarStatePayload(avatarOwner, avatarViewId, { owner: avatarOwner, ok: false, ready: false, visible: false, status: failStatus }, avatarCrossResource);
        }
    } catch (err) {
        avatarPreviewId = 0;
        const errMsg = err instanceof Error ? err.message : String(err || 'erro desconhecido');
        console.warn(`[viccs-ui] Erro em AvatarPreview.create (${avatarOwner}): ${errMsg}`);
        logAvatarTransition('error', avatarOwner, avatarViewId, nextRoute, { status: errMsg });
        emitAvatarStatePayload(avatarOwner, avatarViewId, { owner: avatarOwner, ok: false, ready: false, visible: false, status: errMsg }, avatarCrossResource);
    }
    return avatarPreviewId;
}

function updateAvatarPreview(owner, patch = {}) {
    if (!avatarPreviewId || (owner && avatarOwner && avatarOwner !== owner)) return;
    if (typeof AvatarPreview === 'undefined' || typeof AvatarPreview.update !== 'function') return;

    if (patch.framing !== undefined) avatarFraming = normalizeAvatarFraming(patch.framing, avatarFraming);
    if (patch.yaw !== undefined && Number.isFinite(Number(patch.yaw))) avatarYaw = normalizeAvatarYaw(patch.yaw, avatarYaw);

    const payload = {
        camera: { framing: avatarFraming, yaw: avatarYaw },
    };
    if ('visible' in patch && avatarViewId >= 0) {
        avatarBoundsUpdateCount += 1;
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
            if (st.ok === false) {
                const deadOwner = avatarOwner;
                const deadView = avatarViewId;
                const deadCross = avatarCrossResource;
                releaseAvatarPreview(deadOwner);
                logAvatarTransition('dead', deadOwner, deadView, deadCross ? 'events' : 'web', { status: String(st.status || '') });
                emitAvatarStatePayload(deadOwner, deadView, { owner: deadOwner, ...st, ok: false, ready: false, visible: false }, deadCross);
                return;
            }
            logAvatarDiagThrottled(avatarOwner, st, false, avatarCrossResource);
            warnAvatarSlabIssue(avatarOwner, st);
            emitAvatarStatePayload(avatarOwner, avatarViewId, { owner: avatarOwner, ...st }, avatarCrossResource);
        }
    } catch (_) { }
}

function bindAvatarViewHandlers(viewId, defaultOwner) {
    if (viewId < 0) return;
    localAvatarViews.add(viewId);
    Web.on(viewId, 'avatar:claim', (raw) => {
        const d = parseJsonSafe(raw, {});
        claimAvatarPreview(d.owner || defaultOwner, viewId, { ...d, __crossResource: false });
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
        const patch = { framing: d.framing };
        if (d.yaw !== undefined) patch.yaw = d.yaw;
        updateAvatarPreview(d.owner || defaultOwner, patch);
    });
    Web.on(viewId, 'avatar:release', (raw) => {
        const d = parseJsonSafe(raw, {});
        releaseAvatarPreview(d.owner || defaultOwner);
    });
}

let lastDebuffLayout = null;

function emitDebuffLayoutFromPayload(raw) {
    const src = raw && typeof raw === 'object' ? raw : null;
    if (!src) return null;
    const clampNum = (val, min, max, fallback) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
    };
    const hidden = Boolean(src.hidden) || src.enabled === false;
    const enabled = !hidden;
    const hasLeft = src.leftPct !== null && src.leftPct !== undefined && src.leftPct !== '' && Number.isFinite(Number(src.leftPct));
    const hasTop = src.topPct !== null && src.topPct !== undefined && src.topPct !== '' && Number.isFinite(Number(src.topPct));
    const payload = {
        enabled,
        hidden: !enabled,
        opacity: clampNum(src.opacity, 0.2, 1.0, 1.0),
        scale: clampNum(src.scale, 0.7, 1.4, 1.0),
        leftPct: hasLeft ? clampNum(src.leftPct, 0, 92, 0) : null,
        topPct: hasTop ? clampNum(src.topPct, 0, 92, 0) : null,
    };
    lastDebuffLayout = payload;
    try { Events.emit('viccs:ui:debuffLayout', JSON.stringify(payload)); } catch (_) { }
    return payload;
}

function ensureHudView() {
    if (hudView >= 0) return true;
    hudView = Web.createView(HUD_URL, { visible: false, focus: false, zIndex: 40 });
    if (hudView < 0) return false;
    Web.on(hudView, 'ready', () => {
        hudReady = true;
        Web.emit(hudView, 'viccs:ui:hud:layout', hudLayoutState);
        forwardHudLoadout(hudSpells);
        if (lastSeasonClockPrefs) {
            try { Web.emit(hudView, 'viccs:hud:seasonClockPrefs', lastSeasonClockPrefs); } catch (_) { }
        }
        if (lastCalendarState) {
            try { Web.emit(hudView, 'viccs:hud:calendar', lastCalendarState); } catch (_) { }
        }
        if (lastWorldDropsPrefs) {
            try { Web.emit(hudView, 'viccs:ui:worldDrops:prefs', lastWorldDropsPrefs); } catch (_) { }
        }
        if (lastNotificationPrefs) {
            try { Web.emit(hudView, 'viccs:ui:notifications:prefs', lastNotificationPrefs); } catch (_) { }
        }
        if (hudLayoutState?.layout?.debuffs && typeof hudLayoutState.layout.debuffs === 'object') {
            emitDebuffLayoutFromPayload(hudLayoutState.layout.debuffs);
        } else if (lastDebuffLayout) {
            emitDebuffLayoutFromPayload(lastDebuffLayout);
        }
        pushHudUpdate();
    });
    Web.on(hudView, 'debuffs:layout', (raw) => {
        const d = parseJsonSafe(raw, null);
        if (!d || typeof d !== 'object') return;
        emitDebuffLayoutFromPayload(d);
    });
    Web.on(hudView, 'systemPrefs:save', (raw) => {
        const d = parseJsonSafe(raw, null);
        if (!d || typeof d !== 'object') return;
        const payload = JSON.stringify(d);
        Events.emitServer('viccs:ui:systemPrefs:save', payload);
        if (d.worldDrops && typeof d.worldDrops === 'object') {
            lastWorldDropsPrefs = { ...(lastWorldDropsPrefs || {}), ...d.worldDrops };
            try { Events.emit('viccs:ui:worldDrops:prefs', JSON.stringify(lastWorldDropsPrefs)); } catch (_) { }
        }
        if (d.notifications && typeof d.notifications === 'object') {
            lastNotificationPrefs = { ...(lastNotificationPrefs || {}), ...d.notifications };
            try { Events.emit('viccs:ui:notifications:prefs', JSON.stringify(lastNotificationPrefs)); } catch (_) { }
        }
    });
    Web.on(hudView, 'hud:layout:save', (raw) => {
        const d = parseJsonSafe(raw, {});
        if (d?.layout?.debuffs && typeof d.layout.debuffs === 'object') {
            emitDebuffLayoutFromPayload(d.layout.debuffs);
        }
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
    Web.on(hudView, 'worldmap:toggle', () => {
        toggleWorldMapOverlay();
    });
    Web.on(hudView, 'crosshair:open', () => {
        Events.emitServer('viccs:ui:crosshair:open', '{}');
    });
    Web.on(hudView, 'spells:loadout:cycle', (raw) => {
        const d = parseJsonSafe(raw, { delta: 1 });
        Events.emitServer('viccs:spells:loadout:cycle', JSON.stringify(d));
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
        worldDropsPrefs: lastWorldDropsPrefs || null,
        notificationPrefs: lastNotificationPrefs || null,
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

let directorHudHidden = false;
let housingModeState = { inHouse: false, houseId: null, houseName: '' };
let weightMobilityState = {
    usedKg: 0,
    maxKg: 35,
    ratio: 0,
    overloaded: false,
    mobilityTier: 'normal',
    speedMultiplier: 1.0,
    canJog: true,
    canSprint: true,
};
let lastWeightNotifyAt = 0;

function applyWeightMobility(state) {
    if (state && typeof state === 'object') {
        weightMobilityState = {
            ...weightMobilityState,
            ...state,
        };
    }
    const canJog = weightMobilityState.canJog !== false;
    const canSprint = weightMobilityState.canSprint !== false;
    const mult = Number.isFinite(Number(weightMobilityState.speedMultiplier))
        ? Math.max(0.35, Math.min(1.0, Number(weightMobilityState.speedMultiplier)))
        : 1.0;

    try {
        if (typeof LocalPlayerGait !== 'undefined' && LocalPlayerGait) {
            if (typeof LocalPlayerGait.setWalkDefault === 'function') LocalPlayerGait.setWalkDefault(true);
            if (typeof LocalPlayerGait.setSprintEnabled === 'function') LocalPlayerGait.setSprintEnabled(canSprint);
            if (typeof LocalPlayerGait.setJogEnabled === 'function') LocalPlayerGait.setJogEnabled(canJog);
            if (typeof LocalPlayerGait.setSpeedMultiplier === 'function') LocalPlayerGait.setSpeedMultiplier(mult);
        }
    } catch (_) { }
    try {
        const gait = typeof LocalPlayer !== 'undefined' ? LocalPlayer?.gait : null;
        if (gait) {
            if (typeof gait.setWalkDefault === 'function') gait.setWalkDefault(true);
            if (typeof gait.setSprintEnabled === 'function') gait.setSprintEnabled(canSprint);
            if (typeof gait.setJogEnabled === 'function') gait.setJogEnabled(canJog);
            if (typeof gait.setSpeedMultiplier === 'function') gait.setSpeedMultiplier(mult);
        }
    } catch (_) { }
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer?.setSpeedMultiplier === 'function') {
            LocalPlayer.setSpeedMultiplier(mult);
        }
    } catch (_) { }
    try {
        if (!canSprint && typeof LocalPlayer?.setSprinting === 'function') LocalPlayer.setSprinting(false);
        if (!canJog && typeof LocalPlayer?.setJogging === 'function') LocalPlayer.setJogging(false);
    } catch (_) { }

    const now = Date.now();
    if (weightMobilityState.overloaded && (now - lastWeightNotifyAt) > 6500) {
        lastWeightNotifyAt = now;
        notifyClient('Sua mochila está cheia! Você não consegue correr enquanto estiver sobrecarregado.', 'warn');
    }
}

function resolveClientHousingMode(location) {
    if (housingModeState.inHouse) return true;
    if (hudMeta?.housingMode || hudMeta?.inHouse) return true;
    const mmMap = typeof minimapState !== 'undefined' && minimapState ? minimapState.map : '';
    const mapPath = String(location?.map || location?.level || mmMap || '').toLowerCase();
    if (mapPath.includes('sanctuary')) return true;
    return false;
}

const VOICE_RING_SHAPE_KEY = 'viccs:voice:range_ring';
let voiceRingTimer = null;
let voiceRingUpdateTimer = null;

function clearVoiceRangeRing() {
    if (voiceRingTimer) {
        clearTimeout(voiceRingTimer);
        voiceRingTimer = null;
    }
    if (voiceRingUpdateTimer) {
        clearInterval(voiceRingUpdateTimer);
        voiceRingUpdateTimer = null;
    }
    try {
        if (typeof Shapes !== 'undefined' && typeof Shapes.destroy === 'function') {
            Shapes.destroy(VOICE_RING_SHAPE_KEY);
        }
    } catch (_) { }
}

function showVoiceRangeRing(tier) {
    clearVoiceRangeRing();
    if (typeof Shapes === 'undefined' || typeof Shapes.create !== 'function') {
        try { logger?.warn?.('[viccs-ui][voice-ring] Shapes API indisponível no cliente.'); } catch (_) { }
        return false;
    }
    const meta = getVoiceTierInfo(tier);
    const radiusCm = Math.max(150, Math.round((Number(meta.rangeMeters) || 7) * 100));
    // ArcaneMP Shapes espera objeto RGBA normalizado (0..1), igual ao hmp-interact.
    const color = Number(tier) === 0
        ? { r: 0.90, g: 0.76, b: 0.48, a: 0.95 }
        : (Number(tier) === 2
            ? { r: 0.85, g: 0.18, b: 0.18, a: 0.95 }
            : { r: 0.85, g: 0.61, b: 0.21, a: 0.95 });

    const getCenter = () => {
        try {
            const p = typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : LocalPlayer?.position;
            if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) {
                return { x: Number(p.x), y: Number(p.y), z: (Number(p.z) || 0) + 12 };
            }
        } catch (_) { }
        return null;
    };

    const initialCenter = getCenter();
    if (!initialCenter) return false;

    const createRing = (center) => Shapes.create(VOICE_RING_SHAPE_KEY, {
        type: 'ring',
        center,
        radius: radiusCm,
        thickness: 12,
        color,
    });

    try {
        createRing(initialCenter);
    } catch (err) {
        try { logger?.warn?.(`[viccs-ui][voice-ring] Falha em Shapes.create: ${err?.message || err}`); } catch (_) { }
        return false;
    }

    voiceRingUpdateTimer = setInterval(() => {
        const c = getCenter();
        if (!c) return;
        try {
            if (typeof Shapes !== 'undefined' && typeof Shapes.update === 'function') {
                Shapes.update(VOICE_RING_SHAPE_KEY, { center: c, radius: radiusCm, thickness: 12, color });
            } else if (typeof Shapes !== 'undefined' && typeof Shapes.create === 'function') {
                createRing(c);
            }
        } catch (_) {
            try { createRing(c); } catch (_) { }
        }
    }, 80);

    voiceRingTimer = setTimeout(() => {
        clearVoiceRangeRing();
    }, 3500);
    return true;
}

function applyRpWalkDefault() {
    try {
        if (typeof LocalPlayerGait !== 'undefined' && typeof LocalPlayerGait?.setWalkDefault === 'function') {
            LocalPlayerGait.setWalkDefault(true);
            return true;
        }
    } catch (_) { }
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer?.gait?.setWalkDefault === 'function') {
            LocalPlayer.gait.setWalkDefault(true);
            return true;
        }
    } catch (_) { }
    return false;
}

function shouldShowHud() {
    if (!hudConfig.enabled || !hudMeta.hasCharacter) return false;
    if (logoutWakeInProgress || directorHudHidden) return false;
    if (activeExternalOverlays.size > 0) return false;
    if (hudEditorOpen) return true;
    if (bookOpen || parchmentFocused || nativeSettingsBypass || isNativeMapOpen() || Date.now() < nativeMapOpenGraceUntil) {
        return false;
    }
    try {
        if (Hmp.input.controls.held()) return false;
    } catch (_) { }
    return true;
}

// ── Ritual de Saída (Sentar + Timer 10s + VFX/SFX + Despertar) ───
function resolveSitClipsForGender(cfg, gender) {
    const isFemale = String(gender || '').toLowerCase() === 'female' || String(gender || '').toLowerCase() === 'witch';
    return {
        enter: isFemale ? cfg.sitFemaleEnterClip : cfg.sitMaleEnterClip,
        loop: isFemale ? cfg.sitFemaleLoopClip : cfg.sitMaleLoopClip,
        exit: isFemale ? cfg.sitFemaleExitClip : cfg.sitMaleExitClip,
        fallbackSit: cfg.sitFallbackClip,
        fallbackStand: cfg.standFallbackAbility,
    };
}

const CLIENT_LOOP_BLACKLIST = new Set([
    'nurturing_brewing_completebrewing_play',
    'nurturing_brewing_cauldronspawn_play',
    'brewdone',
    'cauldron',
    'accio',
    'accio_cast',
]);

const LOOP_RISK_BREW_PATTERNS = [
    /^nurturing_brewing_/i,
    /(?:^|_)cauldron(?:_|$).*(?:loop|bubbl|boil|simmer|spawn|complete)/i,
    /(?:^|_)brew(?:ing)?(?:_|$).*(?:loop|bubbl|boil|simmer|spawn|complete)/i,
    /(?:^|_)potion(?:_|$).*(?:loop|bubbl|boil|simmer)/i,
    /(?:bubbl|simmer|boil).*(?:cauldron|brew|potion)/i,
];

const DEFAULT_MUTED_NATIVE_EVENTS = [
    'Nurturing_Brewing_CompleteBrewing_Play',
    'Nurturing_Brewing_CauldronSpawn_Play',
];
let mutedNativeAudioEvents = [...DEFAULT_MUTED_NATIVE_EVENTS];
const activeClientSfxHandles = new Map(); // handle -> { timer, cue, loopRisk }
const pendingClientSfxTimers = new Set();
let clientAudioStopped = false;

function isLoopRiskAudioCue(name) {
    const lower = String(name || '').trim().toLowerCase();
    if (!lower) return false;
    if (CLIENT_LOOP_BLACKLIST.has(lower)) return true;
    return LOOP_RISK_BREW_PATTERNS.some((re) => re.test(lower));
}

function setMutedNativeAudioEvents(eventsList) {
    if (!Array.isArray(eventsList)) return;
    const merged = new Set(DEFAULT_MUTED_NATIVE_EVENTS);
    for (const item of eventsList) {
        const clean = String(item || '').trim();
        if (clean) merged.add(clean);
    }
    mutedNativeAudioEvents = [...merged];
    applyMutedNativeAudioEvents();
}

function applyMutedNativeAudioEvents() {
    // ArcaneMP 1.19.3: Audio.setMutedEvents(events: string[]): string[] e server-only
    // (presente em ArcaneMPServer.exe e ausente em ArcaneMPClient.dll). O servidor replica
    // a lista para todos os clientes; aqui no client mantemos o saneamento LOOP_RISK_BREW_PATTERNS
    // e o cleanup em stopAllClientSfx().
    return false;
}

function stopTrackedClientSfx(handle) {
    const entry = activeClientSfxHandles.get(handle);
    if (entry?.timer) {
        try { clearTimeout(entry.timer); } catch (_) { }
    }
    activeClientSfxHandles.delete(handle);
    try {
        if (typeof Audio !== 'undefined' && typeof Audio.stopSound === 'function' && handle > 0) {
            Audio.stopSound(handle);
        }
    } catch (_) { }
}

function stopAllClientSfx({ onlyLoopRisk = false } = {}) {
    for (const t of [...pendingClientSfxTimers]) {
        try { clearTimeout(t); } catch (_) { }
        pendingClientSfxTimers.delete(t);
    }
    for (const [handle, entry] of [...activeClientSfxHandles.entries()]) {
        if (onlyLoopRisk && !entry?.loopRisk) continue;
        stopTrackedClientSfx(handle);
    }
}

const CONSUME_SFX_COOLDOWN_MS = 450;
const CONSUME_SFX_MAX_DURATION_MS = 900;
const CONSUME_SFX_STINGER_BLOCKLIST = new Set([
    'com_38_chest_appearing_stinger',
    'ui_location_discover_safe',
    'fgb_magic_item_pickup_play',
]);
const CONSUME_SFX_POOLS = Object.freeze({
    comer: ['UI_Menu_Select', 'UI_Menu_Hover', 'UI_ActionSelection_Close'],
    beber: ['UI_Menu_Open', 'UI_Menu_Hover', 'UI_ActionSelection_Open'],
    pocao: ['UI_ActionSelection_Open', 'UI_Menu_Select', 'UI_ActionSelection_Close'],
    planta: ['UI_OwlMail_Envelope_Open', 'UI_Menu_Hover', 'UI_Menu_Close'],
    expansor: ['UI_OwlMail_Envelope_Open', 'UI_Menu_Open'],
});
const lastConsumeSfxByCategory = new Map();
let lastConsumeSfxPlayedAt = 0;

function pickNextConsumeSfx(category, preferredSfx = '') {
    const cat = Object.prototype.hasOwnProperty.call(CONSUME_SFX_POOLS, category) ? category : 'comer';
    const pool = CONSUME_SFX_POOLS[cat];
    const prev = lastConsumeSfxByCategory.get(cat) || '';
    const prefClean = String(preferredSfx || '').trim();
    const prefSafe = prefClean && !CONSUME_SFX_STINGER_BLOCKLIST.has(prefClean.toLowerCase()) && !isLoopRiskAudioCue(prefClean);
    const candidates = pool.filter((ev) => ev !== prev);
    let chosen = '';
    if (prefSafe && prefClean !== prev && pool.includes(prefClean)) {
        chosen = prefClean;
    } else if (candidates.length > 0) {
        chosen = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
        chosen = pool[0];
    }
    lastConsumeSfxByCategory.set(cat, chosen);
    return chosen;
}

function playConsumableCategorySfx(category, fallbackSfx = '') {
    const now = Date.now();
    if (lastConsumeSfxPlayedAt > 0 && (now - lastConsumeSfxPlayedAt) < CONSUME_SFX_COOLDOWN_MS) {
        return false;
    }
    const chosen = pickNextConsumeSfx(category, fallbackSfx);
    lastConsumeSfxPlayedAt = now;
    return playClientSfx(chosen, CONSUME_SFX_MAX_DURATION_MS);
}

let clientAudioPrefs = { sfxEnabled: true, volume: 0.7 };
function playClientSfx(name, maxDurationMs = 2800) {
    const raw = String(name || '').trim();
    if (!raw || clientAudioStopped) return false;
    if (clientAudioPrefs.sfxEnabled === false || clientAudioPrefs.volume <= 0) return false;
    if (raw.toLowerCase() === 'com_38_chest_appearing_stinger') return false;
    const loopRisk = isLoopRiskAudioCue(raw);
    const clean = loopRisk ? 'fgb_magic_item_pickup_Play' : raw;
    try {
        if (typeof Audio !== 'undefined' && typeof Audio.playSound === 'function') {
            try {
                const bank = typeof Audio.bankFor === 'function' ? String(Audio.bankFor(clean) || '').trim() : '';
                if (bank && typeof Audio.isBankLoaded === 'function' && !Audio.isBankLoaded(bank) && typeof Audio.loadBank === 'function') {
                    Audio.loadBank(bank);
                }
            } catch (_) { }
            const playOnce = () => {
                if (clientAudioStopped) return 0;
                const handle = Number(Audio.playSound(clean)) || 0;
                if (handle > 0 && typeof Audio.stopSound === 'function') {
                    const effectiveMs = maxDurationMs > 0 ? maxDurationMs : 2800;
                    const timer = setTimeout(() => {
                        stopTrackedClientSfx(handle);
                    }, effectiveMs);
                    activeClientSfxHandles.set(handle, { timer, cue: clean, loopRisk });
                }
                return handle;
            };
            const firstHandle = playOnce();
            if (firstHandle > 0) return true;
            const retryTimer = setTimeout(() => {
                pendingClientSfxTimers.delete(retryTimer);
                try { playOnce(); } catch (_) { }
            }, 420);
            pendingClientSfxTimers.add(retryTimer);
            return false;
        }
    } catch (_) { }
    return false;
}

function spawnLogoutVfx(assetPath, scale = 1, zOffset = -2) {
    const clean = String(assetPath || '').trim();
    if (!clean || typeof Fx === 'undefined' || typeof Fx.spawn !== 'function') return 0;
    const pos = readLocalPlayerPosition();
    if (!pos) return 0;
    try {
        const spawnPos = { x: pos.x, y: pos.y, z: pos.z + zOffset };
        let h = Number(Fx.spawn(clean, spawnPos, { pitch: 0, yaw: 0, roll: 0, scale })) || 0;
        if (!h) h = Number(Fx.spawn(clean, spawnPos)) || 0;
        if (h > 0) logoutVfxHandles.push(h);
        return h;
    } catch (_) {
        return 0;
    }
}

function clearLogoutVfx() {
    while (logoutVfxHandles.length > 0) {
        const h = logoutVfxHandles.pop();
        try {
            if (typeof Fx !== 'undefined' && typeof Fx.destroy === 'function') Fx.destroy(h);
        } catch (_) { }
    }
}

function playSitClipSafe(clipPath, { loop = true, hold = true, fallback = '' } = {}) {
    if (typeof LocalPlayer === 'undefined' || typeof LocalPlayer.playClip !== 'function') return false;
    try {
        if (clipPath && LocalPlayer.playClip(clipPath, { loop, hold })) return true;
    } catch (_) { }
    if (fallback) {
        try {
            return Boolean(LocalPlayer.playClip(fallback, { loop, hold }));
        } catch (_) { }
    }
    return false;
}

function clearLogoutTimers() {
    if (logoutMoveCheckTimer) { clearInterval(logoutMoveCheckTimer); logoutMoveCheckTimer = null; }
    if (logoutTickTimer) { clearInterval(logoutTickTimer); logoutTickTimer = null; }
    if (logoutPhaseTimer) { clearTimeout(logoutPhaseTimer); logoutPhaseTimer = null; }
    if (logoutCompleteTimer) { clearTimeout(logoutCompleteTimer); logoutCompleteTimer = null; }
    if (logoutHideTimer) { clearTimeout(logoutHideTimer); logoutHideTimer = null; }
}

function clearWakeTimers() {
    if (logoutWakeTimeout) { clearTimeout(logoutWakeTimeout); logoutWakeTimeout = null; }
    while (logoutWakeTimers.length > 0) {
        const t = logoutWakeTimers.pop();
        try { clearTimeout(t); } catch (_) { }
    }
}

function ensureLogoutView() {
    if (logoutView >= 0) return true;
    logoutView = Web.createView(LOGOUT_URL, { visible: false, focus: false, zIndex: 180 });
    if (logoutView < 0) return false;
    Web.on(logoutView, 'ready', () => {
        logoutReady = true;
        if (pendingLogoutState) {
            const st = pendingLogoutState;
            pendingLogoutState = null;
            emitLogoutUiState(st);
        } else if (logoutRitualActive && logoutActiveConfig) {
            emitLogoutUiState({
                visible: true,
                status: 'counting',
                totalSeconds: logoutActiveConfig.countdownSeconds,
                remainingSeconds: logoutRemainingSeconds,
                house: logoutActiveConfig.house || currentHouseTheme,
            });
        }
    });
    return true;
}

function emitLogoutUiState(state) {
    if (logoutView < 0 || !logoutReady) {
        pendingLogoutState = state;
        return;
    }
    pendingLogoutState = null;
    try {
        Web.emit(logoutView, 'viccs:ui:logout:state', state);
    } catch (_) { }
}

function cancelLogoutRitual(reason = 'Desconexão cancelada porque você se moveu.', { silent = false } = {}) {
    if (!logoutRitualActive || logoutRitualCompleting) return false;
    const cfg = logoutActiveConfig || logoutConfig;
    const gender = cfg?.gender || 'male';
    const clips = resolveSitClipsForGender(cfg, gender);

    logoutRitualActive = false;
    clearLogoutTimers();
    clearLogoutVfx();

    try {
        if (clips.exit && typeof LocalPlayer?.playClip === 'function') {
            LocalPlayer.playClip(clips.exit, { loop: false, hold: false });
        }
        setTimeout(() => {
            try { LocalPlayer?.stopEmote?.(); } catch (_) { }
        }, 700);
    } catch (_) {
        try { LocalPlayer?.stopEmote?.(); } catch (_) { }
    }

    if (logoutView >= 0 && logoutReady) {
        emitLogoutUiState({
            visible: true,
            status: 'cancelling',
            totalSeconds: cfg?.countdownSeconds || 10,
            remainingSeconds: logoutRemainingSeconds,
            title: 'Desconexão Cancelada',
            subtitle: reason,
        });
        logoutHideTimer = setTimeout(() => {
            if (!logoutRitualActive && logoutView >= 0) {
                try { Web.hideView(logoutView); } catch (_) { }
            }
        }, 380);
    } else if (logoutView >= 0) {
        try { Web.hideView(logoutView); } catch (_) { }
    }

    if (!silent) {
        playClientSfx(cfg?.sfxCancel || 'UI_Menu_Close');
        notifyClient(reason, 'warning', 'Saída Cancelada');
    }
    return true;
}

function finishLogoutRitual() {
    if (!logoutRitualActive || logoutRitualCompleting) return;
    logoutRitualCompleting = true;
    const cfg = logoutActiveConfig || logoutConfig;
    clearLogoutTimers();

    playClientSfx(cfg.sfxComplete);
    spawnLogoutVfx(cfg.vfxFinishAsset, 1.15, 0);
    emitLogoutUiState({
        visible: true,
        status: 'completing',
        totalSeconds: cfg.countdownSeconds,
        remainingSeconds: 0,
        title: 'Até Breve em Hogwarts',
        subtitle: 'Salvando personagem e encerrando conexão...',
        house: cfg.house || currentHouseTheme,
    });

    try { Events.emitServer('viccs:ui:logout:commit', '{}'); } catch (_) { }

    applyFade({
        direction: 'in',
        durationMs: cfg.fadeOutMs,
        eyebrow: 'Repouso Seguro',
        caption: 'Guardando sua jornada em Hogwarts...',
        house: cfg.house || currentHouseTheme,
    });

    logoutCompleteTimer = setTimeout(() => {
        clearLogoutVfx();
        if (logoutView >= 0) {
            try { Web.hideView(logoutView); } catch (_) { }
        }
        if (cfg.closeGameOnComplete !== false) {
            try {
                if (typeof Game?._settingsMenuSend === 'function') {
                    Game._settingsMenuSend('app:quit', null);
                    return;
                }
            } catch (_) { }
        }
        try {
            if (typeof Game?._settingsMenuSend === 'function') {
                Game._settingsMenuSend('session:disconnect', null);
            }
        } catch (_) { }
    }, Math.max(300, Number(cfg.fadeOutMs) || 650));
}

function isMoveKeyCurrentlyDown() {
    try {
        if (typeof Input === 'undefined' || typeof Input.isKeyDown !== 'function') return false;
        for (const k of ['w', 'a', 's', 'd', 'space']) {
            if (Input.isKeyDown(k)) return true;
        }
    } catch (_) { }
    return false;
}

function startLogoutRitual(payload = {}) {
    if (logoutWakeInProgress) return false;
    const cfg = { ...logoutConfig, ...(payload || {}) };
    if (cfg.enabled === false) return false;

    cancelLogoutRitual('', { silent: true });
    closeBookOverlay(false);
    closeEyeOverlay();
    closeParchment();
    closeHudEditor();

    const totalSec = Math.max(3, Math.min(60, Math.trunc(Number(cfg.countdownSeconds) || 10)));
    cfg.countdownSeconds = totalSec;
    logoutActiveConfig = cfg;
    logoutRitualActive = true;
    logoutRitualCompleting = false;
    logoutRemainingSeconds = totalSec;
    logoutStartPos = readLocalPlayerPosition();
    logoutStartAt = Date.now();

    ensureLogoutView();
    if (logoutView >= 0) {
        try { Web.showView(logoutView); } catch (_) { }
    }
    emitLogoutUiState({
        visible: true,
        status: 'counting',
        totalSeconds: totalSec,
        remainingSeconds: totalSec,
        title: 'Desconectando com Segurança',
        subtitle: 'Seu bruxo repousa em meditação. Mova-se ou pressione ESC para cancelar.',
        house: cfg.house || currentHouseTheme,
    });

    const clips = resolveSitClipsForGender(cfg, cfg.gender);
    if (clips.enter) {
        playSitClipSafe(clips.enter, { loop: false, hold: false, fallback: clips.fallbackSit });
        logoutPhaseTimer = setTimeout(() => {
            if (logoutRitualActive && !logoutRitualCompleting) {
                playSitClipSafe(clips.loop, { loop: true, hold: true, fallback: clips.fallbackSit });
            }
        }, 900);
    } else {
        playSitClipSafe(clips.loop, { loop: true, hold: true, fallback: clips.fallbackSit });
    }

    spawnLogoutVfx(cfg.vfxSpawnAsset, 0.9, -4);
    spawnLogoutVfx(cfg.vfxAuraAsset, 1.0, 12);
    playClientSfx(cfg.sfxStart);
    registerShortcuts();

    const maxMoveDist = Math.max(10, Number(cfg.moveCancelDistanceCm) || 35);
    logoutMoveCheckTimer = setInterval(() => {
        if (!logoutRitualActive || logoutRitualCompleting) return;
        const elapsed = Date.now() - logoutStartAt;
        if (elapsed >= 300 && isMoveKeyCurrentlyDown()) {
            cancelLogoutRitual('Desconexão cancelada porque você se moveu.');
            return;
        }
        if (logoutStartPos) {
            const nowPos = readLocalPlayerPosition();
            if (nowPos) {
                const dist = Math.hypot(
                    nowPos.x - logoutStartPos.x,
                    nowPos.y - logoutStartPos.y,
                    nowPos.z - logoutStartPos.z,
                );
                if (dist > maxMoveDist) {
                    cancelLogoutRitual('Desconexão cancelada porque você se deslocou.');
                }
            }
        }
    }, 65);

    logoutTickTimer = setInterval(() => {
        if (!logoutRitualActive || logoutRitualCompleting) return;
        logoutRemainingSeconds = Math.max(0, logoutRemainingSeconds - 1);
        if (logoutRemainingSeconds > 0) {
            playClientSfx(cfg.sfxTick);
            emitLogoutUiState({
                visible: true,
                status: 'counting',
                totalSeconds: totalSec,
                remainingSeconds: logoutRemainingSeconds,
                house: cfg.house || currentHouseTheme,
            });
            return;
        }
        finishLogoutRitual();
    }, 1000);

    return true;
}

function executeWakeUpSequence(data = null) {
    const cfg = { ...logoutConfig, ...(data || logoutPendingWakeData || {}) };
    logoutPendingWakeData = null;
    clearWakeTimers();

    const clips = resolveSitClipsForGender(cfg, cfg.gender);
    if (!logoutControlLease) {
        try {
            logoutControlLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'logout-wake' });
        } catch (_) { }
    }
    syncNativeHudPolicy(true, { force: true });
    if (hudView >= 0 && hudVisible) {
        hudVisible = false;
        try { Web.hideView(hudView); } catch (_) { }
    }

    playSitClipSafe(clips.loop, { loop: true, hold: true, fallback: clips.fallbackSit });
    spawnLogoutVfx(cfg.vfxAuraAsset, 0.9, 10);

    applyFade({
        direction: 'out',
        durationMs: 650,
        house: cfg.house || currentHouseTheme,
    });

    const standTimer = setTimeout(() => {
        playClientSfx(cfg.sfxWake);
        const stood = clips.exit
            ? playSitClipSafe(clips.exit, { loop: false, hold: false })
            : false;
        if (!stood && cfg.standFallbackAbility && typeof LocalPlayer?.playAbility === 'function') {
            try { LocalPlayer.playAbility(cfg.standFallbackAbility, 'FullBody'); } catch (_) { }
        }
    }, 700);
    logoutWakeTimers.push(standTimer);

    const holdMs = Math.max(800, Number(cfg.standUpHoldMs) || 2200);
    const finishTimer = setTimeout(() => {
        try { LocalPlayer?.stopEmote?.(); } catch (_) { }
        clearLogoutVfx();
        if (logoutControlLease) {
            try { logoutControlLease.release(); } catch (_) { }
            logoutControlLease = null;
        }
        try {
            if (!spawnTeleportActive && typeof LocalPlayer?.restorePlayerInput === 'function') LocalPlayer.restorePlayerInput();
        } catch (_) { }
        logoutWakeInProgress = false;
        scheduleNativeHudEnforcement();
        pushHudUpdate();
        if (hudView >= 0 && hudReady && hudVisible) {
            try { Web.emit(hudView, 'viccs:ui:hud:fadeIn', { durationMs: cfg.hudFadeInMs || 700 }); } catch (_) { }
        }
    }, 700 + holdMs);
    logoutWakeTimers.push(finishTimer);
}

function scheduleWakeUpSequence(data = {}) {
    clearWakeTimers();
    logoutWakeInProgress = true;
    logoutPendingWakeData = { ...logoutConfig, ...(data || {}) };
    syncNativeHudPolicy(true, { force: true });
    if (hudView >= 0 && hudVisible) {
        hudVisible = false;
        try { Web.hideView(hudView); } catch (_) { }
    }
    if (!logoutControlLease) {
        try {
            logoutControlLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'logout-wake' });
        } catch (_) { }
    }
    logoutWakeTimeout = setTimeout(() => {
        if (logoutPendingWakeData) {
            executeWakeUpSequence(logoutPendingWakeData);
        }
    }, 1500);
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
        if (hudConfig.useNativeMinimap && !logoutWakeInProgress) {
            keepSet.add('minimap');
            if (hudPolicyHiddenGroups.has('minimap')) {
                hudPolicyHiddenGroups.delete('minimap');
                try { if (typeof Hud.showGroup === 'function') Hud.showGroup('minimap'); } catch (_) { }
            }
        }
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
    if (hudConfig.useMapCapture !== true || activeToggleSpells.size > 0 || hudSpells?.activeSpell) {
        return null;
    }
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

function sanitizeHudSpells(spells, now = Date.now()) {
    if (!spells || typeof spells !== 'object') return spells;
    if (!Array.isArray(spells.slots)) return spells;
    let changed = false;
    const nextSlots = spells.slots.map((slot) => {
        if (!slot || typeof slot !== 'object') return slot;
        const endsAt = Number(slot.cooldownEndsAt) || 0;
        if (endsAt > 0 && endsAt <= now) {
            changed = true;
            return {
                ...slot,
                cooldownEndsAt: 0,
                cooldownRemainingMs: 0,
                onCooldown: false,
            };
        }
        return slot;
    });
    return changed ? { ...spells, slots: nextSlots } : spells;
}

function isHudViewCurrentlyVisible() {
    if (hudVisible) return true;
    try {
        if (hudView >= 0 && typeof Web !== 'undefined' && typeof Web.isViewVisible === 'function') {
            return Boolean(Web.isViewVisible(hudView));
        }
    } catch (_) { }
    return false;
}

function hideHudViewNow(immediate = false) {
    if (hudView < 0) return;
    if (immediate) {
        if (hudHideFadeTimer) {
            clearTimeout(hudHideFadeTimer);
            hudHideFadeTimer = null;
        }
        hudVisible = false;
        try { Web.emit(hudView, 'viccs:ui:hud:hide', {}); } catch (_) { }
        try { Web.hideView(hudView); } catch (_) { }
        return;
    }
    // Se já existe um fade-out em andamento para ocultar a view, não reinicie o timer a cada poll de 180ms
    if (!hudVisible && hudHideFadeTimer) {
        return;
    }
    if (isHudViewCurrentlyVisible()) {
        hudVisible = false;
        try { Web.emit(hudView, 'viccs:ui:hud:hide', {}); } catch (_) { }
        hudHideFadeTimer = setTimeout(() => {
            hudHideFadeTimer = null;
            if (!hudVisible && hudView >= 0) {
                try { Web.hideView(hudView); } catch (_) { }
            }
        }, 290);
    } else {
        hudVisible = false;
    }
}

function pushHudUpdate() {
    syncNativeMenuEscapeGate();
    syncMenuNametags(false);
    if (hudConfig.enabled && hudMeta.hasCharacter) {
        pollWandFsmLiveState();
    }
    if (hudView < 0 || !hudReady) return;
    const allow = shouldShowHud();
    if (!allow) {
        if (isNativeMapOpen() && !nativeMenuWatchTimer) {
            startNativeMenuWatcher(1200);
        }
        const keepNativeHidden = Boolean(
            hudConfig.enabled
            && hudConfig.hideNativeHudGroups !== false
            && !nativeSettingsBypass
        );
        syncNativeHudPolicy(keepNativeHidden);
        hideHudViewNow(false);
        return;
    }

    syncNativeHudPolicy(true);

    let health = null;
    let maxHealth = null;
    let wandEquipped = false;
    const playerPos = readLocalPlayerPosition();
    const cameraYaw = readLocalCameraYaw();
    let minimapState = null;

    let location = null;
    try {
        if (typeof LocalPlayer?.gameplayStat === 'function') {
            health = LocalPlayer.gameplayStat('Health');
            maxHealth = LocalPlayer.gameplayStat('Health', 'max');
        }
        wandEquipped = pollWandFsmLiveState();
        location = typeof LocalPlayer?.location === 'function' ? LocalPlayer.location() : null;
        if (typeof Minimap?.state === 'function') {
            minimapState = Minimap.state();
        }

        const latestImg = !hudConfig.useNativeMinimap ? readLatestMapImage() : null;
        if (latestImg && Date.now() >= suppressMinimapCaptureUntil) {
            hudMinimapImage = latestImg;
        }

        const now = Date.now();
        const movedDist = (playerPos && lastCapturedPos)
            ? Math.hypot(playerPos.x - lastCapturedPos.x, playerPos.y - lastCapturedPos.y)
            : Infinity;
        const intervalDue = (now - lastMinimapPollAt) >= (Number(hudConfig.minimapPollMs) || 1800);
        const spellSuppressed = now < suppressMinimapCaptureUntil || activeToggleSpells.size > 0 || Boolean(hudSpells?.activeSpell);

        // Padrão 2D Medieval Radar não dispara MapCapture contínuo (evita flashes/stutter em Lumos e parado)
        if (hudConfig.useMapCapture === true && !hudConfig.useNativeMinimap && !spellSuppressed && !spawnTeleportActive && !mapCaptureInFlight && movedDist >= 450 && typeof MapCapture?.capture === 'function') {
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

    if (hudHideFadeTimer) {
        clearTimeout(hudHideFadeTimer);
        hudHideFadeTimer = null;
    }
    if (!hudVisible) {
        hudVisible = true;
        Web.showView(hudView);
        try { Web.emit(hudView, 'viccs:ui:hud:fadeIn', { durationMs: 320 }); } catch (_) { }
    }
    Web.emit(hudView, 'viccs:ui:hud:update', {
        visible: true,
        reduceMotion: Boolean(hudConfig.reduceMotion),
        house: currentHouseTheme || hudMeta.house,
        houseLabel: hudMeta.houseLabel,
        yearLabel: hudMeta.yearLabel,
        name: hudMeta.name,
        galleons: hudMeta.galleons,
        level: hudMeta.level,
        xpCurrent: hudMeta.xpCurrent,
        xpNextLevel: hudMeta.xpNextLevel,
        xpPercent: hudMeta.xpPercent,
        health,
        maxHealth,
        wandEquipped,
        wandState: wandFsmState,
        wandManaLocked,
        wandBtCombatOwned,
        wandCanCast: wandFsmState === WAND_STATES.NA_MAO && !wandManaLocked,
        wandToggleKey: String(hudConfig.wandToggleKey || 'f5').toUpperCase(),
        playerPos,
        playerAreaId: resolveEffectiveAreaId(minimapState, location, playerPos),
        playerMapPath: String(location?.map || location?.level || ''),
        cameraYaw,
        minimapImage: hudConfig.useMapCapture === true ? hudMinimapImage : null,
        useNativeMinimap: Boolean(hudConfig.useNativeMinimap),
        minimapStyle: String(hudConfig.minimapStyle || 'illustrated').toLowerCase(),
        minimapSpanCm: Number(hudConfig.minimapCaptureSpanCm) || 5500,
        radarSpanCm: Number(hudConfig.radarSpanCm) || 9500,
        compassNpcRangeCm: Number(hudConfig.compassNpcRangeCm) || 30000,
        compassMaxMarkers: Number(hudConfig.compassMaxMarkers) || 12,
        worldMaps: worldMapsConfig,
        minimapState,
        radarBlips: collectRadarBlips(),
        waypoint: worldMapState.waypoint,
        needs: hudNeeds,
        spells: sanitizeHudSpells(hudSpells),
        quests: hudQuests,
        voice: buildHudVoiceSnapshot(),
        seating: activeSeatingState && !activeSeatingState.exiting
            ? {
                active: true,
                action: activeSeatingState.action,
                label: activeSeatingState.label,
            }
            : null,
        layout: hudLayoutState?.layout || null,
        editorOpen: hudEditorOpen,
        allowNativeMenuToggle: false,
        npcTags: collectVisibleNpcNametags(),
        inHouse: resolveClientHousingMode(location),
        housingMode: resolveClientHousingMode(location),
        houseName: housingModeState.houseName || hudMeta.houseName || '',
        weightMobility: weightMobilityState,
    });
}

function getVoiceTierInfo(tier) {
    const t = Number(tier) === 0 || Number(tier) === 2 ? Number(tier) : 1;
    const entry = voiceConfig.tiers?.[t] || voiceConfig.tiers?.[1] || {};
    return {
        tier: t,
        id: String(entry.id || (t === 0 ? 'whisper' : (t === 2 ? 'shout' : 'normal'))),
        label: String(entry.label || (t === 0 ? 'Sussurro' : (t === 2 ? 'Gritar' : 'Voz Normal'))),
        shortLabel: String(entry.shortLabel || (t === 0 ? 'Sussurro' : (t === 2 ? 'Grito' : 'Normal'))),
        rangeMeters: Number(entry.rangeMeters) || (t === 0 ? 6 : (t === 2 ? 60 : 25)),
    };
}

function playLocalVoiceUiCue() {
    try {
        const audio = Imports.get('hmp-audio');
        if (audio?.sounds?.play) {
            audio.sounds.play({ resource: 'viccs-ui', id: 'voice-ui' }, 'click', { duration: 1.2 });
            return;
        }
    } catch (_) { }
    playClientSfx('UI_Menu_Select', 1200);
}

function stopVoiceLevelPoll() {
    if (voiceLevelPollTimer) {
        clearInterval(voiceLevelPollTimer);
        voiceLevelPollTimer = null;
    }
}

function startVoiceLevelPoll() {
    if (voiceLevelPollTimer) return;
    voiceLevelPollTimer = setInterval(() => {
        if (typeof Voice === 'undefined') {
            stopVoiceLevelPoll();
            return;
        }
        let talkingNow = false;
        let lvl = 0;
        try {
            talkingNow = typeof Voice.isTalking === 'function' ? Boolean(Voice.isTalking()) : voiceState.talking;
            if (talkingNow && typeof Voice.getInputLevel === 'function') {
                lvl = Math.max(0, Math.min(1, Number(Voice.getInputLevel()) || 0));
            }
        } catch (_) { }

        voiceState.talking = talkingNow;
        voiceState.inputLevel = talkingNow ? Math.max(0.18, lvl) : 0;
        if (Date.now() - lastVoiceLevelPushAt >= 65) {
            lastVoiceLevelPushAt = Date.now();
            pushHudUpdate();
        }
        if (!talkingNow) {
            stopVoiceLevelPoll();
        }
    }, 70);
}

function applyLocalVoiceSettings(cfg = voiceConfig) {
    if (typeof Voice === 'undefined') {
        voiceState.supported = false;
        return;
    }
    voiceState.supported = true;
    const enabled = Boolean(cfg.enabled !== false && !voiceState.selfMuted);
    try {
        if (typeof Voice.setEnabled === 'function') Voice.setEnabled(enabled);
        if (typeof Voice.setTransmitMode === 'function') {
            Voice.setTransmitMode(cfg.transmitMode === 'voiceActivity' ? 'voiceActivity' : 'pushToTalk');
        }
        const effectivePtt = userVoicePttOverride || cfg.pushToTalkKey;
        if (typeof Voice.setPushToTalkKey === 'function' && effectivePtt) {
            Voice.setPushToTalkKey(String(effectivePtt));
        }
        if (typeof Voice.setPushToTalkReleaseDelay === 'function') {
            Voice.setPushToTalkReleaseDelay(Math.max(0, Math.min(2000, Number(cfg.releaseDelayMs ?? 180))));
        }
        if (typeof Voice.setNoiseSuppression === 'function') {
            Voice.setNoiseSuppression(cfg.noiseSuppression !== false);
        }
        if (typeof Voice.setVolume === 'function') {
            Voice.setVolume(Math.max(0, Math.min(4, Number(cfg.defaultVolume ?? 1))));
        }
        if (!voiceState.initialized && typeof Voice.setTier === 'function') {
            const defTier = Number(cfg.defaultTier) === 0 || Number(cfg.defaultTier) === 2 ? Number(cfg.defaultTier) : 1;
            Voice.setTier(defTier);
            voiceState.tier = defTier;
            voiceState.initialized = true;
        }
        if (typeof Voice.hasMicrophone === 'function') voiceState.hasMicrophone = Boolean(Voice.hasMicrophone());
        if (typeof Voice.isEnabled === 'function') voiceState.clientEnabled = Boolean(Voice.isEnabled());
        if (typeof Voice.getTier === 'function') {
            const t = Number(Voice.getTier());
            if (t === 0 || t === 1 || t === 2) voiceState.tier = t;
        }
        if (typeof Voice.isTalking === 'function') voiceState.talking = Boolean(Voice.isTalking());
    } catch (_) { }
}

function buildHudVoiceSnapshot() {
    if (voiceConfig.enabled === false) return { enabled: false };
    if (typeof Voice !== 'undefined') {
        try {
            if (typeof Voice.hasMicrophone === 'function') voiceState.hasMicrophone = Boolean(Voice.hasMicrophone());
            if (typeof Voice.isEnabled === 'function') voiceState.clientEnabled = Boolean(Voice.isEnabled());
            if (typeof Voice.getTier === 'function') {
                const liveTier = Number(Voice.getTier());
                if (liveTier === 0 || liveTier === 1 || liveTier === 2) voiceState.tier = liveTier;
            }
            if (typeof Voice.isTalking === 'function') {
                const liveTalk = Boolean(Voice.isTalking());
                voiceState.talking = liveTalk;
                if (liveTalk && typeof Voice.getInputLevel === 'function') {
                    voiceState.inputLevel = Math.max(0.18, Math.min(1, Number(Voice.getInputLevel()) || 0));
                } else if (!liveTalk) {
                    voiceState.inputLevel = 0;
                }
            }
        } catch (_) { }
    }
    const meta = getVoiceTierInfo(voiceState.tier);
    return {
        enabled: true,
        supported: voiceState.supported,
        hasMicrophone: voiceState.hasMicrophone,
        clientEnabled: voiceState.clientEnabled,
        selfMuted: voiceState.selfMuted,
        serverMuted: voiceState.serverMuted,
        serverDeaf: voiceState.serverDeaf,
        tier: meta.tier,
        tierId: meta.id,
        label: meta.label,
        shortLabel: meta.shortLabel,
        rangeMeters: meta.rangeMeters,
        talking: voiceState.talking,
        inputLevel: voiceState.talking ? voiceState.inputLevel : 0,
        switching: Date.now() < voiceState.tierSwitchUntil,
        pushToTalkKey: String(userVoicePttOverride || voiceConfig.pushToTalkKey || 'v').toUpperCase(),
        cycleTierKey: String(voiceConfig.cycleTierKey || 'f3').toUpperCase(),
        muteToggleKey: voiceConfig.muteToggleKey ? String(voiceConfig.muteToggleKey).toUpperCase() : '',
    };
}

function cycleVoiceProximityTier() {
    if (!voiceConfig.enabled) return;
    const current = Number(voiceState.tier) === 0 || Number(voiceState.tier) === 2 ? Number(voiceState.tier) : 1;
    const nextTier = (current + 1) % 3;
    voiceState.tier = nextTier;
    voiceState.tierSwitchUntil = Date.now() + 950;
    try {
        if (typeof Voice !== 'undefined' && typeof Voice.setTier === 'function') {
            Voice.setTier(nextTier);
        }
    } catch (_) { }
    try {
        Events.emitServer('viccs:ui:voice:tierRequest', JSON.stringify({ tier: nextTier }));
    } catch (_) { }
    playLocalVoiceUiCue();
    showVoiceRangeRing(nextTier);
    pushHudUpdate();
    const meta = getVoiceTierInfo(nextTier);
    notifyClient(`Alcance de voz: ${meta.label} (${meta.rangeMeters} m).`, 'inform');
}

function toggleSelfVoiceMute() {
    if (!voiceConfig.enabled) return;
    voiceState.selfMuted = !voiceState.selfMuted;
    try {
        if (typeof Voice !== 'undefined' && typeof Voice.setEnabled === 'function') {
            Voice.setEnabled(!voiceState.selfMuted);
        }
    } catch (_) { }
    if (voiceState.selfMuted) {
        voiceState.talking = false;
        voiceState.inputLevel = 0;
        stopVoiceLevelPoll();
    }
    playLocalVoiceUiCue();
    pushHudUpdate();
    notifyClient(voiceState.selfMuted ? 'Microfone silenciado.' : 'Microfone reativado.', 'inform');
}

function clearPeerVoiceNametags() {
    if (typeof Nametags !== 'undefined' && typeof Nametags.clearLabel === 'function') {
        for (const pid of peerVoiceNametags) {
            try { Nametags.clearLabel(pid); } catch (_) { }
        }
    }
    peerVoiceNametags.clear();
}

function startHudPoll() {
    if (hudPollTimer) clearInterval(hudPollTimer);
    const interval = Math.max(120, Number(hudConfig.pollIntervalMs) || 180);
    hudPollTimer = setInterval(() => {
        if (hudView >= 0 && hudReady) {
            pushHudUpdate();
        } else if (hudConfig.enabled && hudMeta.hasCharacter) {
            pollWandFsmLiveState();
        }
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
    if (worldMapView >= 0 && worldMapReady) Web.emit(worldMapView, 'viccs:ui:theme', { house: currentHouseTheme });
    if (gringottesView >= 0 && gringottesReady) Web.emit(gringottesView, 'viccs:ui:theme', { house: currentHouseTheme });
    if (marketView >= 0 && marketReady) Web.emit(marketView, 'viccs:ui:theme', { house: currentHouseTheme });
}

function isInactiveMenuName(name) {
    const clean = String(name || '').trim().toLowerCase();
    return !clean || clean === 'none' || clean === 'null' || clean === 'undefined' || clean === 'gameplay' || clean === 'hud';
}

function resetNativeMapSessionState() {
    nativeMapSessionActive = false;
    nativeMapConfirmedOpen = false;
    hadMinimapBeforeMap = false;
    mapSessionOpenedAt = 0;
    mapSessionOriginPos = null;
    mapOpeningTransitionSeen = false;
    mapOpeningTransitionCleared = false;
    mapClosingTransitionSeen = false;
}

function readNativeMapProbe() {
    const out = {
        directOpen: false,
        inTransition: false,
        explicitBodyRestored: false,
    };
    try {
        if (typeof Game === 'undefined') return out;
        if (typeof Game._mapState === 'function') {
            const ms = Game._mapState();
            if (ms && typeof ms === 'object') {
                const possessedCls = String(ms.possessedClass || ms.pawnClass || '').trim().toLowerCase();
                const trans = Boolean(ms.inMenuTransition === true || ms.fieldGuideTransition === true || ms.inTransition === true);
                const mapUi = Boolean(
                    ms.mapActive === true
                    || ms.uiShown === true
                    || ms.active === true
                    || ms.open === true
                    || ms.visible === true
                    || ms.isMapOpen === true
                    || ms.inMap === true
                    || ms.inFieldGuide === true
                    || ms.possessedIsMapPawn === true
                    || ms.standInHeld === true
                    || (ms.uiManager === true && ms.possessedIsBody === false)
                    || possessedCls.includes('mappawn')
                    || !isInactiveMenuName(ms.activeMenu || ms.menu || ms.screen)
                );
                if (trans) out.inTransition = true;
                if (mapUi || trans) out.directOpen = true;
                if (
                    ms.possessedIsBody === true
                    && !mapUi
                    && !trans
                ) {
                    out.explicitBodyRestored = true;
                }
            }
        }
        if (typeof Game._menuPagesState === 'function') {
            const st = Game._menuPagesState();
            if (st && typeof st === 'object') {
                const trans = Boolean(st.inMenuTransition === true || st.fieldGuideTransition === true);
                if (trans) out.inTransition = true;
                const pageOpen = Boolean(
                    st.open === true
                    || st.uiShown === true
                    || st.active === true
                    || st.visible === true
                    || st.pauseLock === true
                    || trans
                    || !isInactiveMenuName(st.activeMenu || st.activePage)
                    || (st.tabIndex !== null && st.tabIndex !== undefined && Number.isFinite(Number(st.tabIndex)) && Number(st.tabIndex) >= 0)
                    || (Array.isArray(st.visible) && st.visible.length > 0)
                );
                if (pageOpen) out.directOpen = true;
            }
        }
        if (typeof Game.menuPageState === 'function') {
            for (const key of ['map', 'fieldguide']) {
                try {
                    const legacy = Game.menuPageState(key);
                    if (legacy && (legacy.open || legacy.mapActive || legacy.uiShown || legacy.active || legacy.visible)) {
                        out.directOpen = true;
                        break;
                    }
                } catch (_) { }
            }
        }
        if (typeof Minimap?.state === 'function') {
            const mm = Minimap.state();
            const mapRegion = String(mm?.map || '').trim().toLowerCase();
            if ((nativeMapSessionActive && mapRegion === 'none') || mm?.visible === false || mm?.hidden === true) {
                out.directOpen = true;
            }
        }
    } catch (_) { }
    return out;
}

function isNativeMapOpen() {
    const probe = readNativeMapProbe();
    if (probe.directOpen) {
        if (!nativeMapSessionActive) {
            nativeMapSessionActive = true;
            nativeMapConfirmedOpen = true;
            mapSessionOpenedAt = Date.now();
            mapSessionOriginPos = readLocalPlayerPosition();
        }
        if (probe.inTransition) {
            if (!mapOpeningTransitionCleared) {
                mapOpeningTransitionSeen = true;
            } else {
                mapClosingTransitionSeen = true;
            }
        } else if (mapOpeningTransitionSeen && !mapOpeningTransitionCleared) {
            mapOpeningTransitionCleared = true;
        }
        return true;
    }

    if (nativeMapSessionActive) {
        const now = Date.now();
        const elapsed = mapSessionOpenedAt > 0 ? (now - mapSessionOpenedAt) : 0;
        if (mapClosingTransitionSeen && !probe.inTransition) {
            resetNativeMapSessionState();
            return false;
        }
        if (probe.explicitBodyRestored && now >= nativeMapOpenGraceUntil && (!mapOpeningTransitionSeen || mapOpeningTransitionCleared || elapsed > 1200)) {
            resetNativeMapSessionState();
            return false;
        }
        if (elapsed > 2600 && mapSessionOriginPos) {
            const curPos = readLocalPlayerPosition();
            if (curPos) {
                const moved = Math.hypot(curPos.x - mapSessionOriginPos.x, curPos.y - mapSessionOriginPos.y);
                if (moved > 45) {
                    resetNativeMapSessionState();
                    return false;
                }
            }
        }
        // Enquanto o mapa nativo (MapPawn) estiver segurando o corpo sem retomar movimento, mantenha a sessão viva
        return true;
    }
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
        const probeOpen = readNativeMapProbe().directOpen;
        const openNow = isNativeMapOpen();
        if (probeOpen && !nativeMapConfirmedOpen) {
            nativeMapConfirmedOpen = true;
            nativeMapOpenGraceUntil = 0;
            nativeMenuPendingUntil = Math.min(nativeMenuPendingUntil, Date.now() + 100);
        }
        const stillWaiting = Date.now() < nativeMenuPendingUntil || Date.now() < nativeMapOpenGraceUntil;
        syncNativeMenuEscapeGate();
        if (openNow) {
            hideHudViewNow(false);
        } else if (!stillWaiting) {
            resetNativeMapSessionState();
            stopNativeMenuWatcher();
            pushHudUpdate();
        }
    }, 50);
}

function setPauseMenuSuppressedFlag(suppress) {
    const next = Boolean(suppress);
    if (next === pauseMenuDisabledByUs) return;
    try {
        if (typeof Game !== 'undefined' && typeof Game.setPauseMenuEnabled === 'function') {
            Game.setPauseMenuEnabled(!next);
            pauseMenuDisabledByUs = next;
        }
    } catch (_) { }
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

function setInventoryKeySwallowed(swallow) {
    const next = Boolean(swallow);
    if (next === inventoryKeySwallowedByUs) return;
    try {
        if (typeof Game !== 'undefined' && typeof Game.setKeySwallowed === 'function') {
            Game.setKeySwallowed('i', next);
            inventoryKeySwallowedByUs = next;
        }
    } catch (_) { }
}

function syncNativeMenuEscapeGate() {
    const shouldSuppress = Boolean(bookConfig.enabled && bookConfig.disableNativePauseMenu && !nativeSettingsBypass);
    const customMapActive = isCustomWorldMapActive();
    const mapNow = isNativeMapOpen();
    if (!shouldSuppress) {
        nativeMapWasOpen = false;
        setPauseMenuSuppressedFlag(false);
        setEscapeSwallowed(false);
        return;
    }
    if (typeof Game !== 'undefined' && typeof Game.setMenuPageEnabled === 'function' && typeof Game.setKeySwallowed === 'function') {
        const holdWindow = Date.now() < nativeMenuPendingUntil;
        // Quando o Mapa 2D customizado está ativo, não precisamos do Field Guide nativo aberto:
        // segurar PauseMenu=false evita os avisos repetidos [MenuGate] ESC refused: PauseMenu=true.
        setPauseMenuSuppressedFlag(customMapActive);
        setEscapeSwallowed(customMapActive ? true : (!mapNow && !holdWindow));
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
    if (isCustomWorldMapActive() && !nativeSettingsBypass) return;
    try {
        if (typeof Game === 'undefined') return;
        setPauseMenuSuppressedFlag(false);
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

function isNativeMapOpenOrPending() {
    return isNativeMapOpen() || nativeMapSessionActive || Date.now() < nativeMapOpenGraceUntil;
}

function closeNativeWorldMap() {
    if (nativeMapRetryTimer) {
        clearTimeout(nativeMapRetryTimer);
        nativeMapRetryTimer = null;
    }
    const now = Date.now();
    resetNativeMapSessionState();
    nativeMapOpenGraceUntil = 0;
    nativeMapCloseGraceUntil = now + 1100;
    nativeMenuPendingUntil = Math.max(nativeMenuPendingUntil, now + 350);
    setEscapeSwallowed(false);

    try {
        if (typeof Game !== 'undefined') {
            if (typeof Game._closeMap === 'function') {
                Game._closeMap();
            } else if (typeof Game._menuTabToggle === 'function') {
                Game._menuTabToggle('map', false);
            } else if (typeof Game._menuPageHotkey === 'function') {
                Game._menuPageHotkey('map');
            }
        }
    } catch (_) { }

    syncNativeMenuEscapeGate();

    nativeMapRetryTimer = setTimeout(() => {
        nativeMapRetryTimer = null;
        if (readNativeMapProbe().directOpen) {
            try {
                if (typeof Game?._menuTabToggle === 'function') {
                    Game._menuTabToggle('map', false);
                }
                if (typeof Game?._closeMap === 'function') {
                    Game._closeMap();
                }
            } catch (_) { }
        }
        if (!isNativeMapOpen()) {
            nativeMenuPendingUntil = 0;
            stopNativeMenuWatcher();
        }
        syncNativeMenuEscapeGate();
        pushHudUpdate();
    }, 240);
}

function tryOpenNativeWorldMap() {
    if (isCustomWorldMapActive()) {
        return;
    }
    if (nativeMapRetryTimer) {
        clearTimeout(nativeMapRetryTimer);
        nativeMapRetryTimer = null;
    }
    const wasOpen = isNativeMapOpenOrPending();
    ensureNativeMapUnlocked();
    setEscapeSwallowed(false);
    if (!wasOpen) {
        try {
            const mm = typeof Minimap?.state === 'function' ? Minimap.state() : null;
            const mmRegion = String(mm?.map || '').trim().toLowerCase();
            hadMinimapBeforeMap = Boolean(mmRegion && mmRegion !== 'none');
        } catch (_) {
            hadMinimapBeforeMap = false;
        }
        nativeMapSessionActive = true;
        nativeMapConfirmedOpen = false;
        mapSessionOpenedAt = Date.now();
        mapSessionOriginPos = readLocalPlayerPosition();
        mapOpeningTransitionSeen = false;
        mapOpeningTransitionCleared = false;
        mapClosingTransitionSeen = false;
        nativeMapCloseGraceUntil = 0;
        nativeMapOpenGraceUntil = Date.now() + 2800;
    } else {
        closeNativeWorldMap();
        return;
    }
    startNativeMenuWatcher(wasOpen ? 1600 : 3500);
    if (!wasOpen) {
        hideHudViewNow(false);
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
        if (readNativeMapProbe().directOpen) {
            syncNativeMenuEscapeGate();
            pushHudUpdate();
            return;
        }
        let openResult = null;
        try {
            if (typeof Game !== 'undefined') {
                if (typeof Game._menuTabToggle === 'function') {
                    Game._menuTabToggle('map', true);
                }
                if (typeof Game._openMap === 'function') {
                    openResult = Game._openMap();
                } else if (typeof Game._menuPageHotkey === 'function') {
                    openResult = Game._menuPageHotkey('map');
                }
            }
        } catch (_) { }

        const refusedHard = openResult
            && openResult.requested === false
            && (openResult.reason === 'dungeon' || openResult.reason === 'held' || openResult.reason === 'no-ui-manager');
        if (refusedHard && !readNativeMapProbe().directOpen) {
            resetNativeMapSessionState();
            nativeMapOpenGraceUntil = 0;
            nativeMenuPendingUntil = 0;
            stopNativeMenuWatcher();
            syncNativeMenuEscapeGate();
            pushHudUpdate();
            notifyClient('O mapa mundial padrão do jogo não pôde ser aberto nesta área.', 'inform');
            return;
        }

        nativeMapRetryTimer = setTimeout(() => {
            nativeMapRetryTimer = null;
            syncNativeMenuEscapeGate();
            pushHudUpdate();
        }, 250);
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
                    const customMapActive = isCustomWorldMapActive();
                    if (!customMapActive) {
                        ensureNativeMapUnlocked();
                    } else {
                        setPauseMenuSuppressedFlag(true);
                    }
                    for (const page of DISABLED_NATIVE_MENU_PAGES) {
                        Game.setMenuPageEnabled(page, false);
                    }
                    if (customMapActive && typeof Game._menuTabToggle === 'function') {
                        try { Game._menuTabToggle('map', false); } catch (_) { }
                    }
                    nativeMenuPagesSuppressed = true;
                    setEscapeSwallowed(customMapActive ? true : !isNativeMapOpen());
                    setInventoryKeySwallowed(true);
                    setSpellScreenKeySwallowed(true);
                    setMapScreenKeySwallowed(true);
                } else {
                    setPauseMenuSuppressedFlag(false);
                    setEscapeSwallowed(false);
                    setInventoryKeySwallowed(false);
                    setSpellScreenKeySwallowed(false);
                    setMapScreenKeySwallowed(false);
                    if (nativeMenuPagesSuppressed) {
                        for (const page of DISABLED_NATIVE_MENU_PAGES) {
                            Game.setMenuPageEnabled(page, true);
                        }
                        nativeMenuPagesSuppressed = false;
                    }
                }
            } else if (typeof Game.setPauseMenuEnabled === 'function') {
                setPauseMenuSuppressedFlag(suppressed);
            }
            if (suppressed) {
                if (typeof Game.setActionScreenEnabled === 'function') Game.setActionScreenEnabled(false);
            } else {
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
    closeWorldMapOverlay();
    closeGringottesOverlay(false);
    closeMarketOverlay(false);
    try {
        Events.emit('viccs:ui:nativeMenu:closeCustom', JSON.stringify({ reason: 'f10', active: true }));
    } catch (_) { }
}

function setNativeMenuMode(enabled, options = {}) {
    allowNativeMenuToggle = false;
    if (Boolean(enabled)) {
        // F10 / HUD nativo do HL desativado permanentemente (12u).
        return false;
    }
    const wasBypass = nativeSettingsBypass;
    nativeSettingsBypass = false;
    if (wasBypass || options.force) {
        applyNativePauseRule();
        registerShortcuts();
        pushHudUpdate();
    }
    return false;
}

function toggleNativeMenuMode() {
    return setNativeMenuMode(false);
}

function enterNativeSettingsBypass() {
    return false;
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
    closeWorldMapOverlay();
    closeBookOverlay(true);
    if (!ensureParchmentView() || !parchmentReady) {
        pendingParchment = data;
        return;
    }
    if (!parchmentFocused) {
        parchmentLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'parchment' });
        setMenuNametagSuppressed('parchment', true);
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
        setMenuNametagSuppressed('parchment', false);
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

// ── Sistema de Sentar / Deitar em Móveis (Olho Mágico Alt + F) ────
function matchesConfiguredSeatingMesh(meshPath) {
    const clean = String(meshPath || '').trim();
    if (!clean) return false;
    const lower = clean.toLowerCase();
    if (lower.includes('/stations/stand/props/')) return false;
    const models = seatingConfig.models || {};
    if (models[clean]) return models[clean].enabled !== false;
    const shortName = clean.split('.').pop()?.split('/').pop() || '';
    if (shortName && models[shortName]) return models[shortName].enabled !== false;
    for (const [k, v] of Object.entries(models)) {
        if (String(k).toLowerCase() === lower) return v?.enabled !== false;
    }
    const patterns = Array.isArray(seatingConfig.patterns) ? seatingConfig.patterns : [];
    for (const rule of patterns) {
        const kws = Array.isArray(rule?.match) ? rule.match : [];
        if (kws.some((kw) => kw && lower.includes(String(kw).toLowerCase()))) return true;
    }
    return false;
}

function readRoomFloorInfo(pos) {
    if (!pos || !Number.isFinite(Number(pos.x))) return { floorZ: null, verified: false };
    const px = Number(pos.x);
    const py = Number(pos.y);
    const pz = Number(pos.z);
    if (typeof World !== 'undefined' && typeof World.lineTrace === 'function') {
        try {
            const hit = World.lineTrace(
                { x: px, y: py, z: pz + 25 },
                { x: px, y: py, z: pz - 220 },
                { traceComplex: false }
            );
            const hz = Number(hit?.position?.z);
            if (hit?.hit !== false && hit?.position && Number.isFinite(hz) && hz <= pz + 10 && hz >= pz - 200) {
                return { floorZ: Math.round(hz * 100) / 100, verified: true };
            }
        } catch (_) { }
    }
    return { floorZ: Math.round((pz - 88) * 100) / 100, verified: false };
}

function readRoomFloorZ(pos) {
    return readRoomFloorInfo(pos).floorZ;
}

function probeFallbackFurnitureOrientation(pos, bounds, playerPos, traceHit = null, isBed = false, roomFloorZ = null) {
    const out = { surfaceZ: null, mattressZ: null, probeYaw: null };
    const center = bounds?.origin || bounds?.center || pos;
    if (!center || !Number.isFinite(Number(center.x))) {
        return out;
    }
    const cx = Number(center.x);
    const cy = Number(center.y);
    const cz = Number(center.z);
    const ez = Number(bounds?.boxExtent?.z);
    const ex = Math.abs(Number(bounds?.boxExtent?.x) || 40);
    const ey = Math.abs(Number(bounds?.boxExtent?.y) || 40);
    const floorRef = Number.isFinite(Number(roomFloorZ))
        ? Number(roomFloorZ)
        : (Number.isFinite(ez) && ez > 10 ? (cz - ez) : Number(pos?.z ?? cz));

    if (typeof World === 'undefined' || typeof World.lineTrace !== 'function') {
        if (isBed) out.mattressZ = Math.round((floorRef + 52) * 100) / 100;
        return out;
    }

    try {
        const topZ = isBed
            ? (floorRef + 115)
            : (floorRef + (Number.isFinite(ez) && ez > 10 ? Math.min(165, Math.max(95, ez * 2 + 25)) : 120));
        const bottomZ = isBed ? (floorRef + 14) : (floorRef - 20);
        const downHit = World.lineTrace(
            { x: cx, y: cy, z: topZ },
            { x: cx, y: cy, z: bottomZ },
            { traceComplex: false }
        );
        const hz = Number(downHit?.position?.z);
        if (downHit?.hit !== false && downHit?.position && Number.isFinite(hz)) {
            if (isBed) {
                if (hz >= floorRef + 26 && hz <= floorRef + 92) {
                    out.mattressZ = Math.round(hz * 100) / 100;
                    out.surfaceZ = out.mattressZ;
                }
            } else if (hz >= floorRef - 15 && hz <= floorRef + 125) {
                out.surfaceZ = Math.round(hz * 100) / 100;
            }
        }
    } catch (_) { }

    if (isBed && out.mattressZ === null) {
        out.mattressZ = Math.round((floorRef + 52) * 100) / 100;
    }

    try {
        const probeZ = isBed ? ((out.mattressZ ?? (floorRef + 52)) + 34) : (floorRef + 72);
        const elongated = Math.max(ex, ey) > Math.min(ex, ey) * 1.25;
        let candidatePairs = [
            [0, 180],
            [180, 0],
            [90, 270],
            [270, 90],
        ];
        if (isBed && elongated) {
            candidatePairs = ex >= ey ? [[0, 180], [180, 0]] : [[90, 270], [270, 90]];
        } else if (!isBed && elongated) {
            candidatePairs = ex >= ey ? [[90, 270], [270, 90]] : [[0, 180], [180, 0]];
        }

        const dirVec = {
            0: { dx: 1, dy: 0 },
            90: { dx: 0, dy: 1 },
            180: { dx: -1, dy: 0 },
            270: { dx: 0, dy: -1 },
        };
        const axisExtentFor = (yaw) => (yaw === 0 || yaw === 180 ? ex : ey);
        const blocked = new Map();
        for (const [openYaw] of candidatePairs) {
            const v = dirVec[openYaw];
            const reach = Math.max(48, Math.min(150, axisExtentFor(openYaw) + 46));
            const startOffset = Math.max(12, Math.min(30, axisExtentFor(openYaw) * 0.35));
            const hit = World.lineTrace(
                { x: cx + v.dx * startOffset, y: cy + v.dy * startOffset, z: probeZ },
                { x: cx + v.dx * reach, y: cy + v.dy * reach, z: probeZ },
                { traceComplex: false }
            );
            blocked.set(openYaw, Boolean(hit && hit.hit !== false && (hit.blocking !== false || hit.position)));
        }
        const openOppPairs = candidatePairs.filter(([openYaw, backYaw]) => !blocked.get(openYaw) && blocked.get(backYaw));

        if (openOppPairs.length === 1) {
            out.probeYaw = openOppPairs[0][0];
        } else if (openOppPairs.length > 1 && playerPos && Number.isFinite(Number(playerPos.x))) {
            let bestYaw = openOppPairs[0][0];
            let bestDot = -Infinity;
            const vx = Number(playerPos.x) - cx;
            const vy = Number(playerPos.y) - cy;
            for (const [openYaw] of openOppPairs) {
                const v = dirVec[openYaw];
                const dot = vx * v.dx + vy * v.dy;
                if (dot > bestDot) {
                    bestDot = dot;
                    bestYaw = openYaw;
                }
            }
            out.probeYaw = bestYaw;
        } else if (isBed && elongated && candidatePairs.length === 2 && !blocked.get(candidatePairs[0][0]) && !blocked.get(candidatePairs[1][0]) && playerPos) {
            const vx = Number(playerPos.x) - cx;
            const vy = Number(playerPos.y) - cy;
            const d0 = vx * dirVec[candidatePairs[0][0]].dx + vy * dirVec[candidatePairs[0][0]].dy;
            const d1 = vx * dirVec[candidatePairs[1][0]].dx + vy * dirVec[candidatePairs[1][0]].dy;
            out.probeYaw = d0 >= d1 ? candidatePairs[0][0] : candidatePairs[1][0];
        } else if (traceHit?.impactNormal && openOppPairs.length > 0) {
            out.probeYaw = openOppPairs[0][0];
        }
    } catch (_) { }

    return out;
}

function collectLocalSeatCandidates(playerPos, traceHit = null) {
    if (seatingConfig.enabled === false) return [];
    const results = [];
    const nativeSeatPositions = [];
    const seenKeys = new Set();
    const seenObjKeys = new Set();
    const scanRadius = Math.max(200, Number(seatingConfig.scanRadiusCm) || 900);
    const scanLimit = Math.max(4, Math.min(64, Number(seatingConfig.scanLimit) || 32));
    const roomFloorZ = readRoomFloorZ(playerPos);

    let nearObjectsCache = null;
    const readNearObjects = () => {
        if (nearObjectsCache !== null) return nearObjectsCache;
        try {
            const fallbackRadius = Math.min(550, scanRadius);
            if (typeof LevelObjects?.near === 'function') {
                const nearOpts = { radius: fallbackRadius, limit: 32, visible: true };
                if (playerPos) nearOpts.center = playerPos;
                nearObjectsCache = LevelObjects.near(nearOpts) || [];
            } else if (typeof LevelObjects?.objects === 'function') {
                nearObjectsCache = LevelObjects.objects({
                    radius: fallbackRadius,
                    limit: 24,
                    visible: true,
                    hidden: false,
                }) || [];
            } else {
                nearObjectsCache = [];
            }
        } catch (_) {
            nearObjectsCache = [];
        }
        return Array.isArray(nearObjectsCache) ? nearObjectsCache : [];
    };

    try {
        if (typeof LevelObjects !== 'undefined' && typeof LevelObjects.seats === 'function') {
            const seatOpts = { radius: scanRadius, limit: scanLimit };
            if (playerPos) seatOpts.center = playerPos;
            const seats = LevelObjects.seats(seatOpts) || [];
            for (const s of Array.isArray(seats) ? seats : []) {
                if (!s || typeof s !== 'object') continue;
                const pos = s.position || s.pos;
                if (!pos || !Number.isFinite(Number(pos.x))) continue;
                const key = String(s.key || s.id || '').trim() || `seat:${Math.round(pos.x)},${Math.round(pos.y)},${Math.round(pos.z)}#${Number(s.index) || 0}`;
                if (seenKeys.has(key)) continue;
                seenKeys.add(key);
                const objKey = String(s.levelObjectKey || (key.includes('#') ? key.split('#')[0] : key)).split('.')[0] || key;
                seenObjKeys.add(objKey);
                const rawKind = String(s.kind ?? '').trim().toLowerCase();
                const rawProp = String(s.prop ?? '').trim();
                const isBed = Boolean(s.bed === true || s.isBed === true || rawKind === 'bed' || rawKind.includes('bed'));
                const nx = Number(pos.x);
                const ny = Number(pos.y);
                const nz = Number(pos.z);
                nativeSeatPositions.push({ x: nx, y: ny, z: nz });

                let nativeBounds = null;
                let nativeProbeYaw = null;
                let nativeMattressZ = null;
                if (isBed && typeof LevelObjects !== 'undefined') {
                    try {
                        let desc = typeof LevelObjects.describe === 'function' ? LevelObjects.describe(objKey) : null;
                        if (!desc?.bounds?.boxExtent) {
                            const nearList = readNearObjects();
                            let bestBed = null;
                            let bestDist = 200;
                            for (const cand of nearList) {
                                if (!cand?.bounds?.boxExtent || !cand?.position) continue;
                                const hint = `${cand.mesh || ''} ${cand.staticMesh || ''} ${cand.label || ''} ${cand.category || ''}`.toLowerCase();
                                if (!/(bed|bunk|cot|mattress|cama|leito)/.test(hint)) continue;
                                const d = Math.hypot(Number(cand.position.x) - nx, Number(cand.position.y) - ny);
                                if (d < bestDist) {
                                    bestDist = d;
                                    bestBed = cand;
                                }
                            }
                            if (bestBed) desc = bestBed;
                        }
                        if (desc?.bounds?.boxExtent) {
                            nativeBounds = { boxExtent: desc.bounds.boxExtent, origin: desc.bounds.origin || desc.bounds.center || null };
                            const bedProbe = probeFallbackFurnitureOrientation(desc.position || pos, nativeBounds, playerPos, traceHit, true, roomFloorZ);
                            nativeProbeYaw = bedProbe.probeYaw;
                            nativeMattressZ = bedProbe.mattressZ;
                        }
                    } catch (_) { }
                }

                results.push({
                    key,
                    levelObjectKey: objKey,
                    station: s.station || null,
                    index: Number.isFinite(Number(s.index)) ? Number(s.index) : 0,
                    position: { x: nx, y: ny, z: nz },
                    yaw: Number.isFinite(Number(s.yaw)) ? Number(s.yaw) : null,
                    bed: isBed,
                    kind: rawKind,
                    prop: rawProp,
                    propType: String(s.propType ?? (rawKind || rawProp) ?? s.type ?? '').trim().toLowerCase(),
                    mesh: String(s.mesh ?? s.staticMesh ?? s.model ?? rawProp ?? '').trim(),
                    actorName: String(s.actorName || s.actor || '').trim(),
                    distance: Number.isFinite(Number(s.distance ?? s.dist)) ? Number(s.distance ?? s.dist) : null,
                    fromObjectFallback: false,
                    roomFloorZ,
                    bounds: nativeBounds,
                    probeYaw: nativeProbeYaw,
                    mattressZ: nativeMattressZ,
                });
            }
        }
    } catch (_) { }

    const isNearNativeSeat = (pos) => {
        if (!pos) return false;
        const px = Number(pos.x);
        const py = Number(pos.y);
        const pz = Number(pos.z);
        return nativeSeatPositions.some((n) => {
            const dxy = Math.hypot(px - n.x, py - n.y);
            const dz = Math.abs(pz - n.z);
            return dxy <= 85 && dz <= 95;
        });
    };

    const appendFallbackObject = (objKey, obj, extraHitNormal = null) => {
        if (!objKey || !obj || results.length >= scanLimit) return;
        const rootKey = objKey.split('.')[0];
        if (seenObjKeys.has(rootKey)) return;

        let desc = null;
        const readCandidateString = (target) => String(
            target?.mesh || target?.staticMesh || target?.model || target?.prop || target?.label || target?.actor || target?.name || ''
        ).trim();
        let mesh = String(obj?.mesh || obj?.staticMesh || obj?.model || obj?.prop || '').trim();
        let label = String(obj?.label || obj?.name || obj?.actor || '').trim();
        if (!mesh && typeof LevelObjects?.describe === 'function') {
            try {
                desc = LevelObjects.describe(objKey);
                mesh = String(desc?.mesh || desc?.staticMesh || desc?.model || desc?.prop || '').trim();
                if (!label) label = String(desc?.label || desc?.actor || desc?.name || '').trim();
            } catch (_) { }
        }
        const matchSource = mesh || label || readCandidateString(obj);
        if (!matchesConfiguredSeatingMesh(matchSource) && !(label && matchesConfiguredSeatingMesh(label))) {
            return;
        }
        const bounds = desc?.bounds || obj?.bounds || null;
        const ext = bounds?.boxExtent;
        if (ext) {
            const ax = Math.abs(Number(ext.x) || 0);
            const ay = Math.abs(Number(ext.y) || 0);
            const az = Math.abs(Number(ext.z) || 0);
            if (Math.max(ax, ay) > 220 || az < 12 || az > 260) return;
        }
        const pos = bounds?.origin || bounds?.center || desc?.position || obj?.position || traceHit?.position;
        if (!pos || !Number.isFinite(Number(pos.x)) || isNearNativeSeat(pos)) return;

        const category = String(desc?.category || obj?.category || '').trim().toLowerCase();
        const combinedHint = `${matchSource} ${label} ${category}`.toLowerCase();
        if (/\b(wall|ledge|parapet|railing|banister|stair|stairs|staircase|step|steps|floor|rug|carpet)\b/.test(combinedHint)) {
            return;
        }

        seenObjKeys.add(rootKey);
        const isBed = /\b(bed|bunk|cot|mattress|fourposter|infirmarybed)\b/.test(combinedHint);
        const probed = probeFallbackFurnitureOrientation(pos, bounds, playerPos, traceHit, isBed, roomFloorZ);
        results.push({
            key: objKey,
            levelObjectKey: objKey,
            position: { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) },
            yaw: Number.isFinite(Number(desc?.yaw ?? obj?.yaw)) ? Number(desc?.yaw ?? obj?.yaw) : null,
            bed: isBed,
            propType: isBed ? 'bed' : '',
            mesh: mesh || label,
            actorName: String(desc?.actor || obj?.actor || label || '').trim(),
            distance: Number.isFinite(Number(obj?.distance ?? obj?.dist)) ? Number(obj?.distance ?? obj?.dist) : null,
            fromObjectFallback: true,
            hitNormal: extraHitNormal || traceHit?.impactNormal || null,
            bounds: bounds?.boxExtent ? { boxExtent: bounds.boxExtent, origin: bounds.origin || bounds.center || null } : null,
            probeYaw: probed.probeYaw,
            surfaceZ: probed.surfaceZ,
            mattressZ: probed.mattressZ,
            roomFloorZ,
        });
    };

    if (seatingConfig.allowFallbackMeshScan !== false && typeof LevelObjects !== 'undefined') {
        try {
            const hitKey = traceHit?.levelObjectKey ? String(traceHit.levelObjectKey) : '';
            if (hitKey && !seenObjKeys.has(hitKey.split('.')[0]) && typeof LevelObjects.describe === 'function') {
                const desc = LevelObjects.describe(hitKey);
                if (desc) appendFallbackObject(hitKey, desc, traceHit?.impactNormal || null);
            }
        } catch (_) { }

        try {
            const objs = readNearObjects();
            if (results.length < scanLimit) {
                let describeCount = 0;
                for (const obj of objs) {
                    if (!obj || results.length >= scanLimit) break;
                    const objKey = String(obj.key || '').trim();
                    if (!objKey || seenObjKeys.has(objKey.split('.')[0])) continue;
                    const directText = String(obj.mesh || obj.staticMesh || obj.label || obj.name || obj.actor || '').trim();
                    if (!obj.mesh && !obj.staticMesh && !matchesConfiguredSeatingMesh(directText)) {
                        const cat = String(obj.category || '').toLowerCase();
                        if (cat && !['furniture', 'prop', 'station', 'actor', 'interactive', 'unknown'].some((c) => cat.includes(c))) {
                            continue;
                        }
                        if (describeCount >= 16) continue;
                        describeCount += 1;
                    }
                    appendFallbackObject(objKey, obj);
                }
            }
        } catch (_) { }
    }

    return results.slice(0, scanLimit);
}

function clearSeatingTimers(state) {
    if (!state) return;
    if (state.enterTimer) {
        clearTimeout(state.enterTimer);
        state.enterTimer = null;
    }
    if (state.exitTimer) {
        clearTimeout(state.exitTimer);
        state.exitTimer = null;
    }
    if (state.pollTimer) {
        clearInterval(state.pollTimer);
        state.pollTimer = null;
    }
    if (Array.isArray(state.standKeyBinds)) {
        for (const entry of state.standKeyBinds) {
            try {
                if (typeof entry === 'function') {
                    entry();
                } else if (entry && typeof Key !== 'undefined' && typeof Key.unbind === 'function') {
                    Key.unbind(entry.key, entry.state || undefined, entry.fn);
                }
            } catch (err) {
                console.warn?.(`[viccs-ui][seating] Falha ao desvincular tecla '${entry?.key || '?'}' (state=${entry?.state || 'default'}): ${err?.message || String(err)}`);
            }
        }
        state.standKeyBinds = [];
    }
}

function cleanupSeatingStateClient(reason = 'system', notifyServer = true) {
    if (!activeSeatingState) return;
    const prev = activeSeatingState;
    activeSeatingState = null;
    seatingStandKeyWasDown = {};
    clearSeatingTimers(prev);
    if (notifyServer) {
        try {
            Events.emitServer('viccs:ui:seating:ended', JSON.stringify({
                seatKey: prev.seatKey,
                reason,
            }));
        } catch (_) { }
    }
    pushHudUpdate();
}

function standUpFromSeat(reason = 'manual', { immediate = false } = {}) {
    const state = activeSeatingState;
    if (!state) return false;
    const forceImmediate = Boolean(immediate || reason === 'key:space' || reason === 'key:w' || String(reason).startsWith('key:'));
    if (state.exiting) {
        if (forceImmediate && typeof state.finishStand === 'function') {
            if (state.exitTimer) {
                clearTimeout(state.exitTimer);
                state.exitTimer = null;
            }
            state.finishStand();
            return true;
        }
        return false;
    }
    state.exiting = true;
    if (state.enterTimer) {
        clearTimeout(state.enterTimer);
        state.enterTimer = null;
    }
    if (state.pollTimer) {
        clearInterval(state.pollTimer);
        state.pollTimer = null;
    }

    let exitPos = state.exitPosition || state.preSitFloorPos || state.preSitPos || readLocalPlayerPosition();
    if (state.hasVerifiedFloor && typeof World !== 'undefined' && typeof World.lineTrace === 'function' && state.preSitFloorPos && state.exitPosition) {
        try {
            const ex = Number(state.exitPosition.x);
            const ey = Number(state.exitPosition.y);
            const ez = Number(state.exitPosition.z);
            const floorHit = World.lineTrace(
                { x: ex, y: ey, z: ez + 95 },
                { x: ex, y: ey, z: ez - 90 },
                { traceComplex: false }
            );
            const wallHit = World.lineTrace(
                { x: Number(state.position.x), y: Number(state.position.y), z: Math.max(ez, Number(state.position.z)) + 65 },
                { x: ex, y: ey, z: Math.max(ez, Number(state.position.z)) + 65 },
                { traceComplex: false }
            );
            const hasFloor = Boolean(floorHit && floorHit.hit !== false && floorHit.position && Math.abs(Number(floorHit.position.z) - Number(state.preSitFloorPos.z)) <= 45);
            const blockedPath = Boolean(wallHit && wallHit.hit !== false && (wallHit.blocking !== false || wallHit.position));
            if (!hasFloor || blockedPath) {
                exitPos = state.preSitFloorPos;
            }
        } catch (_) { }
    }
    const finishStand = () => {
        if (activeSeatingState !== state) return;
        try {
            if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.stopEmote === 'function') {
                LocalPlayer.stopEmote();
            }
        } catch (_) { }
        try {
            if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.finishActivity === 'function') {
                LocalPlayer.finishActivity();
            }
        } catch (_) { }
        try {
            if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.releaseAnchor === 'function') {
                if (exitPos && Number.isFinite(Number(exitPos.x))) {
                    LocalPlayer.releaseAnchor({
                        x: Number(exitPos.x),
                        y: Number(exitPos.y),
                        z: Number(exitPos.z),
                    });
                } else {
                    LocalPlayer.releaseAnchor();
                }
            }
        } catch (_) { }
        cleanupSeatingStateClient(reason, true);
        try { Events.emit('hmp-emotes:stop', '{}'); } catch (_) { }
    };
    state.finishStand = finishStand;

    const hasExitClip = !forceImmediate && state.exitClip && Number(state.exitDurationMs) > 0;
    let playedExit = false;
    if (hasExitClip && typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.playClip === 'function') {
        try {
            playedExit = Boolean(LocalPlayer.playClip(state.exitClip, { loop: false, hold: false }));
        } catch (_) { }
    }

    if (playedExit) {
        const waitMs = Math.max(250, Math.min(1500, Number(state.exitDurationMs) || 680));
        state.exitTimer = setTimeout(finishStand, waitMs);
    } else {
        finishStand();
    }
    return true;
}

function isSeatingChatTypingActive() {
    try {
        if (typeof Chat === 'undefined') return false;
        if (typeof Chat.isInputActive === 'function') return Boolean(Chat.isInputActive());
        if (typeof Chat.isTyping === 'function') return Boolean(Chat.isTyping());
        if (typeof Chat.isOpen === 'function') return Boolean(Chat.isOpen());
    } catch (_) { }
    return false;
}

function isSeatingStandBlockedByUi() {
    if (bookOpen || parchmentFocused || nativeSettingsBypass || hudEditorOpen || logoutRitualActive || localNoclipHidden) return true;
    if (isNativeMapOpen()) return true;
    // ArcaneMP mantém Chat.isUIVisible() sempre true; verificar apenas se o input do chat está realmente ativo
    if (isSeatingChatTypingActive()) return true;
    return false;
}

function startSeatingSequence(seatPayload) {
    if (!seatPayload || !seatPayload.position || !seatPayload.loopClip) return false;
    if (logoutRitualActive) return false;

    if (activeSeatingState) {
        clearSeatingTimers(activeSeatingState);
        try {
            if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.stopEmote === 'function') {
                LocalPlayer.stopEmote();
            }
        } catch (_) { }
        activeSeatingState = null;
    }

    const pos = seatPayload.position;
    const yaw = Number(seatPayload.yaw) || 0;
    const preSitPos = readLocalPlayerPosition();
    const preSitFloorInfo = preSitPos ? readRoomFloorInfo(preSitPos) : { floorZ: null, verified: false };
    const preSitFloorPos = preSitPos
        ? { x: Number(preSitPos.x), y: Number(preSitPos.y), z: Number.isFinite(preSitFloorInfo.floorZ) ? preSitFloorInfo.floorZ : Number(preSitPos.z) }
        : null;

    let anchoredOk = false;
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.anchor === 'function') {
            const anchorResult = LocalPlayer.anchor({
                x: Number(pos.x),
                y: Number(pos.y),
                z: Number(pos.z),
                yaw,
                camera: Boolean(seatPayload.alignCamera),
                seated: seatPayload.lockSpells !== false,
            });
            anchoredOk = anchorResult !== false;
        }
    } catch (_) { }

    if (!anchoredOk && typeof LocalPlayer !== 'undefined') {
        try {
            if (typeof LocalPlayer.setPosition === 'function') {
                LocalPlayer.setPosition(Number(pos.x), Number(pos.y), Number(pos.z));
            }
            if (typeof LocalPlayer.setRotation === 'function') {
                LocalPlayer.setRotation(yaw, { camera: Boolean(seatPayload.alignCamera) });
            }
            anchoredOk = true;
        } catch (_) { }
    }

    if (!anchoredOk) {
        try {
            Events.emitServer('viccs:ui:seating:ended', JSON.stringify({
                seatKey: seatPayload.seatKey,
                reason: 'anchor_refused',
            }));
        } catch (_) { }
        return false;
    }

    const sessionId = nextSeatSessionId++;
    const state = {
        sessionId,
        seatKey: String(seatPayload.seatKey || ''),
        action: seatPayload.action === 'lie' ? 'lie' : 'sit',
        label: String(seatPayload.label || 'Assento'),
        position: { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) },
        exitPosition: seatPayload.exitPosition || (preSitFloorInfo.verified ? preSitFloorPos : preSitPos) || null,
        preSitPos,
        preSitFloorPos,
        hasVerifiedFloor: preSitFloorInfo.verified,
        yaw,
        loopClip: String(seatPayload.loopClip),
        exitClip: seatPayload.exitClip ? String(seatPayload.exitClip) : null,
        exitDurationMs: Math.max(0, Number(seatPayload.exitDurationMs) || 0),
        startedAt: Date.now(),
        exiting: false,
        enterTimer: null,
        exitTimer: null,
        pollTimer: null,
    };
    activeSeatingState = state;

    const standKeys = Array.isArray(seatingConfig.standKeys) && seatingConfig.standKeys.length
        ? seatingConfig.standKeys
        : ['space', 'w'];
    seatingStandKeyWasDown = {};
    for (const k of standKeys) {
        seatingStandKeyWasDown[k] = isPhysicalKeyDown(k);
    }

    const startLoopPose = () => {
        if (activeSeatingState !== state || state.exiting) return;
        playSitClipSafe(state.loopClip, { loop: true, hold: true });
    };

    const enterClip = seatPayload.enterClip ? String(seatPayload.enterClip) : '';
    const enterMs = Math.max(0, Math.min(2500, Number(seatPayload.enterDurationMs) || 0));
    if (enterClip && enterMs > 0 && playSitClipSafe(enterClip, { loop: false, hold: true })) {
        state.enterTimer = setTimeout(startLoopPose, enterMs);
    } else {
        startLoopPose();
    }

    const graceMs = Math.max(0, Math.min(400, Number(seatingConfig.standGraceMs ?? 200)));
    state.standKeyBinds = [];
    if (typeof Key !== 'undefined' && typeof Key.bind === 'function') {
        for (const k of standKeys) {
            const onStandKeyEvent = () => {
                if (activeSeatingState !== state) return;
                if ((Date.now() - state.startedAt) < graceMs) return;
                if (isSeatingStandBlockedByUi()) return;
                standUpFromSeat(`key:${k}`, { immediate: true });
            };
            try {
                const res = Key.bind(k, 'down', onStandKeyEvent);
                state.standKeyBinds.push(typeof res === 'function' ? res : { key: k, state: 'down', fn: onStandKeyEvent });
            } catch (bindErr) {
                try {
                    const res = Key.bind(k, onStandKeyEvent);
                    state.standKeyBinds.push(typeof res === 'function' ? res : { key: k, state: undefined, fn: onStandKeyEvent });
                } catch (fallbackErr) {
                    console.warn?.(`[viccs-ui][seating] Falha ao vincular tecla '${k}': ${fallbackErr?.message || bindErr?.message || String(fallbackErr)}`);
                }
            }
        }
    }

    state.pollTimer = setInterval(() => {
        if (activeSeatingState !== state || state.exiting) return;
        if ((Date.now() - state.startedAt) < graceMs) {
            for (const k of standKeys) seatingStandKeyWasDown[k] = isPhysicalKeyDown(k);
            return;
        }
        if (isSeatingStandBlockedByUi()) {
            for (const k of standKeys) seatingStandKeyWasDown[k] = isPhysicalKeyDown(k);
            return;
        }
        for (const k of standKeys) {
            const down = isPhysicalKeyDown(k);
            const pressedNow = down && !seatingStandKeyWasDown[k];
            seatingStandKeyWasDown[k] = down;
            if (pressedNow) {
                standUpFromSeat(`key:${k}`, { immediate: true });
                return;
            }
        }
    }, 30);

    pushHudUpdate();
    return true;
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
                const actorName = hit.actor?.name || (typeof hit.actor === 'string' ? hit.actor : null);
                traceHit = {
                    position: hit.position || hit.impactPoint || hit.hitPoint || null,
                    impactNormal: hit.impactNormal || hit.normal || null,
                    actor: actorName ? { name: actorName } : null,
                    levelObjectKey: hit.levelObjectKey || hit.key || null,
                };
            }
        }
    } catch (_) { }

    const localSeats = collectLocalSeatCandidates(playerPos, traceHit);
    return { camera, playerPos, traceHit, localSeats };
}

function buildScanSignature(scan) {
    const hitKey = scan.traceHit?.levelObjectKey || scan.traceHit?.actor?.name || '';
    const camYaw = scan.camera?.rotation ? Math.round((Number(scan.camera.rotation.yaw) || 0) / 8) : 0;
    const camPitch = scan.camera?.rotation ? Math.round((Number(scan.camera.rotation.pitch) || 0) / 8) : 0;
    const px = scan.playerPos ? Math.round((Number(scan.playerPos.x) || 0) / 80) : 0;
    const py = scan.playerPos ? Math.round((Number(scan.playerPos.y) || 0) / 80) : 0;
    const seatSig = `${Array.isArray(scan.localSeats) ? scan.localSeats.length : 0}:${activeSeatingState?.seatKey || ''}`;
    return `${hitKey}|${camYaw},${camPitch}|${px},${py}|${seatSig}`;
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
        try { Web.focusView(eyeView, false); } catch (_) { }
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

// ── Mapa Cartográfico 2D Medieval (M) ──────────────────────────
function mapNativeIconStyle(category) {
    const low = String(category || '').toLowerCase();
    if (low.includes('floo') || low.includes('travel') || low.includes('fast')) {
        return { icon: 'travel', color: '#60a5fa' };
    }
    if (low.includes('shop') || low.includes('vendor') || low.includes('merch')) {
        return { icon: 'shop', color: '#5eead4' };
    }
    if (low.includes('quest') || low.includes('side')) {
        return { icon: 'star', color: '#facc15' };
    }
    if (low.includes('enemy') || low.includes('camp') || low.includes('bandit') || low.includes('danger')) {
        return { icon: 'danger', color: '#f87171' };
    }
    if (low.includes('trial') || low.includes('merlin') || low.includes('vault') || low.includes('ancient')) {
        return { icon: 'wand', color: '#c084fc' };
    }
    return { icon: 'landmark', color: '#d4af37' };
}

function collectNativeMapIcons(areaId = 'Overland') {
    if (worldMapConfig.showNativeMapIcons !== true) return [];
    if (typeof MapIcons === 'undefined' || typeof MapIcons.list !== 'function') return [];
    let rawList = [];
    try {
        rawList = MapIcons.list();
    } catch (_) {
        return [];
    }
    if (!Array.isArray(rawList)) return [];

    const out = [];
    const seen = new Set();
    for (let i = 0; i < rawList.length; i++) {
        const entry = rawList[i];
        if (!entry || entry.hidden === true) continue;
        const pos = entry.position;
        if (!pos) continue;
        const px = Number(pos.x);
        const py = Number(pos.y);
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        if (Math.abs(px) < 1 && Math.abs(py) < 1) continue;
        const title = String(entry.label || entry.title || entry.category || '').trim();
        if (!title) continue;
        const dedupeKey = `${Math.round(px / 180)}_${Math.round(py / 180)}_${title.toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const style = mapNativeIconStyle(entry.category);
        out.push({
            id: `native:${String(entry.id || i)}`,
            category: 'native',
            icon: style.icon,
            color: style.color,
            label: title,
            description: String(entry.category || 'Localização oficial de Hogwarts Legacy'),
            areaId: String(entry.areaId || areaId || 'Overland'),
            position: {
                x: Math.round(px * 100) / 100,
                y: Math.round(py * 100) / 100,
                z: Number.isFinite(Number(pos.z)) ? Math.round(Number(pos.z) * 100) / 100 : 0,
            },
            priority: 15,
        });
    }
    return out;
}

function collectNpcMapBlips() {
    if (worldMapConfig.showNpcs === false) return [];
    const byId = new Map();
    const pushNpc = (raw) => {
        if (!raw || raw.enabled === false || !raw.position) return;
        const px = Number(raw.position.x);
        const py = Number(raw.position.y);
        if (!Number.isFinite(px) || !Number.isFinite(py)) return;
        const pz = Number(raw.position.z);
        const npcId = String(raw.npcId || raw.id || '').replace(/^npc:/, '');
        if (!npcId) return;
        const areaId = String(raw.areaId || raw.map || 'Overland').trim() || 'Overland';
        const hasShop = Boolean(raw.shopId || raw.links?.shopId);
        const hasDialogue = Boolean(raw.dialogueId || raw.links?.dialogueId);
        const isBeast = raw.engine === 'beast';
        const roleLabel = raw.npcRole || (hasShop ? 'Comerciante' : (hasDialogue ? 'Diálogo & Missão' : (isBeast ? 'Criatura' : 'Personagem')));
        const matchedSpec = resolveAreaFromConfigMaps(areaId, { x: px, y: py, z: Number.isFinite(pz) ? pz : 0 });
        byId.set(npcId, {
            id: `npc:${npcId}`,
            npcId,
            category: 'npc',
            icon: raw.icon || (hasShop ? 'shop' : (hasDialogue ? 'quest' : 'npc')),
            npcRole: roleLabel,
            shopId: raw.shopId || raw.links?.shopId || null,
            dialogueId: raw.dialogueId || raw.links?.dialogueId || null,
            color: raw.color || (hasShop ? '#5eead4' : (hasDialogue ? '#fbbf24' : (isBeast ? '#a3e635' : '#7dd3fc'))),
            label: String(raw.label || raw.name || npcId),
            description: String(raw.description || (raw.title ? `${raw.title} · ${roleLabel}` : roleLabel)),
            areaId,
            mapId: raw.mapId || matchedSpec?.id || 'overland',
            position: {
                x: Math.round(px * 100) / 100,
                y: Math.round(py * 100) / 100,
                z: Number.isFinite(pz) ? Math.round(pz * 100) / 100 : 0,
            },
            priority: Number(raw.priority) || (hasDialogue ? 58 : (hasShop ? 54 : 46)),
        });
    };

    for (const sNpc of (worldMapState.npcs || [])) pushNpc(sNpc);
    for (const nNpc of (publicNpcNametags || [])) {
        const cleanId = String(nNpc?.npcId || '');
        if (!cleanId || byId.has(cleanId)) continue;
        pushNpc(nNpc);
    }
    return [...byId.values()];
}

function collectRadarBlips() {
    const list = [];
    const discoveredSet = new Set(Array.isArray(worldMapState.discoveredNodeIds) ? worldMapState.discoveredNodeIds.map((id) => String(id)) : []);
    for (const c of worldMapState.custom || []) {
        if (!c?.position) continue;
        if (c.category === 'nodes' || c.category === 'lifeskill') {
            if (c.requiresDiscovery && !c.alwaysVisible) {
                const key = String(c.nodeId || c.id || '').trim();
                if (!key || !discoveredSet.has(key)) continue;
            }
        }
        list.push(c);
    }
    for (const l of worldMapState.locations || []) {
        if (l?.position && l.category !== 'location') list.push(l);
        else if (l?.position && String(l.id || '').startsWith('loc:interact:')) list.push(l);
    }
    for (const n of collectNpcMapBlips()) {
        list.push(n);
    }
    if (worldMapState.waypoint?.position) {
        list.push({
            id: '__waypoint__',
            ...worldMapState.waypoint,
            category: 'waypoint',
            icon: 'waypoint',
            color: '#e879f9',
            label: String(worldMapState.waypoint.label || 'Marcador').trim() || 'Marcador',
        });
    }
    return list;
}

function buildWorldMapQuestBlips() {
    if (worldMapConfig.showQuests === false || !hudQuests) return [];
    const list = [];
    const markers = Array.isArray(hudQuests.questMarkers) ? hudQuests.questMarkers : [];
    for (const m of markers) {
        if (!m?.position) continue;
        list.push({
            id: `quest:${String(m.id || list.length)}`,
            category: 'quest',
            icon: 'quest',
            color: m.primary ? '#f5c451' : '#eab308',
            label: String(m.label || hudQuests.activeQuest?.title || 'Missão Ativa'),
            description: String(m.subtitle || hudQuests.activeQuest?.objective || ''),
            areaId: String(m.areaId || 'Overland'),
            position: m.position,
            priority: m.primary ? 95 : 80,
        });
    }
    if (list.length === 0 && hudQuests.activeTarget?.position) {
        list.push({
            id: `quest:${String(hudQuests.activeTarget.id || 'active')}`,
            category: 'quest',
            icon: 'quest',
            color: '#f5c451',
            label: String(hudQuests.activeTarget.label || hudQuests.activeQuest?.title || 'Missão Ativa'),
            description: String(hudQuests.activeQuest?.objective || ''),
            areaId: String(hudQuests.activeTarget.areaId || 'Overland'),
            position: hudQuests.activeTarget.position,
            priority: 95,
        });
    }
    return list;
}

function buildWorldMapSnapshot() {
    let playerPos = null;
    try {
        playerPos = typeof LocalPlayer?.getPosition === 'function' ? LocalPlayer.getPosition() : null;
    } catch (_) { }
    let playerAreaId = 'Overland';
    let playerMapPath = '';
    let minimapState = null;
    try {
        const ms = typeof Minimap?.state === 'function' ? Minimap.state() : null;
        minimapState = ms || null;
        const loc = typeof LocalPlayer?.location === 'function' ? LocalPlayer.location() : null;
        playerMapPath = String(loc?.map || loc?.level || '');
        playerAreaId = resolveEffectiveAreaId(minimapState, loc, playerPos);
    } catch (_) { }
    const playerYaw = readLocalCameraYaw();
    return {
        config: worldMapConfig,
        worldMaps: worldMapsConfig,
        isStaff: Boolean(worldMapState.isStaff),
        playerHouse: currentHouseTheme || 'gryffindor',
        playerAreaId,
        playerMapPath,
        playerPos,
        playerYaw,
        minimapState,
        quests: buildWorldMapQuestBlips(),
        custom: worldMapState.custom || [],
        locations: worldMapState.locations || [],
        npcs: collectNpcMapBlips(),
        native: collectNativeMapIcons(playerAreaId),
        players: worldMapState.players || [],
        zones: worldMapState.zones || [],
        waypoint: worldMapState.waypoint || null,
        discoveredNodeIds: worldMapState.discoveredNodeIds || [],
    };
}

function stopWorldMapPoll() {
    if (worldMapPollTimer) {
        clearInterval(worldMapPollTimer);
        worldMapPollTimer = null;
    }
}

function clearGringottesReadyWatchdog() {
    if (gringottesReadyWatchdog !== null) {
        try { clearTimeout(gringottesReadyWatchdog); } catch (_) { }
        gringottesReadyWatchdog = null;
    }
}

function releaseGringottesLease() {
    try {
        if (typeof gringottesLease === 'function') gringottesLease();
        else gringottesLease?.release?.();
    } catch (_) { }
    gringottesLease = null;
}

function ensureGringottesView() {
    if (gringottesView >= 0) return true;
    gringottesView = Web.createView(GRINGOTTES_URL, { visible: false, focus: false, zIndex: 218 });
    if (gringottesView < 0) return false;

    const toJson = (raw) => (typeof raw === 'string' ? raw : JSON.stringify(raw || {}));

    Web.on(gringottesView, 'gringottes:ready', () => {
        clearGringottesReadyWatchdog();
        gringottesReady = true;
        try { Web.emit(gringottesView, 'viccs:ui:theme', { house: currentHouseTheme }); } catch (_) { }
        if (pendingGringottesOpen !== null) {
            const openPayload = pendingGringottesOpen;
            pendingGringottesOpen = null;
            openGringottesOverlay(openPayload);
        } else if (pendingGringottesState !== null) {
            const st = pendingGringottesState;
            pendingGringottesState = null;
            try { Web.emit(gringottesView, 'viccs:gringottes:state', st); } catch (_) { }
        }
    });
    Web.on(gringottesView, 'gringottes:close', () => {
        closeGringottesOverlay(true);
    });
    Web.on(gringottesView, 'gringottes:openAccount', (raw) => {
        Events.emitServer('viccs:gringottes:openAccount', toJson(raw));
    });
    Web.on(gringottesView, 'gringottes:getState', (raw) => {
        Events.emitServer('viccs:gringottes:getState', toJson(raw));
    });
    Web.on(gringottesView, 'gringottes:deposit', (raw) => {
        Events.emitServer('viccs:gringottes:deposit', toJson(raw));
    });
    Web.on(gringottesView, 'gringottes:withdraw', (raw) => {
        Events.emitServer('viccs:gringottes:withdraw', toJson(raw));
    });
    Web.on(gringottesView, 'gringottes:buyExpansion', (raw) => {
        Events.emitServer('viccs:gringottes:buyExpansion', toJson(raw));
    });

    return true;
}

function openGringottesOverlay(payload = {}) {
    if (!ensureGringottesView()) {
        clearGringottesReadyWatchdog();
        pendingGringottesOpen = null;
        notifyClient('Não foi possível abrir o cofre de Gringottes agora. Tente novamente.', 'warning', 'Gringottes');
        return;
    }
    if (!gringottesReady) {
        pendingGringottesOpen = payload;
        clearGringottesReadyWatchdog();
        gringottesReadyWatchdog = setTimeout(() => {
            gringottesReadyWatchdog = null;
            if (gringottesReady) return;
            pendingGringottesOpen = null;
            gringottesOpen = false;
            releaseGringottesLease();
            setBookHudHidden(false);
            setMenuNametagSuppressed('gringottes', false);
            setEscapeSwallowed(false);
            if (gringottesView >= 0) {
                try { Web.focusView(gringottesView, false); } catch (_) { }
                try { Web.hideView(gringottesView); } catch (_) { }
            }
            notifyClient('Não foi possível abrir o cofre de Gringottes agora. Tente novamente.', 'warning', 'Gringottes');
        }, 3500);
        return;
    }
    clearGringottesReadyWatchdog();
    pendingGringottesOpen = null;
    setNativePauseSuppressed(true);
    setEscapeSwallowed(true);
    closeEyeOverlay();
    closeBookOverlay(true);
    closeWorldMapOverlay();
    closeParchment();
    closeMarketOverlay(false);
    if (!gringottesOpen) {
        try {
            gringottesLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'gringottes' });
            setMenuNametagSuppressed('gringottes', true);
            setBookHudHidden(true);
            Web.showView(gringottesView);
            Web.focusView(gringottesView, true);
            gringottesOpen = true;
            try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-ui:gringottes', open: true })); } catch (_) { }
        } catch (_) {
            releaseGringottesLease();
            gringottesOpen = false;
            setMenuNametagSuppressed('gringottes', false);
            setBookHudHidden(false);
            setEscapeSwallowed(false);
            if (gringottesView >= 0) {
                try { Web.focusView(gringottesView, false); } catch (_) { }
                try { Web.hideView(gringottesView); } catch (_) { }
            }
            notifyClient('Não foi possível abrir o cofre de Gringottes agora. Tente novamente.', 'warning', 'Gringottes');
            return;
        }
    }
    try { Web.emit(gringottesView, 'viccs:gringottes:open', payload || {}); } catch (_) { }
}

function closeGringottesOverlay(emitServer = false) {
    clearGringottesReadyWatchdog();
    pendingGringottesOpen = null;
    const wasOpen = gringottesOpen;
    if (gringottesView >= 0) {
        try { Web.focusView(gringottesView, false); } catch (_) { }
        try { Web.emit(gringottesView, 'viccs:gringottes:close', {}); } catch (_) { }
        try { Web.hideView(gringottesView); } catch (_) { }
    }
    if (wasOpen) {
        gringottesOpen = false;
        releaseGringottesLease();
        setMenuNametagSuppressed('gringottes', false);
        setEscapeSwallowed(false);
        setBookHudHidden(false);
        setNativePauseSuppressed(true);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-ui:gringottes', open: false })); } catch (_) { }
        try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-ui:gringottes' })); } catch (_) { }
        pushHudUpdate();
    }
    if (emitServer && wasOpen) {
        try { Events.emitServer('viccs:gringottes:close', '{}'); } catch (_) { }
    }
}

Events.on('viccs:gringottes:open', (raw) => {
    openGringottesOverlay(parseJsonSafe(raw, {}));
});

Events.on('viccs:gringottes:state', (raw) => {
    const payload = parseJsonSafe(raw, {});
    if (gringottesView >= 0 && gringottesReady) {
        try { Web.emit(gringottesView, 'viccs:gringottes:state', payload); } catch (_) { }
    } else {
        pendingGringottesState = payload;
    }
});

Events.on('viccs:gringottes:result', (raw) => {
    const payload = parseJsonSafe(raw, {});
    if (gringottesView >= 0 && gringottesReady) {
        try { Web.emit(gringottesView, 'viccs:gringottes:result', payload); } catch (_) { }
    }
});

Events.on('viccs:gringottes:close', () => {
    closeGringottesOverlay(false);
});

function clearMarketReadyWatchdog() {
    if (marketReadyWatchdog !== null) {
        try { clearTimeout(marketReadyWatchdog); } catch (_) { }
        marketReadyWatchdog = null;
    }
}

function releaseMarketLease() {
    try {
        if (typeof marketLease === 'function') marketLease();
        else marketLease?.release?.();
    } catch (_) { }
    marketLease = null;
}

function ensureMarketView() {
    if (marketView >= 0) return true;
    marketView = Web.createView(MARKET_URL, { visible: false, focus: false, zIndex: 219 });
    if (marketView < 0) return false;

    const toJson = (raw) => (typeof raw === 'string' ? raw : JSON.stringify(raw || {}));

    Web.on(marketView, 'market:ready', () => {
        clearMarketReadyWatchdog();
        marketReady = true;
        try { Web.emit(marketView, 'viccs:ui:theme', { house: currentHouseTheme }); } catch (_) { }
        if (pendingMarketOpen !== null) {
            const openPayload = pendingMarketOpen;
            pendingMarketOpen = null;
            openMarketOverlay(openPayload);
        } else if (pendingMarketState !== null) {
            const st = pendingMarketState;
            pendingMarketState = null;
            try { Web.emit(marketView, 'viccs:market:state', st); } catch (_) { }
        }
    });
    Web.on(marketView, 'market:close', () => {
        closeMarketOverlay(true);
    });
    Web.on(marketView, 'market:getState', (raw) => {
        Events.emitServer('viccs:market:getState', toJson(raw));
    });
    Web.on(marketView, 'market:createListing', (raw) => {
        Events.emitServer('viccs:market:createListing', toJson(raw));
    });
    Web.on(marketView, 'market:buyListing', (raw) => {
        Events.emitServer('viccs:market:buyListing', toJson(raw));
    });
    Web.on(marketView, 'market:cancelListing', (raw) => {
        Events.emitServer('viccs:market:cancelListing', toJson(raw));
    });
    Web.on(marketView, 'market:claimDelivery', (raw) => {
        Events.emitServer('viccs:market:claimDelivery', toJson(raw));
    });
    Web.on(marketView, 'market:priceDiscovery', (raw) => {
        Events.emitServer('viccs:market:priceDiscovery', toJson(raw));
    });

    return true;
}

function openMarketOverlay(payload = {}) {
    if (!ensureMarketView()) {
        clearMarketReadyWatchdog();
        pendingMarketOpen = null;
        notifyClient('Não foi possível abrir o Mercado Bruxo agora. Tente novamente.', 'warning', 'Mercado');
        return;
    }
    if (!marketReady) {
        pendingMarketOpen = payload;
        clearMarketReadyWatchdog();
        marketReadyWatchdog = setTimeout(() => {
            marketReadyWatchdog = null;
            if (marketReady) return;
            pendingMarketOpen = null;
            marketOpen = false;
            releaseMarketLease();
            setBookHudHidden(false);
            setMenuNametagSuppressed('market', false);
            setEscapeSwallowed(false);
            if (marketView >= 0) {
                try { Web.focusView(marketView, false); } catch (_) { }
                try { Web.hideView(marketView); } catch (_) { }
            }
            notifyClient('Não foi possível abrir o Mercado Bruxo agora. Tente novamente.', 'warning', 'Mercado');
        }, 3500);
        return;
    }
    clearMarketReadyWatchdog();
    pendingMarketOpen = null;
    setNativePauseSuppressed(true);
    setEscapeSwallowed(true);
    closeEyeOverlay();
    closeBookOverlay(true);
    closeWorldMapOverlay();
    closeParchment();
    closeGringottesOverlay(false);
    if (!marketOpen) {
        try {
            marketLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'market' });
            setMenuNametagSuppressed('market', true);
            setBookHudHidden(true);
            Web.showView(marketView);
            Web.focusView(marketView, true);
            marketOpen = true;
            try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-ui:market', open: true })); } catch (_) { }
        } catch (_) {
            releaseMarketLease();
            marketOpen = false;
            setMenuNametagSuppressed('market', false);
            setBookHudHidden(false);
            setEscapeSwallowed(false);
            if (marketView >= 0) {
                try { Web.focusView(marketView, false); } catch (_) { }
                try { Web.hideView(marketView); } catch (_) { }
            }
            notifyClient('Não foi possível abrir o Mercado Bruxo agora. Tente novamente.', 'warning', 'Mercado');
            return;
        }
    }
    try { Web.emit(marketView, 'viccs:market:open', payload || {}); } catch (_) { }
}

function closeMarketOverlay(emitServer = false) {
    clearMarketReadyWatchdog();
    pendingMarketOpen = null;
    const wasOpen = marketOpen;
    if (marketView >= 0) {
        try { Web.focusView(marketView, false); } catch (_) { }
        try { Web.emit(marketView, 'viccs:market:close', {}); } catch (_) { }
        try { Web.hideView(marketView); } catch (_) { }
    }
    if (wasOpen) {
        marketOpen = false;
        releaseMarketLease();
        setMenuNametagSuppressed('market', false);
        setEscapeSwallowed(false);
        setBookHudHidden(false);
        setNativePauseSuppressed(true);
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-ui:market', open: false })); } catch (_) { }
        try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-ui:market' })); } catch (_) { }
        pushHudUpdate();
    }
    if (emitServer && wasOpen) {
        try { Events.emitServer('viccs:market:close', '{}'); } catch (_) { }
    }
}

Events.on('viccs:market:open', (raw) => {
    openMarketOverlay(parseJsonSafe(raw, {}));
});

Events.on('viccs:market:state', (raw) => {
    const payload = parseJsonSafe(raw, {});
    if (marketView >= 0 && marketReady) {
        try { Web.emit(marketView, 'viccs:market:state', payload); } catch (_) { }
    } else {
        pendingMarketState = payload;
    }
});

Events.on('viccs:market:result', (raw) => {
    const payload = parseJsonSafe(raw, {});
    if (marketView >= 0 && marketReady) {
        try { Web.emit(marketView, 'viccs:market:result', payload); } catch (_) { }
    }
});

Events.on('viccs:market:priceDiscovery', (raw) => {
    const payload = parseJsonSafe(raw, {});
    if (marketView >= 0 && marketReady) {
        try { Web.emit(marketView, 'viccs:market:priceDiscovery', payload); } catch (_) { }
    }
});

Events.on('viccs:market:close', () => {
    closeMarketOverlay(false);
});

function ensureWorldMapView() {
    if (worldMapView >= 0) return true;
    worldMapView = Web.createView(WORLDMAP_URL, { visible: false, focus: false, zIndex: 218 });
    if (worldMapView < 0) return false;

    Web.on(worldMapView, 'viccs:ui:worldmap:ready', () => {
        worldMapReady = true;
        if (pendingWorldMapOpen) {
            pendingWorldMapOpen = false;
            openWorldMapOverlay();
        }
    });
    Web.on(worldMapView, 'viccs:ui:worldmap:close', () => {
        closeWorldMapOverlay();
    });
    Web.on(worldMapView, 'viccs:ui:worldmap:waypoint:set', (raw) => {
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        const parsed = parseJsonSafe(payload, null);
        if (parsed?.position) {
            worldMapState.waypoint = parsed;
            pushHudUpdate();
        }
        Events.emitServer('viccs:ui:worldmap:waypoint:set', payload);
    });
    Web.on(worldMapView, 'viccs:ui:worldmap:waypoint:clear', () => {
        worldMapState.waypoint = null;
        pushHudUpdate();
        Events.emitServer('viccs:ui:worldmap:waypoint:clear', '{}');
    });
    Web.on(worldMapView, 'viccs:ui:worldmap:staffTeleport', (raw) => {
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        closeWorldMapOverlay();
        Events.emitServer('viccs:ui:worldmap:staffTeleport', payload);
    });

    return true;
}

function openWorldMapOverlay() {
    if (worldMapConfig.enabled === false || nativeSettingsBypass) return;
    if (readNativeMapProbe().directOpen || nativeMapSessionActive) {
        closeNativeWorldMap();
    }
    setNativePauseSuppressed(true);
    setMapScreenKeySwallowed(true);
    setEscapeSwallowed(true);
    closeEyeOverlay();
    closeBookOverlay(true);
    closeParchment();
    if (!ensureWorldMapView() || !worldMapReady) {
        pendingWorldMapOpen = true;
        return;
    }
    pendingWorldMapOpen = false;
    if (!worldMapOpen) {
        worldMapLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'worldmap' });
        setMenuNametagSuppressed('worldmap', true);
        setBookHudHidden(true);
        Web.showView(worldMapView);
        Web.focusView(worldMapView);
        worldMapOpen = true;
    }
    Web.emit(worldMapView, 'viccs:ui:worldmap:open', buildWorldMapSnapshot());
    Events.emitServer('viccs:ui:worldmap:request', '{}');

    stopWorldMapPoll();
    worldMapPollTimer = setInterval(() => {
        if (!worldMapOpen || worldMapView < 0) return stopWorldMapPoll();
        Events.emitServer('viccs:ui:worldmap:players:request', '{}');
        Web.emit(worldMapView, 'viccs:ui:worldmap:update', buildWorldMapSnapshot());
    }, 1200);
}

function closeWorldMapOverlay() {
    pendingWorldMapOpen = false;
    stopWorldMapPoll();
    worldMapCloseGraceUntil = Date.now() + 450;
    if (worldMapView >= 0) {
        try { Web.focusView(worldMapView, false); } catch (_) { }
        try { Web.emit(worldMapView, 'viccs:ui:worldmap:close', {}); } catch (_) { }
        try { Web.hideView(worldMapView); } catch (_) { }
    }
    if (worldMapOpen) {
        worldMapOpen = false;
        try { worldMapLease?.release?.(); } catch (_) { }
        worldMapLease = null;
        setMenuNametagSuppressed('worldmap', false);
        setBookHudHidden(false);
        setNativePauseSuppressed(true);
        if (readNativeMapProbe().directOpen) {
            closeNativeWorldMap();
        }
        pushHudUpdate();
    }
}

function toggleWorldMapOverlay() {
    if (Date.now() < worldMapCloseGraceUntil && !worldMapOpen) return;
    if (worldMapOpen) {
        closeWorldMapOverlay();
    } else {
        openWorldMapOverlay();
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
        if (String(parsed?.action || '').trim() === 'open-keybinds') {
            openKeybindsPanel();
            return;
        }
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:ui:book:action', payload);
    });

    Web.on(bookView, 'hub:openDestination', (raw) => {
        const parsed = parseJsonSafe(raw, {});
        if (String(parsed?.destinationId || '').trim().toLowerCase() === 'keybinds') {
            openKeybindsPanel();
            return;
        }
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:ui:hub:openDestination', payload);
    });

    Web.on(bookView, 'hub:reportProblem', (raw) => {
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:ui:hub:reportProblem', payload);
    });

    Web.on(bookView, 'system:prefs:save', (raw) => {
        const payload = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
        Events.emitServer('viccs:ui:system:prefs:save', payload);
    });

    Web.on(bookView, 'voice:state:request', () => { Events.emit('viccs:voice:tab:request', '{}'); });
    Web.on(bookView, 'voice:mic:select', (raw) => {
        Events.emit('viccs:voice:tab:setDevice', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
    });
    Web.on(bookView, 'voice:ptt:set', (raw) => {
        Events.emit('viccs:voice:tab:setPttKey', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
    });
    Web.on(bookView, 'voice:ptt:capturing', (raw) => {
        Events.emit('viccs:voice:tab:pttCapturing', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
    });
    Web.on(bookView, 'voice:ptt:clearError', () => {
        Events.emit('viccs:voice:tab:clearPttError', '{}');
    });
    Web.on(bookView, 'voice:mic:test', (raw) => {
        Events.emit('viccs:voice:tab:micTest', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
    });
    Web.on(bookView, 'voice:calibrate:start', (raw) => {
        Events.emit('viccs:voice:tab:calibrateStart', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
    });
    Web.on(bookView, 'voice:calibrate:stop', (raw) => {
        Events.emit('viccs:voice:tab:calibrateStop', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
    });
    Web.on(bookView, 'voice:calibrate:reset', (raw) => {
        Events.emit('viccs:voice:tab:calibrateReset', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
    });
    Web.on(bookView, 'voice:tab:visibility', (raw) => {
        Events.emit('viccs:voice:tab:visibility', typeof raw === 'string' ? raw : JSON.stringify(raw || {}));
    });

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
    closeWorldMapOverlay();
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
        let acquired = null;
        try {
            acquired = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'player-book' });
            bookLease = acquired;
            Web.emit(bookView, 'viccs:ui:book:open', data || {});
            setBookHudHidden(true);
            Web.showView(bookView);
            Web.focusView(bookView);
            bookOpen = true;
            try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'book', open: true })); } catch (_) { }
            pushHudUpdate();
        } catch (err) {
            try { Web.focusView(bookView, false); } catch (_) { }
            try { Web.hideView(bookView); } catch (_) { }
            try { acquired?.release?.(); } catch (_) { }
            if (bookLease === acquired) bookLease = null;
            bookOpen = false;
            setBookHudHidden(false);
            throw err;
        }
        return;
    }
    Web.emit(bookView, 'viccs:ui:book:open', data || {});
}

function closeBookOverlay(notifyServer = false) {
    clearBookPendingTimer();
    pendingBook = null;
    const wasOpen = bookOpen;
    try {
        try { Events.emit('viccs:voice:tab:visibility', JSON.stringify({ open: false })); } catch (_) { }
        releaseAvatarPreview('book');
        if (bookView >= 0) {
            try { Web.focusView(bookView, false); } catch (_) { }
            try { Web.emit(bookView, 'viccs:ui:book:close', {}); } catch (_) { }
            try { Web.hideView(bookView); } catch (_) { }
        }
    } finally {
        const lease = bookLease;
        bookLease = null;
        bookOpen = false;
        try { lease?.release?.(); } catch (_) { }
        setBookHudHidden(false);
        if (wasOpen) {
            externalOverlayGraceUntil = Math.max(externalOverlayGraceUntil, Date.now() + 450);
            try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'book', open: false })); } catch (_) { }
            try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'book' })); } catch (_) { }
            pushHudUpdate();
            if (notifyServer) {
                Events.emitServer('viccs:ui:book:closed', '{}');
            }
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
function isRadialContextBlocked() {
    if (!radialEnabled || !hudConfig.enabled || !hudMeta.hasCharacter) return true;
    if (eyeOpen || bookOpen || parchmentFocused || worldMapOpen || hudEditorOpen || nativeSettingsBypass || logoutRitualActive) return true;
    if (isNativeMapOpen()) return true;
    if (activeExternalOverlays.size > 0) return true;
    try {
        if (typeof Chat !== 'undefined' && typeof Chat.isOpen === 'function' && Chat.isOpen()) return true;
    } catch (_) {}
    if (Hmp?.input?.controls?.held?.() && !radialCtrl?.isOpen?.()) return true;
    return false;
}

function getRadialController() {
    if (radialCtrl) return radialCtrl;
    const mod = (typeof ViccsRadialController !== 'undefined' ? ViccsRadialController : null)
        || (typeof globalThis !== 'undefined' ? globalThis.ViccsRadialController : null);
    if (!mod || typeof mod.createRadialController !== 'function') return null;

    radialCtrl = mod.createRadialController({
        canOpen: () => !isRadialContextBlocked(),
        readFixedState: () => {
            const liveWand = readLocalWandEquippedSafe();
            const broomGlobal = typeof Broom !== 'undefined' ? Broom : null;
            const flyingGlobal = typeof FlyingMount !== 'undefined' ? FlyingMount : null;
            const groundGlobal = typeof GroundMount !== 'undefined' ? GroundMount : null;
            return {
                wandEquipped: typeof liveWand === 'boolean' ? liveWand : Boolean(lastKnownWandEquipped),
                wandManaLocked: Boolean(wandManaLocked),
                broom: mod.readNativeBroomState(broomGlobal),
                mount: mod.readNativeMountState(flyingGlobal, groundGlobal),
            };
        },
        onRequestState: () => {
            try { Events.emitServer('viccs:radial:request', '{}'); } catch (_) {}
        },
        onRequestUse: (slot) => {
            releaseRadialFocusAndLease();
            if (slot === 1) {
                const res = mod.executeLocalFixedSlot(1, { toggleWand: () => toggleLocalWandEquipped() });
                try { Events.emitServer('viccs:radial:use', JSON.stringify({ slot: 1, clientApplied: true, ok: res.ok })); } catch (_) {}
                return;
            }
            if (slot === 2) {
                const res = mod.executeLocalFixedSlot(2, { broom: typeof Broom !== 'undefined' ? Broom : null });
                if (!res.ok && res.message) notifyClient(res.message, 'warning');
                try { Events.emitServer('viccs:radial:use', JSON.stringify({ slot: 2, clientApplied: true, ok: res.ok, reason: res.reason })); } catch (_) {}
                return;
            }
            if (slot === 3) {
                const res = mod.executeLocalFixedSlot(3, {
                    flyingMount: typeof FlyingMount !== 'undefined' ? FlyingMount : null,
                    groundMount: typeof GroundMount !== 'undefined' ? GroundMount : null,
                });
                if (!res.ok && res.message) notifyClient(res.message, 'warning');
                try { Events.emitServer('viccs:radial:use', JSON.stringify({ slot: 3, clientApplied: true, ok: res.ok, reason: res.reason })); } catch (_) {}
                return;
            }
            try { Events.emitServer('viccs:radial:use', JSON.stringify({ slot })); } catch (_) {}
        },
        onCancel: () => {
            releaseRadialFocusAndLease();
        },
        onStateChange: (snap) => {
            if (radialView >= 0 && radialReady) {
                try {
                    Web.emit(radialView, 'viccs:radial:ui:state', snap);
                    if (snap.open) {
                        Web.showView(radialView);
                        Web.focusView(radialView, true);
                    } else {
                        Web.focusView(radialView, false);
                        Web.hideView(radialView);
                    }
                } catch (_) {}
            }
        },
    });
    return radialCtrl;
}

function releaseRadialFocusAndLease() {
    radialKeyHeld = false;
    if (radialView >= 0) {
        try { Web.focusView(radialView, false); } catch (_) {}
        try { Web.hideView(radialView); } catch (_) {}
    }
    if (radialLease) {
        try { radialLease.release(); } catch (_) {}
        radialLease = null;
    }
}

function ensureRadialView() {
    if (radialView >= 0) return true;
    radialView = Web.createView(RADIAL_URL, {
        visible: false,
        focus: false,
        zIndex: 225,
    });
    if (radialView < 0) return false;
    Web.on(radialView, 'viccs:radial:ui:ready', () => {
        radialReady = true;
        const ctrl = getRadialController();
        if (ctrl && ctrl.isOpen()) {
            try { Web.emit(radialView, 'viccs:radial:ui:state', ctrl.snapshot()); } catch (_) {}
        }
    });
    Web.on(radialView, 'viccs:radial:ui:hover', (raw) => {
        const d = parseJsonSafe(raw, {});
        getRadialController()?.setSelectedSlot(d.slot ?? null);
    });
    Web.on(radialView, 'viccs:radial:ui:release', (raw) => {
        const d = parseJsonSafe(raw, {});
        const ctrl = getRadialController();
        if (!ctrl || !ctrl.isOpen()) return;
        if (d.slot !== undefined) ctrl.setSelectedSlot(d.slot);
        ctrl.release();
    });
    Web.on(radialView, 'viccs:radial:ui:cancel', (raw) => {
        const d = parseJsonSafe(raw, {});
        getRadialController()?.cancel(String(d.reason || 'ui_cancel'));
    });
    Web.on(radialView, 'viccs:radial:ui:select', (raw) => {
        const d = parseJsonSafe(raw, {});
        getRadialController()?.selectByNumber(d.slot);
    });
    return true;
}

function openRadialMenu() {
    if (!ensureRadialView()) return false;
    const ctrl = getRadialController();
    if (!ctrl) return false;
    if (!ctrl.open()) return false;
    radialKeyHeld = true;
    // NOTA (limite do binário ArcaneMPClient.dll 1.20.0):
    // Não adquirimos Hmp.input.controls.acquire() (Game.lockControls(true)) para não
    // travar globalmente controles/nametags nem criar lease dupla.
    // O cursor é exibido exclusivamente por Web.focusView(radialView, true).
    // Ressalva honesta: o runtime não expõe SetInputMode_GameAndUI / foco só-mouse.
    return true;
}

function closeRadialMenu(reason = 'close') {
    const ctrl = getRadialController();
    if (ctrl && ctrl.isOpen()) {
        ctrl.cancel(reason);
    } else {
        releaseRadialFocusAndLease();
    }
}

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

        // Alt+E (AutoSeason parity): exibe data/estação do servidor e solicita refresh autoritativo
        const calRefreshDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'calendar-alt-e-refresh',
            key: 'e',
            state: 'down',
            priority: 62,
            when: () => eyeOpen && !bookOpen && !parchmentFocused && !nativeSettingsBypass && !Hmp.input.controls.held(),
            handler: () => {
                try { Events.emitServer('viccs:calendar:refresh', '{}'); } catch (_) { }
                if (lastCalendarState && hudView >= 0 && hudReady) {
                    try { Web.emit(hudView, 'viccs:hud:calendar', { ...lastCalendarState, forcePulse: true }); } catch (_) { }
                }
            },
        });
        if (typeof calRefreshDispose === 'function') shortcutDisposers.push(calRefreshDispose);
    }

    const mapOpenDispose = Hmp.input.shortcuts.register({
        resource: 'viccs-ui',
        id: 'native-world-map-open',
        key: 'm',
        state: 'down',
        priority: 35,
        when: () => bookConfig.enabled && !isCustomWorldMapActive() && !eyeOpen && !bookOpen && !parchmentFocused && !nativeSettingsBypass && !Hmp.input.controls.held(),
        handler: () => {
            if (isCustomWorldMapActive()) return;
            tryOpenNativeWorldMap();
        },
    });
    if (typeof mapOpenDispose === 'function') shortcutDisposers.push(mapOpenDispose);

    const dropPickupDispose = Hmp.input.shortcuts.register({
        resource: 'viccs-ui',
        id: 'world-drop-pickup-f',
        key: 'f',
        state: 'down',
        priority: 32,
        when: () => (
            !eyeOpen
            && !eyeHoldPressed
            && !isEyeHoldKeyPhysicallyDown()
            && !bookOpen
            && !parchmentFocused
            && !worldMapOpen
            && !gringottesOpen
            && !marketOpen
            && !keybindsOpen
            && !hudEditorOpen
            && !nativeSettingsBypass
            && activeExternalOverlays.size === 0
            && !Hmp.input.controls.held()
            && Boolean(findNearestWorldDropForPickup(450))
        ),
        handler: () => {
            const now = Date.now();
            if ((now - lastWorldDropPickupAt) < 220) return;
            const drop = findNearestWorldDropForPickup(450);
            if (!drop || !drop.id) return;
            lastWorldDropPickupAt = now;
            try {
                Events.emitServer('viccs:worldDrops:pickup', JSON.stringify({ dropId: drop.id }));
            } catch (_) { }
        },
    });
    if (typeof dropPickupDispose === 'function') shortcutDisposers.push(dropPickupDispose);

    syncStandaloneInteractPrompt();

    if (bookConfig.enabled) {
        if (!nativeSettingsBypass) {
            const escCloseMapDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'native-world-map-close-esc',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 72,
                when: () => bookConfig.enabled && !isCustomWorldMapActive() && !eyeOpen && !bookOpen && !parchmentFocused && !hudEditorOpen && !nativeSettingsBypass && isNativeMapOpenOrPending() && !Hmp.input.controls.held(),
                handler: () => closeNativeWorldMap(),
            });
            if (typeof escCloseMapDispose === 'function') shortcutDisposers.push(escCloseMapDispose);

            const escOpenBookDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'player-book-open',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 40,
                when: () => (
                    bookConfig.enabled
                    && !eyeOpen
                    && !worldMapOpen
                    && !gringottesOpen
                    && !marketOpen
                    && !parchmentFocused
                    && !nativeSettingsBypass
                    && !isNativeMapOpenOrPending()
                    && activeExternalOverlays.size === 0
                    && Date.now() >= externalOverlayGraceUntil
                    && Date.now() >= nativeMenuPendingUntil
                    && Date.now() >= nativeMapCloseGraceUntil
                    && Date.now() >= worldMapCloseGraceUntil
                    && !Hmp.input.controls.held()
                ),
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

            const escCloseGringottesDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'gringottes-close-esc',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 74,
                when: () => gringottesOpen,
                handler: () => closeGringottesOverlay(true),
            });
            if (typeof escCloseGringottesDispose === 'function') shortcutDisposers.push(escCloseGringottesDispose);

            const escCloseMarketDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'market-close-esc',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 75,
                when: () => marketOpen,
                handler: () => closeMarketOverlay(true),
            });
            if (typeof escCloseMarketDispose === 'function') shortcutDisposers.push(escCloseMarketDispose);

            const escCloseWorldMapDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'worldmap-close-esc',
                key: bookConfig.key || 'escape',
                state: 'down',
                priority: 72,
                when: () => worldMapOpen,
                handler: () => closeWorldMapOverlay(),
            });
            if (typeof escCloseWorldMapDispose === 'function') shortcutDisposers.push(escCloseWorldMapDispose);

            if (worldMapConfig.enabled !== false && !nativeSettingsBypass) {
                setMapScreenKeySwallowed(true);
                const mapKey = String(worldMapConfig.key || 'm').trim().toLowerCase() || 'm';
                const worldMapToggleDispose = Hmp.input.shortcuts.register({
                    resource: 'viccs-ui',
                    id: 'worldmap-toggle',
                    key: mapKey,
                    state: 'down',
                    priority: 80,
                    when: () => {
                        if (worldMapOpen) return true;
                        if (Date.now() < worldMapCloseGraceUntil) return false;
                        return worldMapConfig.enabled !== false
                            && !nativeSettingsBypass
                            && !eyeOpen
                            && !bookOpen
                            && !gringottesOpen
                            && !marketOpen
                            && !parchmentFocused
                            && !hudEditorOpen
                            && !Hmp.input.controls.held();
                    },
                    handler: () => toggleWorldMapOverlay(),
                });
                if (typeof worldMapToggleDispose === 'function') shortcutDisposers.push(worldMapToggleDispose);
            } else {
                setMapScreenKeySwallowed(false);
            }

            const escCancelLogoutDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'logout-ritual-cancel',
                key: 'escape',
                state: 'down',
                priority: 960,
                when: () => logoutRitualActive && !logoutRitualCompleting,
                handler: () => cancelLogoutRitual('Desconexão cancelada pelo jogador (ESC).'),
            });
            if (typeof escCancelLogoutDispose === 'function') shortcutDisposers.push(escCancelLogoutDispose);
        }
    }

    const standKeys = Array.isArray(seatingConfig.standKeys) && seatingConfig.standKeys.length
        ? seatingConfig.standKeys
        : ['space', 'w'];
    for (const rawKey of standKeys) {
        const standKey = String(rawKey || '').trim().toLowerCase();
        if (!standKey) continue;
        const standDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: `seating-stand-${standKey}`,
            key: standKey,
            state: 'down',
            priority: 120,
            when: () => {
                if (!activeSeatingState || isSeatingStandBlockedByUi()) return false;
                const g = Math.max(0, Math.min(400, Number(seatingConfig.standGraceMs ?? 200)));
                return (Date.now() - activeSeatingState.startedAt) >= g;
            },
            handler: () => standUpFromSeat(`key:${standKey}`, { immediate: true }),
        });
        if (typeof standDispose === 'function') shortcutDisposers.push(standDispose);
    }

    if (voiceConfig.enabled !== false && !nativeSettingsBypass) {
        const cycleKey = String(voiceConfig.cycleTierKey || 'f3').trim().toLowerCase() || 'f3';
        const cycleVoiceDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'voice-tier-cycle',
            key: cycleKey,
            state: 'down',
            priority: 42,
            when: () => voiceConfig.enabled && !eyeOpen && !bookOpen && !parchmentFocused && !hudEditorOpen && !nativeSettingsBypass && !isNativeMapOpen() && !Hmp.input.controls.held(),
            handler: () => cycleVoiceProximityTier(),
        });
        if (typeof cycleVoiceDispose === 'function') shortcutDisposers.push(cycleVoiceDispose);

        const muteKey = String(voiceConfig.muteToggleKey || '').trim().toLowerCase();
        if (muteKey) {
            const muteVoiceDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'voice-self-mute',
                key: muteKey,
                state: 'down',
                priority: 41,
                when: () => voiceConfig.enabled && !eyeOpen && !bookOpen && !parchmentFocused && !hudEditorOpen && !nativeSettingsBypass && !isNativeMapOpen() && !Hmp.input.controls.held(),
                handler: () => toggleSelfVoiceMute(),
            });
            if (typeof muteVoiceDispose === 'function') shortcutDisposers.push(muteVoiceDispose);
        }
    }

    const wandKey = String(hudConfig.wandToggleKey || 'f5').trim().toLowerCase() || 'f5';
    if (hudConfig.enabled && !nativeSettingsBypass && wandKey !== 'none' && wandKey !== 'off') {
        const wandToggleDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'wand-equip-toggle',
            key: wandKey,
            state: 'down',
            priority: 44,
            when: () => hudConfig.enabled
                && hudMeta.hasCharacter
                && !eyeOpen
                && !bookOpen
                && !parchmentFocused
                && !worldMapOpen
                && !hudEditorOpen
                && !nativeSettingsBypass
                && !logoutRitualActive
                && !isNativeMapOpen()
                && !Hmp.input.controls.held(),
            handler: () => toggleLocalWandEquipped(),
        });
        if (typeof wandToggleDispose === 'function') shortcutDisposers.push(wandToggleDispose);
    }

    if (hudConfig.enabled && !nativeSettingsBypass) {
        const basicAttackBufferDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'wand-basic-attack-buffer',
            key: 'mouse1',
            state: 'down',
            priority: 43,
            when: () => hudConfig.enabled
                && hudMeta.hasCharacter
                && !eyeOpen
                && !bookOpen
                && !parchmentFocused
                && !worldMapOpen
                && !hudEditorOpen
                && !nativeSettingsBypass
                && !logoutRitualActive
                && !isNativeMapOpen()
                && !radialCtrl?.isOpen?.()
                && !Hmp.input.controls.held(),
            handler: () => handleBasicAttackMouseClick(),
        });
        if (typeof basicAttackBufferDispose === 'function') shortcutDisposers.push(basicAttackBufferDispose);

        const aimDownDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'crosshair-aim-down',
            key: 'mouse2',
            state: 'down',
            priority: 42,
            when: () => Boolean(crosshairState?.enabled) && !isCrosshairBlocked(),
            handler: () => setCrosshairAimFromShortcut(true),
        });
        if (typeof aimDownDispose === 'function') shortcutDisposers.push(aimDownDispose);

        const aimUpDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'crosshair-aim-up',
            key: 'mouse2',
            state: 'up',
            priority: 42,
            when: () => true,
            handler: () => setCrosshairAimFromShortcut(false),
        });
        if (typeof aimUpDispose === 'function') shortcutDisposers.push(aimUpDispose);

        // Menu Radial no TAB — prioridade 30 (abaixo de viccs-builder: 80 e viccs-zones: 66/67).
        // Não abre se houver overlay externo (builder/zones/inventário/etc.) ou controls.held().
        const radialDownDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'radial-tab-open',
            key: 'tab',
            state: 'down',
            priority: 30,
            when: () => !isRadialContextBlocked(),
            handler: () => {
                if (!radialKeyHeld) openRadialMenu();
            },
        });
        if (typeof radialDownDispose === 'function') shortcutDisposers.push(radialDownDispose);

        const radialUpDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'radial-tab-release',
            key: 'tab',
            state: 'up',
            priority: 72,
            when: () => Boolean(radialCtrl?.isOpen?.()) || radialKeyHeld,
            handler: () => {
                radialKeyHeld = false;
                getRadialController()?.release();
            },
        });
        if (typeof radialUpDispose === 'function') shortcutDisposers.push(radialUpDispose);

        const radialEscDispose = Hmp.input.shortcuts.register({
            resource: 'viccs-ui',
            id: 'radial-tab-esc',
            key: 'escape',
            state: 'down',
            priority: 78,
            when: () => Boolean(radialCtrl?.isOpen?.()),
            handler: () => closeRadialMenu('escape'),
        });
        if (typeof radialEscDispose === 'function') shortcutDisposers.push(radialEscDispose);

        for (let slotNum = 1; slotNum <= 8; slotNum++) {
            const numDispose = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: `radial-tab-slot-${slotNum}`,
                key: String(slotNum),
                state: 'down',
                priority: 74,
                when: () => Boolean(radialCtrl?.isOpen?.()),
                handler: () => {
                    getRadialController()?.selectByNumber(slotNum);
                },
            });
            if (typeof numDispose === 'function') shortcutDisposers.push(numDispose);
        }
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
Events.on('viccs:ui:hub:snapshot', (raw) => {
    if (bookOpen && bookView >= 0 && bookReady) {
        Web.emit(bookView, 'viccs:ui:hub:snapshot', parseJsonSafe(raw, {}));
    }
});
Events.on('viccs:ui:book:navigate', (raw) => {
    if (bookOpen && bookView >= 0 && bookReady) {
        Web.emit(bookView, 'viccs:ui:book:navigate', parseJsonSafe(raw, {}));
    }
});
Events.on('viccs:ui:hub:reportResult', (raw) => {
    if (bookView >= 0 && bookReady) {
        Web.emit(bookView, 'viccs:ui:hub:reportResult', parseJsonSafe(raw, {}));
    }
});
Events.on('viccs:ui:worldmap:open', () => {
    closeBookOverlay(false);
    openWorldMapOverlay();
});
Events.on('viccs:ui:book:feedback', (raw) => {
    if (bookOpen && bookView >= 0 && bookReady) {
        Web.emit(bookView, 'viccs:ui:book:feedback', parseJsonSafe(raw, {}));
    }
});
Events.on('viccs:ui:book:voice:state', (raw) => {
    if (bookView >= 0 && bookReady) {
        Web.emit(bookView, 'viccs:ui:book:voice:state', parseJsonSafe(raw, {}));
    }
});
Events.on('viccs:ui:book:close', () => closeBookOverlay(false));
Events.on('viccs:ui:nativeMenu:auth', () => {
    allowNativeMenuToggle = false;
    if (nativeSettingsBypass) {
        setNativeMenuMode(false, { silent: true, force: true });
    }
});
Events.on('viccs:admin:permissions', () => {
    allowNativeMenuToggle = false;
    if (nativeSettingsBypass) {
        setNativeMenuMode(false, { silent: true, force: true });
    }
});
Events.on('viccs:ui:nativeMenu:toggle', () => {
    allowNativeMenuToggle = false;
    if (nativeSettingsBypass) {
        setNativeMenuMode(false, { silent: true, force: true });
    }
});
Events.on('viccs:ui:book:config', (raw) => {
    const cfg = parseJsonSafe(raw, null);
    if (!cfg) return;
    bookConfig = { ...bookConfig, ...cfg, settingsKey: '' };
    allowNativeMenuToggle = false;
    if (nativeSettingsBypass) {
        setNativeMenuMode(false, { silent: true, force: true });
    }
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

Events.on('localSpellCast', (raw) => {
    const d = parseJsonSafe(raw, {});
    const spellKey = String(d?.spell || d?.id || '').trim().toLowerCase();
    if (d?.toggle === true || spellKey.includes('lumos') || spellKey.includes('disillusion')) {
        const check = isToggleAllowedByWandFsm();
        if (!check.ok) {
            const now = Date.now();
            if ((now - wandLastToggleDenyAt) >= WAND_FIZZLE_THROTTLE_MS) {
                wandLastToggleDenyAt = now;
                triggerWandFizzle(check.code, check.reason);
            }
            try {
                Events.emit('viccs:ui:wand:toggleDenied', JSON.stringify({ spell: spellKey, ...check }));
            } catch (_) { }
        } else {
            activeToggleSpells.add(spellKey || 'toggle');
        }
    }
    const ms = Math.max(0, Number(hudConfig.minimapSpellSuppressMs) || 2800);
    if (ms > 0) suppressMinimapCaptureUntil = Date.now() + ms;
    hudMinimapImage = null;
});

Events.on('spellCast', () => {
    const ms = Math.max(0, Number(hudConfig.minimapSpellSuppressMs) || 2800);
    if (ms > 0) suppressMinimapCaptureUntil = Math.max(suppressMinimapCaptureUntil, Date.now() + Math.min(ms, 2200));
});

Events.on('localSpellStopped', (raw) => {
    const d = parseJsonSafe(raw, {});
    const spellKey = String(d?.spell || d?.id || '').trim().toLowerCase();
    if (spellKey) activeToggleSpells.delete(spellKey);
    else activeToggleSpells.clear();
    suppressMinimapCaptureUntil = Math.max(suppressMinimapCaptureUntil, Date.now() + 900);
});

Events.on('mapCaptured', (raw) => {
    mapCaptureInFlight = false;
    if (hudConfig.useMapCapture !== true || spawnTeleportActive || hudConfig.useNativeMinimap || activeToggleSpells.size > 0 || hudSpells?.activeSpell || Date.now() < suppressMinimapCaptureUntil) return;
    const res = parseJsonSafe(raw, null);
    if (res && res.ok === false) return;
    const uri = readLatestMapImage();
    if (uri) {
        hudMinimapImage = uri;
        pushHudUpdate();
    }
});

Events.on('hmp-spawn:transition', () => {
    spawnTeleportActive = true;
    if (spawnTeleportTimer) clearTimeout(spawnTeleportTimer);
    spawnTeleportTimer = setTimeout(() => {
        spawnTeleportTimer = null;
        spawnTeleportActive = false;
    }, 16000);
});

Events.on('hmp-spawn:complete', () => {
    spawnTeleportActive = false;
    if (spawnTeleportTimer) {
        clearTimeout(spawnTeleportTimer);
        spawnTeleportTimer = null;
    }
    lastMinimapPollAt = 0;
    try {
        if (!logoutControlLease && typeof LocalPlayer?.restorePlayerInput === 'function') {
            LocalPlayer.restorePlayerInput();
        }
    } catch (_) { }
    pushHudUpdate();
});

Events.on('hmp-spawn:failed', () => {
    spawnTeleportActive = false;
    if (spawnTeleportTimer) {
        clearTimeout(spawnTeleportTimer);
        spawnTeleportTimer = null;
    }
});

Events.on('viccs:ui:seating:config', (raw) => {
    const cfg = parseJsonSafe(raw, null);
    if (cfg && typeof cfg === 'object') {
        seatingConfig = { ...seatingConfig, ...cfg };
    }
});

Events.on('viccs:ui:seating:start', (raw) => {
    const payload = parseJsonSafe(raw, null);
    if (payload) startSeatingSequence(payload);
});

Events.on('viccs:ui:seating:stop', (raw) => {
    const payload = parseJsonSafe(raw, null);
    standUpFromSeat(payload?.reason || 'server', { immediate: Boolean(payload?.immediate) });
});

Events.on('anchorReleased', (reason) => {
    if (!activeSeatingState || activeSeatingState.exiting) return;
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.stopEmote === 'function') {
            LocalPlayer.stopEmote();
        }
    } catch (_) { }
    cleanupSeatingStateClient(`anchor:${String(reason || 'released')}`, true);
});

Events.on('viccs:ui:hud:config', (raw) => {
    const cfg = parseJsonSafe(raw, null);
    if (!cfg) return;
    const { worldMaps, nametags, mutedNativeEvents, ...rest } = cfg;
    if (worldMaps && typeof worldMaps === 'object') {
        worldMapsConfig = worldMaps;
    }
    if (nametags && typeof nametags === 'object') {
        applyNametagsPolicy(nametags);
    }
    if (Array.isArray(mutedNativeEvents)) {
        setMutedNativeAudioEvents(mutedNativeEvents);
    }
    hudConfig = { ...hudConfig, ...rest };
    registerShortcuts();
    if (hudConfig.enabled) {
        ensureHudView();
        startHudPoll();
    } else if (hudPollTimer) {
        clearInterval(hudPollTimer);
        hudPollTimer = null;
    }
    pushHudUpdate();
});

Events.on('viccs:voice:pttChanged', (raw) => {
    const data = parseJsonSafe(raw, null);
    const nextKey = String(data?.key || data?.pttKey || '').trim().toLowerCase();
    if (!nextKey) return;
    userVoicePttOverride = nextKey;
    voiceConfig.pushToTalkKey = nextKey;
    if (typeof Voice !== 'undefined' && typeof Voice.setPushToTalkKey === 'function') {
        try { Voice.setPushToTalkKey(nextKey); } catch (_) { }
    }
    if (keybindsView >= 0 && keybindsReady) {
        try { Web.emit(keybindsView, 'viccs:keybinds:voicePtt', { key: nextKey, pttKey: nextKey }); } catch (_) { }
    }
    pushHudUpdate();
});

Events.on('viccs:ui:wand:toggle:result', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data || typeof data !== 'object') return;
    const rawSeq = Number(data.seq);
    const resultSeq = Number.isSafeInteger(rawSeq) && rawSeq > 0 ? rawSeq : null;
    if (resultSeq !== null && resultSeq < wandToggleSeq) {
        logWandFsm(wandFsmState, wandFsmState, 'stale_server_result_ignored', `seq=${resultSeq} currentSeq=${wandToggleSeq} code=${String(data.code || 'OK')}`);
        return;
    }
    const retryMs = Number(data.retryAfterMs) || 0;
    if (data.code === 'WAND_REVERTED') {
        const liveNow = readLocalWandEquippedSafe();
        const contradictsConfirmedStow = !wandManaLocked
            && wandStowConfirmedFalse
            && wandFsmState === WAND_STATES.GUARDADA
            && liveNow === false
            && data.equipped !== true;
        if (contradictsConfirmedStow) {
            logWandFsm(wandFsmState, wandFsmState, 'server_revert_contradicts_stow_ignored', `seq=${resultSeq ?? 'none'} desired=${String(data.desired)} eq=${String(data.equipped)}`);
            return;
        }
        handleWandBtRevert('server_result', retryMs);
        pushHudUpdate();
        return;
    }
    if (data.code === 'WAND_MANA_LOCKED') {
        enterWandManaLock('server_mana_locked');
        pushHudUpdate();
        return;
    }
    if (typeof data.equipped === 'boolean') {
        lastKnownWandEquipped = data.equipped;
        if (data.equipped && !wandManaLocked) {
            wandPendingStowVerifyUntil = 0;
            setWandFsmState(WAND_STATES.NA_MAO, 'server_result_equipped');
            flushBufferedBasicCast();
        } else if (!data.equipped) {
            wandBtCombatOwned = false;
            wandBtRetryAttempt = 0;
            clearWandBtRetryTimer();
            setWandFsmState(wandManaLocked ? WAND_STATES.BLOQUEADA_MANA : WAND_STATES.GUARDADA, 'server_result_stowed');
        }
    }
    wandRevertBlockedUntil = retryMs > 0 ? (Date.now() + retryMs) : 0;
    pushHudUpdate();
});

Events.on('viccs:ui:wand:manaState', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data || typeof data !== 'object') return;
    if (data.locked === true) {
        enterWandManaLock(data.reason || 'server_mana_depleted');
    } else if (data.locked === false) {
        exitWandManaLock(data.reason || 'server_mana_recovered');
    }
    pushHudUpdate();
});

Events.on('viccs:needs:manaState', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data || typeof data !== 'object') return;
    if (data.locked === true) {
        enterWandManaLock(data.reason || 'needs_mana_depleted');
    } else if (data.locked === false) {
        exitWandManaLock(data.reason || 'needs_mana_recovered');
    }
    pushHudUpdate();
});

Events.on('viccs:ui:wand:externalEquip', (raw) => {
    const data = parseJsonSafe(raw, null);
    absorbExternalWandEquip(data?.source || 'server_external');
});

Events.on('viccs:quests:wandEquipped', (raw) => {
    const data = parseJsonSafe(raw, null);
    absorbExternalWandEquip(data?.source || 'ollivanders');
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
        evaluateWandManaState(data);
        pushHudUpdate();
    }
});
Events.on('viccs:needs:state', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudNeeds = data;
        evaluateWandManaState(data);
        pushHudUpdate();
    }
});

Events.on('viccs:ui:hud:spells', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudSpells = data;
        forwardHudLoadout(data);
        pushHudUpdate();
    }
});
Events.on('viccs:spells:hudSync', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudSpells = data;
        forwardHudLoadout(data);
        pushHudUpdate();
    }
});
Events.on('viccs:spells:state', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data || typeof data !== 'object') return;
    const rawIdx = Number(data.activeLoadoutIndex ?? data.loadoutIndex);
    const activeLoadoutIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < 4
        ? rawIdx
        : (Number.isInteger(Number(hudSpells?.activeLoadoutIndex)) ? Number(hudSpells.activeLoadoutIndex) : 0);
    hudSpells = {
        ...(hudSpells && typeof hudSpells === 'object' ? hudSpells : {}),
        ...data,
        slots: Array.isArray(data.slots) ? data.slots : (Array.isArray(hudSpells?.slots) ? hudSpells.slots : []),
        loadouts: Array.isArray(data.loadouts) ? data.loadouts : (Array.isArray(hudSpells?.loadouts) ? hudSpells.loadouts : []),
        activeLoadoutIndex,
        activeLoadoutRoman: typeof data.activeLoadoutRoman === 'string' && data.activeLoadoutRoman
            ? data.activeLoadoutRoman
            : (['I', 'II', 'III', 'IV'][activeLoadoutIndex] || 'I'),
        loadoutCount: Number.isFinite(Number(data.loadoutCount)) && Number(data.loadoutCount) > 0
            ? Math.trunc(Number(data.loadoutCount))
            : 4,
    };
    forwardHudLoadout(hudSpells);
    pushHudUpdate();
});

Events.on('viccs:ui:hud:quests', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data) {
        hudQuests = data;
        pushHudUpdate();
    }
});

Events.on('viccs:ui:hud:xp', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    const nextLevel = Number(data.levelAfter ?? data.level);
    const nextXpCur = Number(data.xpCurrent ?? data.profile?.xpIntoLevel);
    const nextXpMax = Number(data.xpNextLevel ?? data.xpNext ?? data.profile?.xpForNextLevel);
    const nextXpPct = Number(data.xpPercent ?? data.profile?.xpPct);
    const patch = {};
    if (Number.isFinite(nextLevel) && nextLevel > 0) patch.level = Math.round(nextLevel);
    if (Number.isFinite(nextXpCur) && nextXpCur >= 0) patch.xpCurrent = Math.round(nextXpCur);
    if (Number.isFinite(nextXpMax) && nextXpMax > 0) patch.xpNextLevel = Math.round(nextXpMax);
    if (Number.isFinite(nextXpPct)) {
        patch.xpPercent = Math.max(0, Math.min(100, Math.round(nextXpPct * 100) / 100));
    } else if (patch.xpCurrent !== undefined && patch.xpNextLevel !== undefined) {
        patch.xpPercent = Math.max(0, Math.min(100, Math.round((patch.xpCurrent / patch.xpNextLevel) * 10000) / 100));
    }
    if (Object.keys(patch).length > 0) {
        hudMeta = { ...hudMeta, ...patch };
    }
    if (hudView >= 0 && hudReady) {
        try { Web.emit(hudView, 'viccs:ui:hud:xp', data); } catch (_) { }
    }
    pushHudUpdate();
});

Events.on('viccs:ui:hud:actionProgress', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    if (hudView >= 0 && hudReady) {
        try { Web.emit(hudView, 'viccs:ui:hud:actionProgress', data); } catch (_) { }
    }
});

Events.on('viccs:ui:hud:levelUp', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    if (hudView >= 0 && hudReady) {
        try { Web.emit(hudView, 'viccs:ui:hud:levelUp', data); } catch (_) { }
    }
});

let lastNotificationPrefs = null;
let lastWorldDropsPrefs = null;
let nearbyWorldDrops = [];
let lastWorldDropPickupAt = 0;

function findNearestWorldDropForPickup(maxDistCm = 450) {
    if (!Array.isArray(nearbyWorldDrops) || nearbyWorldDrops.length === 0) return null;
    let origin = null;
    try { origin = LocalPlayer?.getPosition?.() || null; } catch (_) { }
    if (!origin) {
        try { origin = Camera?.capture?.()?.position || null; } catch (_) { }
    }
    if (!origin || !Number.isFinite(Number(origin.x)) || !Number.isFinite(Number(origin.y))) return null;
    const ox = Number(origin.x);
    const oy = Number(origin.y);
    const oz = Number(origin.z) || 0;
    let best = null;
    let bestDist = Infinity;
    for (const item of nearbyWorldDrops) {
        if (!item || item.kind !== 'drop' || !item.id || !item.pos) continue;
        const dist = Math.hypot(Number(item.pos.x) - ox, Number(item.pos.y) - oy, (Number(item.pos.z) || 0) - oz);
        if (Number.isFinite(dist) && dist <= maxDistCm && dist < bestDist) {
            bestDist = dist;
            best = item;
        }
    }
    return best;
}

Events.on('viccs:ui:hud:worldDrops', (raw) => {
    const parsed = parseJsonSafe(raw, { items: [] });
    const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.items) ? parsed.items : []);
    nearbyWorldDrops = items.filter((it) => it && it.kind === 'drop' && it.id && it.pos);
});
Events.on('viccs:ui:notifications:prefs', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    lastNotificationPrefs = { ...(lastNotificationPrefs || {}), ...data };
    if (typeof data.sfxEnabled === 'boolean') clientAudioPrefs.sfxEnabled = data.sfxEnabled;
    if (data.volume !== undefined && data.volume !== null && Number.isFinite(Number(data.volume))) {
        clientAudioPrefs.volume = Math.max(0, Math.min(1, Number(data.volume)));
    }
    if (hudView >= 0 && hudReady) {
        try { Web.emit(hudView, 'viccs:ui:notifications:prefs', lastNotificationPrefs); } catch (_) { }
    }
});

Events.on('viccs:ui:worldDrops:prefs', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    lastWorldDropsPrefs = { ...(lastWorldDropsPrefs || {}), ...data };
    if (hudView >= 0 && hudReady) {
        try { Web.emit(hudView, 'viccs:ui:worldDrops:prefs', lastWorldDropsPrefs); } catch (_) { }
    }
});

let lastCalendarState = null;
let lastSeasonClockPrefs = null;
Events.on('viccs:ui:calendar:state', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    lastCalendarState = data;
    if (hudView >= 0 && hudReady) {
        try { Web.emit(hudView, 'viccs:hud:calendar', data); } catch (_) { }
    }
});

Events.on('viccs:ui:seasonClock:prefs', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    lastSeasonClockPrefs = data;
    if (hudView >= 0 && hudReady) {
        try { Web.emit(hudView, 'viccs:hud:seasonClockPrefs', data); } catch (_) { }
    }
});

Events.on('viccs:ui:hud:spellLearned', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    if (hudView >= 0 && hudReady) {
        try { Web.emit(hudView, 'viccs:ui:hud:spellLearned', data); } catch (_) { }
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

Events.on('viccs:ui:worldmap:toggle', () => {
    toggleWorldMapOverlay();
});

Events.on('viccs:ui:worldmap:data', (raw) => {
    const d = parseJsonSafe(raw, null);
    if (!d) return;
    if (d.config) {
        worldMapConfig = { ...worldMapConfig, ...d.config };
        applyNativePauseRule();
        registerShortcuts();
    }
    if (d.worldMaps && typeof d.worldMaps === 'object') {
        worldMapsConfig = d.worldMaps;
    }
    if (typeof d.isStaff === 'boolean') worldMapState.isStaff = d.isStaff;
    if (Array.isArray(d.locations)) worldMapState.locations = d.locations;
    if (Array.isArray(d.custom)) worldMapState.custom = d.custom;
    if (Array.isArray(d.npcs)) worldMapState.npcs = d.npcs;
    if (Array.isArray(d.players)) worldMapState.players = d.players;
    if (Array.isArray(d.zones)) worldMapState.zones = d.zones;
    if ('waypoint' in d) worldMapState.waypoint = d.waypoint || null;
    worldMapState.discoveredNodeIds = Array.isArray(d.discoveredNodeIds) ? d.discoveredNodeIds : [];
    pushHudUpdate();
    if (worldMapOpen && worldMapView >= 0) {
        Web.emit(worldMapView, 'viccs:ui:worldmap:update', buildWorldMapSnapshot());
    }
});

Events.on('viccs:ui:worldmap:npcs', (raw) => {
    const d = parseJsonSafe(raw, null);
    if (!d) return;
    if (Array.isArray(d.npcs)) worldMapState.npcs = d.npcs;
    pushHudUpdate();
    if (worldMapOpen && worldMapView >= 0) {
        Web.emit(worldMapView, 'viccs:ui:worldmap:update', buildWorldMapSnapshot());
    }
});

Events.on('viccs:ui:worldmap:zones', (raw) => {
    const d = parseJsonSafe(raw, null);
    if (!d) return;
    if (Array.isArray(d.zones)) worldMapState.zones = d.zones;
    if (worldMapOpen && worldMapView >= 0) {
        Web.emit(worldMapView, 'viccs:ui:worldmap:zones', { zones: worldMapState.zones });
    }
});

Events.on('viccs:ui:worldmap:players', (raw) => {
    const d = parseJsonSafe(raw, null);
    if (!d) return;
    if (typeof d.isStaff === 'boolean') worldMapState.isStaff = d.isStaff;
    if (Array.isArray(d.players)) worldMapState.players = d.players;
    if (worldMapOpen && worldMapView >= 0) {
        Web.emit(worldMapView, 'viccs:ui:worldmap:update', buildWorldMapSnapshot());
    }
});

Events.on('viccs:ui:worldmap:waypoint', (raw) => {
    const wp = parseJsonSafe(raw, null);
    worldMapState.waypoint = wp?.position ? wp : null;
    pushHudUpdate();
    if (worldMapOpen && worldMapView >= 0) {
        Web.emit(worldMapView, 'viccs:ui:worldmap:update', buildWorldMapSnapshot());
    }
});

Events.on('viccs:ui:hud:layout', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data) return;
    hudLayoutState = { ...hudLayoutState, ...data };
    if (hudView >= 0 && hudReady) {
        Web.emit(hudView, 'viccs:ui:hud:layout', hudLayoutState);
    }
    if ('layout' in data) {
        const debuffsEntry = data.layout && typeof data.layout === 'object' ? data.layout.debuffs : null;
        if (debuffsEntry && typeof debuffsEntry === 'object') {
            emitDebuffLayoutFromPayload(debuffsEntry);
        } else {
            emitDebuffLayoutFromPayload({ enabled: true, hidden: false, opacity: 1.0, scale: 1.0, leftPct: null, topPct: null });
        }
    }
    pushHudUpdate();
});

Events.on('viccs:ui:hud:editor:open', (raw) => {
    const data = parseJsonSafe(raw, {});
    openHudEditor(data);
});

Events.on('viccs:ui:logout:config', (raw) => {
    const cfg = parseJsonSafe(raw, null);
    if (cfg) logoutConfig = { ...logoutConfig, ...cfg };
});
Events.on('viccs:ui:logout:start', (raw) => {
    startLogoutRitual(parseJsonSafe(raw, {}));
});
Events.on('viccs:ui:logout:cancel', () => {
    cancelLogoutRitual('Desconexão cancelada.');
});
Events.on('viccs:ui:logout:wake', (raw) => {
    scheduleWakeUpSequence(parseJsonSafe(raw, {}));
});

Events.on('viccs:ui:voice:config', (raw) => {
    const cfg = parseJsonSafe(raw, null);
    if (!cfg || typeof cfg !== 'object') return;
    voiceConfig = { ...voiceConfig, ...cfg };
    if (userVoicePttOverride) {
        voiceConfig.pushToTalkKey = userVoicePttOverride;
    }
    applyLocalVoiceSettings(voiceConfig);
    registerShortcuts();
    pushHudUpdate();
});

Events.on('viccs:ui:voice:state', (raw) => {
    const st = parseJsonSafe(raw, null);
    if (!st || typeof st !== 'object') return;
    if (st.tier === 0 || st.tier === 1 || st.tier === 2) {
        voiceState.tier = st.tier;
    }
    if (typeof st.serverMuted === 'boolean') voiceState.serverMuted = st.serverMuted;
    if (typeof st.serverDeaf === 'boolean') voiceState.serverDeaf = st.serverDeaf;
    if (typeof st.clientEnabled === 'boolean') voiceState.clientEnabled = st.clientEnabled;
    pushHudUpdate();
});

Events.on('viccs:core:noclipVisibility', (raw) => {
    const d = parseJsonSafe(raw, {});
    localNoclipHidden = Boolean(d?.hidden);
    try {
        LocalPlayer?.setVisibility?.(!localNoclipHidden);
    } catch (_) { }
});

Events.on('viccs:core:noclipPeer', (raw) => {
    const d = parseJsonSafe(raw, {});
    const pid = Number(d?.playerId || 0);
    if (!pid) return;
    if (d.hidden) {
        hiddenNoclipPeers.add(pid);
        try {
            if (typeof Nametags !== 'undefined' && typeof Nametags.clearLabel === 'function') {
                Nametags.clearLabel(pid);
            }
        } catch (_) { }
        peerVoiceNametags.delete(pid);
    } else {
        hiddenNoclipPeers.delete(pid);
    }
});

Events.on('viccs:core:noclipPeersSync', (raw) => {
    const d = parseJsonSafe(raw, {});
    hiddenNoclipPeers.clear();
    const list = Array.isArray(d?.hiddenPlayerIds) ? d.hiddenPlayerIds : [];
    for (const rawId of list) {
        const pid = Number(rawId || 0);
        if (!pid) continue;
        hiddenNoclipPeers.add(pid);
        try {
            if (typeof Nametags !== 'undefined' && typeof Nametags.clearLabel === 'function') {
                Nametags.clearLabel(pid);
            }
        } catch (_) { }
        peerVoiceNametags.delete(pid);
    }
});

Events.on('viccs:ui:voice:peerTalking', (raw) => {
    if (!voiceConfig.showNametagIndicator || typeof Nametags === 'undefined') return;
    const upd = parseJsonSafe(raw, null);
    const pid = Number(upd?.playerId || 0);
    if (!pid) return;
    if (nametagsPolicyExplicitlySet && nametagsConfig.showPlayerNametags !== true) {
        try {
            Nametags.clearLabel?.(pid);
            peerVoiceNametags.delete(pid);
        } catch (_) { }
        return;
    }
    try {
        if (upd.talking && !hiddenNoclipPeers.has(pid)) {
            const label = upd.tier === 0 ? '(( sussurrando ))' : (upd.tier === 2 ? '(( gritando ))' : '(( falando ))');
            Nametags.setLabel?.(pid, label, 0);
            peerVoiceNametags.add(pid);
        } else {
            Nametags.clearLabel?.(pid);
            peerVoiceNametags.delete(pid);
        }
    } catch (_) { }
});

Events.on('voiceStart', () => {
    voiceState.talking = true;
    voiceState.inputLevel = 0.35;
    startVoiceLevelPoll();
    pushHudUpdate();
});

Events.on('voiceStop', () => {
    voiceState.talking = false;
    voiceState.inputLevel = 0;
    stopVoiceLevelPoll();
    pushHudUpdate();
});

// Coordenação cross-resource do único AvatarPreview permitido por cliente
Events.on('viccs:ui:avatar:claim', (raw) => {
    const d = parseJsonSafe(raw, {});
    const nextOwner = d.owner || 'external';
    const nextViewId = Number.isInteger(d.viewId) ? d.viewId : -1;
    claimAvatarPreview(nextOwner, nextViewId, {
        ...d,
        __crossResource: !isLocalAvatarView(nextOwner, nextViewId),
    });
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
    const patch = { framing: d.framing };
    if (d.yaw !== undefined) patch.yaw = d.yaw;
    updateAvatarPreview(d.owner || 'external', patch);
});
Events.on('viccs:ui:avatar:release', (raw) => {
    const d = parseJsonSafe(raw, {});
    releaseAvatarPreview(d.owner || null);
});

Events.on('viccs:ui:nametags:policy', (raw) => {
    const d = parseJsonSafe(raw, null);
    if (d && typeof d === 'object') applyNametagsPolicy(d);
});

Events.on('viccs:ui:nametags:suppress', (raw) => {
    const d = parseJsonSafe(raw, {});
    if (d?.source) {
        setMenuNametagSuppressed(String(d.source), Boolean(d.suppressed ?? d.open));
    }
});

Events.on('viccs:ui:audio:config', (raw) => {
    const d = parseJsonSafe(raw, null);
    if (d && Array.isArray(d.mutedNativeEvents)) {
        setMutedNativeAudioEvents(d.mutedNativeEvents);
    }
});

Events.on('viccs:ui:audio:stopAll', () => {
    stopAllClientSfx();
});

Events.on('viccs:zones:exited', () => {
    stopAllClientSfx({ onlyLoopRisk: true });
});

Events.on('viccs:ui:menuState', (raw) => {
    const d = parseJsonSafe(raw, {});
    if (d?.source) {
        const src = String(d.source);
        const isOpen = Boolean(d.open);
        if (isOpen) {
            activeExternalOverlays.add(src);
        } else {
            if (activeExternalOverlays.delete(src)) {
                externalOverlayGraceUntil = Math.max(externalOverlayGraceUntil, Date.now() + 450);
            }
        }
        setMenuNametagSuppressed(src, isOpen);
    } else {
        activeExternalOverlays.clear();
        syncMenuNametags(false);
    }
    const extOpen = activeExternalOverlays.size > 0;
    try { setBookHudHidden(extOpen || bookOpen || directorHudHidden); } catch (_) { }
    if (extOpen) {
        hideHudViewNow(true);
    } else if (hudView >= 0 && hudReady) {
        pushHudUpdate();
    }
});

Events.on('viccs:ui:overlayClosed', (raw) => {
    const d = parseJsonSafe(raw, {});
    if (d?.source) {
        const src = String(d.source);
        activeExternalOverlays.delete(src);
        setMenuNametagSuppressed(src, false);
    }
    externalOverlayGraceUntil = Math.max(externalOverlayGraceUntil, Date.now() + 450);
    const extOpen = activeExternalOverlays.size > 0;
    try { setBookHudHidden(extOpen || bookOpen || directorHudHidden); } catch (_) { }
    if (!extOpen && hudView >= 0 && hudReady) pushHudUpdate();
});

// Locomoção RP padrão (ArcaneMP 1.21.1): andar padrão, 'C' corrida leve, 'Shift' correr rápido
applyRpWalkDefault();
try {
    Events.on('playerSpawn', () => {
        applyRpWalkDefault();
        applyWeightMobility();
    });
    Events.on('hmp:character:loaded', () => {
        applyRpWalkDefault();
        applyWeightMobility();
    });
    Events.on('viccs:ui:weightState', (raw) => {
        const d = parseJsonSafe(raw, null);
        if (d && typeof d === 'object') {
            applyWeightMobility(d);
            if (hudView >= 0 && hudReady) pushHudUpdate();
        }
    });
    Events.on('viccs:housing:house:entered', (raw) => {
        const d = parseJsonSafe(raw, {});
        if (d?.ok === false) return;
        housingModeState = {
            inHouse: true,
            houseId: Number(d?.houseId || 0) || null,
            houseName: String(d?.houseName || d?.label || 'Sua Moradia').trim(),
        };
        activeExternalOverlays.delete('viccs-housing');
        try { setBookHudHidden(activeExternalOverlays.size > 0 || bookOpen || directorHudHidden); } catch (_) { }
        if (hudView >= 0 && hudReady) pushHudUpdate();
    });
    Events.on('viccs:housing:house:left', () => {
        housingModeState = { inHouse: false, houseId: null, houseName: '' };
        if (hudMeta) {
            hudMeta.inHouse = false;
            hudMeta.housingMode = false;
        }
        if (hudView >= 0 && hudReady) pushHudUpdate();
    });
    Events.on('resourceStop', (name) => {
        if (!name || name === 'viccs-ui') clearVoiceRangeRing();
    });
} catch (_) { }

Events.on('viccs:npcs:nametags:sync', (raw) => {
    const d = parseJsonSafe(raw, {});
    if (Array.isArray(d?.npcs)) {
        publicNpcNametags = d.npcs;
        npcOcclusionCache.clear();
        refreshNpcTagRenderLoop();
        pushNpcNametagsFrame();
        pushHudUpdate();
        if (worldMapOpen && worldMapView >= 0) {
            Web.emit(worldMapView, 'viccs:ui:worldmap:update', buildWorldMapSnapshot());
        }
    }
});

Events.on('viccs:inventory:consumeFx', (raw) => {
    const data = parseJsonSafe(raw, {});
    const sfx = String(data?.sfx || '').trim();
    const sfxCategory = String(data?.sfxCategory || '').trim().toLowerCase();
    const vfx = String(data?.vfx || '').trim();
    if (sfxCategory && Object.prototype.hasOwnProperty.call(CONSUME_SFX_POOLS, sfxCategory)) {
        playConsumableCategorySfx(sfxCategory, sfx);
    } else if (sfx) {
        playClientSfx(sfx, 2600);
    }
    if (vfx && typeof Fx !== 'undefined' && typeof Fx.spawn === 'function') {
        const pos = readLocalPlayerPosition();
        if (pos) {
            try {
                const h = Number(Fx.spawn(vfx, { x: pos.x, y: pos.y, z: pos.z + 85 }, {
                    pitch: 0,
                    yaw: 0,
                    roll: 0,
                    scale: data?.isExpander ? 0.92 : 0.68,
                })) || 0;
                if (h > 0 && typeof Fx.destroy === 'function') {
                    setTimeout(() => {
                        try { Fx.destroy(h); } catch (_) { }
                    }, data?.isExpander ? 2400 : 1500);
                }
            } catch (_) { }
        }
    }
});

Events.on('viccs:radial:state', (raw) => {
    const d = parseJsonSafe(raw, null);
    if (d && typeof d === 'object') {
        getRadialController()?.applyServerState(d);
    }
});
Events.on('viccs:radial:useResult', (raw) => {
    const d = parseJsonSafe(raw, {});
    if (d?.ok === false && d?.message) {
        notifyClient(String(d.message), 'warning');
    }
});
Events.on('viccs:radial:assignResult', (raw) => {
    const d = parseJsonSafe(raw, {});
    if (d?.ok) {
        notifyClient(d.cleared ? `Espaço ${d.slot} do radial esvaziado.` : `${d.label || 'Item'} equipado no espaço ${d.slot} do radial (TAB).`, 'success');
    } else if (d?.message) {
        notifyClient(String(d.message), 'warning');
    }
});

let worldReadyBootstrapSent = false;

Events.on('worldReady', () => {
    ensureRadialView();
    startCrosshairPoll();
    if (!worldReadyBootstrapSent) {
        worldReadyBootstrapSent = true;
        try { Events.emitServer('viccs:ui:crosshair:request', '{}'); } catch (_) {}
        try { Events.emitServer('viccs:npcs:nametags:request', '{}'); } catch (_) { }
        try { Events.emitServer('viccs:ui:worldmap:request', '{}'); } catch (_) { }
        try { Events.emitServer('viccs:ui:worldmap:npcs:request', '{}'); } catch (_) { }
    }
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
    applyLocalVoiceSettings(voiceConfig);
    applyMutedNativeAudioEvents();
    syncMenuNametags(true);
    applyNativePauseRule();
    syncStandaloneInteractPrompt();
    registerShortcuts();
    scheduleNativeHudEnforcement();
});

Events.on('loadingFinished', () => {
    if (!isCustomWorldMapActive()) ensureNativeMapUnlocked();
    else applyNativePauseRule();
    applyMutedNativeAudioEvents();
    syncMenuNametags(true);
    syncStandaloneInteractPrompt();
    scheduleNativeHudEnforcement();
});

Events.on('hmp-spawn:complete', () => {
    if (!isCustomWorldMapActive()) ensureNativeMapUnlocked();
    else applyNativePauseRule();
    applyMutedNativeAudioEvents();
    syncMenuNametags(true);
    syncStandaloneInteractPrompt();
    scheduleNativeHudEnforcement();
    applyLocalVoiceSettings(voiceConfig);
    if (logoutPendingWakeData) {
        setTimeout(() => {
            if (logoutPendingWakeData) executeWakeUpSequence(logoutPendingWakeData);
        }, 220);
    }
});

Events.on('hmp:spawn:complete', () => {
    if (logoutPendingWakeData) {
        setTimeout(() => {
            if (logoutPendingWakeData) executeWakeUpSequence(logoutPendingWakeData);
        }, 220);
    }
});

Events.on('playerMapTravelComplete', () => {
    if (!isCustomWorldMapActive()) ensureNativeMapUnlocked();
    else applyNativePauseRule();
    applyMutedNativeAudioEvents();
    syncMenuNametags(true);
    syncStandaloneInteractPrompt();
    scheduleNativeHudEnforcement();
});

Events.on('hmp-characters:close', () => {
    if (!isCustomWorldMapActive()) ensureNativeMapUnlocked();
    else applyNativePauseRule();
    syncMenuNametags(true);
    scheduleNativeHudEnforcement();
    applyLocalVoiceSettings(voiceConfig);
});

Events.on('resourceStop', (name) => {
    if (!name || name === 'viccs-ui') {
        clearBookPendingTimer();
        if (avatarPendingClaimTimer) {
            try { clearTimeout(avatarPendingClaimTimer); } catch (_) { }
            avatarPendingClaimTimer = null;
        }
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
        if (npcTagPollTimer) {
            clearInterval(npcTagPollTimer);
            npcTagPollTimer = null;
        }
        stopCrosshairPoll();
        closeCrosshairEditor();
        if (crosshairEditorView >= 0) {
            try { Web.destroyView(crosshairEditorView); } catch (_) {}
            crosshairEditorView = -1;
            crosshairEditorReady = false;
        }
        if (restartHideTimer) {
            clearTimeout(restartHideTimer);
            restartHideTimer = null;
        }
        if (restartView >= 0) {
            try { Web.destroyView(restartView); } catch (_) {}
            restartView = -1;
            restartReady = false;
        }
        if (downedControlLease) {
            try { downedControlLease.release(); } catch (_) {}
            downedControlLease = null;
        }
        if (downedView >= 0) {
            try { Web.focusView(downedView, false); Web.destroyView(downedView); } catch (_) {}
            downedView = -1;
            downedReady = false;
        }
        closeKeybindsPanel();
        if (keybindsView >= 0) {
            try { Web.destroyView(keybindsView); } catch (_) {}
            keybindsView = -1;
            keybindsReady = false;
            keybindsOpen = false;
        }
        disposeAllDynamicShortcuts();
        if (typeof cameraShortcutDispose === 'function') {
            try { cameraShortcutDispose(); } catch (_) {}
            cameraShortcutDispose = null;
        }
        mobGlyphBridge.stop();
        damageNumberBridge.stop();
        worldDropBridge.stop();
        nearbyWorldDrops = [];
        lastWorldDropPickupAt = 0;
        gatherBridge.stop();
        publicNpcNametags = [];
        npcOcclusionCache.clear();
        lastAppliedNametagsVisible = null;
        stopVoiceLevelPoll();
        clearPeerVoiceNametags();
        hiddenNoclipPeers.clear();
        if (localNoclipHidden) {
            localNoclipHidden = false;
            try { LocalPlayer?.setVisibility?.(true); } catch (_) { }
        }
        while (shortcutDisposers.length > 0) {
            const dispose = shortcutDisposers.pop();
            try {
                if (typeof dispose === 'function') dispose();
            } catch (_) { }
        }
        clearNativeSettingsWatcher();
        clearHudPolicyTimers();
        clearWandToggleState({ releaseCastingLock: true });
        setNativePauseSuppressed(false);
        if (fadeFallbackTimer) {
            clearTimeout(fadeFallbackTimer);
            fadeFallbackTimer = null;
        }
        closeParchment();
        closeHudEditor();
        cancelLogoutRitual('', { silent: true });
        standUpFromSeat('resourceStop', { immediate: true });
        clearWakeTimers();
        clearLogoutVfx();
        if (logoutControlLease) {
            try { logoutControlLease.release(); } catch (_) { }
            logoutControlLease = null;
        }
        logoutWakeInProgress = false;
        logoutPendingWakeData = null;
        setMapScreenKeySwallowed(false);
        closeEyeOverlay();
        closeWorldMapOverlay();
        clearGringottesReadyWatchdog();
        closeGringottesOverlay(false);
        clearMarketReadyWatchdog();
        closeMarketOverlay(false);
        closeRadialMenu('resourceStop');
        closeBookOverlay(false);
        setBookHudHidden(false);
        menuNametagSuppressors.clear();
        clientAudioStopped = true;
        stopAllClientSfx();
        try { Nametags?.setVisible?.(nametagsConfig.showPlayerNametags === true); } catch (_) { }
        syncNativeHudPolicy(false);
        if (parchmentView >= 0) Web.destroyView(parchmentView);
        if (fadeView >= 0) Web.destroyView(fadeView);
        if (eyeView >= 0) Web.destroyView(eyeView);
        if (bookView >= 0) Web.destroyView(bookView);
        if (worldMapView >= 0) Web.destroyView(worldMapView);
        if (gringottesView >= 0) Web.destroyView(gringottesView);
        if (marketView >= 0) Web.destroyView(marketView);
        if (hudView >= 0) Web.destroyView(hudView);
        if (logoutView >= 0) Web.destroyView(logoutView);
        if (radialView >= 0) Web.destroyView(radialView);
        localAvatarViews.clear();
        parchmentView = -1;
        fadeView = -1;
        eyeView = -1;
        bookView = -1;
        worldMapView = -1;
        gringottesView = -1;
        marketView = -1;
        hudView = -1;
        logoutView = -1;
        radialView = -1;
        parchmentReady = false;
        fadeReady = false;
        eyeReady = false;
        bookReady = false;
        worldMapReady = false;
        gringottesReady = false;
        gringottesOpen = false;
        marketReady = false;
        marketOpen = false;
        hudReady = false;
        hudVisible = false;
        logoutReady = false;
        radialReady = false;
    }
});

registerShortcuts();
applyNativePauseRule();
applyMutedNativeAudioEvents();
syncMenuNametags(true);
// ── Crosshair Personalizável (visível somente com botão direito) ──
const CROSSHAIR_EDITOR_URL = 'fw://resources/viccs-ui/ui/crosshair/index.html';
let crosshairEditorView = -1;
let crosshairEditorReady = false;
let crosshairEditorOpen = false;
let crosshairEditorLease = null;
let pendingCrosshairState = null;
let crosshairState = {
    enabled: true,
    activePresetId: 'default',
    presets: [],
    activePreset: {
        config: {
            color: '#F5D276',
            opacity: 0.92,
            outlineEnabled: true,
            outlineColor: '#0A0808',
            outlineOpacity: 0.85,
            outlineThickness: 1,
            centerDotEnabled: true,
            centerDotOpacity: 0.95,
            centerDotThickness: 2,
            innerEnabled: true,
            innerOpacity: 0.92,
            innerLength: 7,
            innerThickness: 2,
            innerOffset: 4,
            outerEnabled: false,
            outerOpacity: 0.65,
            outerLength: 5,
            outerThickness: 2,
            outerOffset: 10,
            movementErrorEnabled: true,
            movementErrorScale: 6,
            firingErrorEnabled: true,
            firingErrorScale: 8,
        },
    },
};
let crosshairPollTimer = null;
let crosshairLastVisible = false;
let crosshairLastSpread = -1;
let crosshairFireBloom = 0;
let crosshairAimByShortcut = false;
let crosshairLastAimDown = false;
let crosshairApiProbed = false;
let crosshairLastBlockedReason = '';

function isCrosshairDebugEnabled() {
    return Boolean(crosshairState?.debug || hudConfig?.debugMode);
}

function logCrosshairDiag(event, extra = {}) {
    if (!isCrosshairDebugEnabled()) return;
    try {
        logger.info(`[crosshair:diag] ${event} ${JSON.stringify(extra)}`);
    } catch (_) {}
}

function probeCrosshairInputApisOnce() {
    if (crosshairApiProbed) return;
    crosshairApiProbed = true;
    const inp = typeof Input !== 'undefined' ? Input : null;
    logCrosshairDiag('api_probe', {
        hasInput: Boolean(inp),
        hasIsKeyDown: typeof inp?.isKeyDown === 'function',
        hasIsMouseButtonDown: typeof inp?.isMouseButtonDown === 'function',
        hasIsMouseDown: typeof inp?.isMouseDown === 'function',
        hasShortcuts: typeof Hmp?.input?.shortcuts?.register === 'function',
        hudView,
        hudReady,
    });
}

function getCrosshairBlockedReason() {
    if (!crosshairState?.enabled) return 'disabled';
    if (crosshairEditorOpen) return 'editor_open';
    if (bookOpen) return 'book_open';
    if (hudEditorOpen) return 'hud_editor_open';
    if (parchmentFocused) return 'parchment_focused';
    if (worldMapOpen) return 'worldmap_open';
    if (nativeSettingsBypass) return 'native_settings';
    if (typeof Hmp?.input?.controls?.held === 'function' && Hmp.input.controls.held()) return 'controls_held';
    return '';
}

function isCrosshairBlocked() {
    return Boolean(getCrosshairBlockedReason());
}

function setCrosshairAimFromShortcut(down) {
    crosshairAimByShortcut = Boolean(down);
    logCrosshairDiag(down ? 'shortcut_down' : 'shortcut_up', {
        blocked: getCrosshairBlockedReason() || null,
        hudView,
        hudReady,
    });
    tickCrosshairPoll();
}

function isAimButtonDown() {
    if (crosshairAimByShortcut) return true;
    try {
        if (typeof Input !== 'undefined' && typeof Input.isKeyDown === 'function') {
            for (const k of ['mouse2', 'RightMouseButton', 'rightmousebutton', 'MouseRight', 'mouseright', 'rmb', 'VK_RBUTTON']) {
                try {
                    if (Input.isKeyDown(k)) return true;
                } catch (_) {}
            }
        }
        if (typeof Input !== 'undefined' && typeof Input.isMouseButtonDown === 'function') {
            if (Input.isMouseButtonDown(1)) return true;
        }
        if (typeof Input !== 'undefined' && typeof Input.isMouseDown === 'function') {
            if (Input.isMouseDown(1)) return true;
        }
    } catch (_) {}
    return false;
}

function pushCrosshairHud(visible, spreadPx = 0) {
    if (hudView < 0 || !hudReady) return;
    if (visible === crosshairLastVisible && Math.abs(spreadPx - crosshairLastSpread) < 0.25) return;
    crosshairLastVisible = visible;
    crosshairLastSpread = spreadPx;
    logCrosshairDiag('hud_emit', {
        visible,
        spreadPx,
        presetId: crosshairState?.activePresetId || 'default',
        color: crosshairState?.activePreset?.config?.color || '#F5D276',
    });
    try {
        Web.emit(hudView, 'viccs:ui:crosshair:hud', {
            visible,
            spreadPx,
            config: crosshairState?.activePreset?.config || {},
        });
    } catch (_) {}
}

function tickCrosshairPoll() {
    probeCrosshairInputApisOnce();
    const blockedReason = getCrosshairBlockedReason();
    if (blockedReason) {
        if (crosshairAimByShortcut) crosshairAimByShortcut = false;
        if (blockedReason !== crosshairLastBlockedReason) {
            crosshairLastBlockedReason = blockedReason;
            logCrosshairDiag('blocked', { reason: blockedReason });
        }
        crosshairFireBloom = Math.max(0, crosshairFireBloom - 1.2);
        pushCrosshairHud(false, 0);
        return;
    }
    if (crosshairLastBlockedReason) {
        crosshairLastBlockedReason = '';
    }
    const aimDown = isAimButtonDown();
    if (aimDown !== crosshairLastAimDown) {
        crosshairLastAimDown = aimDown;
        logCrosshairDiag('poll_aim_change', { aimDown, byShortcut: crosshairAimByShortcut });
    }
    if (!aimDown) {
        crosshairFireBloom = Math.max(0, crosshairFireBloom - 1.2);
        pushCrosshairHud(false, 0);
        return;
    }
    const cfg = crosshairState?.activePreset?.config || {};
    const moving = isMoveKeyCurrentlyDown();
    const moveSpread = cfg.movementErrorEnabled && moving ? (Number(cfg.movementErrorScale) || 0) : 0;
    const fireSpread = cfg.firingErrorEnabled ? crosshairFireBloom : 0;
    crosshairFireBloom = Math.max(0, crosshairFireBloom * 0.84 - 0.15);
    pushCrosshairHud(true, Math.round((moveSpread + fireSpread) * 10) / 10);
}

function startCrosshairPoll() {
    if (crosshairPollTimer) return;
    crosshairPollTimer = setInterval(tickCrosshairPoll, 33);
    if (typeof crosshairPollTimer?.unref === 'function') {
        try { crosshairPollTimer.unref(); } catch (_) {}
    }
    logCrosshairDiag('poll_started', { intervalMs: 33 });
}

function stopCrosshairPoll() {
    crosshairAimByShortcut = false;
    crosshairLastAimDown = false;
    if (crosshairPollTimer) {
        clearInterval(crosshairPollTimer);
        crosshairPollTimer = null;
    }
    pushCrosshairHud(false, 0);
}

function triggerCrosshairFireBloom() {
    const cfg = crosshairState?.activePreset?.config || {};
    if (!cfg.firingErrorEnabled) return;
    crosshairFireBloom = Math.max(crosshairFireBloom, Number(cfg.firingErrorScale) || 0);
}

function closeCrosshairEditor() {
    if (!crosshairEditorOpen) return;
    crosshairEditorOpen = false;
    try {
        if (crosshairEditorView >= 0) {
            Web.emit(crosshairEditorView, 'viccs:ui:crosshair:close', {});
            Web.focusView(crosshairEditorView, false);
            Web.hideView(crosshairEditorView);
        }
    } finally {
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-ui:crosshair', open: false })); } catch (_) {}
        try {
            if (typeof crosshairEditorLease === 'function') crosshairEditorLease();
            else crosshairEditorLease?.release?.();
        } catch (_) {}
        crosshairEditorLease = null;
        try { Events.emit('viccs:ui:overlayClosed', { owner: 'crosshair' }); } catch (_) {}
    }
}

function ensureCrosshairEditorView() {
    if (crosshairEditorView >= 0) return crosshairEditorView;
    crosshairEditorView = Web.createView(CROSSHAIR_EDITOR_URL, { visible: false, focus: false, zIndex: 232 });
    if (crosshairEditorView < 0) return -1;
    Web.on(crosshairEditorView, 'ready', () => {
        crosshairEditorReady = true;
        const payload = pendingCrosshairState || crosshairState;
        pendingCrosshairState = null;
        try { Web.emit(crosshairEditorView, 'viccs:ui:crosshair:state', payload); } catch (_) {}
    });
    Web.on(crosshairEditorView, 'close', () => closeCrosshairEditor());
    Web.on(crosshairEditorView, 'action', (raw) => {
        const msg = parseJsonSafe(raw, {});
        if (!msg.event) return;
        Events.emitServer(String(msg.event), JSON.stringify(msg.payload || {}));
    });
    return crosshairEditorView;
}

Events.on('localSpellCast', triggerCrosshairFireBloom);
Events.on('viccs:spells:castApproved', triggerCrosshairFireBloom);

Events.on('viccs:ui:crosshair:state', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (!data || typeof data !== 'object') return;
    crosshairState = data;
    crosshairLastSpread = -1;
    if (crosshairState.enabled !== false && typeof Hud?.hideGroup === 'function') {
        try { Hud.hideGroup('reticle'); } catch (_) {}
    }
    if (crosshairEditorView >= 0 && crosshairEditorReady) {
        try { Web.emit(crosshairEditorView, 'viccs:ui:crosshair:state', data); } catch (_) {}
    } else {
        pendingCrosshairState = data;
    }
});

Events.on('viccs:ui:crosshair:open', (raw) => {
    const data = parseJsonSafe(raw, null);
    if (data && typeof data === 'object' && Array.isArray(data.presets)) {
        crosshairState = data;
    }
    const v = ensureCrosshairEditorView();
    if (v < 0) return;
    pushCrosshairHud(false, 0);
    crosshairEditorOpen = true;
    try {
        if (!crosshairEditorLease && typeof Hmp?.input?.controls?.acquire === 'function') {
            crosshairEditorLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'crosshair-editor' });
        }
    } catch (_) {}
    try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-ui:crosshair', open: true })); } catch (_) {}
    Web.showView(v);
    Web.focusView(v, true);
    if (crosshairEditorReady) {
        pendingCrosshairState = null;
        try { Web.emit(v, 'viccs:ui:crosshair:state', crosshairState); } catch (_) {}
    } else {
        pendingCrosshairState = crosshairState;
    }
});

Events.on('viccs:ui:crosshair:feedback', (raw) => {
    if (crosshairEditorView >= 0 && crosshairEditorReady) {
        try { Web.emit(crosshairEditorView, 'viccs:ui:crosshair:feedback', parseJsonSafe(raw, {})); } catch (_) {}
    }
});

// ── Restart imersivo overlay (Frente C) ──
const RESTART_URL = 'fw://resources/viccs-ui/ui/restart/index.html';
let restartView = -1;
let restartReady = false;
let pendingRestartState = null;
let restartHideTimer = null;

function ensureRestartView() {
    if (restartView >= 0) return true;
    restartView = Web.createView(RESTART_URL, { visible: false, focus: false, zIndex: 190 });
    if (restartView < 0) return false;
    Web.on(restartView, 'ready', () => {
        restartReady = true;
        if (pendingRestartState) {
            try { Web.emit(restartView, 'viccs:ui:restart:state', pendingRestartState); } catch (_) {}
            pendingRestartState = null;
        }
    });
    return true;
}

Events.on('viccs:ui:restart:state', (raw) => {
    const state = parseJsonSafe(raw, {});
    if (restartHideTimer) { clearTimeout(restartHideTimer); restartHideTimer = null; }
    ensureRestartView();
    if (restartView >= 0) { try { Web.showView(restartView); } catch (_) {} }
    if (!restartReady) { pendingRestartState = state; return; }
    try { Web.emit(restartView, 'viccs:ui:restart:state', state); } catch (_) {}
    if (state.status === 'cancelling' || state.status === 'cancelled') {
        restartHideTimer = setTimeout(() => { try { Web.hideView(restartView); } catch (_) {} }, 2200);
    }
});

// ── Desmaio 90s overlay + Glifo mob morrendo (Frente D) ──
const DOWNED_URL = 'fw://resources/viccs-ui/ui/downed/index.html';
let downedView = -1;
let downedReady = false;
let pendingDownedState = null;

let downedControlLease = null;

function serializeCefPayload(raw) {
    if (typeof raw === 'string') return raw.trim() ? raw : '{}';
    try { return JSON.stringify(raw && typeof raw === 'object' ? raw : {}); } catch (_) { return '{}'; }
}

function releaseDownedControls() {
    if (downedControlLease) {
        try { downedControlLease.release(); } catch (_) {}
        downedControlLease = null;
    }
}

function ensureDownedView() {
    if (downedView >= 0) return true;
    downedView = Web.createView(DOWNED_URL, { visible: false, focus: false, zIndex: 210 });
    if (downedView < 0) return false;
    Web.on(downedView, 'ready', () => {
        downedReady = true;
        if (pendingDownedState) {
            try { Web.emit(downedView, 'viccs:ui:downed:state', pendingDownedState); } catch (_) {}
            pendingDownedState = null;
        }
    });
    Web.on(downedView, 'downed:giveUp', (raw) => {
        Events.emitServer('downed:giveUp', serializeCefPayload(raw));
    });
    Web.on(downedView, 'downed:selectDestination', (raw) => {
        Events.emitServer('downed:selectDestination', serializeCefPayload(raw));
    });
    return true;
}

Events.on('viccs:ui:downed:state', (raw) => {
    const state = parseJsonSafe(raw, {});
    ensureDownedView();
    if (state.visible === false || state.active === false) {
        releaseDownedControls();
        if (downedView >= 0) { try { Web.focusView(downedView, false); Web.hideView(downedView); } catch (_) {} }
        return;
    }
    try {
        if (!downedControlLease && typeof Hmp?.input?.controls?.acquire === 'function') {
            downedControlLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'downed' });
        }
    } catch (_) {}
    if (downedView >= 0) { try { Web.showView(downedView); Web.focusView(downedView, true); } catch (_) {} }
    if (!downedReady) { pendingDownedState = state; return; }
    try { Web.emit(downedView, 'viccs:ui:downed:state', state); } catch (_) {}
});

const _mobGlyphBridgeMod = (typeof globalThis !== 'undefined' && globalThis.ViccsMobGlyphBridge)
    ? globalThis.ViccsMobGlyphBridge
    : (typeof require === 'function' ? (() => { try { return require('./mob-glyph-bridge'); } catch (_) { return null; } })() : null);
const mobGlyphBridge = _mobGlyphBridgeMod && typeof _mobGlyphBridgeMod.createMobGlyphBridge === 'function'
    ? _mobGlyphBridgeMod.createMobGlyphBridge({
        events: typeof Events !== 'undefined' ? Events : null,
        camera: typeof Camera !== 'undefined' ? Camera : null,
        localPlayer: typeof LocalPlayer !== 'undefined' ? LocalPlayer : null,
        isHudReady: () => hudView >= 0 && hudReady,
        emitToHud: (evName, payload) => {
            if (hudView >= 0 && hudReady) {
                try { Web.emit(hudView, evName, payload); } catch (_) {}
            }
        },
    })
    : { start: () => {}, stop: () => {} };
mobGlyphBridge.start();

const _dmgBridgeMod = (typeof globalThis !== 'undefined' && globalThis.ViccsDamageNumberBridge)
    ? globalThis.ViccsDamageNumberBridge
    : (typeof require === 'function' ? (() => { try { return require('./damage-number-bridge'); } catch (_) { return null; } })() : null);
const damageNumberBridge = _dmgBridgeMod && typeof _dmgBridgeMod.createDamageNumberBridge === 'function'
    ? _dmgBridgeMod.createDamageNumberBridge({
        events: typeof Events !== 'undefined' ? Events : null,
        camera: typeof Camera !== 'undefined' ? Camera : null,
        isHudReady: () => hudView >= 0 && hudReady,
        emitToHud: (evName, payload) => {
            if (hudView >= 0 && hudReady) {
                try { Web.emit(hudView, evName, payload); } catch (_) {}
            }
        },
    })
    : { start: () => {}, stop: () => {} };
damageNumberBridge.start();

const _dropBridgeMod = (typeof globalThis !== 'undefined' && globalThis.ViccsWorldDropBridge)
    ? globalThis.ViccsWorldDropBridge
    : (typeof require === 'function' ? (() => { try { return require('./world-drop-bridge'); } catch (_) { return null; } })() : null);
const worldDropBridge = _dropBridgeMod && typeof _dropBridgeMod.createWorldDropBridge === 'function'
    ? _dropBridgeMod.createWorldDropBridge({
        events: typeof Events !== 'undefined' ? Events : null,
        camera: typeof Camera !== 'undefined' ? Camera : null,
        localPlayer: typeof LocalPlayer !== 'undefined' ? LocalPlayer : null,
        audio: typeof Audio !== 'undefined' ? Audio : null,
        isAudioAllowed: () => clientAudioPrefs.sfxEnabled !== false && clientAudioPrefs.volume > 0,
        allowNodeProximitySfx: false,
        isAltHeld: () => eyeHoldPressed || eyeOpen || isEyeHoldKeyPhysicallyDown(),
        isHudReady: () => hudView >= 0 && hudReady,
        emitToHud: (evName, payload) => {
            if (hudView >= 0 && hudReady) {
                try { Web.emit(hudView, evName, payload); } catch (_) {}
            }
        },
    })
    : { start: () => {}, stop: () => {} };
worldDropBridge.start();

const _gatherBridgeMod = (typeof globalThis !== 'undefined' && globalThis.ViccsGatherBridge)
    ? globalThis.ViccsGatherBridge
    : (typeof require === 'function' ? (() => { try { return require('./gather-bridge'); } catch (_) { return null; } })() : null);
const gatherBridge = _gatherBridgeMod && typeof _gatherBridgeMod.createGatherBridge === 'function'
    ? _gatherBridgeMod.createGatherBridge({
        events: typeof Events !== 'undefined' ? Events : null,
        camera: typeof Camera !== 'undefined' ? Camera : null,
        isHudReady: () => hudView >= 0 && hudReady,
        emitToHud: (evName, payload) => {
            if (hudView >= 0 && hudReady) {
                try { Web.emit(hudView, evName, payload); } catch (_) {}
            }
        },
    })
    : { start: () => {}, stop: () => {} };
gatherBridge.start();

// ── Camera 1ª/3ª pessoa + Keybinds remapeáveis (Frente E) ──
const _camMod = (typeof globalThis !== 'undefined' && globalThis.ViccsCameraController)
    ? globalThis.ViccsCameraController
    : (typeof require === 'function' ? (() => { try { return require('./camera-controller'); } catch (_) { return null; } })() : null);
const cameraController = _camMod && typeof _camMod.createCameraController === 'function'
    ? _camMod.createCameraController({ logger: typeof console !== 'undefined' ? console : undefined })
    : {
        getState: () => ({ supported: false, distanceSupported: false, firstPerson: false, distanceScale: 1 }),
        toggleFirstPerson: () => ({ ok: false, reason: 'first_person_unsupported', supported: false, firstPerson: false }),
        setDistanceScale: () => ({ ok: false, distanceSupported: false, distanceScale: 1 }),
    };
function describeFirstPersonFailure(reason) {
    if (reason === 'director_cam_active') {
        return 'Saia da Director Cam (ESC) para usar Primeira Pessoa.';
    }
    if (reason === 'first_person_unsupported') {
        return 'Primeira Pessoa indisponível nesta versão do cliente.';
    }
    if (reason === 'set_first_person_failed') {
        return 'Falha ao alternar Primeira Pessoa neste cliente.';
    }
    return 'Não foi possível alternar Primeira Pessoa.';
}
const KEYBINDS_URL = 'fw://resources/viccs-ui/ui/keybinds/index.html';
const LOADOUT_ROMAN = ['I', 'II', 'III', 'IV'];
let keybindsView = -1;
let keybindsReady = false;
let keybindsOpen = false;
let keybindsLease = null;
let keybindsEscapeDisposer = null;
let pendingKeybindsState = null;
let cameraShortcutKey = 'f7';
let cameraShortcutDispose = null;
let spellLoadoutNextKey = 'x';
let spellLoadoutPrevKey = 'u';
const dynamicShortcutDisposers = new Map();

function disposeDynamicShortcut(id) {
    const prev = dynamicShortcutDisposers.get(id);
    if (typeof prev === 'function') {
        try { prev(); } catch (_) {}
    }
    dynamicShortcutDisposers.delete(id);
    try {
        if (typeof Hmp?.input?.shortcuts?.unregister === 'function') {
            Hmp.input.shortcuts.unregister('viccs-ui', id);
        }
    } catch (_) {}
}

function disposeAllDynamicShortcuts() {
    for (const id of Array.from(dynamicShortcutDisposers.keys())) {
        disposeDynamicShortcut(id);
    }
}

function registerDynamicShortcut(id, keyName, handler, options = {}) {
    disposeDynamicShortcut(id);
    const normalized = String(keyName || '').trim().toLowerCase();
    if (!normalized || normalized === 'none' || normalized === 'off') return false;
    try {
        if (typeof Hmp?.input?.shortcuts?.register === 'function') {
            const ret = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id,
                key: normalized,
                state: options.state || 'down',
                priority: Number.isFinite(Number(options.priority)) ? Number(options.priority) : 38,
                when: typeof options.when === 'function' ? options.when : undefined,
                handler,
            });
            const dispose = typeof ret === 'function'
                ? ret
                : (typeof ret?.dispose === 'function' ? () => ret.dispose() : null);
            if (dispose) dynamicShortcutDisposers.set(id, dispose);
            return true;
        }
    } catch (_) {}
    return false;
}

function canCycleSpellLoadout() {
    return (
        !keybindsOpen
        && !bookOpen
        && !hudEditorOpen
        && !worldMapOpen
        && !gringottesOpen
        && !marketOpen
        && !eyeOpen
        && !parchmentFocused
        && !crosshairEditorOpen
        && activeExternalOverlays.size === 0
        && !(Hmp.input?.controls?.held?.())
    );
}

function registerSpellLoadoutShortcuts(nextKey = spellLoadoutNextKey, prevKey = spellLoadoutPrevKey) {
    const resolvedNext = String(nextKey || 'x').trim().toLowerCase();
    const resolvedPrev = String(prevKey || 'u').trim().toLowerCase();
    spellLoadoutNextKey = resolvedNext || 'x';
    spellLoadoutPrevKey = resolvedPrev || 'u';
    registerDynamicShortcut(
        'spell-loadout-next',
        spellLoadoutNextKey,
        () => {
            Events.emitServer('viccs:spells:loadout:cycle', JSON.stringify({ delta: 1 }));
        },
        { priority: 38, when: canCycleSpellLoadout },
    );
    registerDynamicShortcut(
        'spell-loadout-prev',
        spellLoadoutPrevKey,
        () => {
            Events.emitServer('viccs:spells:loadout:cycle', JSON.stringify({ delta: -1 }));
        },
        { priority: 38, when: canCycleSpellLoadout },
    );
}

function forwardHudLoadout(data) {
    if (hudView < 0 || !hudReady) return;
    const src = (data && typeof data === 'object') ? data : (hudSpells && typeof hudSpells === 'object' ? hudSpells : {});
    const rawIdx = Number(src.activeLoadoutIndex ?? src.loadoutIndex);
    const activeLoadoutIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < LOADOUT_ROMAN.length ? rawIdx : 0;
    const activeLoadoutRoman = (typeof src.activeLoadoutRoman === 'string' && src.activeLoadoutRoman)
        ? src.activeLoadoutRoman
        : (LOADOUT_ROMAN[activeLoadoutIndex] || 'I');
    const loadoutCount = Number.isFinite(Number(src.loadoutCount)) && Number(src.loadoutCount) > 0
        ? Math.trunc(Number(src.loadoutCount))
        : LOADOUT_ROMAN.length;
    try {
        Web.emit(hudView, 'viccs:ui:hud:loadout', {
            activeLoadoutIndex,
            activeLoadoutRoman,
            loadoutCount,
            nextKey: spellLoadoutNextKey,
            prevKey: spellLoadoutPrevKey,
        });
    } catch (_) {}
}

function registerCameraShortcut(keyName) {
    if (typeof cameraShortcutDispose === 'function') {
        try { cameraShortcutDispose(); } catch (_) {}
        cameraShortcutDispose = null;
    }
    try {
        if (typeof Hmp?.input?.shortcuts?.unregister === 'function') {
            Hmp.input.shortcuts.unregister('viccs-ui', 'camera-toggle-fp');
        }
    } catch (_) {}
    cameraShortcutKey = String(keyName || 'f7').toLowerCase();
    try {
        if (typeof Hmp?.input?.shortcuts?.register === 'function') {
            const ret = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'camera-toggle-fp',
                key: cameraShortcutKey,
                priority: 40,
                handler: () => {
                    if (keybindsOpen) return;
                    const res = cameraController.toggleFirstPerson();
                    if (!res || res.ok === false) {
                        notifyClient(describeFirstPersonFailure(res?.reason), 'warning', 'Câmera');
                    }
                },
            });
            if (typeof ret === 'function') cameraShortcutDispose = ret;
            else if (typeof ret?.dispose === 'function') cameraShortcutDispose = () => ret.dispose();
        }
    } catch (_) {}
}

// Sincroniza trava anti-conflito + ocultação completa da HUD com Director Cam (Painel Admin F4)
try {
    if (typeof Events !== 'undefined' && typeof Events.on === 'function') {
        Events.on('viccs:admin:directorState', (raw) => {
            let parsed = null;
            if (raw && typeof raw === 'object') parsed = raw;
            else if (typeof raw === 'string') {
                try { parsed = JSON.parse(raw); } catch (_) { parsed = null; }
            }
            const active = Boolean(parsed?.active);
            const hideHud = Boolean(active && parsed?.hideHud);
            if (typeof cameraController.setDirectorActive === 'function') {
                cameraController.setDirectorActive(active);
            }
            directorHudHidden = hideHud;
            setBookHudHidden(hideHud);
            if (hideHud) {
                hideHudViewNow(true);
            } else if (hudView >= 0 && hudReady) {
                pushHudUpdate();
            }
        });
    }
} catch (_) {}

function applyEffectiveKeybinds(effective) {
    if (!effective || typeof effective !== 'object') return;
    if (effective['camera-toggle-fp']) {
        registerCameraShortcut(effective['camera-toggle-fp']);
    }
    const nextLoadout = effective['spell-loadout-next'];
    const prevLoadout = effective['spell-loadout-prev'];
    if (nextLoadout !== undefined || prevLoadout !== undefined) {
        registerSpellLoadoutShortcuts(
            nextLoadout !== undefined ? nextLoadout : spellLoadoutNextKey,
            prevLoadout !== undefined ? prevLoadout : spellLoadoutPrevKey,
        );
        forwardHudLoadout(hudSpells);
    }
    if (effective['voice-ptt']) {
        const nextPtt = String(effective['voice-ptt']).trim().toLowerCase();
        userVoicePttOverride = nextPtt;
        voiceConfig.pushToTalkKey = nextPtt;
        if (typeof Voice !== 'undefined' && typeof Voice.setPushToTalkKey === 'function') {
            try { Voice.setPushToTalkKey(nextPtt); } catch (_) { }
        }
        pushHudUpdate();
    }
    try { Events.emit('viccs:keybinds:changed', JSON.stringify(effective)); } catch (_) {}
}

function bindKeybindsEscape() {
    if (keybindsEscapeDisposer) return;
    try {
        if (typeof Hmp?.input?.shortcuts?.register === 'function') {
            const ret = Hmp.input.shortcuts.register({
                resource: 'viccs-ui',
                id: 'keybinds-close-esc',
                key: 'escape',
                state: 'down',
                priority: 70,
                when: () => keybindsOpen,
                handler: () => {
                    if (keybindsOpen) closeKeybindsPanel();
                },
            });
            keybindsEscapeDisposer = typeof ret === 'function'
                ? ret
                : (typeof ret?.dispose === 'function' ? () => ret.dispose() : null);
        }
    } catch (_) {}
}

function closeKeybindsPanel() {
    if (!keybindsOpen && !keybindsLease && !keybindsEscapeDisposer) return;
    keybindsOpen = false;
    if (keybindsView >= 0) {
        try { Web.focusView(keybindsView, false); } catch (_) {}
        try { Web.hideView(keybindsView); } catch (_) {}
    }
    if (keybindsEscapeDisposer) {
        try { keybindsEscapeDisposer(); } catch (_) {}
        keybindsEscapeDisposer = null;
    }
    try {
        if (typeof keybindsLease === 'function') keybindsLease();
        else keybindsLease?.release?.();
    } catch (_) {}
    keybindsLease = null;
    try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-ui:keybinds', open: false })); } catch (_) {}
    try { Events.emit('viccs:ui:overlayClosed', JSON.stringify({ source: 'viccs-ui:keybinds' })); } catch (_) {}
}

function openKeybindsPanel() {
    closeEyeOverlay();
    closeWorldMapOverlay();
    closeBookOverlay(true);
    if (!ensureKeybindsView()) return;
    keybindsOpen = true;
    try {
        if (!keybindsLease && typeof Hmp?.input?.controls?.acquire === 'function') {
            keybindsLease = Hmp.input.controls.acquire({ resource: 'viccs-ui', id: 'keybinds' });
        }
    } catch (_) {}
    try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-ui:keybinds', open: true })); } catch (_) {}
    try {
        Web.showView(keybindsView);
        Web.focusView(keybindsView, true);
    } catch (_) {}
    bindKeybindsEscape();
    const currentVoicePtt = String((typeof userVoicePttOverride !== 'undefined' ? userVoicePttOverride : '') || (typeof voiceConfig !== 'undefined' ? voiceConfig?.pushToTalkKey : '') || '').trim().toLowerCase();
    if (currentVoicePtt && keybindsReady) {
        try { Web.emit(keybindsView, 'viccs:keybinds:voicePtt', { key: currentVoicePtt, pttKey: currentVoicePtt }); } catch (_) {}
    }
    Events.emitServer('viccs:ui:keybinds:action', JSON.stringify({ action: 'keybinds:ready' }));
}

function ensureKeybindsView() {
    if (keybindsView >= 0) return true;
    keybindsView = Web.createView(KEYBINDS_URL, { visible: false, focus: false, zIndex: 224 });
    if (keybindsView < 0) return false;
    Web.on(keybindsView, 'ready', () => {
        keybindsReady = true;
        const currentVoicePtt = String((typeof userVoicePttOverride !== 'undefined' ? userVoicePttOverride : '') || (typeof voiceConfig !== 'undefined' ? voiceConfig?.pushToTalkKey : '') || '').trim().toLowerCase();
        if (currentVoicePtt) {
            try { Web.emit(keybindsView, 'viccs:keybinds:voicePtt', { key: currentVoicePtt, pttKey: currentVoicePtt }); } catch (_) {}
        }
        Events.emitServer('viccs:ui:keybinds:action', JSON.stringify({ action: 'keybinds:ready' }));
        if (pendingKeybindsState) {
            try {
                Web.emit(keybindsView, 'viccs:ui:keybinds:state', {
                    ...pendingKeybindsState,
                    voicePttKey: pendingKeybindsState.voicePttKey || currentVoicePtt || undefined,
                    camera: cameraController.getState(),
                });
            } catch (_) {}
            pendingKeybindsState = null;
        }
    });
    Web.on(keybindsView, 'close', () => {
        closeKeybindsPanel();
    });
    Web.on(keybindsView, 'action', (raw) => {
        const msg = parseJsonSafe(raw, {});
        const evt = String(msg.event || msg.action || '');
        const payload = (msg.payload && typeof msg.payload === 'object') ? msg.payload : msg;
        if (evt === 'keybinds:ready' && !keybindsReady) {
            keybindsReady = true;
            if (pendingKeybindsState) {
                try { Web.emit(keybindsView, 'viccs:ui:keybinds:state', { ...pendingKeybindsState, camera: cameraController.getState() }); } catch (_) {}
                pendingKeybindsState = null;
            }
        }
        if (evt === 'keybinds:close') {
            closeKeybindsPanel();
            return;
        }
        if (evt === 'camera:toggleFirstPerson') {
            const cam = cameraController.toggleFirstPerson();
            const failed = !cam || cam.ok === false;
            try {
                Web.emit(keybindsView, 'viccs:ui:keybinds:state', failed
                    ? { ok: false, error: describeFirstPersonFailure(cam?.reason), camera: cam }
                    : { ok: true, camera: cam });
            } catch (_) {}
            return;
        }
        if (evt === 'camera:setDistanceScale') {
            const cam = cameraController.setDistanceScale(payload.scale);
            try { Web.emit(keybindsView, 'viccs:ui:keybinds:state', { camera: cam }); } catch (_) {}
            return;
        }
        Events.emitServer('viccs:ui:keybinds:action', JSON.stringify({ ...payload, action: evt }));
    });
    return true;
}

Events.on('viccs:ui:keybinds:state', (raw) => {
    const state = parseJsonSafe(raw, {});
    const effective = state?.state?.effective || state?.effective;
    if (effective && typeof effective === 'object') {
        applyEffectiveKeybinds(effective);
    }
    const currentVoicePtt = String((typeof userVoicePttOverride !== 'undefined' ? userVoicePttOverride : '') || (typeof voiceConfig !== 'undefined' ? voiceConfig?.pushToTalkKey : '') || '').trim().toLowerCase();
    const enriched = {
        ...state,
        voicePttKey: state?.voicePttKey || currentVoicePtt || undefined,
        camera: cameraController.getState(),
    };
    if (keybindsView >= 0 && keybindsReady) {
        try { Web.emit(keybindsView, 'viccs:ui:keybinds:state', enriched); } catch (_) {}
    } else {
        pendingKeybindsState = enriched;
    }
});

Events.on('viccs:ui:keybinds:effective', (raw) => {
    const effective = parseJsonSafe(raw, {});
    applyEffectiveKeybinds(effective);
});

Events.on('viccs:ui:keybinds:open', () => {
    openKeybindsPanel();
});

registerCameraShortcut(cameraShortcutKey);
registerSpellLoadoutShortcuts(spellLoadoutNextKey, spellLoadoutPrevKey);
