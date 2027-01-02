'use strict';

const rootEl = document.getElementById('hud-root');
const crestEl = document.getElementById('hud-crest');
const crestLogoEl = document.getElementById('hud-crest-logo');
const nameEl = document.getElementById('hud-name');
const levelBadgeEl = document.getElementById('hud-level-badge');
const houseYearEl = document.getElementById('hud-house-year');
const vitalsAlertEl = document.getElementById('hud-vitals-alert');
const vitalsAlertTextEl = document.getElementById('hud-vitals-alert-text');
const feedbackStripEl = document.getElementById('hud-feedback-strip');
const feedbackIconEl = document.getElementById('hud-feedback-icon');
const feedbackTitleEl = document.getElementById('hud-feedback-title');
const feedbackSubEl = document.getElementById('hud-feedback-sub');
const levelUpBannerEl = document.getElementById('hud-levelup-banner');
const levelUpIconEl = document.getElementById('hud-levelup-icon');
const levelUpEyebrowEl = document.getElementById('hud-levelup-eyebrow');
const levelUpTitleEl = document.getElementById('hud-levelup-title');
const levelUpProgEl = document.getElementById('hud-levelup-progression');
const levelUpBeforeEl = document.getElementById('hud-levelup-before');
const levelUpAfterEl = document.getElementById('hud-levelup-after');
const levelUpGainsEl = document.getElementById('hud-levelup-gains');
const healthRowEl = document.getElementById('hud-health-row');
const healthFillEl = document.getElementById('hud-health-fill');
const healthPctEl = document.getElementById('hud-health-pct');
const shieldFillEl = document.getElementById('hud-shield-fill');
const shieldPillEl = document.getElementById('hud-shield-pill');
const shieldValEl = document.getElementById('hud-shield-val');
const manaRowEl = document.getElementById('hud-mana-row');
const manaFillEl = document.getElementById('hud-mana-fill');
const manaPctEl = document.getElementById('hud-mana-pct');
const manaDebuffPillEl = document.getElementById('hud-mana-debuff-pill');
const hungerFillEl = document.getElementById('hud-hunger-fill');
const thirstFillEl = document.getElementById('hud-thirst-fill');
const hungerRowEl = document.getElementById('hud-hunger-row');
const thirstRowEl = document.getElementById('hud-thirst-row');
const xpBarEl = document.getElementById('hud-xp-bar');
const xpFillEl = document.getElementById('hud-xp-fill');
const actionBarEl = document.getElementById('hud-action-bar');
const actionLabelEl = document.getElementById('hud-action-label');
const actionPctEl = document.getElementById('hud-action-pct');
const actionFillEl = document.getElementById('hud-action-fill');
const vitalsEl = document.getElementById('hud-vitals');

const wandStateEl = document.getElementById('hud-wand-state');
const wandTextEl = document.getElementById('hud-wand-text');
const wandKeyHintEl = document.getElementById('hud-wand-key-hint');
const wandToggleKeyEl = document.getElementById('hud-wand-toggle-key');
const galleonsEl = document.getElementById('hud-galleons');
const galleonsTextEl = document.getElementById('hud-galleons-text');
const seatingPillEl = document.getElementById('hud-seating-pill');
const voicePillEl = document.getElementById('hud-voice-pill');
const voiceTextEl = document.getElementById('hud-voice-text');
const voiceSepEl = document.getElementById('hud-voice-sep');
const voicePttHintEl = document.getElementById('hud-voice-ptt-hint');
const voicePttKeyEl = document.getElementById('hud-voice-ptt-key');
const voiceTierHintEl = document.getElementById('hud-voice-tier-hint');
const voiceTierKeyEl = document.getElementById('hud-voice-tier-key');
const spellsBarEl = document.getElementById('hud-spells-bar');

const compassWrapEl = document.getElementById('hud-compass-wrap');
const bottomLeftEl = document.getElementById('hud-bottom-left');
const bottomRightEl = document.getElementById('hud-bottom-right');
const editorBarEl = document.getElementById('hud-editor-bar');
const editorSlotEl = document.getElementById('hud-ed-slot');
const editorNameEl = document.getElementById('hud-ed-name');
const editorSaveBtn = document.getElementById('hud-ed-save');
const editorLoadBtn = document.getElementById('hud-ed-load');
const editorResetBtn = document.getElementById('hud-ed-reset');
const editorCloseBtn = document.getElementById('hud-ed-close');
const editorVisListEl = document.getElementById('hud-ed-vis-list');
const notifyAnchorEl = document.getElementById('hud-notify-anchor');
const debuffsAnchorEl = document.getElementById('debuffsAnchor');
const editorGlowEnabledEl = document.getElementById('hud-ed-glow-enabled');
const editorGlowColorEl = document.getElementById('hud-ed-glow-color');
const editorGlowOpacityEl = document.getElementById('hud-ed-glow-opacity');
const editorGlowOpacityValEl = document.getElementById('hud-ed-glow-opacity-val');
const editorGlowSizeEl = document.getElementById('hud-ed-glow-size');
const editorGlowSizeValEl = document.getElementById('hud-ed-glow-size-val');
const editorNotifEnabledEl = document.getElementById('hud-ed-notif-enabled');
const editorNotifOpacityEl = document.getElementById('hud-ed-notif-opacity');
const editorNotifOpacityValEl = document.getElementById('hud-ed-notif-opacity-val');
const editorDebuffsEnabledEl = document.getElementById('hud-ed-debuffs-enabled');
const editorDebuffsOpacityEl = document.getElementById('hud-ed-debuffs-opacity');
const editorDebuffsOpacityValEl = document.getElementById('hud-ed-debuffs-opacity-val');
const editorDebuffsScaleEl = document.getElementById('hud-ed-debuffs-scale');
const editorDebuffsScaleValEl = document.getElementById('hud-ed-debuffs-scale-val');

const WIDGET_LABELS = {
    compass: 'Bússola',
    quests: 'Missões',
    vitals: 'Vitais & XP',
    spells: 'Magias & Atalhos',
    seasonClock: 'Relógio de Estações',
    notifications: 'Notificações',
    debuffs: 'Alertas de Debuff',
};

const compassRibbonEl = document.getElementById('hud-compass-ribbon');
const compassMarkersEl = document.getElementById('hud-compass-markers');
const compassPinEl = document.getElementById('hud-compass-pin');
const compassHeadingEl = document.getElementById('compass-heading-text');
const compassTargetEl = document.getElementById('hud-compass-target');
const compassMarkerPillEl = document.getElementById('hud-compass-marker-pill');

const questCardEl = document.getElementById('hud-quest-card');
const questDividerEl = document.getElementById('hud-quest-divider');
const questTitleEl = document.getElementById('hud-quest-title');
const questObjEl = document.getElementById('hud-quest-obj');
const questStepsEl = document.getElementById('hud-quest-steps');
const questActionHintEl = document.getElementById('hud-quest-action-hint');
const npcNametagsEl = document.getElementById('hud-npc-nametags');

const minimapFrameEl = document.getElementById('hud-minimap');
const minimapImgEl = document.getElementById('hud-minimap-img');
const minimapArtCanvas = document.getElementById('hud-minimap-art');
const minimapRadarCanvas = document.getElementById('hud-minimap-radar');
let lastStyledMinimapUri = null;
let currentMinimapStyle = 'illustrated';
const minimapPlayerEl = document.getElementById('hud-minimap-player');
const minimapTargetEl = document.getElementById('hud-minimap-target');
const minimapRegionEl = document.getElementById('hud-minimap-region');

const PX_PER_15_DEG = 60;
const PX_PER_DEG = PX_PER_15_DEG / 15; // 4px por grau (360° = 1440px)
const RIBBON_CYCLE_PX = 360 * PX_PER_DEG;

let lastValidatedUri = null;
let lastCleanMinimapUri = null;
let lastUriWasBrightBlank = false;
const radarMapImages = {};
const radarFallbackImages = {};
const radarBlipIcons = {};
let lastHudData = null;
let lastWorldMapsSig = '';
const BLIP_ICON_CATEGORIES = ['quest', 'shop', 'travel', 'danger', 'landmark', 'house', 'magic', 'potion', 'npc'];
const BLIP_ICON_BY_KEY = {
    quest: 'quest',
    star: 'quest',
    shop: 'shop',
    bank: 'shop',
    travel: 'travel',
    broom: 'travel',
    danger: 'danger',
    skull: 'danger',
    landmark: 'landmark',
    flag: 'landmark',
    location: 'landmark',
    npc: 'npc',
    house: 'house',
    magic: 'magic',
    wand: 'magic',
    scroll: 'magic',
    potion: 'potion',
};

function requestRadarRedraw() {
    if (lastHudData && typeof drawArcaneRadar === 'function') {
        drawArcaneRadar(lastHudData.cameraYaw || 0, lastHudData.quests?.activeTarget || null, lastHudData);
    }
}

function preloadRadarMaps() {
    if (typeof Image !== 'function') return;
    const Proj = window.ViccsWorldMapProjection;
    if (Proj?.WORLD_MAPS) {
        const specs = typeof Proj.getVisibleMaps === 'function'
            ? Proj.getVisibleMaps()
            : Object.values(Proj.WORLD_MAPS).filter((s) => s && !s.isTacticalGrid && !s.hidden);
        for (const spec of specs) {
            if (!spec || !spec.id) continue;
            const key = spec.id;
            const baseSrc = spec.radarImage || spec.image;
            if (baseSrc && (!radarMapImages[key] || radarMapImages[key].src !== baseSrc)) {
                const img = new Image();
                img.onload = requestRadarRedraw;
                img.src = baseSrc;
                radarMapImages[key] = img;
            }
            if (spec.image && (!radarFallbackImages[key] || radarFallbackImages[key].src !== spec.image)) {
                const fbImg = new Image();
                fbImg.onload = requestRadarRedraw;
                fbImg.src = spec.image;
                radarFallbackImages[key] = fbImg;
            }
            const floorSrcMap = spec.radarFloorImages || spec.floorImages;
            if (floorSrcMap) {
                for (const [fk, fSrc] of Object.entries(floorSrcMap)) {
                    if (!fSrc || fk === 'all') continue;
                    const fKey = `${key}:${fk}`;
                    if (!radarMapImages[fKey] || radarMapImages[fKey].src !== fSrc) {
                        const fImg = new Image();
                        fImg.onload = requestRadarRedraw;
                        fImg.src = fSrc;
                        radarMapImages[fKey] = fImg;
                    }
                }
            }
        }
    }
    for (const cat of BLIP_ICON_CATEGORIES) {
        if (radarBlipIcons[cat]) continue;
        const bImg = new Image();
        bImg.onload = requestRadarRedraw;
        bImg.src = cat === 'npc'
            ? 'fw://resources/viccs-ui/ui/assets/maps/blips/UI_T_MiniMap_RelationshipConversation.png'
            : `fw://resources/viccs-ui/ui/assets/maps/blips/blip_${cat}.png`;
        radarBlipIcons[cat] = bImg;
    }
}
preloadRadarMaps();
if (minimapFrameEl) {
    minimapFrameEl.style.cursor = 'pointer';
    minimapFrameEl.addEventListener('click', () => {
        if (!editorOpen) {
            send('worldmap:toggle', {});
        }
    });
}
let currentLayout = null;
let editorOpen = false;
let editorDraftLayout = {};
let editorSlots = [];
let editorMaxSlots = 5;
let dragState = null;
let lastKnownMana = 100;
let lastSpellsSignature = '';
let spellCooldownRaf = null;
let lastVoiceTierRendered = null;
const slotCooldownTrack = new Map();
const slotReadyBurstUntil = new Map();
const needsAlertTracker = window.ViccsHudAlerts?.createNeedsAlertTracker
    ? window.ViccsHudAlerts.createNeedsAlertTracker()
    : null;
const feedbackQueue = window.ViccsHudAlerts?.createFeedbackQueue
    ? window.ViccsHudAlerts.createFeedbackQueue()
    : null;
let vitalsAlertHideTimer = null;
let feedbackHideTimer = null;
let levelUpBannerTimer = null;
let levelUpBannerExitTimer = null;
let levelUpBannerDeferTimer = null;
let levelUpBadgePulseTimer = null;
let xpBarPulseTimer = null;
let actionBarHideTimer = null;
let levelUpBannerActive = null;
let levelUpAudioCtx = null;
let levelUpBannerHiddenByState = false;
const notificationPrefs = {
    enabled: true,
    sfxEnabled: true,
    volume: 0.7,
    opacity: 1.0,
    scale: 1.0,
    leftPct: null,
    topPct: null,
};

const worldDropsPrefs = {
    enabled: true,
    distanceM: 12,
    intensity: 0.7,
    color: '#F5C451',
    opacity: 0.85,
    size: 1.0,
};

const debuffsPrefs = {
    enabled: true,
    opacity: 1.0,
    scale: 1.0,
    leftPct: null,
    topPct: null,
};

let editorGlowDraft = { ...worldDropsPrefs };
let editorNotifDraft = { ...notificationPrefs };
let editorDebuffsDraft = { ...debuffsPrefs };
let lastSentDebuffsLayoutSig = '';

function validHexOr(raw, fallback) {
    const s = String(raw || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
}

function clampPrefsNum(raw, min, max, fallback) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
}

function isReducedMotionActive() {
    if (rootEl?.classList?.contains('reduce-motion')) return true;
    try {
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        }
    } catch (_) {}
    return false;
}

function applyNotificationPrefs(raw) {
    const src = raw && typeof raw === 'object' ? (raw.notifications && typeof raw.notifications === 'object' ? raw.notifications : raw) : {};
    if ('enabled' in src) {
        notificationPrefs.enabled = src.enabled !== false;
    }
    if ('sfxEnabled' in src) {
        notificationPrefs.sfxEnabled = src.sfxEnabled !== false;
    }
    if ('volume' in src && src.volume !== '' && src.volume !== null && src.volume !== undefined) {
        const vol = Number(src.volume);
        if (Number.isFinite(vol)) {
            notificationPrefs.volume = Math.max(0, Math.min(1, vol));
        }
    }
    if ('opacity' in src && src.opacity !== '' && src.opacity !== null && src.opacity !== undefined) {
        notificationPrefs.opacity = clampPrefsNum(src.opacity, 0.2, 1.0, notificationPrefs.opacity);
    }
    if ('scale' in src && src.scale !== '' && src.scale !== null && src.scale !== undefined) {
        notificationPrefs.scale = clampPrefsNum(src.scale, 0.7, 1.4, notificationPrefs.scale);
    }
    if ('leftPct' in src) {
        notificationPrefs.leftPct = (src.leftPct !== null && src.leftPct !== undefined && src.leftPct !== '' && Number.isFinite(Number(src.leftPct)))
            ? clampPrefsNum(src.leftPct, 0, 92, 0)
            : null;
    }
    if ('topPct' in src) {
        notificationPrefs.topPct = (src.topPct !== null && src.topPct !== undefined && src.topPct !== '' && Number.isFinite(Number(src.topPct)))
            ? clampPrefsNum(src.topPct, 0, 92, 0)
            : null;
    }
    if (notifyAnchorEl?.style && !editorOpen) {
        notifyAnchorEl.style.opacity = String(notificationPrefs.opacity);
    }
    if (!notificationPrefs.enabled && levelUpBannerActive) {
        skipActiveLevelUpBanner();
    }
}

function buildDebuffsLayoutPayload(layoutObj = currentLayout, prefsObj = debuffsPrefs) {
    const srcLayout = layoutObj && typeof layoutObj === 'object' ? layoutObj.debuffs : null;
    const src = srcLayout && typeof srcLayout === 'object' ? srcLayout : {};
    const p = prefsObj && typeof prefsObj === 'object' ? prefsObj : debuffsPrefs;
    const hasExplicitHidden = srcLayout != null && ('hidden' in src);
    const hasExplicitEnabled = srcLayout != null && ('enabled' in src);
    const hidden = hasExplicitHidden
        ? Boolean(src.hidden)
        : (hasExplicitEnabled ? src.enabled === false : p.enabled === false);
    const enabled = !hidden;
    const opacity = clampPrefsNum(
        src.opacity !== undefined ? src.opacity : p.opacity,
        0.2,
        1.0,
        1.0,
    );
    const scale = clampPrefsNum(
        src.scale !== undefined ? src.scale : p.scale,
        0.7,
        1.4,
        1.0,
    );
    const leftRaw = src.leftPct !== undefined ? src.leftPct : p.leftPct;
    const topRaw = src.topPct !== undefined ? src.topPct : p.topPct;
    const leftPct = (leftRaw !== null && leftRaw !== undefined && leftRaw !== '' && Number.isFinite(Number(leftRaw)))
        ? clampPrefsNum(leftRaw, 0, 92, 0)
        : null;
    const topPct = (topRaw !== null && topRaw !== undefined && topRaw !== '' && Number.isFinite(Number(topRaw)))
        ? clampPrefsNum(topRaw, 0, 92, 0)
        : null;
    return {
        enabled,
        hidden: !enabled,
        opacity,
        scale,
        leftPct,
        topPct,
    };
}

