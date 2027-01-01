// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spells Panel & Slot Casting Client Entry Point
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-spells';
const Hmp = Imports.get('hmp-lib');
const logger = Hmp.logger.create(RESOURCE_NAME);

let panelView = -1;
let panelReady = false;
let panelOpen = false;
let currentState = {
    learnedCount: 1,
    learned: [],
    slots: [],
    activeSpell: null,
    allowDuplicateSlots: false,
    shortcutKey: 'k',
};

let shortcutHandle = null;
const slotShortcutDisposers = [];
let keyLease = null;
const activeNativeToggles = new Set();
let lastKnownManaExact = 100;
let lastFizzleAt = 0;
let targetEffectTimer = null;
let targetEffectLease = false;

const MAX_SPELL_SLOTS = 4;
const INPUT_BUFFER_WINDOW_MS = 160;
const MIN_SLOT_CAST_GAP_MS = 120;
const CAST_DIAG_THROTTLE_MS = 600;
const CAST_DIAG_SENTINEL_THROTTLE_MS = 30000;
const NATIVE_SENTINEL_MAX_MS = 750;
const NATIVE_SENTINEL_MIN_CONFIG_CD_SEC = 3;
const NATIVE_STUCK_DELTA_MS = 120;
const NATIVE_STUCK_ELAPSED_MS = 350;
const LOADOUT_SYNC_SUPPRESS_MS = 700;
const RECENT_CLIENT_CAST_MS = 5000;
const GATHERING_SAFETY_TTL_MS = 15000;
const NATIVE_SPELL_SLOT_ALIASES = Object.freeze({
    bombarda: 'expulso',
});
let bufferedSlotCast = null;
let bufferedSlotCastTimer = null;
const lastSlotCastEmitAt = new Map();
const castDiagLastAt = new Map();
const recentClientSpellCasts = new Map();
const nativeCooldownObs = new Map();
let lastLoadoutChangeAt = 0;
let lastLoadoutSignature = '';
let clientGatheringActive = false;
let clientGatheringUntil = 0;

function isClientGatheringActive(now = Date.now()) {
    if (!clientGatheringActive) return false;
    if (clientGatheringUntil > 0 && now >= clientGatheringUntil) {
        clientGatheringActive = false;
        clientGatheringUntil = 0;
        return false;
    }
    return true;
}

function getActiveLoadoutIndexForDiag() {
    if (Number.isInteger(Number(currentState?.activeLoadoutIndex))) {
        return Number(currentState.activeLoadoutIndex);
    }
    try {
        if (typeof Spells !== 'undefined' && typeof Spells.currentLoadout === 'function') {
            const idx = Number(Spells.currentLoadout());
            if (Number.isInteger(idx)) return idx;
        }
    } catch (_) { }
    return null;
}

function logCastDiag(fields = {}) {
    const spellId = String(fields.spellId || fields.spell || '-').trim() || '-';
    const reason = String(fields.reason || '-').trim() || '-';
    const throttleKey = `${spellId.toLowerCase()}:${reason.toLowerCase()}`;
    const throttleMs = Number(fields.throttleMs) > 0 ? Number(fields.throttleMs) : CAST_DIAG_THROTTLE_MS;
    const now = Date.now();
    const prevAt = Number(castDiagLastAt.get(throttleKey) || 0);
    if (prevAt > 0 && (now - prevAt) < throttleMs) return false;
    castDiagLastAt.set(throttleKey, now);
    const parts = [
        `source=${fields.source ?? '-'}`,
        `spellId=${spellId}`,
        `slot=${fields.slot ?? '-'}`,
        `loadout=${fields.loadout ?? '-'}`,
        `gathering=${Boolean(fields.gathering)}`,
        `suppressed=${Boolean(fields.suppressed)}`,
        `reason=${reason}`,
        `nativeCooldownMs=${Number(fields.nativeCooldownMs) || 0}`,
    ];
    if (fields.mana !== undefined) parts.push(`mana=${fields.mana}`);
    try {
        logger?.info?.(`[cast-diag] ${parts.join(' ')}`);
    } catch (_) { }
    return true;
}

function clearBufferedSlotCast() {
    if (bufferedSlotCastTimer) {
        clearTimeout(bufferedSlotCastTimer);
        bufferedSlotCastTimer = null;
    }
    bufferedSlotCast = null;
}

function resolveNativeAliasLower(spellId) {
    const clean = String(spellId || '').trim().toLowerCase();
    return NATIVE_SPELL_SLOT_ALIASES[clean] || clean;
}

function readNumericMana(needsPayload) {
    if (!needsPayload || typeof needsPayload !== 'object') return null;
    const raw = needsPayload.manaExact ?? needsPayload.mana ?? needsPayload.needs?.manaExact ?? needsPayload.needs?.mana;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
}

const BLOCKED_LOCAL_SFX = new Set(['com_38_chest_appearing_stinger']);

function safePlayLocalSfx(name) {
    const clean = String(name || '').trim();
    if (!clean || BLOCKED_LOCAL_SFX.has(clean.toLowerCase())) return false;
    try {
        if (typeof Audio !== 'undefined' && typeof Audio.playSound === 'function') {
            return Boolean(Audio.playSound(clean));
        }
    } catch (_) { }
    return false;
}

const DEFAULT_CAST_FAIL_ABILITY = '/Game/Pawn/Student/Abilities/PartialBody/Wand/ABL_WandCastFail.ABL_WandCastFail';
const DEFAULT_FIZZLE_VFX = '/Game/VFX/Particles/Magic/BasicCast/VFX_P_BasicCast_Fizzle.VFX_P_BasicCast_Fizzle';
const missingAssetsThisSession = new Set();
const warnedMissingAssets = new Set();

function warnMissingAssetOnce(assetPath) {
    if (!assetPath || warnedMissingAssets.has(assetPath)) return;
    warnedMissingAssets.add(assetPath);
    logger?.warn?.(`[viccs-spells] Asset indisponível nesta sessão (silenciado até restart): ${assetPath}`);
}

function tryStopLumosWithNox(spellId, spellsApi = (typeof Spells !== 'undefined' ? Spells : null)) {
    const clean = String(spellId || '').trim();
    const isLumos = clean.toLowerCase() === 'lumos';
    if (!spellsApi) return { ok: false, method: 'none' };

    if (isLumos && typeof spellsApi.castRecord === 'function') {
        try {
            const ok = spellsApi.castRecord('Nox');
            if (ok !== false) {
                return { ok: true, method: 'castRecord:Nox' };
            }
        } catch (_) { }
    }

    if (typeof spellsApi.cast === 'function') {
        const diamondSlot = findDiamondSlotForSpell(clean);
        if (diamondSlot >= 0 && diamondSlot <= 3) {
            try {
                const ok = spellsApi.cast(diamondSlot);
                return { ok: ok !== false, method: 'cast:slot', slot: diamondSlot };
            } catch (_) { }
        }
    }
    return { ok: false, method: 'none' };
}

function playSpellFailAnimationVfxSfx() {
    const now = Date.now();
    if ((now - lastFizzleAt) < 280) return false;
    lastFizzleAt = now;

    try {
        if (typeof Spells !== 'undefined' && typeof Spells.fizzle === 'function') {
            const fizzled = Spells.fizzle();
            if (fizzled) return true;
        }
    } catch (_) { }

    let fallbackUsed = false;
    if (!missingAssetsThisSession.has(DEFAULT_CAST_FAIL_ABILITY)) {
        try {
            if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.playAbility === 'function') {
                const played = LocalPlayer.playAbility(DEFAULT_CAST_FAIL_ABILITY, 'PartialBody');
                if (played === false) {
                    missingAssetsThisSession.add(DEFAULT_CAST_FAIL_ABILITY);
                    warnMissingAssetOnce(DEFAULT_CAST_FAIL_ABILITY);
                } else {
                    fallbackUsed = true;
                }
            }
        } catch (_) {
            missingAssetsThisSession.add(DEFAULT_CAST_FAIL_ABILITY);
            warnMissingAssetOnce(DEFAULT_CAST_FAIL_ABILITY);
        }
    }

    try {
        const audioApi = Imports.get('hmp-audio');
        if (audioApi?.sounds?.play) {
            audioApi.sounds.play({ resource: 'viccs-spells', id: 'spell-sfx' }, 'close');
            fallbackUsed = true;
        } else if (typeof Audio !== 'undefined' && typeof Audio.playSound === 'function') {
            safePlayLocalSfx('UI_Menu_Close');
            fallbackUsed = true;
        }
    } catch (_) { }

    if (!missingAssetsThisSession.has(DEFAULT_FIZZLE_VFX)) {
        try {
            if (typeof Fx !== 'undefined' && typeof Fx.spawn === 'function' && typeof LocalPlayer?.getPosition === 'function') {
                const pos = LocalPlayer.getPosition();
                if (pos && Number.isFinite(Number(pos.x))) {
                    const yawRad = (Number(LocalPlayer?.getRotation?.()?.yaw) || 0) * (Math.PI / 180);
                    const handle = Fx.spawn(DEFAULT_FIZZLE_VFX, {
                        x: Number(pos.x) + Math.cos(yawRad) * 65,
                        y: Number(pos.y) + Math.sin(yawRad) * 65,
                        z: Number(pos.z) + 125,
                        scale: 0.9,
                    });
                    if (handle === false || handle === null || handle === undefined) {
                        missingAssetsThisSession.add(DEFAULT_FIZZLE_VFX);
                        warnMissingAssetOnce(DEFAULT_FIZZLE_VFX);
                    } else {
                        fallbackUsed = true;
                    }
                }
            }
        } catch (_) {
            missingAssetsThisSession.add(DEFAULT_FIZZLE_VFX);
            warnMissingAssetOnce(DEFAULT_FIZZLE_VFX);
        }
    }

    return fallbackUsed;
}

function extractSpellNameFromNative(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    const match = /\/Spells\/([^/]+)\//i.exec(str);
    if (match && match[1]) return match[1].trim();
    const colon = str.indexOf(':');
    if (colon >= 0) return str.slice(colon + 1).trim();
    return str;
}

function findDiamondSlotForSpell(spellId) {
    const clean = String(spellId || '').trim().toLowerCase();
    const alias = resolveNativeAliasLower(clean);
    if (!clean || typeof Spells === 'undefined' || typeof Spells.loadout !== 'function') return -1;
    try {
        const curIdx = typeof Spells.currentLoadout === 'function' ? Number(Spells.currentLoadout()) : 0;
        const loadoutState = Spells.loadout(Number.isInteger(curIdx) ? curIdx : 0);
        const slots = Array.isArray(loadoutState?.slots) ? loadoutState.slots : [];
        for (let i = 0; i < slots.length; i++) {
            const name = extractSpellNameFromNative(slots[i]).toLowerCase();
            if (name && (name === clean || name === alias)) return i;
        }
    } catch (_) {}
    return -1;
}