function applyDebuffsPrefs(raw) {
    const src = raw && typeof raw === 'object' ? (raw.debuffs && typeof raw.debuffs === 'object' ? raw.debuffs : raw) : {};
    if ('hidden' in src) {
        debuffsPrefs.enabled = !src.hidden && src.enabled !== false;
    } else if ('enabled' in src) {
        debuffsPrefs.enabled = src.enabled !== false;
    }
    if ('opacity' in src && src.opacity !== '' && src.opacity !== null && src.opacity !== undefined) {
        debuffsPrefs.opacity = clampPrefsNum(src.opacity, 0.2, 1.0, debuffsPrefs.opacity);
    }
    if ('scale' in src && src.scale !== '' && src.scale !== null && src.scale !== undefined) {
        debuffsPrefs.scale = clampPrefsNum(src.scale, 0.7, 1.4, debuffsPrefs.scale);
    }
    if ('leftPct' in src) {
        debuffsPrefs.leftPct = (src.leftPct !== null && src.leftPct !== undefined && src.leftPct !== '' && Number.isFinite(Number(src.leftPct)))
            ? clampPrefsNum(src.leftPct, 0, 92, 0)
            : null;
    }
    if ('topPct' in src) {
        debuffsPrefs.topPct = (src.topPct !== null && src.topPct !== undefined && src.topPct !== '' && Number.isFinite(Number(src.topPct)))
            ? clampPrefsNum(src.topPct, 0, 92, 0)
            : null;
    }
    if (debuffsAnchorEl?.style && !editorOpen) {
        debuffsAnchorEl.style.opacity = String(debuffsPrefs.opacity);
        debuffsAnchorEl.style.transform = debuffsPrefs.scale !== 1 ? `scale(${debuffsPrefs.scale})` : '';
    }
}

function emitDebuffsLayout(payload, force = false) {
    const sig = JSON.stringify(payload);
    if (!force && sig === lastSentDebuffsLayoutSig) return;
    lastSentDebuffsLayoutSig = sig;
    send('debuffs:layout', payload);
}

function applyWorldDropsPrefsLocal(raw) {
    const src = raw && typeof raw === 'object' ? (raw.worldDrops && typeof raw.worldDrops === 'object' ? raw.worldDrops : raw) : {};
    if ('enabled' in src) worldDropsPrefs.enabled = src.enabled !== false;
    if ('distanceM' in src) worldDropsPrefs.distanceM = Math.round(clampPrefsNum(src.distanceM, 3, 30, worldDropsPrefs.distanceM));
    if ('intensity' in src) worldDropsPrefs.intensity = clampPrefsNum(src.intensity, 0.1, 1.0, worldDropsPrefs.intensity);
    if ('color' in src) worldDropsPrefs.color = validHexOr(src.color, worldDropsPrefs.color);
    if ('opacity' in src) worldDropsPrefs.opacity = clampPrefsNum(src.opacity, 0.15, 1.0, worldDropsPrefs.opacity);
    if ('size' in src) worldDropsPrefs.size = clampPrefsNum(src.size, 0.5, 2.0, worldDropsPrefs.size);
    if (window.ViccsWorldDrops && typeof window.ViccsWorldDrops.applyPrefs === 'function') {
        window.ViccsWorldDrops.applyPrefs(worldDropsPrefs);
    }
}

function getLevelUpAudioContext() {
    if (levelUpAudioCtx) {
        if (levelUpAudioCtx.state === 'suspended' && typeof levelUpAudioCtx.resume === 'function') {
            levelUpAudioCtx.resume().catch(() => {});
        }
        return levelUpAudioCtx;
    }
    const Ctor = (typeof window !== 'undefined')
        ? (window.AudioContext || window.webkitAudioContext)
        : null;
    if (!Ctor) return null;
    try {
        levelUpAudioCtx = new Ctor();
        return levelUpAudioCtx;
    } catch (_) {
        return null;
    }
}

const LEVELUP_CHIME_VARIATIONS = {
    character: [
        [523.25, 659.25, 783.99, 1046.5],
        [587.33, 739.99, 880.0, 1174.66],
        [493.88, 659.25, 739.99, 987.77],
    ],
    lifeskill: [
        [440.0, 554.37, 659.25, 880.0],
        [523.25, 659.25, 783.99, 1046.5],
        [493.88, 587.33, 739.99, 987.77],
    ],
    aptitude: [
        [587.33, 739.99, 880.0, 1174.66],
        [659.25, 830.61, 987.77, 1318.51],
        [523.25, 783.99, 987.77, 1318.51],
    ],
    collectible: [
        [523.25, 659.25, 783.99, 987.77, 1318.51],
        [493.88, 622.25, 739.99, 987.77, 1244.51],
    ],
};
const lastLevelUpChimeIdx = new Map();
const lastLevelUpChimeAt = new Map();

function playLevelUpChime(variant = 'character') {
    if (!notificationPrefs.enabled || notificationPrefs.sfxEnabled === false) return false;
    const vol = Number(notificationPrefs.volume);
    if (!Number.isFinite(vol) || vol <= 0) return false;
    const key = LEVELUP_CHIME_VARIATIONS[variant] ? variant : 'character';
    const nowMs = Date.now();
    if ((nowMs - (lastLevelUpChimeAt.get(key) || 0)) < 350) return false;
    lastLevelUpChimeAt.set(key, nowMs);
    const ctx = getLevelUpAudioContext();
    if (!ctx) return false;

    try {
        const now = ctx.currentTime + 0.01;
        const bank = LEVELUP_CHIME_VARIATIONS[key];
        const prevIdx = lastLevelUpChimeIdx.get(key);
        let idx = Math.floor(Math.random() * bank.length);
        if (bank.length > 1 && idx === prevIdx) idx = (idx + 1) % bank.length;
        lastLevelUpChimeIdx.set(key, idx);
        const notes = bank[idx];
        const basePeak = Math.min(0.14, 0.13 * vol);

        let dest = ctx.destination;
        if (typeof ctx.createBiquadFilter === 'function') {
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(3000, now);
            if (filter.Q) filter.Q.setValueAtTime(0.7, now);
            filter.connect(ctx.destination);
            dest = filter;
        }

        notes.forEach((freq, i) => {
            const start = now + i * 0.082;
            const dur = i === notes.length - 1 ? 0.64 : 0.38;
            const cents = (Math.random() * 12) - 6;
            const detuned = freq * Math.pow(2, cents / 1200);

            const osc = ctx.createOscillator();
            const harm = ctx.createOscillator();
            const gain = ctx.createGain();
            const harmGain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(detuned, start);
            harm.type = 'triangle';
            harm.frequency.setValueAtTime(detuned * 1.5, start);

            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.linearRampToValueAtTime(basePeak * (i === notes.length - 1 ? 0.96 : 0.74), start + 0.024);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

            harmGain.gain.setValueAtTime(0.0001, start);
            harmGain.gain.linearRampToValueAtTime(basePeak * 0.18, start + 0.022);
            harmGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.68);

            osc.connect(gain);
            harm.connect(harmGain);
            gain.connect(dest);
            harmGain.connect(dest);

            osc.start(start);
            harm.start(start);
            osc.stop(start + dur + 0.04);
            harm.stop(start + dur + 0.04);
        });
        return true;
    } catch (_) {
        return false;
    }
}

function triggerLevelBadgePulse() {
    if (!levelBadgeEl || isReducedMotionActive()) return;
    if (levelUpBadgePulseTimer) {
        clearTimeout(levelUpBadgePulseTimer);
        levelUpBadgePulseTimer = null;
    }
    levelBadgeEl.classList.remove('is-level-pulse');
    void levelBadgeEl.offsetWidth;
    levelBadgeEl.classList.add('is-level-pulse');
    levelUpBadgePulseTimer = setTimeout(() => {
        levelUpBadgePulseTimer = null;
        levelBadgeEl.classList.remove('is-level-pulse');
    }, 760);
}

function triggerXpBarPulse() {
    if (!xpBarEl || isReducedMotionActive()) return;
    if (xpBarPulseTimer) {
        clearTimeout(xpBarPulseTimer);
        xpBarPulseTimer = null;
    }
    xpBarEl.classList.remove('is-xp-pulse');
    void xpBarEl.offsetWidth;
    xpBarEl.classList.add('is-xp-pulse');
    xpBarPulseTimer = setTimeout(() => {
        xpBarPulseTimer = null;
        xpBarEl.classList.remove('is-xp-pulse');
    }, 720);
}

function updateXpBar(data = {}, options = {}) {
    if (!xpFillEl) return;
    const rawCur = Number(data.xpCurrent ?? data.xpIntoLevel ?? data.profile?.xpIntoLevel);
    const rawNext = Number(data.xpNextLevel ?? data.xpNext ?? data.xpForNextLevel ?? data.profile?.xpForNextLevel);
    const rawPct = Number(data.xpPercent ?? data.xpPct ?? data.profile?.xpPct);
    let pct = null;
    if (Number.isFinite(rawPct)) {
        pct = Math.max(0, Math.min(100, rawPct));
    } else if (Number.isFinite(rawCur) && Number.isFinite(rawNext) && rawNext > 0) {
        pct = Math.max(0, Math.min(100, (rawCur / rawNext) * 100));
    }
    if (pct === null) return;
    const rounded = Math.round(pct * 100) / 100;
    xpFillEl.style.width = `${rounded}%`;
    if (xpBarEl) {
        xpBarEl.setAttribute?.('aria-valuenow', String(Math.round(rounded)));
        if (Number.isFinite(rawCur) && Number.isFinite(rawNext) && rawNext > 0) {
            const lvl = Number(data.levelAfter ?? data.level ?? data.profile?.level);
            const lvlTxt = Number.isFinite(lvl) && lvl > 0 ? `Nv. ${Math.round(lvl)} · ` : '';
            xpBarEl.title = `${lvlTxt}${Math.round(rawCur)}/${Math.round(rawNext)} XP (${Math.round(rounded)}%)`;
        } else {
            xpBarEl.title = `XP ${Math.round(rounded)}%`;
        }
    }
    if (options.pulse) {
        triggerXpBarPulse();
    }
}

function hideActionBarImmediate() {
    if (actionBarHideTimer) {
        clearTimeout(actionBarHideTimer);
        actionBarHideTimer = null;
    }
    if (actionBarEl) {
        actionBarEl.classList.add('hidden');
        actionBarEl.classList.remove('is-complete');
    }
}

function renderActionProgress(payload = {}) {
    if (!actionBarEl || !actionFillEl) return;
    if (actionBarHideTimer) {
        clearTimeout(actionBarHideTimer);
        actionBarHideTimer = null;
    }
    if (!payload || payload.active === false || payload.cancelled) {
        hideActionBarImmediate();
        return;
    }
    const rawPct = Number(payload.percent ?? (Number.isFinite(Number(payload.progress)) ? Number(payload.progress) * 100 : NaN));
    if (!Number.isFinite(rawPct)) {
        hideActionBarImmediate();
        return;
    }
    const pct = Math.max(0, Math.min(100, Math.round(rawPct)));
    const label = String(payload.label || 'AÇÃO').trim().toUpperCase();
    if (actionLabelEl) actionLabelEl.textContent = label;
    if (actionPctEl) actionPctEl.textContent = `${pct}%`;
    actionFillEl.style.width = `${pct}%`;
    actionBarEl.setAttribute?.('aria-valuenow', String(pct));
    actionBarEl.classList.remove('hidden', 'is-complete');
    if (pct >= 100 && payload.autoHide !== false) {
        actionBarEl.classList.add('is-complete');
        actionBarHideTimer = setTimeout(() => {
            actionBarHideTimer = null;
            hideActionBarImmediate();
        }, 420);
        return;
    }
    const ttlMs = Number(payload.durationMs ?? payload.ttlMs ?? 0);
    if (Number.isFinite(ttlMs) && ttlMs > 0) {
        actionBarHideTimer = setTimeout(() => {
            actionBarHideTimer = null;
            hideActionBarImmediate();
        }, Math.min(30000, Math.max(300, ttlMs)));
    }
}

function clearLevelUpTimers() {
    if (levelUpBannerTimer) {
        clearTimeout(levelUpBannerTimer);
        levelUpBannerTimer = null;
    }
    if (levelUpBannerExitTimer) {
        clearTimeout(levelUpBannerExitTimer);
        levelUpBannerExitTimer = null;
    }
    if (levelUpBannerDeferTimer) {
        clearTimeout(levelUpBannerDeferTimer);
        levelUpBannerDeferTimer = null;
    }
}

function populateLevelUpBannerDom(banner) {
    if (!levelUpBannerEl || !banner) return;
    levelUpBannerEl.classList.remove('variant-character', 'variant-lifeskill', 'variant-aptitude', 'variant-collectible');
    levelUpBannerEl.classList.add(`variant-${banner.variant || 'character'}`);

    if (levelUpIconEl) {
        const fallbackIcon = banner.variant === 'collectible'
            ? 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FG_Collections.png'
            : 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_TalentPointIcon.png';
        levelUpIconEl.src = String(banner.icon || fallbackIcon);
    }
    if (levelUpEyebrowEl) {
        levelUpEyebrowEl.textContent = String(banner.eyebrow || 'Ascensão Bruxa');
    }
    if (levelUpTitleEl) {
        levelUpTitleEl.textContent = String(banner.title || 'Nível Alcançado');
    }

    const beforeText = banner.beforeLabel
        ? String(banner.beforeLabel)
        : (Number.isFinite(Number(banner.levelBefore)) && Number(banner.levelBefore) >= 0
            ? String(Math.round(Number(banner.levelBefore)))
            : '');
    const afterText = banner.afterLabel
        ? String(banner.afterLabel)
        : (Number.isFinite(Number(banner.levelAfter)) && Number(banner.levelAfter) > 0
            ? String(Math.round(Number(banner.levelAfter)))
            : '');
    const hasAfter = Boolean(afterText);
    const hasBefore = Boolean(beforeText);
    if (levelUpProgEl) {
        levelUpProgEl.classList.toggle('hidden', !hasAfter);
    }
    if (levelUpBeforeEl) {
        levelUpBeforeEl.classList.toggle('hidden', !hasBefore || !hasAfter);
        if (hasBefore) levelUpBeforeEl.textContent = beforeText;
    }
    const arrowEl = levelUpProgEl?.querySelector?.('.hud-levelup-arrow');
    if (arrowEl) {
        arrowEl.classList.toggle('hidden', !hasBefore || !hasAfter);
    }
    if (levelUpAfterEl && hasAfter) {
        levelUpAfterEl.textContent = afterText;
    }

    if (levelUpGainsEl) {
        const gains = Array.isArray(banner.gains) ? banner.gains : [];
        levelUpGainsEl.innerHTML = '';
        if (gains.length > 0) {
            for (const g of gains) {
                const li = document.createElement('li');
                li.textContent = String(g);
                levelUpGainsEl.appendChild(li);
            }
            levelUpGainsEl.classList.remove('hidden');
        } else {
            levelUpGainsEl.classList.add('hidden');
        }
    }
}

function hideFeedbackStripImmediate() {
    if (feedbackHideTimer) {
        clearTimeout(feedbackHideTimer);
        feedbackHideTimer = null;
    }
    if (feedbackStripEl) {
        feedbackStripEl.classList.add('hidden');
        feedbackStripEl.classList.remove('tone-xp', 'tone-gold');
    }
}

function hasPendingOrActiveLevelUpBanner() {
    if (!feedbackQueue) return false;
    return Boolean(
        levelUpBannerActive
        || (typeof feedbackQueue.getActiveLevelUpBanner === 'function' && feedbackQueue.getActiveLevelUpBanner(Date.now()))
        || (typeof feedbackQueue.getLevelUpBannerCount === 'function' && feedbackQueue.getLevelUpBannerCount() > 0)
    );
}

function finishLevelUpBanner(skipped = false) {
    if (!levelUpBannerActive || !levelUpBannerEl || levelUpBannerExitTimer) return;
    const finished = levelUpBannerActive;
    if (levelUpBannerTimer) {
        clearTimeout(levelUpBannerTimer);
        levelUpBannerTimer = null;
    }

    const now = Date.now();
    if (feedbackQueue) {
        if (skipped) {
            if (typeof feedbackQueue.skipLevelUpBanner === 'function') {
                // skip promove o próximo imediatamente na fila interna; vamos ativá-lo após a saída
                feedbackQueue.skipLevelUpBanner(now);
            }
            if (typeof feedbackQueue.pushNotice === 'function' && finished.fromStandaloneEvent) {
                feedbackQueue.pushNotice({
                    kind: 'level_up',
                    tone: 'gold',
                    title: finished.toastTitle || finished.title,
                    subtitle: finished.toastSubtitle || finished.subtitle || '',
                    icon: finished.icon || null,
                    ttlMs: 3200,
                }, now);
            }
        } else if (!finished.fromStandaloneEvent && typeof feedbackQueue.dismissActiveIfKind === 'function') {
            feedbackQueue.dismissActiveIfKind('level_up', now);
        }
    }

    const finalize = () => {
        levelUpBannerExitTimer = null;
        levelUpBannerActive = null;
        levelUpBannerEl.classList.add('hidden');
        levelUpBannerEl.classList.remove('is-entering', 'is-exiting', 'variant-character', 'variant-lifeskill', 'variant-aptitude', 'variant-collectible');

        if (!editorOpen && !levelUpBannerHiddenByState) {
            const promoted = feedbackQueue?.getActiveLevelUpBanner?.(Date.now());
            const moreQueued = (feedbackQueue?.getLevelUpBannerCount?.() || 0) > 0;
            if (promoted && !skipped) {
                activateLevelUpBanner(promoted);
                return;
            }
            if (promoted && skipped) {
                activateLevelUpBanner(promoted);
                return;
            }
            if (moreQueued && notificationPrefs.enabled) {
                tryShowNextLevelUpBanner();
                return;
            }
        }
        renderFeedbackStrip();
    };

    if (isReducedMotionActive()) {
        finalize();
    } else {
        levelUpBannerEl.classList.remove('is-entering');
        levelUpBannerEl.classList.add('is-exiting');
        levelUpBannerExitTimer = setTimeout(finalize, 240);
    }
}