function syncHudWithNativeCooldowns() {
    if (!currentState || !Array.isArray(currentState.slots)) return currentState;
    const now = Date.now();
    let nativeCooldowns = [];
    try {
        if (typeof Spells !== 'undefined' && typeof Spells.cooldowns === 'function') {
            nativeCooldowns = Spells.cooldowns() || [];
        }
    } catch (_) {
        nativeCooldowns = [];
    }
    const byName = new Map();
    for (const cd of Array.isArray(nativeCooldowns) ? nativeCooldowns : []) {
        const name = extractSpellNameFromNative(cd?.spell).toLowerCase();
        if (name && Number(cd?.remaining) > 0) {
            byName.set(name, cd);
        }
    }

    let changed = false;
    const inLoadoutSyncWindow = lastLoadoutChangeAt > 0 && (now - lastLoadoutChangeAt) < LOADOUT_SYNC_SUPPRESS_MS;
    const activeLoadout = getActiveLoadoutIndexForDiag();
    const gathering = isClientGatheringActive(now);
    const mergedSlots = currentState.slots.map((slot) => {
        if (!slot?.spellId) return slot;
        const rawEndsAt = Number(slot.cooldownEndsAt) || 0;
        let nextSlot = slot;
        if (rawEndsAt > 0 && rawEndsAt <= now) {
            changed = true;
            nextSlot = { ...slot, cooldownRemainingMs: 0, cooldownEndsAt: 0, onCooldown: false };
        }
        const spellKey = String(slot.spellId).toLowerCase();
        const nat = byName.get(spellKey);
        if (!nat) {
            nativeCooldownObs.delete(spellKey);
            return nextSlot;
        }
        const natRemMs = Math.max(0, Math.round(Number(nat.remaining) * 1000));
        const natTotalMs = Math.max(natRemMs, Math.round(Number(nat.total) * 1000));
        const srvRemMs = Number(nextSlot.cooldownEndsAt) > now
            ? Math.max(0, Number(nextSlot.cooldownEndsAt) - now)
            : (Number(nextSlot.cooldownRemainingMs) || 0);
        const lastCastAt = Number(recentClientSpellCasts.get(spellKey) || 0);
        const recentlyCastByPlayer = lastCastAt > 0 && (now - lastCastAt) < RECENT_CLIENT_CAST_MS;

        // Observa se o cooldown nativo realmente decresce ou é um sentinela travado (ex: Transformation preso em 500ms no HL)
        const prevObs = nativeCooldownObs.get(spellKey);
        let stuckCount = 0;
        if (prevObs && (now - prevObs.lastSeenAt) >= NATIVE_STUCK_ELAPSED_MS && (now - prevObs.lastSeenAt) <= 10000) {
            if (Math.abs(natRemMs - prevObs.remainingMs) <= NATIVE_STUCK_DELTA_MS) {
                stuckCount = prevObs.stuckCount + 1;
            }
        } else if (prevObs && (now - prevObs.lastSeenAt) < NATIVE_STUCK_ELAPSED_MS) {
            stuckCount = prevObs.stuckCount;
        }
        nativeCooldownObs.set(spellKey, { remainingMs: natRemMs, lastSeenAt: now, stuckCount });

        const configuredCdSec = Number(slot.cooldownSeconds) || (Number(slot.cooldownTotalMs) || 0) / 1000;
        const isTinyStaticSentinel = !recentlyCastByPlayer
            && srvRemMs <= 0
            && natRemMs <= NATIVE_SENTINEL_MAX_MS
            && configuredCdSec >= NATIVE_SENTINEL_MIN_CONFIG_CD_SEC;
        const isStuckNative = !recentlyCastByPlayer && srvRemMs <= 0 && stuckCount >= 2;

        if (isTinyStaticSentinel || isStuckNative) {
            logCastDiag({
                source: 'sync_hud_native_cd',
                spellId: slot.spellId,
                slot: slot.slot ?? null,
                loadout: activeLoadout,
                gathering,
                suppressed: true,
                reason: isStuckNative ? 'native_cooldown_stuck_ignored' : 'native_cooldown_sentinel_ignored',
                nativeCooldownMs: natRemMs,
                throttleMs: CAST_DIAG_SENTINEL_THROTTLE_MS,
            });
            return nextSlot;
        }

        if (natRemMs <= srvRemMs) return nextSlot;
        if (inLoadoutSyncWindow && !recentlyCastByPlayer) {
            logCastDiag({
                source: 'sync_hud_native_cd',
                spellId: slot.spellId,
                slot: slot.slot ?? null,
                loadout: activeLoadout,
                gathering,
                suppressed: true,
                reason: 'loadout_sync_window',
                nativeCooldownMs: natRemMs,
            });
            return nextSlot;
        }
        changed = true;
        logCastDiag({
            source: 'sync_hud_native_cd',
            spellId: slot.spellId,
            slot: slot.slot ?? null,
            loadout: activeLoadout,
            gathering,
            suppressed: false,
            reason: 'native_cooldown_merged',
            nativeCooldownMs: natRemMs,
        });
        return {
            ...nextSlot,
            cooldownRemainingMs: natRemMs,
            cooldownTotalMs: Math.max(Number(nextSlot.cooldownTotalMs) || 0, natTotalMs),
            cooldownEndsAt: now + natRemMs,
            onCooldown: natRemMs > 0,
        };
    });
    if (!changed) return currentState;
    currentState = { ...currentState, slots: mergedSlots };
    return currentState;
}

function parseJsonSafe(raw, fallback = {}) {
    if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (_) { return fallback; }
    }
    return raw && typeof raw === 'object' ? raw : fallback;
}

function pushPanelState() {
    if (panelView < 0 || !panelReady) return;
    try {
        Web.emit(panelView, 'viccs:spells:ui:state', {
            open: panelOpen,
            ...currentState,
        });
    } catch (_) { }
}

function ensureWebView() {
    if (panelView >= 0) return true;
    panelView = Web.createView('fw://resources/viccs-spells/ui/index.html', {
        visible: false,
        focus: false,
        zIndex: 215,
    });
    if (panelView < 0) return false;

    Web.on(panelView, 'viccs:spells:ui:ready', () => {
        panelReady = true;
        pushPanelState();
    });

    Web.on(panelView, 'viccs:spells:ui:close', () => {
        closePanel();
    });

    Web.on(panelView, 'viccs:spells:ui:assign', (raw) => {
        const payload = parseJsonSafe(raw, {});
        const slotIndex = Number(payload.slotIndex);
        if (!Number.isInteger(slotIndex)) return;
        Events.emitServer('viccs:spells:slot:assign', JSON.stringify({
            slotIndex,
            spellId: payload.spellId || null,
        }));
    });

    Web.on(panelView, 'viccs:spells:ui:loadout:set', (raw) => {
        const payload = parseJsonSafe(raw, {});
        const loadoutIndex = Math.trunc(Number(payload?.loadoutIndex ?? payload?.index));
        if (!Number.isInteger(loadoutIndex) || loadoutIndex < 0 || loadoutIndex > 3) return;
        Events.emitServer('viccs:spells:loadout:set', JSON.stringify({ loadoutIndex }));
    });

    Web.on(panelView, 'viccs:spells:ui:cast', (raw) => {
        const payload = parseJsonSafe(raw, {});
        const idx = Number(payload?.slotIndex);
        if (Number.isInteger(idx)) {
            requestSlotCast(idx);
        }
    });
    return true;
}

function readClientAimSnapshot() {
    let origin = null;
    let aimYaw = 0;
    let hitPosition = null;
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.getPosition === 'function') {
            origin = LocalPlayer.getPosition();
        }
    } catch (_) { }
    try {
        if (typeof Camera !== 'undefined' && typeof Camera.capture === 'function') {
            const cam = Camera.capture();
            if (cam?.rotation && Number.isFinite(Number(cam.rotation.yaw))) {
                aimYaw = Number(cam.rotation.yaw);
            }
            if (cam?.position && cam?.rotation && typeof World !== 'undefined' && typeof World.lineTrace === 'function') {
                const pitch = (Number(cam.rotation.pitch) || 0) * (Math.PI / 180);
                const yaw = (Number(cam.rotation.yaw) || 0) * (Math.PI / 180);
                const cosP = Math.cos(pitch);
                const end = {
                    x: cam.position.x + cosP * Math.cos(yaw) * 2600,
                    y: cam.position.y + cosP * Math.sin(yaw) * 2600,
                    z: cam.position.z + Math.sin(pitch) * 2600,
                };
                const hit = World.lineTrace(cam.position, end, { channel: 'visibility', ignoreLocalPlayer: true });
                if (hit && (hit.position || hit.impactPoint || hit.hitPoint)) {
                    hitPosition = hit.position || hit.impactPoint || hit.hitPoint;
                }
            }
        }
    } catch (_) { }
    return { origin, aimYaw, hitPosition };
}

function emitSlotCastToServer(slotIndex) {
    const idx = Number(slotIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_SPELL_SLOTS) return;
    const now = Date.now();
    lastSlotCastEmitAt.set(idx, now);
    const slot = Array.isArray(currentState?.slots) ? currentState.slots[idx] : null;
    if (slot?.spellId) {
        recentClientSpellCasts.set(String(slot.spellId).toLowerCase(), now);
    }
    const snap = readClientAimSnapshot();
    Events.emitServer('viccs:spells:slot:cast', JSON.stringify({
        slotIndex: idx,
        ...snap,
    }));
}

function scheduleBufferedSlotCast(slotIndex, delayMs, expectedSpellId) {
    clearBufferedSlotCast();
    const waitMs = Math.max(10, Math.min(INPUT_BUFFER_WINDOW_MS + 30, Math.round(delayMs)));
    bufferedSlotCast = {
        slotIndex,
        spellId: expectedSpellId || null,
        expiresAt: Date.now() + waitMs,
    };
    bufferedSlotCastTimer = setTimeout(() => {
        const pending = bufferedSlotCast;
        bufferedSlotCastTimer = null;
        bufferedSlotCast = null;
        if (!pending || panelOpen || Hmp.input?.controls?.held?.()) return;
        const slot = Array.isArray(currentState?.slots) ? currentState.slots[pending.slotIndex] : null;
        if (!slot || slot.empty || !slot.spellId) return;
        if (pending.spellId && String(slot.spellId).toLowerCase() !== String(pending.spellId).toLowerCase()) return;
        emitSlotCastToServer(pending.slotIndex);
    }, waitMs);
}

function requestSlotCast(slotIndex) {
    const idx = Number(slotIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_SPELL_SLOTS) return;
    const now = Date.now();
    const slot = Array.isArray(currentState?.slots) ? currentState.slots[idx] : null;
    const spellId = slot && !slot.empty ? slot.spellId : null;

    if (slot && !slot.empty && spellId) {
        const endsAt = Number(slot.cooldownEndsAt) || 0;
        const remMs = endsAt > now ? (endsAt - now) : 0;
        if (remMs > 0 && remMs <= INPUT_BUFFER_WINDOW_MS) {
            scheduleBufferedSlotCast(idx, remMs + 10, spellId);
            return;
        }
    }

    const lastEmit = Number(lastSlotCastEmitAt.get(idx) || 0);
    const elapsedSinceEmit = now - lastEmit;
    if (lastEmit > 0 && elapsedSinceEmit < MIN_SLOT_CAST_GAP_MS) {
        scheduleBufferedSlotCast(idx, MIN_SLOT_CAST_GAP_MS - elapsedSinceEmit, spellId);
        return;
    }

    clearBufferedSlotCast();
    emitSlotCastToServer(idx);
}

const VFX_DENSITY_MODES = Object.freeze(['alta', 'media', 'baixa']);
const VFX_DENSITY_MULTIPLIERS = Object.freeze({
    alta: 1.0,
    media: 0.7,
    baixa: 0.4,
});
const VFX_SCALE_MIN = 0.15;
const VFX_SCALE_MAX = 3.0;
let currentVfxDensity = 'alta';

function normalizeVfxDensity(mode) {
    if (typeof mode !== 'string') return null;
    const clean = mode.trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(VFX_DENSITY_MULTIPLIERS, clean) ? clean : null;
}

function scaleForVfxDensity(baseScale, densityMode = currentVfxDensity) {
    const numeric = Number(baseScale);
    const safeBase = Number.isFinite(numeric) && numeric >= 0 ? numeric : 1.0;
    const normalized = normalizeVfxDensity(densityMode) || 'alta';
    const multiplier = VFX_DENSITY_MULTIPLIERS[normalized];
    const clamped = Math.min(VFX_SCALE_MAX, Math.max(VFX_SCALE_MIN, safeBase * multiplier));
    return Math.round(clamped * 1000) / 1000;
}