function skipActiveLevelUpBanner() {
    if (!levelUpBannerActive) return false;
    finishLevelUpBanner(true);
    return true;
}

function activateLevelUpBanner(banner) {
    if (!banner || !levelUpBannerEl || editorOpen || levelUpBannerHiddenByState || !notificationPrefs.enabled) return false;
    hideFeedbackStripImmediate();
    if (levelUpBannerDeferTimer) {
        clearTimeout(levelUpBannerDeferTimer);
        levelUpBannerDeferTimer = null;
    }
    if (levelUpBannerTimer) {
        clearTimeout(levelUpBannerTimer);
        levelUpBannerTimer = null;
    }
    if (levelUpBannerExitTimer) {
        clearTimeout(levelUpBannerExitTimer);
        levelUpBannerExitTimer = null;
    }

    levelUpBannerActive = banner;
    populateLevelUpBannerDom(banner);
    levelUpBannerEl.classList.remove('hidden', 'is-exiting', 'is-entering');
    if (!isReducedMotionActive()) {
        void levelUpBannerEl.offsetWidth;
        levelUpBannerEl.classList.add('is-entering');
    }

    playLevelUpChime(banner.variant || 'character');

    const ttlMs = Math.max(1500, Number(banner.ttlMs) || 4800);
    levelUpBannerTimer = setTimeout(() => {
        levelUpBannerTimer = null;
        finishLevelUpBanner(false);
    }, ttlMs);
    return true;
}

function tryShowNextLevelUpBanner() {
    if (!feedbackQueue || !levelUpBannerEl || levelUpBannerActive || editorOpen || levelUpBannerHiddenByState || !notificationPrefs.enabled) {
        return false;
    }
    const now = Date.now();
    const activeFeedback = feedbackQueue.getActive(now);
    // Nunca sobrepor +XP ou outro aviso ativo na faixa de feedback
    if (activeFeedback && activeFeedback.kind !== 'level_up') {
        const waitMs = Math.max(180, Number(activeFeedback.expiresAt || 0) - now + 80);
        if (!levelUpBannerDeferTimer) {
            levelUpBannerDeferTimer = setTimeout(() => {
                levelUpBannerDeferTimer = null;
                tryShowNextLevelUpBanner();
            }, waitMs);
        }
        return false;
    }

    const next = typeof feedbackQueue.shiftLevelUpBanner === 'function'
        ? feedbackQueue.shiftLevelUpBanner(now)
        : null;
    if (!next) return false;
    return activateLevelUpBanner(next);
}

if (levelUpBannerEl) {
    levelUpBannerEl.addEventListener('click', (ev) => {
        if (!levelUpBannerActive || editorOpen) return;
        ev.preventDefault?.();
        ev.stopPropagation?.();
        skipActiveLevelUpBanner();
    });
}

window.addEventListener('keydown', (ev) => {
    if (!levelUpBannerActive || editorOpen) return;
    if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        skipActiveLevelUpBanner();
    }
});

function renderVitalsAlert(alert) {
    if (!vitalsAlertEl || !vitalsAlertTextEl) return;
    if (vitalsAlertHideTimer) {
        clearTimeout(vitalsAlertHideTimer);
        vitalsAlertHideTimer = null;
    }
    if (!alert || !alert.text || editorOpen) {
        vitalsAlertEl.classList.add('hidden');
        vitalsAlertEl.classList.remove('tier-warning', 'tier-critical', 'tier-severe');
        return;
    }
    vitalsAlertTextEl.textContent = String(alert.text);
    vitalsAlertEl.classList.remove('hidden', 'tier-warning', 'tier-critical', 'tier-severe');
    vitalsAlertEl.classList.add(`tier-${alert.severity || 'warning'}`);
    const remainingMs = Math.max(250, Number(alert.expiresAt || 0) - Date.now());
    vitalsAlertHideTimer = setTimeout(() => {
        vitalsAlertHideTimer = null;
        vitalsAlertEl.classList.add('hidden');
        vitalsAlertEl.classList.remove('tier-warning', 'tier-critical', 'tier-severe');
    }, remainingMs);
}

function renderFeedbackStrip() {
    if (!feedbackStripEl || !feedbackTitleEl || !feedbackSubEl || !feedbackQueue) return;
    if (feedbackHideTimer) {
        clearTimeout(feedbackHideTimer);
        feedbackHideTimer = null;
    }
    if (levelUpBannerActive || editorOpen || levelUpBannerHiddenByState) {
        feedbackStripEl.classList.add('hidden');
        feedbackStripEl.classList.remove('tone-xp', 'tone-gold');
        return;
    }
    const now = Date.now();
    const active = feedbackQueue.getActive(now);
    if (!active) {
        feedbackStripEl.classList.add('hidden');
        feedbackStripEl.classList.remove('tone-xp', 'tone-gold');
        if (hasPendingOrActiveLevelUpBanner() && notificationPrefs.enabled) {
            tryShowNextLevelUpBanner();
        }
        return;
    }
    // Se a vez na fila for level_up e existir banner pendente, exibe o banner em vez do strip
    if (active.kind === 'level_up' && hasPendingOrActiveLevelUpBanner() && notificationPrefs.enabled) {
        feedbackStripEl.classList.add('hidden');
        feedbackStripEl.classList.remove('tone-xp', 'tone-gold');
        tryShowNextLevelUpBanner();
        return;
    }
    feedbackTitleEl.textContent = String(active.title || '');
    feedbackSubEl.textContent = String(active.subtitle || '');
    if (feedbackIconEl) {
        if (active.icon) {
            feedbackIconEl.src = String(active.icon);
            feedbackIconEl.classList.remove('hidden');
        } else {
            feedbackIconEl.src = '';
            feedbackIconEl.classList.add('hidden');
        }
    }
    feedbackStripEl.classList.remove('hidden', 'tone-xp', 'tone-gold');
    feedbackStripEl.classList.add(active.tone === 'gold' ? 'tone-gold' : 'tone-xp');
    const remainingMs = Math.max(150, Number(active.expiresAt || 0) - now);
    feedbackHideTimer = setTimeout(() => {
        feedbackHideTimer = null;
        renderFeedbackStrip();
    }, remainingMs);
}

if (window.ViccsOrnaments) {
    if (questCardEl) window.ViccsOrnaments.injectFrameCorners(questCardEl);
    if (questDividerEl) questDividerEl.replaceWith(window.ViccsOrnaments.createDivider('hud-quest-divider'));
}

function buildCompassRibbon() {
    if (!compassRibbonEl || compassRibbonEl.childElementCount > 0) return;
    const labels = {
        0: 'N', 45: 'NE', 90: 'L', 135: 'SE',
        180: 'S', 225: 'SO', 270: 'O', 315: 'NO',
    };
    // Renderiza 3 ciclos completos (-360..720) para giro contínuo sem salto visual
    for (let cycle = -1; cycle <= 1; cycle++) {
        for (let deg = 0; deg < 360; deg += 15) {
            const tick = document.createElement('div');
            const label = labels[deg] || String(deg);
            const isCardinal = Boolean(labels[deg]);
            tick.className = `compass-tick${isCardinal ? ' cardinal' : ''}`;
            const bar = document.createElement('span');
            bar.className = 'compass-tick-bar';
            const txt = document.createElement('span');
            txt.textContent = label;
            tick.append(bar, txt);
            compassRibbonEl.appendChild(tick);
        }
    }
}

buildCompassRibbon();

function send(event, payload = {}) {
    try {
        if (typeof callEvent === 'function') callEvent(event, JSON.stringify(payload));
    } catch (_) {}
}

function applyTheme(house) {
    const clean = String(house || '').trim().toLowerCase();
    const valid = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(clean);
    if (window.ViccsOrnaments?.houseEmblemUrl) {
        if (crestEl) crestEl.src = window.ViccsOrnaments.houseEmblemUrl(house);
    } else {
        document.documentElement.setAttribute('data-house-theme', valid ? clean : 'gryffindor');
        if (crestEl) {
            crestEl.src = valid
                ? `fw://resources/viccs-ui/ui/assets/emblemas/${clean}.png`
                : 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png';
        }
    }
    // Logo Accio permanece estável no overlay de cross-fade CSS
    if (crestLogoEl && !crestLogoEl.getAttribute('src')) {
        crestLogoEl.src = 'fw://resources/viccs-ui/ui/assets/seals/accio-roleplay-identidade.svg';
    }
}

function cardinalFromYaw(yawDeg) {
    const normalized = ((Number(yawDeg) || 0) % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
    const idx = Math.round(normalized / 45) % 8;
    return `${dirs[idx]} ${Math.round(normalized)}°`;
}

function formatRegionLabel(minimapState, targetAreaId, playerPos = null, mapPath = '') {
    const Proj = window.ViccsWorldMapProjection;
    if (Proj?.resolveRegionLabel) {
        return Proj.resolveRegionLabel(targetAreaId, playerPos, minimapState, { mapPath });
    }
    const region = String(minimapState?.region || '').toLowerCase();
    const area = String(targetAreaId || '').toLowerCase();
    if (area.includes('london') || region === 'dungeon') return 'Londres · Beco Diagonal';
    if (region === 'hogsmeade') return 'Vila de Hogsmeade';
    if (region === 'hogwarts') {
        const floor = Number(minimapState?.floor);
        return Number.isFinite(floor) ? `Hogwarts · Andar ${floor + 1}` : 'Castelo de Hogwarts';
    }
    if (region === 'overland') return 'Terras Altas Escocesas';
    return 'Terras Altas Escocesas';
}

function resolveRadarMapSpec(hudData, Proj, activeTarget = null) {
    if (!Proj) return { areaId: 'Overland', spec: null };
    const rawPlayerArea = hudData?.playerAreaId ? String(hudData.playerAreaId) : '';
    const isGeneric = (v) => (typeof Proj.isGenericDungeonTag === 'function' ? Proj.isGenericDungeonTag(v) : (!v || v.toLowerCase() === 'overland' || v.toLowerCase() === 'default'));
    const areaId = (rawPlayerArea && !isGeneric(rawPlayerArea))
        ? rawPlayerArea
        : (hudData?.playerMapPath || hudData?.minimapState?.areaId || rawPlayerArea || hudData?.minimapState?.map || activeTarget?.areaId || 'Overland');
    const playerPos = hudData?.playerPos || null;
    const spec = Proj.getMapSpec(areaId, playerPos, {
        detail: true,
        minimapState: hudData?.minimapState || null,
        mapPath: hudData?.playerMapPath || '',
    });
    return { areaId, spec };
}

function pickReadyRadarImage(spec, floorKey) {
    if (!spec) return null;
    const candidates = [
        floorKey ? radarMapImages[`${spec.id}:${floorKey}`] : null,
        radarMapImages[spec.id],
        radarFallbackImages[spec.id],
    ].filter(Boolean);
    for (const c of candidates) {
        if (c && c.complete && c.naturalWidth > 0) return c;
    }
    return candidates[0] || null;
}

function drawArcaneRadar(playerYaw, activeTarget, hudData = null) {
    if (!minimapRadarCanvas) return;
    const ctx = minimapRadarCanvas.getContext('2d');
    if (!ctx) return;
    const w = minimapRadarCanvas.width;
    const h = minimapRadarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const clipRadius = Math.max(10, Math.min(cx, cy) - 2);

    ctx.clearRect(0, 0, w, h);

    // Recorte circular de astrolábio para mapa, grade, vinheta e blips
    if (typeof ctx.save === 'function') ctx.save();
    if (typeof ctx.arc === 'function' && typeof ctx.clip === 'function') {
        ctx.beginPath();
        ctx.arc(cx, cy, clipRadius, 0, Math.PI * 2);
        ctx.clip();
    }

    if (hudData?.minimapImage && !lastUriWasBrightBlank && lastValidatedUri) {
        ctx.strokeStyle = 'rgba(216, 155, 53, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.round(w * 0.33), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(216, 155, 53, 0.14)';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.round(w * 0.18), 0, Math.PI * 2);
        ctx.stroke();
        if (typeof ctx.restore === 'function') ctx.restore();
        return;
    }

    const Proj = window.ViccsWorldMapProjection;
    const { areaId, spec } = resolveRadarMapSpec(hudData, Proj, activeTarget);
    const playerPos = hudData?.playerPos || null;
    const customSpan = Number(hudData?.radarSpanCm);
    const spanCm = Math.max(2500, spec?.defaultSpanCm || customSpan || 10500);
    const floorKey = spec?.id === 'hogwarts' && playerPos && Proj?.resolveHogwartsFloor
        ? Proj.resolveHogwartsFloor(playerPos.z)
        : null;
    const img = pickReadyRadarImage(spec, floorKey);

    if (Proj && spec && !spec.isTacticalGrid && img && img.complete && img.naturalWidth > 0 && playerPos && typeof ctx.drawImage === 'function') {
        const uv = Proj.projectWorldToUV(playerPos.x, playerPos.y, spec);
        const duHalf = (spanCm / 2) / (spec.worldWidthCm || 10000);
        const dvHalf = (spanCm / 2) / (spec.worldHeightCm || 10000);

        if (typeof ctx.fillRect === 'function') {
            ctx.fillStyle = '#18130b';
            ctx.fillRect(0, 0, w, h);
        }

        // Recorte ortogonal do mapa medieval 2D centrado no jogador
        const u0 = uv.u - duHalf;
        const v0 = uv.v - dvHalf;
        const uSpan = duHalf * 2;
        const vSpan = dvHalf * 2;
        const dx = (-u0 / uSpan) * w;
        const dy = (-v0 / vSpan) * h;
        const dw = (1 / uSpan) * w;
        const dh = (1 / vSpan) * h;
        if (typeof ctx.save === 'function') ctx.save();
        if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img, dx, dy, dw, dh);
        if (typeof ctx.restore === 'function') ctx.restore();

        // Vinheta cartográfica discreta nas bordas do minimapa
        if (typeof ctx.createRadialGradient === 'function' && typeof ctx.fillRect === 'function') {
            const grad = ctx.createRadialGradient(cx, cy, w * 0.25, cx, cy, w * 0.72);
            grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
            grad.addColorStop(1, 'rgba(10, 8, 5, 0.52)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
        }
    } else {
        if (typeof ctx.fillRect === 'function') {
            ctx.fillStyle = '#1a150d';
            ctx.fillRect(0, 0, w, h);
        }
        const step = Math.round(w / 6);
        const offsetX = playerPos ? (((Number(playerPos.x) || 0) % 1200) / 1200) * step : 0;
        const offsetY = playerPos ? (((Number(playerPos.y) || 0) % 1200) / 1200) * step : 0;
        ctx.strokeStyle = 'rgba(225, 194, 118, 0.16)';
        ctx.lineWidth = 1;
        for (let x = -offsetX; x < w; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
        }
        for (let y = -offsetY; y < h; y += step) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }
    }

    // Anel sutil + Arco de visão frontal alinhado à projeção atual
    ctx.strokeStyle = 'rgba(225, 194, 118, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.round(w * 0.34), 0, Math.PI * 2);
    ctx.stroke();

    const screenYawDeg = Proj && spec ? Proj.yawToScreenDeg(playerYaw, spec) : ((Number(playerYaw) || 0) + 90);
    const screenRad = ((screenYawDeg - 90) * Math.PI) / 180;
    ctx.fillStyle = 'rgba(230, 198, 117, 0.16)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, Math.round(w * 0.36), screenRad - 0.36, screenRad + 0.36);
    ctx.closePath();
    ctx.fill();

    // Renderizar Blips no Radar (Quests + Waypoint + NPCs + Admin Custom Blips + Locais)
    if (Proj && spec && playerPos) {
        const blips = [];
        const seen = new Set();
        const pushBlip = (b, clampEdge = false) => {
            if (!b?.position) return;
            const bMap = b.mapId || Proj.resolveMapId(b.areaId || areaId, b.position, { detail: true });
            const sameSpace = Proj.isSameWorldSpace ? Proj.isSameWorldSpace(bMap, spec.id) : (bMap === spec.id);
            if (!sameSpace) return;
            const id = String(b.id || `${b.label}_${b.position.x}`);
            if (seen.has(id)) return;
            seen.add(id);
            blips.push({ ...b, clampEdge });
        };
        for (const q of (hudData?.quests?.questMarkers || [])) pushBlip({ ...q, category: 'quest', color: '#f5c451' }, true);
        if (activeTarget?.position) pushBlip({ id: 'active_quest', ...activeTarget, category: 'quest', color: '#f5c451' }, true);
        if (hudData?.waypoint?.position) pushBlip({ id: '__waypoint__', ...hudData.waypoint, category: 'waypoint', color: '#e879f9' }, true);
        for (const rb of (hudData?.radarBlips || [])) pushBlip(rb, rb.category === 'custom');

        const pUv = Proj.projectWorldToUV(playerPos.x, playerPos.y, spec, playerPos, spanCm);
        const duHalf = (spanCm / 2) / (spec.worldWidthCm || 10000);
        const dvHalf = (spanCm / 2) / (spec.worldHeightCm || 10000);

        for (const blip of blips) {
            const bUv = Proj.projectWorldToUV(blip.position.x, blip.position.y, spec, playerPos, spanCm);
            const relX = ((bUv.u - pUv.u) / (spec.bounds ? duHalf : 0.5)) * (w / 2);
            const relY = ((bUv.v - pUv.v) / (spec.bounds ? dvHalf : 0.5)) * (h / 2);
            let px = cx + relX;
            let py = cy + relY;
            const pad = 12;
            const maxR = clipRadius - pad;
            const distFromCenter = Math.hypot(relX, relY);
            const outOfBox = distFromCenter > maxR;
            if (outOfBox && !blip.clampEdge) continue;

            if (Number(blip.radiusCm) > 0 && !outOfBox) {
                const radPx = (Number(blip.radiusCm) / spanCm) * w;
                ctx.save();
                ctx.beginPath();
                ctx.arc(px, py, Math.max(6, radPx), 0, Math.PI * 2);
                ctx.fillStyle = blip.color || '#f5c451';
                ctx.globalAlpha = 0.2;
                ctx.fill();
                ctx.globalAlpha = 0.7;
                ctx.lineWidth = 1.2;
                ctx.strokeStyle = blip.color || '#f5c451';
                ctx.stroke();
                ctx.restore();
            }

            if (outOfBox && distFromCenter > 0) {
                px = cx + (relX / distFromCenter) * maxR;
                py = cy + (relY / distFromCenter) * maxR;
            }

            const isNpc = blip.category === 'npc';
            const iconKey = String(blip.icon || blip.category || '').toLowerCase();
            const iconCat = BLIP_ICON_BY_KEY[iconKey] || (isNpc ? null : 'landmark');
            const blipImg = iconCat ? radarBlipIcons[iconCat] : null;
            if (blipImg && blipImg.complete && blipImg.naturalWidth > 0 && typeof ctx.drawImage === 'function') {
                const iconSz = isNpc ? 14 : (outOfBox ? 16 : 18);
                ctx.save();
                ctx.beginPath();
                ctx.arc(px, py, iconSz * 0.52, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(10, 8, 8, 0.84)';
                ctx.fill();
                ctx.lineWidth = 1.4;
                ctx.strokeStyle = blip.color || '#F5D276';
                ctx.stroke();
                ctx.drawImage(blipImg, px - iconSz / 2, py - iconSz / 2, iconSz, iconSz);
                ctx.restore();
            } else {
                ctx.save();
                ctx.beginPath();
                if (blip.category === 'quest') {
                    ctx.moveTo(px, py - 5.5);
                    ctx.lineTo(px + 5.5, py);
                    ctx.lineTo(px, py + 5.5);
                    ctx.lineTo(px - 5.5, py);
                    ctx.closePath();
                } else {
                    ctx.arc(px, py, isNpc ? 4.4 : (outOfBox ? 4.2 : 4.8), 0, Math.PI * 2);
                }
                ctx.fillStyle = blip.color || (isNpc ? '#6D1B2A' : '#D89B35');
                ctx.fill();
                ctx.lineWidth = 1.7;
                ctx.strokeStyle = blip.borderColor || (isNpc ? '#D89B35' : '#0A0808');
                ctx.stroke();
                ctx.restore();
            }
        }
    }

    if (typeof ctx.restore === 'function') ctx.restore();

    // Tiques sutis de astrolábio na borda circular
    if (typeof ctx.beginPath === 'function' && typeof ctx.stroke === 'function') {
        ctx.save?.();
        ctx.strokeStyle = 'rgba(245, 210, 118, 0.38)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 16; i += 1) {
            const ang = (i * Math.PI) / 8;
            const isMajor = i % 4 === 0;
            const rOuter = clipRadius - 1;
            const rInner = rOuter - (isMajor ? 6 : 3);
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
            ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
            ctx.stroke();
        }
        ctx.restore?.();
    }
}