function normalizeVfxCandidateList(candidates) {
    const raw = Array.isArray(candidates)
        ? candidates
        : (candidates ? [candidates] : []);
    const out = [];
    const seen = new Set();
    for (const item of raw) {
        if (typeof item !== 'string') continue;
        const clean = item.trim();
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
    }
    return out;
}

function resolveCatalogVfxFallback(effectType) {
    const fallbackByType = {
        fire_bolt: '/Game/VFX/Niagara/Basic/Fire/TorchFires/VFX_NS_Fire_Uni_Campfire_Low.VFX_NS_Fire_Uni_Campfire_Low',
        fire_burst: '/Game/VFX/Niagara/Basic/Fire/TorchFires/VFX_NS_Fire_Uni_Campfire_Low.VFX_NS_Fire_Uni_Campfire_Low',
        cursed_flame: '/Game/VFX/Niagara/Basic/Fire/TorchFires/VFX_NS_Fire_Uni_Campfire_Low.VFX_NS_Fire_Uni_Campfire_Low',
        explosive_blast: '/Game/VFX/Particles/Magic/Apparition/P_Disapparate.P_Disapparate',
        heal: '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
        water_jet: '/Game/VFX/Particles/Magic/Lumos/VFX_NS_Lumos_LensFlare_Muzzle.VFX_NS_Lumos_LensFlare_Muzzle',
    };
    return fallbackByType[String(effectType || '')] || '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE';
}

function resolveSpellVfxWithFallback(effectType, candidates, missingSet, fallbackFn) {
    const activeMissing = missingSet instanceof Set ? missingSet : missingAssetsThisSession;
    const ordered = normalizeVfxCandidateList(candidates);

    for (const candidate of ordered) {
        if (!activeMissing.has(candidate)) {
            return candidate;
        }
    }

    const safeFallbackFn = typeof fallbackFn === 'function' ? fallbackFn : resolveCatalogVfxFallback;
    let fallbackPath = '';
    try {
        const rawFallback = safeFallbackFn(effectType);
        if (typeof rawFallback === 'string') fallbackPath = rawFallback.trim();
    } catch (_) {
        fallbackPath = '';
    }
    if (fallbackPath && !activeMissing.has(fallbackPath)) {
        return fallbackPath;
    }

    const nativeFallback = resolveCatalogVfxFallback(effectType);
    if (nativeFallback && !activeMissing.has(nativeFallback)) {
        return nativeFallback;
    }
    return null;
}

function spawnSpellVfxWithFallback(effectType, candidates, spawnOptions, deps = {}) {
    const fxApi = deps.fx !== undefined ? deps.fx : (typeof Fx !== 'undefined' ? Fx : null);
    if (!fxApi || typeof fxApi.spawn !== 'function') {
        return { ok: false, path: null, handle: null, usedFallback: false, attempts: 0, reason: 'fx_unavailable' };
    }
    const activeMissing = deps.missingSet instanceof Set ? deps.missingSet : missingAssetsThisSession;
    const warnFn = typeof deps.warnFn === 'function'
        ? deps.warnFn
        : (activeMissing === missingAssetsThisSession ? warnMissingAssetOnce : () => {});
    const fallbackFn = typeof deps.fallbackFn === 'function' ? deps.fallbackFn : resolveCatalogVfxFallback;

    const initialCandidates = normalizeVfxCandidateList(candidates);
    const maxAttempts = Math.max(1, initialCandidates.length + 2);
    let attempts = 0;

    while (attempts < maxAttempts) {
        const candidatePath = resolveSpellVfxWithFallback(effectType, initialCandidates, activeMissing, fallbackFn);
        if (!candidatePath) {
            return { ok: false, path: null, handle: null, usedFallback: attempts > 0, attempts, reason: 'all_candidates_unavailable' };
        }
        attempts++;
        let handle = null;
        let failed = false;
        try {
            handle = fxApi.spawn(candidatePath, spawnOptions);
            if (handle === false || handle === null || handle === undefined) {
                failed = true;
            }
        } catch (_) {
            failed = true;
        }
        if (!failed) {
            const usedFallback = initialCandidates.length === 0 || candidatePath !== initialCandidates[0];
            return { ok: true, path: candidatePath, handle, usedFallback, attempts };
        }
        if (!activeMissing.has(candidatePath)) {
            activeMissing.add(candidatePath);
            try { warnFn(candidatePath); } catch (_) { }
        }
    }
    return { ok: false, path: null, handle: null, usedFallback: true, attempts, reason: 'max_attempts_reached' };
}

function applyVfxDensityMode(raw, source = 'event') {
    const parsed = parseJsonSafe(raw, null);
    let rawMode = raw;
    if (typeof parsed === 'string') {
        rawMode = parsed;
    } else if (parsed && typeof parsed === 'object') {
        rawMode = parsed.density ?? parsed.mode ?? parsed.vfxDensity ?? parsed.value;
    }
    const normalized = normalizeVfxDensity(rawMode);
    if (!normalized) {
        logger?.warn?.(`[viccs-spells] Densidade VFX inválida ignorada (${source}): ${String(rawMode)}`);
        return { ok: false, density: currentVfxDensity, multiplier: VFX_DENSITY_MULTIPLIERS[currentVfxDensity] };
    }
    currentVfxDensity = normalized;
    const multiplier = VFX_DENSITY_MULTIPLIERS[normalized];
    logger?.info?.(`[viccs-spells] Densidade VFX atualizada (${source}): ${normalized} (x${multiplier})`);
    return { ok: true, density: normalized, multiplier };
}

const DEFAULT_CAST_ABILITY = '/Game/Pawn/Student/Abilities/Attacks/ABL_WandCast.ABL_WandCast';

function playCustomSpellCastVisualsAndAudio(data) {
    const ability = data?.castAbility || DEFAULT_CAST_ABILITY;
    try {
        if (typeof LocalPlayer !== 'undefined' && typeof LocalPlayer.playAbility === 'function') {
            const played = LocalPlayer.playAbility(ability, 'PartialBody');
            if (played === false && ability !== DEFAULT_CAST_ABILITY) {
                LocalPlayer.playAbility(DEFAULT_CAST_ABILITY, 'PartialBody');
            }
        }
    } catch (_) { }

    const sfx = data?.castSfx;
    if (sfx) {
        let playedSfx = safePlayLocalSfx(sfx);
        if (!playedSfx && !BLOCKED_LOCAL_SFX.has(String(sfx).trim().toLowerCase())) {
            try {
                const audioApi = Imports.get('hmp-audio');
                audioApi?.sounds?.play?.({ resource: 'viccs-spells', id: 'spell-sfx' }, sfx);
            } catch (_) { }
        }
    }

    try {
        if (typeof Fx !== 'undefined' && typeof Fx.spawn === 'function') {
            const snap = readClientAimSnapshot();
            const pos = snap.origin;
            const yawRad = (Number(snap.aimYaw) || 0) * (Math.PI / 180);
            const effectType = data?.effectType;
            if (pos && Number.isFinite(Number(pos.x))) {
                const muzzleCandidates = [
                    data?.modMuzzleVfx,
                    data?.vfxOverride,
                    data?.muzzleVfx,
                ];
                spawnSpellVfxWithFallback(effectType, muzzleCandidates, {
                    x: Number(pos.x) + Math.cos(yawRad) * 65,
                    y: Number(pos.y) + Math.sin(yawRad) * 65,
                    z: Number(pos.z) + 130,
                    scale: scaleForVfxDensity(0.9, currentVfxDensity),
                });
            }
            const impactPos = data?.targetPoint || snap.hitPosition;
            if (impactPos && Number.isFinite(Number(impactPos.x))) {
                const impactCandidates = [
                    data?.modImpactVfx,
                    data?.impactVfxOverride,
                    data?.impactVfx,
                    data?.muzzleVfx,
                ];
                spawnSpellVfxWithFallback(effectType, impactCandidates, {
                    x: Number(impactPos.x),
                    y: Number(impactPos.y),
                    z: Number(impactPos.z),
                    scale: scaleForVfxDensity(1.0, currentVfxDensity),
                });
            }
        }
    } catch (_) { }
}

function openPanel() {
    if (panelOpen) return;
    if (!ensureWebView()) return;
    panelOpen = true;
    try {
        if (!keyLease && Hmp.input?.controls?.acquire) {
            keyLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'spellbook' });
        }
        try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-spells:panel', open: true })); } catch (_) {}
        Web.showView(panelView);
        Web.focusView(panelView, true);
    } catch (error) {
        logger.warn(`Erro ao abrir painel de magias: ${error instanceof Error ? error.message : String(error)}`);
    }
    Events.emitServer('viccs:spells:panel:request');
    pushPanelState();
}

function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    try {
        if (panelView >= 0) {
            Web.focusView(panelView, false);
            Web.hideView(panelView);
        }
    } catch (_) { }
    if (keyLease) {
        try { keyLease.release(); } catch (_) { }
        keyLease = null;
    }
    try { Events.emit('viccs:ui:menuState', JSON.stringify({ source: 'viccs-spells:panel', open: false })); } catch (_) {}
    pushPanelState();
}

function togglePanel() {
    if (panelOpen) closePanel();
    else openPanel();
}

function registerShortcut(shortcutKey) {
    if (shortcutHandle && typeof shortcutHandle.dispose === 'function') {
        try { shortcutHandle.dispose(); } catch (_) { }
        shortcutHandle = null;
    } else if (typeof shortcutHandle === 'function') {
        try { shortcutHandle(); } catch (_) { }
        shortcutHandle = null;
    }
    const key = String(shortcutKey || 'k').toLowerCase();
    try {
        if (Hmp.input?.shortcuts?.register) {
            shortcutHandle = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: 'open-grimoire',
                key,
                state: 'down',
                priority: 38,
                when: () => !Hmp.input.controls.held(),
                handler: () => {
                    togglePanel();
                },
            });
        }
    } catch (error) {
        logger.warn(`Erro ao registrar atalho de magias (${key}): ${error instanceof Error ? error.message : String(error)}`);
    }
}

function isSlotHandledByCustomCast(slotIndex) {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= MAX_SPELL_SLOTS) return false;
    const slot = Array.isArray(currentState?.slots) ? currentState.slots[slotIndex] : null;
    if (!slot || slot.empty || !slot.spellId) return false;
    return slot.nativeCastable === false;
}

function registerSlotHotkeys() {
    while (slotShortcutDisposers.length > 0) {
        const dispose = slotShortcutDisposers.pop();
        try { if (typeof dispose === 'function') dispose(); } catch (_) { }
    }
    if (!Hmp.input?.shortcuts?.register) return;
    for (let i = 0; i < MAX_SPELL_SLOTS; i++) {
        const keyName = String(i + 1);
        try {
            const dispose = Hmp.input.shortcuts.register({
                resource: RESOURCE_NAME,
                id: `cast-custom-slot-${i + 1}`,
                key: keyName,
                state: 'down',
                priority: 36,
                when: () => !panelOpen && !Hmp.input.controls.held() && isSlotHandledByCustomCast(i),
                handler: () => {
                    requestSlotCast(i);
                },
            });
            if (typeof dispose === 'function') slotShortcutDisposers.push(dispose);
        } catch (_) { }
    }
}