function clampByte(n) {
    return n < 0 ? 0 : (n > 255 ? 255 : Math.round(n));
}

function renderIllustratedMinimap(probeImg, canvas) {
    if (!canvas || !probeImg || typeof canvas.getContext !== 'function') return false;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || typeof ctx.drawImage !== 'function' || typeof ctx.getImageData !== 'function') return false;
    const w = Number(canvas.width) || 144;
    const h = Number(canvas.height) || 144;
    if (w <= 4 || h <= 4) return false;

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(probeImg, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h);
    const data = frame?.data;
    if (!data || data.length < w * h * 4) return false;

    const total = w * h;
    const lum = new Float32Array(total);
    let minLum = 255;
    let maxLum = 0;

    for (let i = 0; i < total; i++) {
        const idx = i * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        // Suaviza picos de tochas/fogo neon para não estourar o pergaminho ilustrado
        const warmExcess = Math.max(0, r - b - 42);
        const dampedR = r - warmExcess * 0.55;
        const y = 0.299 * dampedR + 0.587 * g + 0.114 * b;
        lum[i] = y;
        if (y < minLum) minLum = y;
        if (y > maxLum) maxLum = y;
    }

    const low = minLum;
    const span = Math.max(36, maxLum - low);
    const halfW = w * 0.5;
    const halfH = h * 0.5;

    for (let py = 0; py < h; py++) {
        const y0 = py > 0 ? py - 1 : 0;
        const y2 = py + 1 < h ? py + 1 : h - 1;
        const dyNorm = (py - halfH) / halfH;
        for (let px = 0; px < w; px++) {
            const x0 = px > 0 ? px - 1 : 0;
            const x2 = px + 1 < w ? px + 1 : w - 1;
            const i = py * w + px;
            const idx = i * 4;

            // Contorno cartográfico Sobel 3x3
            const gx = -lum[y0 * w + x0] - 2 * lum[py * w + x0] - lum[y2 * w + x0]
                + lum[y0 * w + x2] + 2 * lum[py * w + x2] + lum[y2 * w + x2];
            const gy = -lum[y0 * w + x0] - 2 * lum[y0 * w + px] - lum[y0 * w + x2]
                + lum[y2 * w + x0] + 2 * lum[y2 * w + px] + lum[y2 * w + x2];
            const grad = Math.abs(gx) + Math.abs(gy);
            const ink = Math.max(0, Math.min(1, (grad - 34) / 150));

            const norm = Math.max(0, Math.min(1, (lum[i] - low) / span));
            const gamma = Math.pow(norm, 0.86);
            const quant = Math.round(gamma * 5) / 5;
            const tone = gamma * 0.45 + quant * 0.55;

            // Paleta Field Guide / Hogwarts Legacy: ardósia noturna -> pedra sépia -> pergaminho antigo
            let pr;
            let pg;
            let pb;
            if (tone < 0.35) {
                const k = tone / 0.35;
                pr = 18 + k * 28;
                pg = 26 + k * 34;
                pb = 40 + k * 34;
            } else if (tone < 0.72) {
                const k = (tone - 0.35) / 0.37;
                pr = 46 + k * 66;
                pg = 60 + k * 52;
                pb = 74 + k * 24;
            } else {
                const k = (tone - 0.72) / 0.28;
                pr = 112 + k * 82;
                pg = 112 + k * 66;
                pb = 98 + k * 44;
            }

            // Preserva apenas 10% de nuance natural para distinguir água de vegetação e pedra
            const origR = data[idx];
            const origG = data[idx + 1];
            const origB = data[idx + 2];
            pr = pr * 0.9 + origR * 0.1;
            pg = pg * 0.9 + origG * 0.1;
            pb = pb * 0.9 + origB * 0.1;

            // Contornos em tinta nanquim escura + micro-vinheta cartográfica
            const dxNorm = (px - halfW) / halfW;
            const radial = Math.min(1, Math.hypot(dxNorm, dyNorm));
            const vignette = 1 - Math.max(0, (radial - 0.68) / 0.45) * 0.32;
            const inkMix = ink * 0.78;

            data[idx] = clampByte((pr * (1 - inkMix) + 11 * inkMix) * vignette);
            data[idx + 1] = clampByte((pg * (1 - inkMix) + 15 * inkMix) * vignette);
            data[idx + 2] = clampByte((pb * (1 - inkMix) + 22 * inkMix) * vignette);
            data[idx + 3] = 255;
        }
    }

    ctx.putImageData(frame, 0, 0);
    return true;
}

function hideMinimapVisuals() {
    if (minimapImgEl) minimapImgEl.classList.add('hidden');
    if (minimapArtCanvas) minimapArtCanvas.classList.add('hidden');
}

function applyMinimapVisualSource(uri, probeImg = null) {
    const illustrated = currentMinimapStyle !== 'raw';
    if (illustrated && probeImg && minimapArtCanvas && renderIllustratedMinimap(probeImg, minimapArtCanvas)) {
        lastStyledMinimapUri = uri;
        if (minimapImgEl) minimapImgEl.classList.add('hidden');
        minimapArtCanvas.classList.remove('hidden');
        return;
    }
    if (minimapArtCanvas) minimapArtCanvas.classList.add('hidden');
    if (minimapImgEl) {
        minimapImgEl.style.filter = illustrated
            ? 'grayscale(0.55) sepia(0.32) contrast(1.12) brightness(0.95)'
            : 'contrast(1.06) saturate(0.88)';
        minimapImgEl.src = uri;
        minimapImgEl.classList.remove('hidden');
    }
}

function validateAndApplyMinimapImage(uri, minimapStyle = 'illustrated') {
    const nextStyle = String(minimapStyle || 'illustrated').toLowerCase() === 'raw' ? 'raw' : 'illustrated';
    const styleChanged = nextStyle !== currentMinimapStyle;
    currentMinimapStyle = nextStyle;

    if (!uri) {
        lastValidatedUri = null;
        if (!lastCleanMinimapUri) {
            lastUriWasBrightBlank = true;
            hideMinimapVisuals();
        }
        return;
    }
    if (uri === lastValidatedUri && !styleChanged && (currentMinimapStyle === 'raw' || lastStyledMinimapUri === uri)) {
        if (lastUriWasBrightBlank && !lastCleanMinimapUri) {
            hideMinimapVisuals();
        }
        return;
    }
    lastValidatedUri = uri;

    if (typeof Image === 'undefined') {
        lastUriWasBrightBlank = false;
        lastCleanMinimapUri = uri;
        applyMinimapVisualSource(uri, null);
        return;
    }

    const probe = new Image();
    probe.onload = () => {
        let corruptedBySpellGlow = false;
        try {
            const c = document.createElement('canvas');
            c.width = 24;
            c.height = 24;
            const pctx = c.getContext('2d');
            pctx.drawImage(probe, 0, 0, 24, 24);
            const pixels = pctx.getImageData(0, 0, 24, 24).data;
            let sum = 0;
            let chromaGlowCount = 0;
            let centerGlowCount = 0;
            const total = pixels.length / 4;
            for (let py = 0; py < 24; py++) {
                for (let px = 0; px < 24; px++) {
                    const idx = (py * 24 + px) * 4;
                    const r = pixels[idx];
                    const g = pixels[idx + 1];
                    const b = pixels[idx + 2];
                    const maxC = Math.max(r, g, b);
                    const minC = Math.min(r, g, b);
                    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
                    sum += luma;

                    if (maxC > 145 && (maxC - minC) > 55) {
                        chromaGlowCount += 1;
                    }
                    if (px >= 8 && px < 16 && py >= 8 && py < 16 && (luma > 215 || (maxC > 165 && (maxC - minC) > 45))) {
                        centerGlowCount += 1;
                    }
                }
            }
            const meanLuma = total > 0 ? sum / total : 255;
            corruptedBySpellGlow = meanLuma > 234 || (chromaGlowCount / total) > 0.18 || (centerGlowCount / 64) > 0.28;
            lastUriWasBrightBlank = corruptedBySpellGlow;
        } catch (_) {
            lastUriWasBrightBlank = false;
        }
        if (corruptedBySpellGlow) {
            if (lastCleanMinimapUri) {
                if (currentMinimapStyle === 'raw' || lastStyledMinimapUri !== lastCleanMinimapUri) {
                    applyMinimapVisualSource(lastCleanMinimapUri, null);
                }
            } else {
                hideMinimapVisuals();
            }
        } else {
            lastCleanMinimapUri = uri;
            applyMinimapVisualSource(uri, probe);
        }
    };
    probe.onerror = () => {
        if (!lastCleanMinimapUri) {
            lastUriWasBrightBlank = true;
            hideMinimapVisuals();
        }
    };
    probe.src = uri;
}

function setBar(fillEl, val, max = 100) {
    const n = Number(val);
    const m = Number(max) || 100;
    if (!Number.isFinite(n) || m <= 0) {
        fillEl.style.width = '100%';
        return;
    }
    const pct = Math.max(0, Math.min(100, Math.round((n / m) * 1000) / 10));
    fillEl.style.width = `${pct}%`;
}

const slotCompletedCooldownEnds = new Map();
const slotCompletedLegacyKey = new Map();

function formatCooldownText(ms) {
    if (ms <= 0) return '';
    if (ms >= 9500) return `${Math.ceil(ms / 1000)}s`;
    return `${(ms / 1000).toFixed(1)}s`;
}

function updateSpellCooldownFrames() {
    const now = Date.now();
    let anyActiveCooldown = false;
    const slots = spellsBarEl?.querySelectorAll?.('.hud-spell-slot[data-spell-slot]') || [];
    for (const el of slots) {
        const slotNum = Number(el.dataset.spellSlot || 0);
        const track = slotCooldownTrack.get(slotNum);
        const sweepEl = el.querySelector('.hud-spell-cd-sweep');
        const barEl = el.querySelector('.hud-spell-cd-bar');
        const timerEl = el.querySelector('.hud-spell-cd-timer');

        if (track && track.endsAt > now && track.totalMs > 0) {
            anyActiveCooldown = true;
            const remMs = Math.max(0, track.endsAt - now);
            const ratio = Math.max(0, Math.min(1, remMs / track.totalMs));
            const deg = Math.round(ratio * 3600) / 10;
            el.classList.add('cooldown');
            if (sweepEl) {
                sweepEl.style.setProperty('--cd-deg', `${deg}deg`);
            }
            if (barEl) {
                barEl.style.width = `${Math.round(ratio * 1000) / 10}%`;
            }
            if (timerEl) {
                timerEl.textContent = formatCooldownText(remMs);
            }
        } else if (track && track.endsAt > 0) {
            if (track.rawEndsAt > 0) {
                slotCompletedCooldownEnds.set(slotNum, track.rawEndsAt);
            }
            if (track.legacyKey) {
                slotCompletedLegacyKey.set(slotNum, track.legacyKey);
            }
            slotCooldownTrack.delete(slotNum);
            slotReadyBurstUntil.set(slotNum, now + 680);
            el.classList.remove('cooldown');
            el.classList.add('cd-ready-burst');
            if (sweepEl) sweepEl.style.setProperty('--cd-deg', '0deg');
            if (barEl) barEl.style.width = '0%';
            if (timerEl) timerEl.textContent = '';
            setTimeout(() => {
                el.classList.remove('cd-ready-burst');
                if ((Number(slotReadyBurstUntil.get(slotNum)) || 0) <= Date.now()) {
                    slotReadyBurstUntil.delete(slotNum);
                }
            }, 700);
        } else {
            const burstUntil = Number(slotReadyBurstUntil.get(slotNum) || 0);
            if (burstUntil > now) {
                el.classList.add('cd-ready-burst');
            } else {
                slotReadyBurstUntil.delete(slotNum);
                el.classList.remove('cd-ready-burst');
            }
        }
    }

    if (anyActiveCooldown && typeof requestAnimationFrame === 'function') {
        spellCooldownRaf = requestAnimationFrame(updateSpellCooldownFrames);
    } else {
        spellCooldownRaf = null;
    }
}

function scheduleCooldownLoop() {
    if (spellCooldownRaf !== null || typeof requestAnimationFrame !== 'function') return;
    spellCooldownRaf = requestAnimationFrame(updateSpellCooldownFrames);
}

const MAX_SPELL_SLOTS = 4;
const LOADOUT_ROMAN = ['I', 'II', 'III', 'IV'];
let activeLoadoutIndex = 0;
let loadoutNextKey = 'X';
let loadoutPrevKey = 'U';
let loadoutBadgeEl = null;

function formatLoadoutKeyLabel(raw, fallback) {
    const clean = String(raw || fallback || '').trim().toUpperCase();
    return clean || String(fallback || '');
}