Events.on('viccs:spells:state', (rawJson) => {
    const parsed = parseJsonSafe(rawJson, null);
    if (parsed && typeof parsed === 'object') {
        const prevKey = currentState.shortcutKey;
        const cappedSlots = Array.isArray(parsed.slots) ? parsed.slots.slice(0, MAX_SPELL_SLOTS) : [];
        const nextSignature = `${Number(parsed.activeLoadoutIndex ?? 0)}:${cappedSlots.map((s) => String(s?.spellId || '').toLowerCase()).join(',')}`;
        if (lastLoadoutSignature && nextSignature !== lastLoadoutSignature) {
            lastLoadoutChangeAt = Date.now();
        }
        lastLoadoutSignature = nextSignature;
        currentState = { ...parsed, slots: cappedSlots };
        if (bufferedSlotCast) {
            const nextSlot = Array.isArray(parsed.slots) ? parsed.slots[bufferedSlotCast.slotIndex] : null;
            if (!nextSlot || nextSlot.empty || (bufferedSlotCast.spellId && String(nextSlot.spellId || '').toLowerCase() !== String(bufferedSlotCast.spellId).toLowerCase())) {
                clearBufferedSlotCast();
            }
        }
        if (parsed.shortcutKey && parsed.shortcutKey !== prevKey) {
            registerShortcut(parsed.shortcutKey);
        }
        pushPanelState();
        Events.emit('viccs:spells:hudSync', syncHudWithNativeCooldowns());
    }
});

Events.on('viccs:spells:panel:open', () => {
    openPanel();
});

Events.on('viccs:spells:castApproved', (rawJson) => {
    const data = parseJsonSafe(rawJson, {});
    if (!data?.spellId) return;
    const now = Date.now();
    const currentLoadout = getActiveLoadoutIndexForDiag();
    const gathering = isClientGatheringActive(now);
    nativeCooldownObs.delete(String(data.spellId).toLowerCase());
    if (data.nativeCast !== false) {
        try {
            if (typeof Spells !== 'undefined' && typeof Spells.cast === 'function') {
                const diamondSlot = findDiamondSlotForSpell(data.spellId);
                if (diamondSlot >= 0 && diamondSlot <= 3) {
                    logCastDiag({
                        source: 'cast_approved',
                        spellId: data.spellId,
                        slot: diamondSlot + 1,
                        loadout: currentLoadout,
                        gathering,
                        suppressed: false,
                        reason: 'native_diamond_cast',
                        nativeCooldownMs: Number(data.cooldownMs) || 0,
                    });
                    Spells.cast(diamondSlot);
                    return;
                }
                logCastDiag({
                    source: 'cast_approved',
                    spellId: data.spellId,
                    slot: data.slot ?? null,
                    loadout: currentLoadout,
                    gathering,
                    suppressed: true,
                    reason: 'diamond_slot_not_found',
                    nativeCooldownMs: Number(data.cooldownMs) || 0,
                });
                return;
            }
        } catch (_) { }
        logCastDiag({
            source: 'cast_approved',
            spellId: data.spellId,
            slot: data.slot ?? null,
            loadout: currentLoadout,
            gathering,
            suppressed: true,
            reason: 'native_spells_api_unavailable',
            nativeCooldownMs: Number(data.cooldownMs) || 0,
        });
        return;
    }
    if (data.active === false) {
        logCastDiag({
            source: 'cast_approved',
            spellId: data.spellId,
            slot: data.slot ?? null,
            loadout: currentLoadout,
            gathering,
            suppressed: false,
            reason: 'custom_toggle_off',
            nativeCooldownMs: Number(data.cooldownMs) || 0,
        });
        return;
    }
    logCastDiag({
        source: 'cast_approved',
        spellId: data.spellId,
        slot: data.slot ?? null,
        loadout: currentLoadout,
        gathering,
        suppressed: false,
        reason: 'custom_cast',
        nativeCooldownMs: Number(data.cooldownMs) || 0,
    });
    playCustomSpellCastVisualsAndAudio(data);
});

Events.on('viccs:spells:targetEffect', (rawJson) => {
    const data = parseJsonSafe(rawJson, {});
    if (!data?.spellId) return;

    try {
        if (typeof Fx !== 'undefined' && typeof Fx.spawn === 'function' && typeof LocalPlayer?.getPosition === 'function') {
            const pos = LocalPlayer.getPosition();
            if (pos && Number.isFinite(Number(pos.x))) {
                spawnSpellVfxWithFallback(
                    data.effectType,
                    [data.modImpactVfx, data.impactVfxOverride, data.impactVfx],
                    {
                        x: Number(pos.x),
                        y: Number(pos.y),
                        z: Number(pos.z) + 100,
                        scale: scaleForVfxDensity(0.95, currentVfxDensity),
                    },
                );
            }
        }
    } catch (_) { }

    try {
        if (data.impactSfx) {
            safePlayLocalSfx(data.impactSfx);
        }
    } catch (_) { }

    const clearTargetHold = () => {
        if (targetEffectTimer) {
            clearTimeout(targetEffectTimer);
            targetEffectTimer = null;
        }
        if (targetEffectLease) {
            targetEffectLease = false;
            try { LocalPlayer?.restorePlayerInput?.(); } catch (_) { }
        }
    };

    if (data.clearDebuffs) {
        clearTargetHold();
        return;
    }

    const durSec = Math.min(5, Math.max(0, Number(data.durationSeconds) || 0));
    if ((data.effectType === 'bind_root' || data.effectType === 'silence' || data.effectType === 'confuse') && durSec > 0) {
        clearTargetHold();
        if (data.effectType === 'bind_root' && typeof LocalPlayer?.stopPlayerInput === 'function') {
            try {
                targetEffectLease = Boolean(LocalPlayer.stopPlayerInput());
            } catch (_) { }
        }
        targetEffectTimer = setTimeout(clearTargetHold, Math.round(durSec * 1000));
    }
});

Events.on('viccs:spells:forceStop', (rawJson) => {
    const data = parseJsonSafe(rawJson, {});
    const spellId = String(data?.spellId || '').trim();
    if (!spellId) return;
    const key = spellId.toLowerCase();
    const isLit = activeNativeToggles.has(key);
    activeNativeToggles.delete(key);
    if (!isLit && key !== 'lumos') return;
    if (key === 'lumos' && !isLit && data?.forceNox !== true) return;
    tryStopLumosWithNox(spellId);
});

Events.on('viccs:spells:castFailed', (rawJson) => {
    const data = parseJsonSafe(rawJson, {});
    if (data?.code === 'insufficient_mana' || data?.code === 'cooldown') {
        playSpellFailAnimationVfxSfx();
    }
});

Events.on('viccs:needs:state', (rawJson) => {
    const m = readNumericMana(parseJsonSafe(rawJson, null));
    if (m !== null) lastKnownManaExact = m;
});

Events.on('viccs:ui:hud:needs', (rawJson) => {
    const m = readNumericMana(parseJsonSafe(rawJson, null));
    if (m !== null) lastKnownManaExact = m;
});

Events.on('viccs:lifeskill:gatherStarted', (rawJson) => {
    const data = parseJsonSafe(rawJson, {});
    const dur = Number(data?.durationMs) || 0;
    const ttl = dur > 0
        ? Math.max(1000, Math.min(GATHERING_SAFETY_TTL_MS, dur + 500))
        : GATHERING_SAFETY_TTL_MS;
    clientGatheringActive = true;
    clientGatheringUntil = Date.now() + ttl;
});

Events.on('viccs:lifeskill:gathered', () => {
    clientGatheringActive = false;
    clientGatheringUntil = 0;
});

Events.on('viccs:lifeskill:gatherCancelled', () => {
    clientGatheringActive = false;
    clientGatheringUntil = 0;
});

Events.on('localSpellCast', (spellPath) => {
    const name = extractSpellNameFromNative(spellPath);
    if (!name) return;
    const key = name.toLowerCase();
    const now = Date.now();
    const slotInfo = Array.isArray(currentState?.slots)
        ? currentState.slots.find((s) => s?.spellId && s.spellId.toLowerCase() === key)
        : null;
    const isToggle = Boolean(slotInfo?.isToggle || key === 'lumos' || key === 'disillusionment');
    const wasActive = activeNativeToggles.has(key);
    const manaCost = Number(slotInfo?.manaCost) || 0;
    const gathering = isClientGatheringActive(now);
    nativeCooldownObs.delete(key);
    const loadout = getActiveLoadoutIndexForDiag();

    if (!wasActive && manaCost > 0 && lastKnownManaExact < manaCost) {
        logCastDiag({
            source: 'local_spell_cast',
            spellId: name,
            slot: slotInfo?.slot ?? null,
            loadout,
            gathering,
            suppressed: true,
            reason: 'insufficient_mana',
            nativeCooldownMs: 0,
            mana: lastKnownManaExact,
        });
        playSpellFailAnimationVfxSfx();
        return;
    }
    recentClientSpellCasts.set(key, now);
    logCastDiag({
        source: 'local_spell_cast',
        spellId: name,
        slot: slotInfo?.slot ?? null,
        loadout,
        gathering,
        suppressed: false,
        reason: isToggle ? (wasActive ? 'toggle_recast' : 'toggle_on') : 'manual_cast',
        nativeCooldownMs: 0,
        mana: lastKnownManaExact,
    });
    if (isToggle) {
        activeNativeToggles.add(key);
    }
});

Events.on('localSpellStopped', (spellPath) => {
    const name = extractSpellNameFromNative(spellPath);
    if (!name) return;
    activeNativeToggles.delete(name.toLowerCase());
});

Events.on('spellCooldownChanged', () => {
    Events.emit('viccs:spells:hudSync', syncHudWithNativeCooldowns());
});

Events.on('viccs:spells:castSlotRequest', (raw) => {
    const data = parseJsonSafe(raw, raw);
    const slotIndex = typeof data === 'object' ? Number(data?.slotIndex) : Number(data);
    if (Number.isInteger(slotIndex)) {
        requestSlotCast(slotIndex);
    }
});

Events.on('viccs:spells:panel:openRequest', () => {
    openPanel();
});

Events.on('viccs:spells:vfxDensity:set', (raw) => {
    const result = applyVfxDensityMode(raw, 'event:viccs:spells:vfxDensity:set');
    if (result.ok) {
        try {
            Events.emit('viccs:spells:vfxDensity:changed', {
                density: result.density,
                multiplier: result.multiplier,
            });
        } catch (_) { }
    }
});

Events.on('viccs:ui:nativeMenu:closeCustom', () => {
    closePanel();
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    clearBufferedSlotCast();
    closePanel();
    if (targetEffectTimer) {
        clearTimeout(targetEffectTimer);
        targetEffectTimer = null;
    }
    if (targetEffectLease) {
        targetEffectLease = false;
        try { LocalPlayer?.restorePlayerInput?.(); } catch (_) { }
    }
    while (slotShortcutDisposers.length > 0) {
        const dispose = slotShortcutDisposers.pop();
        try { if (typeof dispose === 'function') dispose(); } catch (_) { }
    }
    if (shortcutHandle && typeof shortcutHandle.dispose === 'function') {
        try { shortcutHandle.dispose(); } catch (_) { }
    } else if (typeof shortcutHandle === 'function') {
        try { shortcutHandle(); } catch (_) { }
    }
    shortcutHandle = null;
    if (panelView >= 0) {
        try { Web.destroyView(panelView); } catch (_) { }
        panelView = -1;
    }
    panelReady = false;
});

const vfxFallbackApi = Object.freeze({
    VFX_DENSITY_MODES,
    VFX_DENSITY_MULTIPLIERS,
    VFX_SCALE_MIN,
    VFX_SCALE_MAX,
    normalizeVfxDensity,
    scaleForVfxDensity,
    resolveCatalogVfxFallback,
    resolveSpellVfxWithFallback,
    spawnSpellVfxWithFallback,
    getVfxDensity: () => currentVfxDensity,
    setVfxDensity: (mode) => applyVfxDensityMode(mode, 'api'),
    missingAssetsThisSession,
});
if (typeof globalThis !== 'undefined') {
    globalThis.ViccsSpellVfxFallback = vfxFallbackApi;
}
if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = vfxFallbackApi;
}

ensureWebView();
registerShortcut(currentState.shortcutKey);
registerSlotHotkeys();
Events.emitServer('viccs:spells:panel:request');