function applyLoadoutBadgeContent(badge, roman) {
    if (!badge) return;
    const keysHint = `${loadoutPrevKey}/${loadoutNextKey}`;
    badge.textContent = `${roman} · ${keysHint}`;
    badge.dataset.loadoutIndex = String(activeLoadoutIndex);
    badge.dataset.loadoutRoman = roman;
    badge.dataset.loadoutNextKey = loadoutNextKey;
    badge.dataset.loadoutPrevKey = loadoutPrevKey;
    badge.title = `Conjunto ${roman} — teclas ${keysHint} ou clique para alternar (I–IV)`;
    badge.setAttribute?.('aria-label', `Conjunto ativo de feitiços: ${roman}. Teclas ${keysHint}`);
}

function ensureLoadoutIndicator() {
    if (loadoutBadgeEl || !spellsBarEl || typeof document === 'undefined') return loadoutBadgeEl;
    const existing = document.getElementById('hud-spell-loadout-badge');
    if (existing) {
        loadoutBadgeEl = existing;
        return loadoutBadgeEl;
    }
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.id = 'hud-spell-loadout-badge';
    badge.className = 'hud-spell-loadout-badge';
    badge.style.cssText = 'position:relative;z-index:2;pointer-events:auto;display:inline-flex;align-items:center;justify-content:center;align-self:flex-end;margin-bottom:2px;min-width:56px;height:24px;padding:0 9px;border:1px solid rgba(216,155,53,0.72);background:rgba(20,12,12,0.92);color:#F5D276;font-family:Cinzel,Georgia,serif;font-size:11px;font-weight:700;letter-spacing:0.06em;cursor:pointer;white-space:nowrap;';
    applyLoadoutBadgeContent(badge, LOADOUT_ROMAN[activeLoadoutIndex] || 'I');
    badge.addEventListener('click', () => {
        if (editorOpen) return;
        send('spells:loadout:cycle', { delta: 1 });
    });
    badge.addEventListener('contextmenu', (ev) => {
        ev.preventDefault?.();
        if (editorOpen) return;
        send('spells:loadout:cycle', { delta: -1 });
    });
    if (spellsBarEl.parentElement && typeof spellsBarEl.parentElement.insertBefore === 'function') {
        spellsBarEl.parentElement.insertBefore(badge, spellsBarEl);
    }
    loadoutBadgeEl = badge;
    return loadoutBadgeEl;
}

function updateLoadoutIndicator(spellsData) {
    if (spellsData && typeof spellsData === 'object') {
        const rawIdx = Number(spellsData.activeLoadoutIndex ?? spellsData.loadoutIndex);
        if (Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < LOADOUT_ROMAN.length) {
            activeLoadoutIndex = rawIdx;
        }
        if (spellsData.nextKey !== undefined) {
            loadoutNextKey = formatLoadoutKeyLabel(spellsData.nextKey, loadoutNextKey);
        }
        if (spellsData.prevKey !== undefined) {
            loadoutPrevKey = formatLoadoutKeyLabel(spellsData.prevKey, loadoutPrevKey);
        }
    }
    const badge = ensureLoadoutIndicator();
    if (!badge) return;
    const roman = (spellsData && typeof spellsData.activeLoadoutRoman === 'string' && spellsData.activeLoadoutRoman)
        ? spellsData.activeLoadoutRoman
        : (LOADOUT_ROMAN[activeLoadoutIndex] || 'I');
    applyLoadoutBadgeContent(badge, roman);
}

function renderSpells(spellsData, currentMana = lastKnownMana) {
    updateLoadoutIndicator(spellsData);
    const slots = Array.isArray(spellsData?.slots)
        ? spellsData.slots.slice(0, MAX_SPELL_SLOTS)
        : [
            { slot: 1, spellId: 'Lumos', name: 'Lumos', manaCost: 3, manaDrainPerSecond: 2.5, isToggle: true, icon: 'fw://resources/viccs-ui/ui/assets/hl/spells/lumos.png', empty: false },
            { slot: 2, empty: true },
            { slot: 3, empty: true },
            { slot: 4, empty: true },
        ];

    const now = Date.now();
    let hasRunningCooldown = false;
    for (const slot of slots) {
        const slotNum = Number(slot.slot || 0);
        const rawEndsAt = Number(slot.cooldownEndsAt) || 0;
        const remMs = Math.max(0, Number(slot.cooldownRemainingMs) || 0);
        const totalMs = Math.max(remMs, Number(slot.cooldownTotalMs) || (Number(slot.cooldownSeconds) || 0) * 1000);
        const existingTrack = slotCooldownTrack.get(slotNum);
        let endsAt = 0;
        let legacyKey = '';

        if (!slot.empty && slot.spellId && totalMs > 0) {
            if (rawEndsAt > 0) {
                if (rawEndsAt > now && slotCompletedCooldownEnds.get(slotNum) !== rawEndsAt) {
                    endsAt = rawEndsAt;
                    slotCompletedCooldownEnds.delete(slotNum);
                }
                slotCompletedLegacyKey.delete(slotNum);
            } else if (remMs > 0) {
                legacyKey = `${slot.spellId}:${remMs}:${totalMs}`;
                if (slotCompletedLegacyKey.get(slotNum) !== legacyKey) {
                    if (existingTrack && existingTrack.spellId === slot.spellId && existingTrack.endsAt > now) {
                        endsAt = existingTrack.endsAt;
                    } else {
                        endsAt = now + remMs;
                    }
                }
            } else {
                slotCompletedLegacyKey.delete(slotNum);
            }
        } else {
            slotCompletedLegacyKey.delete(slotNum);
        }

        if (endsAt > now && totalMs > 0) {
            slotReadyBurstUntil.delete(slotNum);
            slotCooldownTrack.set(slotNum, {
                endsAt,
                totalMs,
                rawEndsAt,
                spellId: slot.spellId,
                legacyKey,
            });
            hasRunningCooldown = true;
        } else {
            if (existingTrack && existingTrack.endsAt > 0) {
                if (existingTrack.rawEndsAt > 0) {
                    slotCompletedCooldownEnds.set(slotNum, existingTrack.rawEndsAt);
                }
                if (existingTrack.legacyKey) {
                    slotCompletedLegacyKey.set(slotNum, existingTrack.legacyKey);
                }
                slotReadyBurstUntil.set(slotNum, now + 680);
            }
            slotCooldownTrack.delete(slotNum);
        }
    }

    const sig = JSON.stringify(slots.map((s) => [
        s.slot,
        s.spellId || '',
        s.icon || '',
        Boolean(s.empty),
        Boolean(s.active),
        Boolean(s.draining),
        Number(s.manaCost) || 0,
        Number(s.manaDrainPerSecond) || 0,
        Number(s.manaCost) > 0 && Number(currentMana) < Number(s.manaCost),
        slotCooldownTrack.has(Number(s.slot || 0)),
        Number(slotCooldownTrack.get(Number(s.slot || 0))?.endsAt || 0),
    ]));

    if (sig === lastSpellsSignature && spellsBarEl.childElementCount === slots.length) {
        if (hasRunningCooldown) scheduleCooldownLoop();
        return;
    }
    lastSpellsSignature = sig;

    spellsBarEl.innerHTML = '';
    for (const slot of slots) {
        const slotNum = Number(slot.slot || 0);
        const el = document.createElement('div');
        el.className = 'hud-spell-slot';
        el.dataset.spellSlot = String(slotNum);
        const cdTrack = slotCooldownTrack.get(slotNum);
        const onCooldown = Boolean(cdTrack && cdTrack.endsAt > now);
        const insufficientMana = !slot.empty && slot.spellId && !slot.active && Number(slot.manaCost) > 0 && Number(currentMana) < Number(slot.manaCost);

        if (!slot.empty && slot.spellId) {
            el.classList.add('filled');
            if (slot.active) el.classList.add('active');
            if (slot.draining) el.classList.add('draining');
            if (onCooldown) el.classList.add('cooldown');
            if (insufficientMana) el.classList.add('no-mana');
            if ((Number(slotReadyBurstUntil.get(slotNum)) || 0) > now) el.classList.add('cd-ready-burst');
        }

        const num = document.createElement('span');
        num.className = 'hud-spell-num';
        num.textContent = String(slot.slot || '');
        el.appendChild(num);

        if (slot.empty || !slot.spellId) {
            const emptyText = document.createElement('span');
            emptyText.className = 'hud-spell-empty';
            emptyText.textContent = 'Vazio';
            el.appendChild(emptyText);
        } else {
            if (slot.active) {
                const aura = document.createElement('span');
                aura.className = 'hud-spell-active-aura';
                el.appendChild(aura);
            }

            const img = document.createElement('img');
            img.src = slot.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
            img.alt = slot.name || slot.spellId;
            el.appendChild(img);

            if (slot.active && Number(slot.manaDrainPerSecond) > 0) {
                const drainBadge = document.createElement('span');
                drainBadge.className = 'hud-spell-drain';
                drainBadge.textContent = `-${slot.manaDrainPerSecond}/s`;
                el.appendChild(drainBadge);
            }

            if (Number(slot.manaCost) > 0) {
                const cost = document.createElement('span');
                cost.className = 'hud-spell-cost';
                cost.textContent = `${slot.manaCost}`;
                el.appendChild(cost);
            }

            const sweep = document.createElement('div');
            sweep.className = 'hud-spell-cd-sweep';
            el.appendChild(sweep);

            const timer = document.createElement('span');
            timer.className = 'hud-spell-cd-timer';
            if (onCooldown) {
                timer.textContent = formatCooldownText(cdTrack.endsAt - now);
            }
            el.appendChild(timer);

            const bar = document.createElement('div');
            bar.className = 'hud-spell-cd-bar';
            el.appendChild(bar);
        }
        spellsBarEl.appendChild(el);
    }

    if (hasRunningCooldown) {
        updateSpellCooldownFrames();
        scheduleCooldownLoop();
    }
}

function clearCompassMarkerPill() {
    if (!compassMarkerPillEl) return;
    compassMarkerPillEl.textContent = '';
    compassMarkerPillEl.className = 'compass-marker-pill hidden';
}

function renderCompassSecondaryMarkers(yaw, playerPos, target, context = {}) {
    if (!compassMarkersEl) return;
    const markers = Array.isArray(context.markers) ? context.markers : [];
    if (!playerPos || markers.length === 0) {
        if (compassMarkersEl.childElementCount > 0) compassMarkersEl.innerHTML = '';
        clearCompassMarkerPill();
        return;
    }

    const Proj = window.ViccsWorldMapProjection;
    const playerAreaId = context.playerAreaId || 'Overland';
    const currentSpace = Proj
        ? Proj.resolveMapId(playerAreaId, playerPos, {
            detail: false,
            minimapState: context.minimapState || null,
            mapPath: context.playerMapPath || '',
        })
        : 'overland';
    const rangeCm = Math.max(2000, Number(context.npcRangeCm) || 30000);
    const maxMarkers = Math.max(1, Math.min(24, Number(context.maxMarkers) || 12));

    const candidates = [];
    for (const m of markers) {
        if (!m?.position) continue;
        const isNpc = m.category === 'npc';
        const isNode = m.category === 'nodes' || m.category === 'lifeskill';
        const isWaypoint = m.category === 'waypoint' || m.id === '__waypoint__';
        if (!isNpc && !isNode && !isWaypoint && m.category !== 'quest' && m.category !== 'custom') continue;
        const mx = Number(m.position.x);
        const my = Number(m.position.y);
        if (!Number.isFinite(mx) || !Number.isFinite(my)) continue;

        const mMap = m.mapId || (Proj ? Proj.resolveMapId(m.areaId || playerAreaId, m.position, { detail: false }) : currentSpace);
        const sameSpace = Proj?.isSameWorldSpace ? Proj.isSameWorldSpace(mMap, currentSpace) : (mMap === currentSpace);
        if (!sameSpace) continue;

        const dx = mx - Number(playerPos.x || 0);
        const dy = my - Number(playerPos.y || 0);
        const distCm = Math.hypot(dx, dy);
        if (!Number.isFinite(distCm) || (isNpc && !isWaypoint && distCm > rangeCm)) continue;

        if (!isWaypoint && target?.position) {
            const tx = Number(target.position.x || 0);
            const ty = Number(target.position.y || 0);
            if (Math.hypot(mx - tx, my - ty) <= 120) continue;
        }

        const bearing = distCm >= 40 ? (((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360) : yaw;
        const rel = ((bearing - yaw + 540) % 360) - 180;
        if (!isWaypoint && Math.abs(rel) > 68) continue;

        candidates.push({
            m,
            isNpc,
            isNode,
            isWaypoint,
            distCm,
            meters: Math.max(1, Math.round(distCm / 100)),
            rel: isWaypoint ? Math.max(-68, Math.min(68, rel)) : rel,
        });
    }

    candidates.sort((a, b) => {
        if (a.isWaypoint !== b.isWaypoint) return a.isWaypoint ? -1 : 1;
        return a.distCm - b.distCm;
    });
    const picked = candidates.slice(0, maxMarkers);
    if (picked.length === 0) {
        if (compassMarkersEl.childElementCount > 0) compassMarkersEl.innerHTML = '';
        clearCompassMarkerPill();
        return;
    }

    const frag = typeof document?.createDocumentFragment === 'function' ? document.createDocumentFragment() : null;
    if (!frag) return;
    let closestAlignedIdx = -1;
    let bestAbsRel = 999;
    let waypointAlignedIdx = -1;
    picked.forEach((c, idx) => {
        const aRel = Math.abs(c.rel);
        if (c.isWaypoint && aRel <= 18) {
            waypointAlignedIdx = idx;
        }
        if (aRel <= 14 && aRel < bestAbsRel) {
            bestAbsRel = aRel;
            closestAlignedIdx = idx;
        }
    });
    if (waypointAlignedIdx >= 0) {
        closestAlignedIdx = waypointAlignedIdx;
    }

    picked.forEach((item, idx) => {
        const el = document.createElement('div');
        const m = item.m;
        const skillId = String(m.skillId || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        let roleClass = 'is-npc';
        if (item.isWaypoint) {
            roleClass = 'is-waypoint';
        } else if (item.isNode) {
            roleClass = skillId ? `is-node is-skill-${skillId}` : 'is-node';
        } else if (m.shopId || m.icon === 'shop') {
            roleClass = 'is-shop';
        } else if (m.dialogueId || m.icon === 'quest' || m.category === 'quest') {
            roleClass = 'is-dialogue';
        }
        el.className = `hud-compass-marker ${roleClass}`;
        if (item.isNode && m.color && /^#[0-9a-fA-F]{6}$/.test(String(m.color).trim())) {
            el.style.setProperty?.('--marker-color', String(m.color).trim());
        }
        const pxOffset = (item.rel * PX_PER_DEG).toFixed(1);
        el.style.left = `calc(50% + ${pxOffset}px)`;
        const alpha = item.isWaypoint
            ? 1
            : Math.max(0.42, Math.min(0.98, 1 - (Math.abs(item.rel) / 85) * 0.45));
        el.style.opacity = String(alpha.toFixed(2));

        const dot = document.createElement('span');
        dot.className = 'hud-compass-marker-dot';
        el.appendChild(dot);

        frag.appendChild(el);
    });
    compassMarkersEl.replaceChildren(frag);

    if (compassMarkerPillEl) {
        const aligned = closestAlignedIdx >= 0 ? picked[closestAlignedIdx] : null;
        const labelText = aligned ? (aligned.isWaypoint ? (aligned.m.label || 'Marcador') : aligned.m.label) : '';
        if (aligned && labelText) {
            const kindClass = aligned.isWaypoint ? ' is-waypoint' : (aligned.isNode ? ' is-node' : '');
            compassMarkerPillEl.textContent = `${labelText} · ${aligned.meters}m`;
            compassMarkerPillEl.className = `compass-marker-pill${kindClass}`;
        } else {
            clearCompassMarkerPill();
        }
    }
}

function updateCompass(cameraYaw, playerPos, target, context = {}) {
    const Proj = window.ViccsWorldMapProjection;
    const rawYaw = ((Number(cameraYaw) || 0) % 360 + 360) % 360;
    const compassYaw = Proj?.yawToCompassDeg
        ? Proj.yawToCompassDeg(cameraYaw, context.mapSpec || context.playerAreaId || null)
        : ((rawYaw + 90) % 360 + 360) % 360;
    // Ciclo central começa em 360° => offset base -(RIBBON_CYCLE_PX + 30px de meia célula)
    const offsetPx = -(RIBBON_CYCLE_PX + (compassYaw * PX_PER_DEG) + (PX_PER_15_DEG / 2));
    if (compassRibbonEl) {
        compassRibbonEl.style.transform = `translateX(${Math.round(offsetPx)}px)`;
    }
    compassHeadingEl.textContent = cardinalFromYaw(compassYaw);
    const baseMarkers = Array.isArray(context.markers) ? context.markers : [];
    const hasWaypointInMarkers = baseMarkers.some((m) => m && (m.category === 'waypoint' || m.id === '__waypoint__'));
    const effectiveMarkers = (context.waypoint?.position && !hasWaypointInMarkers)
        ? [
            ...baseMarkers,
            {
                id: '__waypoint__',
                ...context.waypoint,
                category: 'waypoint',
                icon: 'waypoint',
                color: '#e879f9',
                label: String(context.waypoint.label || 'Marcador').trim() || 'Marcador',
            },
        ]
        : baseMarkers;
    renderCompassSecondaryMarkers(rawYaw, playerPos, target, { ...context, markers: effectiveMarkers });

    if (target?.position && playerPos) {
        const dx = Number(target.position.x || 0) - Number(playerPos.x || 0);
        const dy = Number(target.position.y || 0) - Number(playerPos.y || 0);
        const meters = Math.max(1, Math.round(Math.hypot(dx, dy) / 100));
        const bearing = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        const rel = ((bearing - rawYaw + 540) % 360) - 180;
        const arrow = Math.abs(rel) <= 18 ? '▲' : (rel > 0 ? '▶' : '◀');

        compassTargetEl.textContent = `${arrow} ${target.label || 'Objetivo'} · ${meters}m`;
        compassTargetEl.classList.remove('hidden');

        if (compassPinEl) {
            const clampedRel = Math.max(-75, Math.min(75, rel));
            const pct = 50 + (clampedRel / 150) * 90;
            compassPinEl.style.left = `${pct}%`;
            compassPinEl.classList.remove('hidden');
        }
    } else {
        compassTargetEl.classList.add('hidden');
        if (compassPinEl) compassPinEl.classList.add('hidden');
    }
}

function renderQuestTracker(questsData, playerPos, cameraYaw, minimapSpanCm = 5500, compassContext = {}) {
    const active = questsData?.activeQuest;
    if (!active || !active.title) {
        if (!editorOpen) {
            questCardEl.classList.add('hidden');
        } else {
            questTitleEl.textContent = 'Prévia de Missões';
            questObjEl.textContent = 'Arraste este painel para ajustar onde suas missões aparecerão.';
            questStepsEl.innerHTML = '';
            questCardEl.classList.remove('hidden');
        }
        const fallbackTarget = questsData?.activeTarget || null;
        updateCompass(cameraYaw, playerPos, fallbackTarget, compassContext);
        if (minimapTargetEl) minimapTargetEl.classList.add('hidden');
        return;
    }

    questTitleEl.textContent = active.title;
    questObjEl.textContent = active.objective || '';
    if (questActionHintEl) {
        questActionHintEl.textContent = active.id === 'terms_pending'
            ? 'Use [F6] ou [ESC] para abrir os Termos'
            : 'Abra o Livro para ver o progresso';
    }

    questStepsEl.innerHTML = '';
    for (const step of Array.isArray(active.steps) ? active.steps : []) {
        const li = document.createElement('li');
        li.className = step.completed ? 'done' : '';
        li.textContent = String(step.label || '');
        questStepsEl.appendChild(li);
    }
    questCardEl.classList.remove('hidden');

    const target = questsData?.activeTarget || null;
    updateCompass(cameraYaw, playerPos, target, compassContext);

    if (minimapTargetEl && lastHudData?.minimapImage && target?.position && playerPos) {
        const dx = Number(target.position.x || 0) - Number(playerPos.x || 0);
        const dy = Number(target.position.y || 0) - Number(playerPos.y || 0);
        const halfSpan = Math.max(500, (Number(minimapSpanCm) || 5500) / 2);
        const nx = Math.max(-0.88, Math.min(0.88, dy / halfSpan));
        const ny = Math.max(-0.88, Math.min(0.88, -dx / halfSpan));
        minimapTargetEl.style.left = `${50 + nx * 46}%`;
        minimapTargetEl.style.top = `${50 + ny * 46}%`;
        minimapTargetEl.classList.remove('hidden');
    } else if (minimapTargetEl) {
        minimapTargetEl.classList.add('hidden');
    }
}

function getWidgetMap() {
    return {
        compass: compassWrapEl,
        quests: questCardEl,
        vitals: vitalsEl || bottomLeftEl,
        spells: bottomRightEl,
        seasonClock: document.getElementById('hud-season-clock'),
        notifications: notifyAnchorEl,
        debuffs: debuffsAnchorEl,
    };
}

function applyHudLayout(layout = null) {
    currentLayout = layout && typeof layout === 'object' ? layout : null;
    const map = getWidgetMap();
    for (const [key, el] of Object.entries(map)) {
        if (!el) continue;
        const pos = currentLayout?.[key];
        const hasCoords = pos && Number.isFinite(Number(pos.leftPct)) && Number.isFinite(Number(pos.topPct));
        if (hasCoords) {
            const left = Math.max(0, Math.min(92, Number(pos.leftPct)));
            const top = Math.max(0, Math.min(92, Number(pos.topPct)));
            el.style.left = `${left}%`;
            el.style.top = `${top}%`;
            el.style.right = 'auto';
            el.style.bottom = 'auto';
            el.style.transform = 'none';
        } else {
            el.style.left = '';
            el.style.top = '';
            el.style.right = '';
            el.style.bottom = '';
            el.style.transform = '';
        }
        const isHidden = Boolean(pos && pos.hidden);
        el.classList.toggle('hud-widget-hidden', isHidden);
        const cornerBtn = el.querySelector?.('.hud-widget-vis-btn');
        if (cornerBtn) {
            cornerBtn.classList.toggle('is-off', isHidden);
            cornerBtn.textContent = isHidden ? 'Mostrar' : 'Ocultar';
        }
    }
    if (currentLayout && currentLayout.debuffs && typeof currentLayout.debuffs === 'object') {
        const dPos = currentLayout.debuffs;
        if (!editorOpen) {
            applyDebuffsPrefs(dPos);
        } else if (debuffsAnchorEl?.style) {
            const previewScale = clampPrefsNum(
                dPos.scale !== undefined ? dPos.scale : editorDebuffsDraft.scale,
                0.7,
                1.4,
                1.0,
            );
            const previewOpacity = clampPrefsNum(
                dPos.opacity !== undefined ? dPos.opacity : editorDebuffsDraft.opacity,
                0.2,
                1.0,
                1.0,
            );
            debuffsAnchorEl.style.opacity = dPos.hidden || editorDebuffsDraft.enabled === false ? '0.32' : String(previewOpacity);
            debuffsAnchorEl.style.transform = previewScale !== 1 ? `scale(${previewScale})` : '';
        }
    } else if (debuffsAnchorEl?.style) {
        if (!editorOpen) {
            debuffsPrefs.enabled = true;
            debuffsPrefs.opacity = 1.0;
            debuffsPrefs.scale = 1.0;
            debuffsPrefs.leftPct = null;
            debuffsPrefs.topPct = null;
            debuffsAnchorEl.style.opacity = '1';
            debuffsAnchorEl.style.transform = '';
        } else {
            debuffsAnchorEl.style.opacity = editorDebuffsDraft.enabled === false ? '0.32' : String(editorDebuffsDraft.opacity);
            debuffsAnchorEl.style.transform = editorDebuffsDraft.scale !== 1 ? `scale(${editorDebuffsDraft.scale})` : '';
        }
    }
    if (!editorOpen) {
        emitDebuffsLayout(buildDebuffsLayoutPayload(currentLayout, debuffsPrefs));
    }
}

function toggleWidgetDraftVisibility(key) {
    if (!WIDGET_LABELS[key]) return;
    const prev = editorDraftLayout[key] && typeof editorDraftLayout[key] === 'object'
        ? { ...editorDraftLayout[key] }
        : {};
    const nextHidden = !prev.hidden;
    if (nextHidden) {
        prev.hidden = true;
        editorDraftLayout[key] = prev;
    } else {
        delete prev.hidden;
        if (Object.keys(prev).length > 0) {
            editorDraftLayout[key] = prev;
        } else {
            delete editorDraftLayout[key];
        }
    }
    if (key === 'debuffs') {
        editorDebuffsDraft.enabled = !nextHidden;
        syncEditorPrefsInputs();
    }
    applyHudLayout(editorDraftLayout);
    renderEditorVisibilityControls();
}

function renderEditorVisibilityControls() {
    if (!editorVisListEl) return;
    const nodes = Object.entries(WIDGET_LABELS).map(([key, label]) => {
        const isHidden = Boolean(editorDraftLayout?.[key]?.hidden);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hud-ed-vis-btn${isHidden ? ' is-hidden-widget' : ''}`;
        btn.dataset.hudVisWidget = key;
        const nameSpan = document.createElement('span');
        nameSpan.textContent = label;
        const stateSpan = document.createElement('span');
        stateSpan.className = 'hud-ed-vis-state';
        stateSpan.textContent = isHidden ? 'Oculto' : 'Visível';
        btn.append(nameSpan, stateSpan);
        btn.addEventListener('click', () => toggleWidgetDraftVisibility(key));
        return btn;
    });
    editorVisListEl.replaceChildren(...nodes);
}

function refreshEditorSlotControls(selectedSlotIndex = 1) {
    if (!editorSlotEl) return;
    const slotMap = new Map((Array.isArray(editorSlots) ? editorSlots : []).map((s) => [Number(s.slotIndex), s]));
    const current = Math.max(1, Math.min(editorMaxSlots, Number(selectedSlotIndex) || Number(editorSlotEl.value) || 1));
    editorSlotEl.innerHTML = '';
    for (let i = 1; i <= editorMaxSlots; i += 1) {
        const saved = slotMap.get(i);
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = saved
            ? `Slot ${i} — ${saved.slotName}${saved.isActive ? ' (Ativo)' : ''}`
            : `Slot ${i} — Vazio`;
        if (i === current) opt.selected = true;
        editorSlotEl.appendChild(opt);
    }
    const chosen = slotMap.get(current);
    if (editorNameEl) {
        editorNameEl.value = chosen?.slotName || `Minha HUD ${current}`;
    }
}

function syncEditorPrefsInputs() {
    if (editorGlowEnabledEl) editorGlowEnabledEl.checked = editorGlowDraft.enabled !== false;
    if (editorGlowColorEl) editorGlowColorEl.value = validHexOr(editorGlowDraft.color, '#F5C451');
    if (editorGlowOpacityEl) editorGlowOpacityEl.value = String(editorGlowDraft.opacity);
    if (editorGlowOpacityValEl) editorGlowOpacityValEl.textContent = `${Math.round(editorGlowDraft.opacity * 100)}%`;
    if (editorGlowSizeEl) editorGlowSizeEl.value = String(editorGlowDraft.size);
    if (editorGlowSizeValEl) editorGlowSizeValEl.textContent = `${Number(editorGlowDraft.size).toFixed(2)}x`;
    if (editorNotifEnabledEl) editorNotifEnabledEl.checked = editorNotifDraft.enabled !== false;
    if (editorNotifOpacityEl) editorNotifOpacityEl.value = String(editorNotifDraft.opacity);
    if (editorNotifOpacityValEl) editorNotifOpacityValEl.textContent = `${Math.round(editorNotifDraft.opacity * 100)}%`;
    if (notifyAnchorEl?.style) {
        notifyAnchorEl.style.opacity = editorNotifDraft.enabled === false ? '0.32' : String(editorNotifDraft.opacity);
    }
    if (editorDebuffsEnabledEl) editorDebuffsEnabledEl.checked = editorDebuffsDraft.enabled !== false;
    if (editorDebuffsOpacityEl) editorDebuffsOpacityEl.value = String(editorDebuffsDraft.opacity);
    if (editorDebuffsOpacityValEl) editorDebuffsOpacityValEl.textContent = `${Math.round(editorDebuffsDraft.opacity * 100)}%`;
    if (editorDebuffsScaleEl) editorDebuffsScaleEl.value = String(editorDebuffsDraft.scale);
    if (editorDebuffsScaleValEl) editorDebuffsScaleValEl.textContent = `${Number(editorDebuffsDraft.scale).toFixed(2)}x`;
    if (debuffsAnchorEl?.style) {
        debuffsAnchorEl.style.opacity = editorDebuffsDraft.enabled === false ? '0.32' : String(editorDebuffsDraft.opacity);
        debuffsAnchorEl.style.transform = editorDebuffsDraft.scale !== 1 ? `scale(${editorDebuffsDraft.scale})` : '';
    }
}

function setHudEditorOpen(open, state = {}) {
    editorOpen = Boolean(open);
    if (Number.isFinite(Number(state.maxSlots)) && Number(state.maxSlots) > 0) {
        editorMaxSlots = Number(state.maxSlots);
    }
    if (Array.isArray(state.slots)) {
        editorSlots = state.slots;
    }
    if ('layout' in state) {
        applyHudLayout(state.layout || null);
    }
    if (state.worldDropsPrefs && typeof state.worldDropsPrefs === 'object') {
        applyWorldDropsPrefsLocal(state.worldDropsPrefs);
    }
    if (state.notificationPrefs && typeof state.notificationPrefs === 'object') {
        applyNotificationPrefs(state.notificationPrefs);
    }
    editorGlowDraft = { ...worldDropsPrefs };
    editorNotifDraft = { ...notificationPrefs };
    editorDebuffsDraft = {
        ...debuffsPrefs,
        enabled: currentLayout?.debuffs?.hidden ? false : debuffsPrefs.enabled,
    };
    editorDraftLayout = JSON.parse(JSON.stringify(currentLayout || {}));

    document.body?.classList?.toggle('hud-editor-active', editorOpen);
    rootEl.classList.toggle('editor-mode', editorOpen);
    if (editorBarEl) editorBarEl.classList.toggle('hidden', !editorOpen);

    if (editorOpen) {
        hideFeedbackStripImmediate();
        if (levelUpBannerEl) {
            levelUpBannerEl.classList.add('hidden');
            levelUpBannerEl.classList.remove('is-entering', 'is-exiting');
        }
        clearLevelUpTimers();
        levelUpBannerActive = null;
        rootEl.classList.remove('hidden');
        if (questCardEl && !questTitleEl.textContent) {
            questTitleEl.textContent = 'Prévia de Missões';
            questObjEl.textContent = 'Arraste este painel para ajustar a posição na tela.';
        }
        questCardEl?.classList?.remove('hidden');
        refreshEditorSlotControls(Number(state.activeSlotIndex) || 1);
        renderEditorVisibilityControls();
        syncEditorPrefsInputs();
        applyHudLayout(editorDraftLayout);
    } else if (hasPendingOrActiveLevelUpBanner() && notificationPrefs.enabled) {
        tryShowNextLevelUpBanner();
    }
}

function setupHudWidgetDrag() {
    const map = getWidgetMap();
    for (const [key, el] of Object.entries(map)) {
        if (!el) continue;
        if (typeof document !== 'undefined' && !el.querySelector?.('.hud-widget-vis-btn')) {
            const visBtn = document.createElement('button');
            visBtn.type = 'button';
            visBtn.className = 'hud-widget-vis-btn';
            visBtn.textContent = 'Ocultar';
            visBtn.title = `Ocultar ou exibir ${WIDGET_LABELS[key] || key}`;
            visBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                if (!editorOpen) return;
                toggleWidgetDraftVisibility(key);
            });
            el.appendChild(visBtn);
        }
        el.addEventListener('mousedown', (ev) => {
            if (!editorOpen || ev.button !== 0) return;
            if (ev.target?.closest?.('.hud-widget-vis-btn')) return;
            ev.preventDefault();
            const rect = el.getBoundingClientRect();
            el.classList.add('dragging');
            dragState = {
                key,
                el,
                offsetX: ev.clientX - rect.left,
                offsetY: ev.clientY - rect.top,
                width: rect.width,
                height: rect.height,
            };
        });
    }

    window.addEventListener('mousemove', (ev) => {
        if (!dragState || !editorOpen) return;
        const vw = Math.max(320, window.innerWidth || 1280);
        const vh = Math.max(240, window.innerHeight || 720);
        const maxLeftPx = Math.max(0, vw - Math.min(dragState.width, vw * 0.8));
        const maxTopPx = Math.max(0, vh - Math.min(dragState.height, vh * 0.8));
        const nextLeftPx = Math.max(0, Math.min(maxLeftPx, ev.clientX - dragState.offsetX));
        const nextTopPx = Math.max(0, Math.min(maxTopPx, ev.clientY - dragState.offsetY));
        const leftPct = Math.round((nextLeftPx / vw) * 10000) / 100;
        const topPct = Math.round((nextTopPx / vh) * 10000) / 100;
        const existing = editorDraftLayout[dragState.key] && typeof editorDraftLayout[dragState.key] === 'object'
            ? { ...editorDraftLayout[dragState.key] }
            : {};
        editorDraftLayout[dragState.key] = { ...existing, leftPct, topPct };
        applyHudLayout(editorDraftLayout);
    });

    window.addEventListener('mouseup', () => {
        if (!dragState) return;
        dragState.el.classList.remove('dragging');
        dragState = null;
    });
}

setupHudWidgetDrag();

editorSlotEl?.addEventListener('change', () => {
    const idx = Number(editorSlotEl.value) || 1;
    const slot = editorSlots.find((s) => Number(s.slotIndex) === idx);
    if (editorNameEl) editorNameEl.value = slot?.slotName || `Minha HUD ${idx}`;
});

editorGlowEnabledEl?.addEventListener('change', () => {
    editorGlowDraft.enabled = Boolean(editorGlowEnabledEl.checked);
    window.ViccsWorldDrops?.applyPrefs?.(editorGlowDraft);
});
editorGlowColorEl?.addEventListener('input', () => {
    editorGlowDraft.color = validHexOr(editorGlowColorEl.value, editorGlowDraft.color);
    window.ViccsWorldDrops?.applyPrefs?.(editorGlowDraft);
});
editorGlowOpacityEl?.addEventListener('input', () => {
    editorGlowDraft.opacity = clampPrefsNum(editorGlowOpacityEl.value, 0.15, 1.0, editorGlowDraft.opacity);
    if (editorGlowOpacityValEl) editorGlowOpacityValEl.textContent = `${Math.round(editorGlowDraft.opacity * 100)}%`;
    window.ViccsWorldDrops?.applyPrefs?.(editorGlowDraft);
});
editorGlowSizeEl?.addEventListener('input', () => {
    editorGlowDraft.size = clampPrefsNum(editorGlowSizeEl.value, 0.5, 2.0, editorGlowDraft.size);
    if (editorGlowSizeValEl) editorGlowSizeValEl.textContent = `${Number(editorGlowDraft.size).toFixed(2)}x`;
    window.ViccsWorldDrops?.applyPrefs?.(editorGlowDraft);
});
editorNotifEnabledEl?.addEventListener('change', () => {
    editorNotifDraft.enabled = Boolean(editorNotifEnabledEl.checked);
    const prev = editorDraftLayout.notifications && typeof editorDraftLayout.notifications === 'object'
        ? { ...editorDraftLayout.notifications }
        : {};
    if (!editorNotifDraft.enabled) {
        prev.hidden = true;
        editorDraftLayout.notifications = prev;
    } else {
        delete prev.hidden;
        if (Number.isFinite(Number(prev.leftPct)) && Number.isFinite(Number(prev.topPct))) editorDraftLayout.notifications = prev;
        else delete editorDraftLayout.notifications;
    }
    applyHudLayout(editorDraftLayout);
    renderEditorVisibilityControls();
    syncEditorPrefsInputs();
});
editorNotifOpacityEl?.addEventListener('input', () => {
    editorNotifDraft.opacity = clampPrefsNum(editorNotifOpacityEl.value, 0.2, 1.0, editorNotifDraft.opacity);
    if (editorNotifOpacityValEl) editorNotifOpacityValEl.textContent = `${Math.round(editorNotifDraft.opacity * 100)}%`;
    if (notifyAnchorEl?.style) {
        notifyAnchorEl.style.opacity = editorNotifDraft.enabled === false ? '0.32' : String(editorNotifDraft.opacity);
    }
});
editorDebuffsEnabledEl?.addEventListener('change', () => {
    editorDebuffsDraft.enabled = Boolean(editorDebuffsEnabledEl.checked);
    const prev = editorDraftLayout.debuffs && typeof editorDraftLayout.debuffs === 'object'
        ? { ...editorDraftLayout.debuffs }
        : {};
    if (!editorDebuffsDraft.enabled) {
        prev.hidden = true;
        editorDraftLayout.debuffs = prev;
    } else {
        delete prev.hidden;
        if (Object.keys(prev).length > 0) editorDraftLayout.debuffs = prev;
        else delete editorDraftLayout.debuffs;
    }
    applyHudLayout(editorDraftLayout);
    renderEditorVisibilityControls();
    syncEditorPrefsInputs();
});
editorDebuffsOpacityEl?.addEventListener('input', () => {
    editorDebuffsDraft.opacity = clampPrefsNum(editorDebuffsOpacityEl.value, 0.2, 1.0, editorDebuffsDraft.opacity);
    if (editorDebuffsOpacityValEl) editorDebuffsOpacityValEl.textContent = `${Math.round(editorDebuffsDraft.opacity * 100)}%`;
    const prev = editorDraftLayout.debuffs && typeof editorDraftLayout.debuffs === 'object'
        ? { ...editorDraftLayout.debuffs }
        : {};
    prev.opacity = editorDebuffsDraft.opacity;
    editorDraftLayout.debuffs = prev;
    if (debuffsAnchorEl?.style) {
        debuffsAnchorEl.style.opacity = editorDebuffsDraft.enabled === false ? '0.32' : String(editorDebuffsDraft.opacity);
    }
});
editorDebuffsScaleEl?.addEventListener('input', () => {
    editorDebuffsDraft.scale = clampPrefsNum(editorDebuffsScaleEl.value, 0.7, 1.4, editorDebuffsDraft.scale);
    if (editorDebuffsScaleValEl) editorDebuffsScaleValEl.textContent = `${Number(editorDebuffsDraft.scale).toFixed(2)}x`;
    const prev = editorDraftLayout.debuffs && typeof editorDraftLayout.debuffs === 'object'
        ? { ...editorDraftLayout.debuffs }
        : {};
    prev.scale = editorDebuffsDraft.scale;
    editorDraftLayout.debuffs = prev;
    if (debuffsAnchorEl?.style) {
        debuffsAnchorEl.style.transform = editorDebuffsDraft.scale !== 1 ? `scale(${editorDebuffsDraft.scale})` : '';
    }
});

editorSaveBtn?.addEventListener('click', () => {
    const slotIndex = Math.max(1, Math.min(editorMaxSlots, Number(editorSlotEl?.value) || 1));
    const slotName = String(editorNameEl?.value || `Minha HUD ${slotIndex}`).trim() || `Minha HUD ${slotIndex}`;
    const notifLayout = editorDraftLayout.notifications || null;
    const notifEnabled = editorNotifDraft.enabled !== false && !notifLayout?.hidden;
    const notifPayload = {
        enabled: notifEnabled,
        opacity: clampPrefsNum(editorNotifDraft.opacity, 0.2, 1.0, notificationPrefs.opacity),
        scale: clampPrefsNum(editorNotifDraft.scale, 0.7, 1.4, notificationPrefs.scale),
        leftPct: (notifLayout && Number.isFinite(Number(notifLayout.leftPct))) ? Number(notifLayout.leftPct) : null,
        topPct: (notifLayout && Number.isFinite(Number(notifLayout.topPct))) ? Number(notifLayout.topPct) : null,
    };
    const debuffsLayout = editorDraftLayout.debuffs && typeof editorDraftLayout.debuffs === 'object'
        ? editorDraftLayout.debuffs
        : {};
    const debuffsEnabled = editorDebuffsDraft.enabled !== false && !debuffsLayout.hidden;
    const debuffsPayload = {
        enabled: debuffsEnabled,
        hidden: !debuffsEnabled,
        opacity: clampPrefsNum(editorDebuffsDraft.opacity, 0.2, 1.0, debuffsPrefs.opacity),
        scale: clampPrefsNum(editorDebuffsDraft.scale, 0.7, 1.4, debuffsPrefs.scale),
        leftPct: (Number.isFinite(Number(debuffsLayout.leftPct))) ? clampPrefsNum(debuffsLayout.leftPct, 0, 92, 0) : null,
        topPct: (Number.isFinite(Number(debuffsLayout.topPct))) ? clampPrefsNum(debuffsLayout.topPct, 0, 92, 0) : null,
    };
    editorDraftLayout.debuffs = {
        ...(debuffsPayload.leftPct !== null && debuffsPayload.topPct !== null
            ? { leftPct: debuffsPayload.leftPct, topPct: debuffsPayload.topPct }
            : {}),
        opacity: debuffsPayload.opacity,
        scale: debuffsPayload.scale,
        ...(debuffsEnabled ? {} : { hidden: true }),
    };
    const glowPayload = {
        enabled: editorGlowDraft.enabled !== false,
        distanceM: worldDropsPrefs.distanceM,
        intensity: worldDropsPrefs.intensity,
        color: validHexOr(editorGlowDraft.color, worldDropsPrefs.color),
        opacity: clampPrefsNum(editorGlowDraft.opacity, 0.15, 1.0, worldDropsPrefs.opacity),
        size: clampPrefsNum(editorGlowDraft.size, 0.5, 2.0, worldDropsPrefs.size),
    };
    applyWorldDropsPrefsLocal(glowPayload);
    applyNotificationPrefs(notifPayload);
    applyDebuffsPrefs(debuffsPayload);
    emitDebuffsLayout(debuffsPayload, true);
    send('hud:layout:save', {
        slotIndex,
        slotName,
        layout: editorDraftLayout,
        activate: true,
    });
    send('systemPrefs:save', {
        worldDrops: glowPayload,
        notifications: notifPayload,
    });
    setHudEditorOpen(false);
    send('hud:editor:close');
});

editorLoadBtn?.addEventListener('click', () => {
    const slotIndex = Math.max(1, Math.min(editorMaxSlots, Number(editorSlotEl?.value) || 1));
    send('hud:layout:load', { slotIndex });
});

editorResetBtn?.addEventListener('click', () => {
    editorDraftLayout = {};
    editorDebuffsDraft = {
        enabled: true,
        opacity: 1.0,
        scale: 1.0,
        leftPct: null,
        topPct: null,
    };
    applyDebuffsPrefs(editorDebuffsDraft);
    applyHudLayout(null);
    renderEditorVisibilityControls();
    syncEditorPrefsInputs();
    emitDebuffsLayout(buildDebuffsLayoutPayload(null, editorDebuffsDraft), true);
    send('hud:layout:load', { slotIndex: 0 });
});

editorCloseBtn?.addEventListener('click', () => {
    window.ViccsWorldDrops?.applyPrefs?.(worldDropsPrefs);
    setHudEditorOpen(false);
    send('hud:editor:close');
});

document.getElementById('hud-ed-crosshair')?.addEventListener('click', () => {
    setHudEditorOpen(false);
    send('hud:editor:close');
    send('crosshair:open');
});

window.addEventListener('keydown', (ev) => {
    if (!editorOpen) return;
    if (ev.key === 'Escape') {
        ev.preventDefault();
        window.ViccsWorldDrops?.applyPrefs?.(worldDropsPrefs);
        setHudEditorOpen(false);
        send('hud:editor:close');
    }
});

function renderHud(data = {}) {
    if (data.visible === false && !editorOpen) {
        rootEl.classList.add('hidden');
        return;
    }

    rootEl.classList.toggle('reduce-motion', Boolean(data.reduceMotion));
    const inHousingMode = Boolean(data.housingMode || data.inHouse);
    rootEl.classList.toggle('is-housing-mode', inHousingMode);
    if (inHousingMode && minimapRegionEl) {
        minimapRegionEl.textContent = data.houseName || 'Sua Moradia';
    }
    if (!editorOpen && 'layout' in data) {
        applyHudLayout(data.layout || null);
    }

    if (data.house) applyTheme(data.house);
    nameEl.textContent = data.name || 'Bruxo';
    houseYearEl.textContent = [data.houseLabel, data.yearLabel].filter(Boolean).join(' • ') || 'Hogwarts';
    if (levelBadgeEl) {
        const lvl = Number(data.level);
        if (Number.isFinite(lvl) && lvl > 0) {
            levelBadgeEl.textContent = `Nv. ${Math.round(lvl)}`;
            levelBadgeEl.classList.remove('hidden');
        } else {
            levelBadgeEl.classList.add('hidden');
        }
    }

    const hp = Number(data.health ?? data.needs?.health);
    const maxHp = Number(data.maxHealth ?? data.needs?.maxHealth ?? 100);
    const hpSafe = Number.isFinite(hp) ? hp : 100;
    const maxHpSafe = Number.isFinite(maxHp) && maxHp > 0 ? maxHp : 100;
    setBar(healthFillEl, hpSafe, maxHpSafe);
    if (healthPctEl) {
        healthPctEl.textContent = `${Math.max(0, Math.min(100, Math.round((hpSafe / maxHpSafe) * 100)))}%`;
    }

    const needs = data.needs || {};
    const evaluatedAlerts = needsAlertTracker
        ? needsAlertTracker.evaluate({ health: hp, maxHealth: maxHp, needs }, Date.now())
        : null;
    const shieldVal = Math.max(0, Number(needs.shieldExact ?? needs.shield ?? 0));
    const shieldMax = Math.max(1, Number(needs.shieldMax ?? 40));
    const hasShield = shieldVal > 0.05;
    if (shieldFillEl) {
        shieldFillEl.classList.toggle('hidden', !hasShield);
        setBar(shieldFillEl, hasShield ? shieldVal : 0, shieldMax);
    }
    if (shieldPillEl && shieldValEl) {
        shieldPillEl.classList.toggle('hidden', !hasShield);
        shieldValEl.textContent = `+${Math.round(shieldVal)}`;
    }
    if (healthRowEl) {
        const hpCrit = Boolean(evaluatedAlerts?.bars?.healthCritical);
        const hpSevere = Boolean(evaluatedAlerts?.bars?.healthSevere);
        healthRowEl.classList.toggle('shield-active', hasShield);
        healthRowEl.classList.toggle('critical', hpCrit);
        healthRowEl.classList.toggle('severe', hpSevere);
        healthRowEl.classList.toggle('starving', Boolean(needs.warnings?.starving || needs.warnings?.dehydrated));
    }

    const manaVal = Number(needs.manaExact ?? needs.mana ?? 100);
    const manaMax = Number(needs.manaMax ?? 100);
    const manaMaxSafe = Number.isFinite(manaMax) && manaMax > 0 ? manaMax : 100;
    lastKnownMana = Number.isFinite(manaVal) ? manaVal : 100;
    setBar(manaFillEl, lastKnownMana, manaMaxSafe);
    if (manaPctEl) {
        manaPctEl.textContent = `${Math.max(0, Math.min(100, Math.round((lastKnownMana / manaMaxSafe) * 100)))}%`;
    }
    const isDrainingMana = Boolean(data.spells?.draining || data.spells?.activeSpell);
    const manaMult = Number(needs.manaRegenMultiplier ?? 1);
    const manaDebuffed = Boolean(needs.warnings?.manaRegenDebuff || manaMult < 0.99);
    if (manaRowEl) {
        manaRowEl.classList.toggle('draining', isDrainingMana);
        manaRowEl.classList.toggle('critical', Boolean(evaluatedAlerts?.bars?.manaCritical ?? needs.warnings?.manaLow));
        manaRowEl.classList.toggle('debuffed', manaDebuffed);
    }
    if (manaDebuffPillEl) {
        manaDebuffPillEl.classList.toggle('hidden', !manaDebuffed);
        if (manaDebuffed) {
            manaDebuffPillEl.textContent = `Regen ${Math.round(manaMult * 100)}%`;
        }
    }
    setBar(hungerFillEl, needs.hunger ?? 100, 100);
    setBar(thirstFillEl, needs.thirst ?? 100, 100);
    hungerRowEl.classList.toggle('critical', Boolean(evaluatedAlerts?.bars?.hungerCritical ?? needs.warnings?.hungerCritical));
    hungerRowEl.classList.toggle('severe', Boolean(evaluatedAlerts?.bars?.hungerSevere ?? needs.warnings?.starving));
    thirstRowEl.classList.toggle('critical', Boolean(evaluatedAlerts?.bars?.thirstCritical ?? needs.warnings?.thirstCritical));
    thirstRowEl.classList.toggle('severe', Boolean(evaluatedAlerts?.bars?.thirstSevere ?? needs.warnings?.dehydrated));
    if (evaluatedAlerts) {
        renderVitalsAlert(evaluatedAlerts.activeAlert);
    }

    if (data.visible === false && !editorOpen) {
        rootEl.classList.add('hidden');
        return;
    }

    lastHudData = data;
    const Proj = window.ViccsWorldMapProjection;
    if (data.worldMaps && typeof data.worldMaps === 'object' && typeof Proj?.configure === 'function') {
        const sig = JSON.stringify(Object.keys(data.worldMaps.maps || {})) + String(data.worldMaps.defaultMapId || '') + String(data.worldMaps.dungeonFallbackMapId || '');
        if (sig !== lastWorldMapsSig) {
            lastWorldMapsSig = sig;
            Proj.configure(data.worldMaps);
            preloadRadarMaps();
        }
    }
    const yaw = Number(data.cameraYaw) || 0;
    const { areaId: radarArea, spec: radarSpec } = resolveRadarMapSpec(data, Proj, data.quests?.activeTarget || null);
    const playerArrowDeg = Proj ? Proj.yawToScreenDeg(yaw, radarSpec || radarArea) : ((yaw + 90) % 360);
    minimapPlayerEl.style.transform = `rotate(${Math.round(playerArrowDeg)}deg)`;
    if (minimapFrameEl) {
        minimapFrameEl.classList.toggle('hidden', Boolean(data.useNativeMinimap));
    }
    if (!data.useNativeMinimap) {
        if (data.minimapImage) {
            validateAndApplyMinimapImage(data.minimapImage, data.minimapStyle || 'illustrated');
        } else {
            hideMinimapVisuals();
        }
        drawArcaneRadar(yaw, data.quests?.activeTarget || null, data);
    }
    if (minimapRegionEl) {
        minimapRegionEl.textContent = inHousingMode
            ? (data.houseName || 'Sua Moradia')
            : formatRegionLabel(
                data.minimapState || null,
                data.playerAreaId || data.quests?.activeTarget?.areaId || null,
                data.playerPos || null,
                data.playerMapPath || '',
            );
    }

    if (wandTextEl) {
        wandTextEl.textContent = data.wandEquipped ? 'Varinha em Mãos' : 'Varinha Guardada';
    } else if (wandStateEl) {
        wandStateEl.textContent = data.wandEquipped ? 'Varinha em Mãos' : 'Varinha Guardada';
    }
    if (wandKeyHintEl) {
        const keyRaw = String(data.wandToggleKey || 'F5').trim();
        const keyLower = keyRaw.toLowerCase();
        const hideHint = !keyLower || keyLower === 'none' || keyLower === 'off';
        wandKeyHintEl.classList.toggle('hidden', hideHint);
        wandKeyHintEl.classList.toggle('is-active', Boolean(data.wandEquipped));
        if (wandToggleKeyEl && !hideHint) {
            wandToggleKeyEl.textContent = keyRaw.toUpperCase();
        }
    }
    if (data.galleons !== null && data.galleons !== undefined && data.galleons !== '') {
        const gNum = Number(data.galleons);
        const gText = Number.isFinite(gNum)
            ? (typeof gNum.toLocaleString === 'function' ? gNum.toLocaleString('pt-BR') : String(gNum))
            : String(data.galleons);
        if (galleonsTextEl) {
            galleonsTextEl.textContent = gText;
        } else {
            galleonsEl.textContent = gText;
        }
        galleonsEl.style.display = '';
    } else {
        galleonsEl.style.display = 'none';
    }

    updateXpBar(data);
    if (data.actionProgress && typeof data.actionProgress === 'object') {
        renderActionProgress(data.actionProgress);
    }

    renderSpells(data.spells || null, lastKnownMana);
    const hasQuestTarget = Boolean(data.quests?.activeTarget?.position || data.quests?.activeQuest?.title);
    const compassTargetData = hasQuestTarget
        ? data.quests
        : (data.waypoint?.position ? { activeTarget: data.waypoint } : data.quests);
    renderQuestTracker(compassTargetData, data.playerPos || null, yaw, data.radarSpanCm || data.minimapSpanCm, {
        markers: data.radarBlips || [],
        waypoint: data.waypoint || null,
        playerAreaId: radarArea,
        playerMapPath: data.playerMapPath || '',
        minimapState: data.minimapState || null,
        mapSpec: radarSpec,
        npcRangeCm: data.compassNpcRangeCm,
        maxMarkers: data.compassMaxMarkers,
    });

    renderVoiceHud(data.voice || null);
    if (Array.isArray(data.npcTags)) {
        renderNpcNametags(data.npcTags);
    }

    if (seatingPillEl) {
        if (data.seating?.active) {
            const verb = data.seating.action === 'lie' ? 'Deitado' : 'Sentado';
            const seatLabel = data.seating.label ? ` · ${data.seating.label}` : '';
            seatingPillEl.textContent = `${verb}${seatLabel} · [Espaço] Levantar`;
            seatingPillEl.classList.remove('hidden');
        } else {
            seatingPillEl.textContent = '';
            seatingPillEl.classList.add('hidden');
        }
    }

    rootEl.classList.remove('hidden');
    if (levelUpBannerHiddenByState) {
        levelUpBannerHiddenByState = false;
        if (hasPendingOrActiveLevelUpBanner() && notificationPrefs.enabled && !editorOpen) {
            tryShowNextLevelUpBanner();
        }
    }
}

function renderVoiceHud(voice) {
    const enabled = Boolean(voice && voice.enabled !== false);
    if (voicePillEl) voicePillEl.classList.toggle('hidden', !enabled);
    if (voiceSepEl) voiceSepEl.classList.toggle('hidden', !enabled);
    if (voicePttHintEl) voicePttHintEl.classList.toggle('hidden', !enabled);
    if (voiceTierHintEl) voiceTierHintEl.classList.toggle('hidden', !enabled);
    if (!enabled || !voicePillEl) return;

    const tier = Number(voice.tier) === 0 || Number(voice.tier) === 2 ? Number(voice.tier) : 1;
    const muted = Boolean(voice.selfMuted || voice.serverMuted || voice.clientEnabled === false);
    const noMic = voice.hasMicrophone === false;
    const talking = Boolean(voice.talking && !muted && !noMic);
    const lvl = talking ? Math.max(0.2, Math.min(1, Number(voice.inputLevel) || 0.45)) : 0;

    voicePillEl.classList.remove('tier-0', 'tier-1', 'tier-2');
    voicePillEl.classList.add(`tier-${tier}`);
    voicePillEl.classList.toggle('is-talking', talking);
    voicePillEl.classList.toggle('is-muted', muted);
    voicePillEl.classList.toggle('no-mic', !muted && noMic);
    voicePillEl.style.setProperty('--voice-level', String(lvl));

    if (voice.switching || (lastVoiceTierRendered !== null && lastVoiceTierRendered !== tier)) {
        voicePillEl.classList.remove('is-switching');
        void voicePillEl.offsetWidth;
        voicePillEl.classList.add('is-switching');
    }
    lastVoiceTierRendered = tier;

    const shortLabel = String(voice.shortLabel || (tier === 0 ? 'Sussurro' : (tier === 2 ? 'Grito' : 'Normal')));
    const meters = Number(voice.rangeMeters) || (tier === 0 ? 6 : (tier === 2 ? 60 : 25));
    let text = `${shortLabel} · ${meters}m`;
    if (voice.serverMuted) text = 'Voz Silenciada';
    else if (voice.selfMuted || voice.clientEnabled === false) text = 'Mic Desligado';
    else if (noMic) text = `Sem Mic · ${shortLabel}`;

    if (voiceTextEl) voiceTextEl.textContent = text;
    const fmtHudKey = (k) => {
        const lo = String(k || '').trim().toLowerCase();
        if (lo === 'mouse3') return 'Mouse 3';
        if (lo === 'mouse4') return 'Mouse 4';
        if (lo === 'mouse5') return 'Mouse 5';
        if (lo === 'capslock') return 'Caps Lock';
        if (lo === 'space') return 'Espaço';
        return lo ? lo.toUpperCase() : '';
    };
    if (voicePttKeyEl && voice.pushToTalkKey) voicePttKeyEl.textContent = fmtHudKey(voice.pushToTalkKey);
    if (voiceTierKeyEl && voice.cycleTierKey) voiceTierKeyEl.textContent = fmtHudKey(voice.cycleTierKey);
}

function renderNpcNametags(items) {
    if (!npcNametagsEl) return;
    if (editorOpen || !Array.isArray(items) || items.length === 0) {
        if (npcNametagsEl.childElementCount > 0) npcNametagsEl.innerHTML = '';
        return;
    }
    const frag = document.createDocumentFragment();
    for (const item of items) {
        if (!item || !item.name) continue;
        const el = document.createElement('div');
        el.className = 'hud-npc-tag';
        el.style.left = `${(Number(item.x) * 100).toFixed(3)}%`;
        el.style.top = `${(Number(item.y) * 100).toFixed(3)}%`;
        el.style.opacity = String(Number.isFinite(Number(item.alpha)) ? Number(item.alpha) : 0.95);
        const nameSpan = document.createElement('span');
        nameSpan.textContent = String(item.name);
        el.appendChild(nameSpan);
        if (item.title) {
            const titleSpan = document.createElement('span');
            titleSpan.className = 'hud-npc-tag-title';
            titleSpan.textContent = `(${item.title})`;
            el.appendChild(titleSpan);
        }
        frag.appendChild(el);
    }
    npcNametagsEl.replaceChildren(frag);
}

window.addEventListener('viccs:ui:hud:update', (ev) => renderHud(ev.detail || {}));
window.addEventListener('viccs:ui:hud:xp', (ev) => {
    const d = ev.detail || {};
    const lvl = Number(d.levelAfter ?? d.level);
    if (levelBadgeEl && Number.isFinite(lvl) && lvl > 0) {
        levelBadgeEl.textContent = `Nv. ${Math.round(lvl)}`;
        levelBadgeEl.classList.remove('hidden');
        if (d.leveledUp) {
            triggerLevelBadgePulse();
        }
    }
    updateXpBar(d, { pulse: true });
    if (feedbackQueue) {
        const now = Date.now();
        feedbackQueue.pushXp(d, now);
        if (d.leveledUp && typeof feedbackQueue.pushLevelUpBanner === 'function') {
            feedbackQueue.pushLevelUpBanner({
                ...d,
                variant: 'character',
            }, now);
        }
        renderFeedbackStrip();
        if (d.leveledUp && notificationPrefs.enabled) {
            tryShowNextLevelUpBanner();
        }
    }
});
window.addEventListener('viccs:ui:hud:actionProgress', (ev) => {
    renderActionProgress(ev.detail || {});
});
window.addEventListener('viccs:ui:hud:levelUp', (ev) => {
    const d = ev.detail || {};
    const variant = String(d.variant ?? d.kind ?? d.type ?? 'lifeskill').toLowerCase();
    const lvl = Number(d.levelAfter ?? d.newLevel ?? d.level);
    if (variant === 'character' && levelBadgeEl && Number.isFinite(lvl) && lvl > 0) {
        levelBadgeEl.textContent = `Nv. ${Math.round(lvl)}`;
        levelBadgeEl.classList.remove('hidden');
        triggerLevelBadgePulse();
    }
    if (feedbackQueue && typeof feedbackQueue.pushLevelUpBanner === 'function') {
        const entry = feedbackQueue.pushLevelUpBanner({
            ...d,
            variant: d.variant ?? d.kind ?? d.type ?? 'lifeskill',
        }, Date.now());
        if (entry) {
            entry.fromStandaloneEvent = true;
        }
        if (notificationPrefs.enabled) {
            tryShowNextLevelUpBanner();
        } else if (typeof feedbackQueue.pushNotice === 'function' && entry) {
            feedbackQueue.pushNotice({
                kind: 'level_up',
                tone: 'gold',
                title: entry.toastTitle || entry.title,
                subtitle: entry.toastSubtitle || entry.subtitle || '',
                icon: entry.icon || null,
            }, Date.now());
            renderFeedbackStrip();
        }
    }
});
window.addEventListener('viccs:ui:notifications:prefs', (ev) => {
    applyNotificationPrefs(ev.detail || {});
});
window.addEventListener('viccs:ui:worldDrops:prefs', (ev) => {
    applyWorldDropsPrefsLocal(ev.detail || {});
});
window.addEventListener('viccs:ui:hud:spellLearned', (ev) => {
    const d = ev.detail || {};
    if (feedbackQueue) {
        feedbackQueue.pushSpellLearned(d, Date.now());
        renderFeedbackStrip();
    }
});
window.addEventListener('viccs:ui:hud:npcTags', (ev) => renderNpcNametags(ev.detail?.items || []));
window.addEventListener('viccs:ui:hud:hide', () => {
    renderNpcNametags([]);
    levelUpBannerHiddenByState = true;
    clearLevelUpTimers();
    levelUpBannerActive = null;
    if (levelUpBannerEl) {
        levelUpBannerEl.classList.add('hidden');
        levelUpBannerEl.classList.remove('is-entering', 'is-exiting');
    }
    hideFeedbackStripImmediate();
    hideActionBarImmediate();
    if (!editorOpen) {
        rootEl.classList.remove('hud-fade-reveal');
        rootEl.classList.add('hidden');
    }
});
window.addEventListener('viccs:ui:hud:layout', (ev) => {
    const d = ev.detail || {};
    if (Array.isArray(d.slots)) editorSlots = d.slots;
    if (Number.isFinite(Number(d.maxSlots)) && Number(d.maxSlots) > 0) editorMaxSlots = Number(d.maxSlots);
    const nextDebuffs = d.layout?.debuffs && typeof d.layout.debuffs === 'object'
        ? d.layout.debuffs
        : { enabled: true, hidden: false, opacity: 1.0, scale: 1.0, leftPct: null, topPct: null };
    applyDebuffsPrefs(nextDebuffs);
    applyHudLayout(d.layout || null);
    const debuffsPayload = buildDebuffsLayoutPayload(d.layout || null, debuffsPrefs);
    emitDebuffsLayout(debuffsPayload, true);
    if (editorOpen) {
        editorDebuffsDraft = {
            ...debuffsPrefs,
            enabled: !debuffsPayload.hidden,
        };
        editorDraftLayout = JSON.parse(JSON.stringify(d.layout || {}));
        refreshEditorSlotControls(Number(d.activeSlotIndex) || Number(editorSlotEl?.value) || 1);
        renderEditorVisibilityControls();
        syncEditorPrefsInputs();
    }
});
window.addEventListener('viccs:ui:hud:fadeIn', () => {
    if (!rootEl) return;
    rootEl.classList.remove('hud-fade-reveal');
    void rootEl.offsetWidth;
    rootEl.classList.add('hud-fade-reveal');
});
window.addEventListener('viccs:ui:hud:editor', (ev) => {
    const d = ev.detail || {};
    setHudEditorOpen(Boolean(d.open), d);
});
const hudCrosshairEl = document.getElementById('hud-crosshair');

function hexToRgba(hex, alpha) {
    const clean = String(hex || '#F5D276').replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return `rgba(245, 210, 118, ${alpha})`;
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, Number(alpha) || 0))})`;
}

function renderHudCrosshair(payload = {}) {
    if (!hudCrosshairEl) return;
    const visible = Boolean(payload.visible) && !editorOpen;
    hudCrosshairEl.classList.toggle('hidden', !visible);
    if (!visible) return;
    const cfg = payload.config || {};
    const spread = Math.max(0, Math.round(Number(payload.spreadPx) || 0));
    const baseColor = String(cfg.color || '#F5D276');
    const baseOp = Math.max(0.05, Math.min(1, Number(cfg.opacity ?? 0.92)));
    const olEnabled = Boolean(cfg.outlineEnabled);
    const olColor = hexToRgba(cfg.outlineColor || '#0A0808', cfg.outlineOpacity ?? 0.85);
    const olThick = Math.max(1, Math.min(4, Math.round(Number(cfg.outlineThickness) || 1)));
    const shadow = olEnabled
        ? `0 0 0 ${olThick}px ${olColor}`
        : 'none';

    const dot = hudCrosshairEl.querySelector('.xh-dot');
    if (dot) {
        const dt = Math.max(1, Math.min(6, Math.round(Number(cfg.centerDotThickness) || 2)));
        const half = Math.round(dt / 2);
        dot.style.display = cfg.centerDotEnabled ? 'block' : 'none';
        dot.style.width = `${dt}px`;
        dot.style.height = `${dt}px`;
        dot.style.left = `${-half}px`;
        dot.style.top = `${-half}px`;
        dot.style.transform = 'none';
        dot.style.background = hexToRgba(baseColor, (cfg.centerDotOpacity ?? 0.95) * baseOp);
        dot.style.boxShadow = shadow;
    }

    const applyGroup = (cls, enabled, len, thick, offset, op) => {
        const gOp = Math.max(0, Math.min(1, Number(op ?? 1))) * baseOp;
        const gap = Math.max(0, Math.round(Number(offset) || 0)) + spread;
        const l = Math.max(0, Math.round(Number(len) || 0));
        const t = Math.max(1, Math.round(Number(thick) || 2));
        const halfT = Math.round(t / 2);
        const show = Boolean(enabled) && l > 0;
        const bg = hexToRgba(baseColor, gOp);
        for (const dir of ['top', 'right', 'bottom', 'left']) {
            const el = hudCrosshairEl.querySelector(`.${cls}.xh-${dir}`);
            if (!el) continue;
            el.style.display = show ? 'block' : 'none';
            if (!show) continue;
            el.style.background = bg;
            el.style.boxShadow = shadow;
            if (dir === 'top' || dir === 'bottom') {
                el.style.width = `${t}px`;
                el.style.height = `${l}px`;
                el.style.left = `${-halfT}px`;
                el.style.top = dir === 'top' ? `${-(gap + l)}px` : `${gap}px`;
            } else {
                el.style.width = `${l}px`;
                el.style.height = `${t}px`;
                el.style.top = `${-halfT}px`;
                el.style.left = dir === 'left' ? `${-(gap + l)}px` : `${gap}px`;
            }
        }
    };

    applyGroup('xh-inner', cfg.innerEnabled !== false, cfg.innerLength ?? 7, cfg.innerThickness ?? 2, cfg.innerOffset ?? 4, cfg.innerOpacity ?? 0.92);
    applyGroup('xh-outer', Boolean(cfg.outerEnabled), cfg.outerLength ?? 5, cfg.outerThickness ?? 2, cfg.outerOffset ?? 10, cfg.outerOpacity ?? 0.65);
}

window.addEventListener('viccs:ui:crosshair:hud', (ev) => renderHudCrosshair(ev.detail || {}));
window.addEventListener('viccs:ui:hud:loadout', (ev) => updateLoadoutIndicator(ev.detail || {}));
if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
    Web.on('viccs:ui:crosshair:hud', (d) => renderHudCrosshair(d || {}));
    Web.on('viccs:ui:notifications:prefs', (d) => applyNotificationPrefs(d || {}));
    Web.on('viccs:ui:worldDrops:prefs', (d) => applyWorldDropsPrefsLocal(d || {}));
    Web.on('viccs:ui:hud:levelUp', (d) => {
        try {
            window.dispatchEvent(new CustomEvent('viccs:ui:hud:levelUp', { detail: d || {} }));
        } catch (_) {}
    });
    Web.on('viccs:ui:hud:actionProgress', (d) => renderActionProgress(d || {}));
}
window.addEventListener('viccs:ui:theme', (ev) => applyTheme(ev.detail?.house));

try {
    const hudRootForGlyphs = document.getElementById('hud-root');
    if (hudRootForGlyphs && window.ViccsMobStateGlyph && typeof window.ViccsMobStateGlyph.init === 'function') {
        window.ViccsMobStateGlyph.init(hudRootForGlyphs);
    }
} catch (_) { }

send('ready');
