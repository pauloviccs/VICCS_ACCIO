'use strict';

// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Relógio Circular de Estações (Estilo Don't Starve)
// File: ui/hud/season-clock.js
// UMD: window.ViccsSeasonClock / module.exports
// Escuta: viccs:hud:calendar, viccs:hud:seasonClockPrefs
// GPU-only (transform/opacity), sem emojis, ativos HL originais.
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root && typeof root === 'object') root.ViccsSeasonClock = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const CALENDAR_ASSETS = 'fw://resources/viccs-ui/ui/assets/hl/calendar/';
    const LIFESKILLS_ASSETS = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

    const ICONS = Object.freeze({
        allSeasons: `${CALENDAR_ASSETS}UI_T_AllSeasons.png`,
        christmas: `${CALENDAR_ASSETS}UI_T_Sanc_ChristmasTree.png`,
        halloween: `${CALENDAR_ASSETS}UI_T_Sanc_HalloweenPumpkins_01.png`,
        clock: `${CALENDAR_ASSETS}UI_T_Sanc_FreeStandingClock_01_Dwiz.png`,
        flourish: `${CALENDAR_ASSETS}UI_T_GoldLeaf_Flourish.png`,
        herbology: `${LIFESKILLS_ASSETS}UI_T_Dittany.png`,
        woodcutting: `${LIFESKILLS_ASSETS}UI_T_WoodResource.png`,
        mining: `${LIFESKILLS_ASSETS}UI_T_Moonstone.png`,
    });

    const SEASON_ORDER = Object.freeze(['spring', 'summer', 'autumn', 'winter']);

    const SEASON_META = Object.freeze({
        spring: Object.freeze({ key: 'spring', label: 'Primavera', color: '#4CC38A', startDeg: 0, sweepDeg: 90 }),
        summer: Object.freeze({ key: 'summer', label: 'Verão', color: '#E8B84B', startDeg: 90, sweepDeg: 90 }),
        autumn: Object.freeze({ key: 'autumn', label: 'Outono', color: '#D9783B', startDeg: 180, sweepDeg: 90 }),
        winter: Object.freeze({ key: 'winter', label: 'Inverno', color: '#7FB8E6', startDeg: 270, sweepDeg: 90 }),
    });

    const PHASE_LABELS = Object.freeze({
        dawn: 'Amanhecer',
        day: 'Dia',
        dusk: 'Crepúsculo',
        night: 'Noite',
    });

    const EVENT_META = Object.freeze({
        halloween: Object.freeze({ id: 'halloween', label: 'Halloween', icon: ICONS.halloween }),
        christmas: Object.freeze({ id: 'christmas', label: 'Natal', icon: ICONS.christmas }),
    });

    const DEFAULT_PREFS = Object.freeze({
        enabled: true,
        scale: 1.0,
        opacity: 0.95,
    });

    const DEFAULT_STATE = Object.freeze({
        season: 'winter',
        seasonLabel: 'Inverno',
        seasonNumber: 1,
        day: 1,
        daysInSeason: 30,
        seasonProgress: 0,
        dateLabel: '15 Dez 2000',
        hour: 12,
        minute: 0,
        timeText: '12:00',
        phase: 'day',
        phaseLabel: 'Dia',
        weather: 'Clear',
        activeEvent: null,
        eventLabel: '',
        bonuses: Object.freeze([]),
        seasonLengths: null,
    });

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const RING_CX = 60;
    const RING_CY = 60;
    const RING_R = 49.5;
    const RING_GAP_DEG = 2.4;

    function clampNum(v, min, max, fallback) {
        const n = Number(v);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, n));
    }

    function parseDetail(ev) {
        const raw = ev && typeof ev === 'object' && 'detail' in ev ? ev.detail : ev;
        if (typeof raw === 'string') {
            try { return JSON.parse(raw); } catch (_) { return null; }
        }
        return raw && typeof raw === 'object' ? raw : null;
    }

    function normalizePrefs(raw) {
        const src = raw && typeof raw === 'object' ? raw : {};
        return {
            enabled: src.enabled !== false,
            scale: Math.round(clampNum(src.scale, 0.7, 1.4, DEFAULT_PREFS.scale) * 100) / 100,
            opacity: Math.round(clampNum(src.opacity, 0.35, 1.0, DEFAULT_PREFS.opacity) * 100) / 100,
        };
    }

    function normalizeSeasonKey(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (s === 'spring' || s === 'primavera') return 'spring';
        if (s === 'summer' || s === 'verao' || s === 'verão') return 'summer';
        if (s === 'autumn' || s === 'fall' || s === 'outono') return 'autumn';
        if (s === 'winter' || s === 'inverno') return 'winter';
        return DEFAULT_STATE.season;
    }

    function normalizeEvent(raw) {
        if (!raw) return { id: null, label: '' };
        if (typeof raw === 'object') {
            const idRaw = raw.id || raw.key || raw.slug || raw.type || raw.name || '';
            const norm = normalizeEvent(idRaw);
            return {
                id: norm.id,
                label: String(raw.label || raw.title || norm.label || '').trim(),
            };
        }
        const s = String(raw).trim().toLowerCase();
        if (!s || s === 'none' || s === 'null') return { id: null, label: '' };
        if (s.includes('halloween') || s.includes('samhain')) return { id: 'halloween', label: 'Halloween' };
        if (s.includes('christmas') || s.includes('natal') || s.includes('yule')) return { id: 'christmas', label: 'Natal' };
        return { id: s, label: String(raw).trim() };
    }

    function parseClock(src) {
        let hour = Number.isFinite(Number(src.hour)) ? Math.floor(Number(src.hour)) : null;
        let minute = Number.isFinite(Number(src.minute)) ? Math.floor(Number(src.minute)) : null;

        if ((hour === null || minute === null) && Number.isFinite(Number(src.minutesOfDay))) {
            const mod = ((Math.floor(Number(src.minutesOfDay)) % 1440) + 1440) % 1440;
            hour = Math.floor(mod / 60);
            minute = mod % 60;
        }
        if ((hour === null || minute === null) && Number.isFinite(Number(src.timeOfDayHours))) {
            const hRaw = ((Number(src.timeOfDayHours) % 24) + 24) % 24;
            hour = Math.floor(hRaw);
            minute = Math.floor((hRaw - hour) * 60);
        }

        const timeCandidate = String(src.timeText || src.clockText || src.formattedTime || '').trim();
        const m = /^(\d{1,2}):(\d{2})/.exec(timeCandidate);
        if (m) {
            if (hour === null) hour = Number(m[1]);
            if (minute === null) minute = Number(m[2]);
        }

        const finalHour = ((hour !== null && Number.isFinite(hour) ? hour : DEFAULT_STATE.hour) % 24 + 24) % 24;
        const finalMin = ((minute !== null && Number.isFinite(minute) ? minute : DEFAULT_STATE.minute) % 60 + 60) % 60;
        const hh = String(finalHour).padStart(2, '0');
        const mm = String(finalMin).padStart(2, '0');
        return { hour: finalHour, minute: finalMin, timeText: `${hh}:${mm}` };
    }

    function normalizePhase(rawPhase, hour) {
        const s = String(rawPhase || '').trim().toLowerCase();
        if (s === 'dawn' || s === 'amanhecer' || s === 'sunrise') return 'dawn';
        if (s === 'day' || s === 'dia' || s === 'noon' || s === 'daytime') return 'day';
        if (s === 'dusk' || s === 'crepusculo' || s === 'crepúsculo' || s === 'sunset' || s === 'entardecer') return 'dusk';
        if (s === 'night' || s === 'noite' || s === 'midnight') return 'night';
        if (hour >= 5 && hour < 7) return 'dawn';
        if (hour >= 7 && hour < 18) return 'day';
        if (hour >= 18 && hour < 20) return 'dusk';
        return 'night';
    }

    function detectBonusIcon(entry) {
        const explicit = entry && typeof entry === 'object' ? String(entry.skill || entry.category || '') : '';
        const text = (typeof entry === 'string' ? entry : `${explicit} ${entry?.label || ''} ${entry?.text || ''}`).toLowerCase();
        if (/miner|mineração|mineracao|pedra|minério|minerio|moonstone/.test(text)) return ICONS.mining;
        if (/herb|erva|planta|dittany|ditamno|poção|pocao|colheita/.test(text)) return ICONS.herbology;
        if (/lenh|madeir|wood|tronco|árvore|arvore/.test(text)) return ICONS.woodcutting;
        return null;
    }

    function deriveBonusesFromMultipliers(mults) {
        if (!mults || typeof mults !== 'object') return [];
        const out = [];
        const pushPct = (val, label, skill) => {
            const n = Number(val);
            if (!Number.isFinite(n) || Math.abs(n - 1) < 0.005) return;
            const pct = Math.round((n - 1) * 100);
            const sign = pct > 0 ? '+' : '';
            out.push({ text: `${sign}${pct}% ${label}`, icon: skill ? (ICONS[skill] || null) : null });
        };
        pushPct(mults.herbologyYield, 'Herbologia', 'herbology');
        pushPct(mults.miningYield, 'Mineração', 'mining');
        pushPct(mults.woodcuttingYield, 'Lenha', 'woodcutting');
        pushPct(mults.classXpMult, 'XP de Aulas', null);
        pushPct(mults.questXpMult, 'XP de Missões', null);
        pushPct(mults.shopPriceMult, 'Preços nas Lojas', null);
        const rare = Number(mults.rareDropChanceBonus);
        if (Number.isFinite(rare) && rare > 0.001) {
            out.push({ text: `+${Math.round(rare * 100)}% Chance Rara`, icon: null });
        }
        return out;
    }

    function normalizeBonuses(raw) {
        if (!Array.isArray(raw)) return [];
        const out = [];
        for (const item of raw) {
            if (!item) continue;
            if (typeof item === 'string') {
                const text = item.trim();
                if (!text) continue;
                out.push({ text, icon: detectBonusIcon(text) });
                continue;
            }
            if (typeof item === 'object') {
                const label = String(item.text || item.label || item.name || '').trim();
                const value = item.value !== undefined && item.value !== null ? String(item.value).trim() : '';
                const text = item.text
                    ? label
                    : (value && label ? `${value} ${label}` : (label || value));
                if (!text) continue;
                out.push({ text, icon: detectBonusIcon(item) });
            }
        }
        return out;
    }

    function computeQuadrantAngles(seasonLengths) {
        const raw = seasonLengths && typeof seasonLengths === 'object' ? seasonLengths : null;
        const weights = SEASON_ORDER.map((key) => {
            const v = raw ? Number(raw[key]) : 1;
            return Number.isFinite(v) && v > 0 ? v : 1;
        });
        const total = weights.reduce((acc, n) => acc + n, 0) || 4;
        let cursor = 0;
        const out = {};
        SEASON_ORDER.forEach((key, idx) => {
            const sweep = (weights[idx] / total) * 360;
            out[key] = { startDeg: cursor, sweepDeg: sweep };
            cursor += sweep;
        });
        return out;
    }

    function normalizeState(raw, prev) {
        const base = prev && typeof prev === 'object' ? prev : DEFAULT_STATE;
        const src = raw && typeof raw === 'object' ? raw : {};

        const season = src.season !== undefined
            ? normalizeSeasonKey(src.season)
            : base.season;
        const meta = SEASON_META[season];
        const seasonLabel = src.seasonLabel
            ? String(src.seasonLabel).trim()
            : (src.season !== undefined ? meta.label : (base.seasonLabel || meta.label));

        const seasonNumber = Math.max(
            1,
            Math.round(clampNum(
                src.seasonNumber ?? src.seasonIndex ?? src.yearNumber ?? src.year,
                1,
                9999,
                base.seasonNumber || 1
            ))
        );

        const day = Math.max(
            1,
            Math.round(clampNum(
                src.day ?? src.dayInSeason,
                1,
                9999,
                base.day || 1
            ))
        );

        const daysInSeason = Math.max(
            1,
            Math.round(clampNum(
                src.daysInSeason ?? src.seasonDays ?? src.totalDaysInSeason,
                1,
                9999,
                base.daysInSeason || 30
            ))
        );

        const hasClockUpdate = (
            src.hour !== undefined
            || src.minute !== undefined
            || src.minutesOfDay !== undefined
            || src.timeOfDayHours !== undefined
            || src.timeText !== undefined
            || src.clockText !== undefined
            || src.formattedTime !== undefined
        );
        const clock = hasClockUpdate
            ? parseClock(src)
            : { hour: base.hour, minute: base.minute, timeText: base.timeText };

        const phase = (src.phase !== undefined || src.dayPhase !== undefined || src.timePhase !== undefined || hasClockUpdate)
            ? normalizePhase(src.phase ?? src.dayPhase ?? src.timePhase, clock.hour)
            : base.phase;
        const phaseLabel = src.phaseLabel
            ? String(src.phaseLabel).trim()
            : PHASE_LABELS[phase];

        const timeFraction = ((clock.hour * 60) + clock.minute) / 1440;
        const rawProgress = src.seasonProgress;
        const seasonProgress = rawProgress !== undefined && Number.isFinite(Number(rawProgress))
            ? clampNum(rawProgress, 0, 1, 0)
            : clampNum(((day - 1) + timeFraction) / daysInSeason, 0, 1, 0);

        const MONTH_SHORT_PT = ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
        const explicitDate = String(src.dateLabel ?? src.dateText ?? src.gameDate ?? src.formattedDate ?? '').trim();
        const hasCalendarParts = src.year !== undefined || src.month !== undefined || src.monthLabel !== undefined;
        let computedDate = '';
        if (hasCalendarParts) {
            const mNum = Math.round(Number(src.month) || 0);
            const mTxt = String(src.monthLabel || MONTH_SHORT_PT[mNum] || '').trim().slice(0, 3);
            const yTxt = Number.isFinite(Number(src.year)) && Number(src.year) > 0 ? String(Math.round(Number(src.year))) : '';
            computedDate = [String(day).padStart(2, '0'), mTxt, yTxt].filter(Boolean).join(' ');
        }
        const dateLabel = explicitDate || computedDate || String(base.dateLabel || '').trim() || `Dia ${day}`;

        const weather = String(
            src.weather ?? src.weatherName ?? src.weatherCode ?? base.weather ?? 'Clear'
        ).trim() || 'Clear';

        const hasEventField = ('activeEvent' in src) || ('event' in src) || ('eventId' in src);
        const evNorm = hasEventField
            ? normalizeEvent(src.activeEvent ?? src.event ?? src.eventId)
            : { id: base.activeEvent || null, label: base.eventLabel || '' };
        const eventLabel = src.eventLabel !== undefined
            ? String(src.eventLabel || '').trim()
            : evNorm.label;

        const bonuses = (Array.isArray(src.bonuses) || Array.isArray(src.seasonBonuses) || Array.isArray(src.modifiers))
            ? normalizeBonuses(src.bonuses || src.seasonBonuses || src.modifiers)
            : (src.multipliers && typeof src.multipliers === 'object'
                ? deriveBonusesFromMultipliers(src.multipliers)
                : (Array.isArray(base.bonuses) ? base.bonuses : []));

        const seasonLengths = src.seasonLengths !== undefined
            ? (src.seasonLengths && typeof src.seasonLengths === 'object' ? { ...src.seasonLengths } : null)
            : (base.seasonLengths ? { ...base.seasonLengths } : null);

        return {
            season,
            seasonLabel,
            seasonNumber,
            day,
            daysInSeason,
            seasonProgress,
            dateLabel,
            hour: clock.hour,
            minute: clock.minute,
            timeText: clock.timeText,
            phase,
            phaseLabel,
            weather,
            activeEvent: evNorm.id,
            eventLabel,
            bonuses,
            seasonLengths,
        };
    }

    function polarToCartesian(cx, cy, r, angleDeg) {
        const rad = ((angleDeg - 90) * Math.PI) / 180;
        return {
            x: cx + (r * Math.cos(rad)),
            y: cy + (r * Math.sin(rad)),
        };
    }

    function describeArc(cx, cy, r, startDeg, endDeg) {
        const start = polarToCartesian(cx, cy, r, endDeg);
        const end = polarToCartesian(cx, cy, r, startDeg);
        const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
        return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
    }

    function resolveCenterIcon(state) {
        if (state.activeEvent && EVENT_META[state.activeEvent]) {
            return EVENT_META[state.activeEvent].icon;
        }
        return ICONS.allSeasons;
    }

    function buildPhaseSvgMarkup(phase) {
        if (phase === 'night') {
            return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">'
                + '<path d="M10.8 2.2A5.8 5.8 0 1 0 13.8 10.6 4.7 4.7 0 0 1 10.8 2.2Z" fill="currentColor" stroke="currentColor" stroke-width="0.9" stroke-linejoin="round"/>'
                + '<circle cx="11.6" cy="4.4" r="0.7" fill="currentColor"/>'
                + '</svg>';
        }
        if (phase === 'dawn') {
            return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">'
                + '<path d="M2.2 11.4h11.6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'
                + '<path d="M4.6 11.2a3.4 3.4 0 0 1 6.8 0" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.2"/>'
                + '<path d="M8 3.2v2.1M4.4 5.4l1.2 1.2M11.6 5.4l-1.2 1.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>'
                + '</svg>';
        }
        if (phase === 'dusk') {
            return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">'
                + '<path d="M2.2 11.2h11.6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'
                + '<path d="M4.6 11a3.4 3.4 0 0 1 6.8 0" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.2"/>'
                + '<path d="M8 5.8V3.4M6.5 4.9L8 6.4l1.5-1.5" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>'
                + '</svg>';
        }
        return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">'
            + '<circle cx="8" cy="8" r="2.9" fill="currentColor"/>'
            + '<path d="M8 1.9v1.8M8 12.3v1.8M1.9 8h1.8M12.3 8h1.8M3.7 3.7l1.3 1.3M11 11l1.3 1.3M12.3 3.7L11 5M5 11l-1.3 1.3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>'
            + '</svg>';
    }

    function computePointerAngle(state) {
        const angles = computeQuadrantAngles(state.seasonLengths);
        const q = angles[state.season] || SEASON_META[state.season] || SEASON_META.winter;
        const pad = Math.min(RING_GAP_DEG * 1.1, q.sweepDeg * 0.08);
        const usableStart = q.startDeg + pad;
        const usableSweep = Math.max(4, q.sweepDeg - (pad * 2));
        return usableStart + (usableSweep * clampNum(state.seasonProgress, 0, 1, 0));
    }

    function createSeasonClockController() {
        let hostEl = null;
        let refs = null;
        let state = normalizeState(DEFAULT_STATE, DEFAULT_STATE);
        let prefs = normalizePrefs(DEFAULT_PREFS);
        let hasHydrated = false;
        let pulseTimer = null;
        let onCalendarEv = null;
        let onPrefsEv = null;
        let mounted = false;

        function buildDom(el) {
            el.classList.add('hud-season-clock');
            el.setAttribute('data-hud-widget', 'seasonClock');
            el.setAttribute('data-widget-label', 'Relógio de Estações');
            el.setAttribute('role', 'region');
            el.setAttribute('aria-label', 'Relógio de Estações');
            el.setAttribute('tabindex', '0');

            el.innerHTML = ''
                + '<div class="sc-dial-shell">'
                + '  <div class="sc-transition-glow" aria-hidden="true"></div>'
                + '  <svg class="sc-ring-svg" viewBox="0 0 120 120" aria-hidden="true">'
                + '    <circle class="sc-outer-bezel" cx="60" cy="60" r="57.5"></circle>'
                + '    <g class="sc-quadrants"></g>'
                + '    <circle class="sc-inner-bezel" cx="60" cy="60" r="42.5"></circle>'
                + '  </svg>'
                + '  <div class="sc-pointer-rotor" aria-hidden="true">'
                + '    <svg class="sc-pointer-marker" viewBox="0 0 12 16" fill="none">'
                + '      <path d="M6 1L10.5 6.8L6 14.5L1.5 6.8L6 1Z" fill="#e8c468" stroke="#14090c" stroke-width="1.2"/>'
                + '    </svg>'
                + '  </div>'
                + '  <div class="sc-center">'
                + '    <img class="sc-center-icon" src="' + ICONS.allSeasons + '" alt="" />'
                + '    <span class="sc-day-label">Dia 1</span>'
                + '  </div>'
                + '  <span class="sc-phase-badge" aria-hidden="true"></span>'
                + '  <span class="sc-time-pill">12:00</span>'
                + '</div>'
                + '<div class="sc-tooltip" role="tooltip">'
                + '  <div class="sc-tip-head">'
                + '    <img class="sc-tip-emblem" src="' + ICONS.clock + '" alt="" />'
                + '    <div class="sc-tip-head-copy">'
                + '      <div class="sc-tip-eyebrow">Temporada 1</div>'
                + '      <div class="sc-tip-date">15 Dez 2000</div>'
                + '    </div>'
                + '  </div>'
                + '  <img class="sc-tip-flourish" src="' + ICONS.flourish + '" alt="" />'
                + '  <div class="sc-tip-rows">'
                + '    <div class="sc-tip-row"><span class="sc-tip-season-dot"></span><span class="sc-tip-season">Inverno</span></div>'
                + '    <div class="sc-tip-row"><span class="sc-tip-phase-glyph"></span><span class="sc-tip-time sc-tip-tabular">12:00 · Dia</span></div>'
                + '    <div class="sc-tip-row"><span class="sc-tip-muted">Clima:</span><span class="sc-tip-weather">Clear</span></div>'
                + '  </div>'
                + '  <div class="sc-tip-bonuses">'
                + '    <div class="sc-tip-bonuses-title">Bônus Ativos</div>'
                + '    <ul class="sc-tip-bonus-list"></ul>'
                + '  </div>'
                + '</div>';

            const qGroup = el.querySelector('.sc-quadrants');
            const quadrantPaths = {};
            if (qGroup && typeof document.createElementNS === 'function') {
                SEASON_ORDER.forEach((key) => {
                    const p = document.createElementNS(SVG_NS, 'path');
                    p.setAttribute('class', `sc-quadrant sc-q-${key}`);
                    p.setAttribute('stroke', SEASON_META[key].color);
                    p.setAttribute('data-season', key);
                    qGroup.appendChild(p);
                    quadrantPaths[key] = p;
                });
            }

            return {
                quadrantPaths,
                pointerRotor: el.querySelector('.sc-pointer-rotor'),
                centerIcon: el.querySelector('.sc-center-icon'),
                dayLabel: el.querySelector('.sc-day-label'),
                phaseBadge: el.querySelector('.sc-phase-badge'),
                timePill: el.querySelector('.sc-time-pill'),
                tipEyebrow: el.querySelector('.sc-tip-eyebrow'),
                tipDate: el.querySelector('.sc-tip-date'),
                tipSeason: el.querySelector('.sc-tip-season'),
                tipPhaseGlyph: el.querySelector('.sc-tip-phase-glyph'),
                tipTime: el.querySelector('.sc-tip-time'),
                tipWeather: el.querySelector('.sc-tip-weather'),
                tipBonusList: el.querySelector('.sc-tip-bonus-list'),
            };
        }

        function triggerTransitionPulse() {
            if (!hostEl) return;
            hostEl.classList.remove('is-transitioning');
            // Reinicia @keyframes sem layout thrashing pesado
            void hostEl.offsetWidth;
            hostEl.classList.add('is-transitioning');
            if (pulseTimer) clearTimeout(pulseTimer);
            pulseTimer = setTimeout(() => {
                if (hostEl) hostEl.classList.remove('is-transitioning');
                pulseTimer = null;
            }, 1220);
        }

        function renderBonuses() {
            if (!refs || !refs.tipBonusList || typeof document === 'undefined') return;
            const list = refs.tipBonusList;
            list.replaceChildren();
            if (!state.bonuses || state.bonuses.length === 0) {
                const li = document.createElement('li');
                li.className = 'sc-tip-bonus-empty';
                li.textContent = 'Sem bônus sazonais ativos';
                list.appendChild(li);
                return;
            }
            for (const b of state.bonuses) {
                const li = document.createElement('li');
                li.className = 'sc-tip-bonus-item';
                if (b.icon) {
                    const img = document.createElement('img');
                    img.className = 'sc-tip-bonus-icon';
                    img.src = b.icon;
                    img.alt = '';
                    li.appendChild(img);
                } else {
                    const dot = document.createElement('span');
                    dot.className = 'sc-tip-bonus-bullet';
                    dot.setAttribute('aria-hidden', 'true');
                    li.appendChild(dot);
                }
                const span = document.createElement('span');
                span.textContent = b.text;
                li.appendChild(span);
                list.appendChild(li);
            }
        }

        function render() {
            if (!hostEl || !refs) return;
            const seasonMeta = SEASON_META[state.season] || SEASON_META.winter;
            const angles = computeQuadrantAngles(state.seasonLengths);

            hostEl.setAttribute('data-season', state.season);
            hostEl.setAttribute('data-phase', state.phase);
            hostEl.style.setProperty('--sc-season-color', seasonMeta.color);

            SEASON_ORDER.forEach((key) => {
                const p = refs.quadrantPaths[key];
                if (!p) return;
                const seg = angles[key];
                const halfGap = RING_GAP_DEG * 0.5;
                p.setAttribute('d', describeArc(RING_CX, RING_CY, RING_R, seg.startDeg + halfGap, seg.startDeg + seg.sweepDeg - halfGap));
                p.classList.toggle('is-active', key === state.season);
            });

            if (refs.pointerRotor) {
                const deg = computePointerAngle(state);
                refs.pointerRotor.style.transform = `rotate(${deg.toFixed(2)}deg)`;
            }

            if (refs.centerIcon) {
                const src = resolveCenterIcon(state);
                if (refs.centerIcon.getAttribute('src') !== src) {
                    refs.centerIcon.setAttribute('src', src);
                }
            }

            if (refs.dayLabel) {
                refs.dayLabel.textContent = `Dia ${state.day}`;
            }

            if (refs.timePill) {
                refs.timePill.textContent = state.timeText;
            }

            const phaseSvg = buildPhaseSvgMarkup(state.phase);
            if (refs.phaseBadge) {
                refs.phaseBadge.innerHTML = phaseSvg;
            }
            if (refs.tipPhaseGlyph) {
                refs.tipPhaseGlyph.innerHTML = phaseSvg;
            }

            const seasonLine = state.eventLabel
                ? `${state.seasonLabel} · ${state.eventLabel}`
                : state.seasonLabel;

            if (refs.tipEyebrow) {
                refs.tipEyebrow.textContent = `Temporada ${state.seasonNumber} · ${state.dateLabel}`;
            }
            if (refs.tipDate) {
                refs.tipDate.textContent = seasonLine;
            }
            if (refs.tipSeason) {
                refs.tipSeason.textContent = `Estação: ${seasonLine}`;
            }
            if (refs.tipTime) {
                refs.tipTime.textContent = `${state.timeText} · ${state.phaseLabel}`;
            }
            if (refs.tipWeather) {
                refs.tipWeather.textContent = state.weather;
            }

            renderBonuses();

            hostEl.setAttribute(
                'aria-label',
                `Relógio de Estações: ${seasonLine}, Dia ${state.day}, ${state.timeText}, ${state.phaseLabel}`
            );
        }

        function applyPrefsToDom() {
            if (!hostEl) return;
            hostEl.classList.toggle('is-disabled', !prefs.enabled);
            hostEl.style.setProperty('--sc-scale', String(prefs.scale));
            hostEl.style.setProperty('--sc-opacity', String(prefs.opacity));
        }

        function applyPrefs(nextPrefs) {
            prefs = normalizePrefs(nextPrefs);
            applyPrefsToDom();
            return { ...prefs };
        }

        function update(nextState) {
            const parsed = typeof nextState === 'string' ? parseDetail(nextState) : nextState;
            if (!parsed || typeof parsed !== 'object') return getState();

            const prevSeason = state.season;
            const prevEvent = state.activeEvent;
            state = normalizeState(parsed, state);
            render();

            if (hasHydrated && (state.season !== prevSeason || state.activeEvent !== prevEvent)) {
                triggerTransitionPulse();
            }
            hasHydrated = true;
            return getState();
        }

        function getState() {
            return {
                ...state,
                bonuses: state.bonuses.map((b) => ({ ...b })),
                seasonLengths: state.seasonLengths ? { ...state.seasonLengths } : null,
                prefs: { ...prefs },
            };
        }

        function detachListeners() {
            if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
                if (onCalendarEv) window.removeEventListener('viccs:hud:calendar', onCalendarEv);
                if (onPrefsEv) window.removeEventListener('viccs:hud:seasonClockPrefs', onPrefsEv);
            }
            onCalendarEv = null;
            onPrefsEv = null;
        }

        function init(rootEl) {
            if (typeof document === 'undefined') return null;
            const container = rootEl || document.getElementById('hud-root') || document.body;
            if (!container) return null;

            detachListeners();

            let el = container.querySelector('#hud-season-clock');
            if (!el) {
                el = document.createElement('div');
                el.id = 'hud-season-clock';
                container.appendChild(el);
            }

            hostEl = el;
            refs = buildDom(hostEl);
            mounted = true;
            applyPrefsToDom();
            render();

            if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
                onCalendarEv = (ev) => {
                    const detail = parseDetail(ev);
                    if (detail) update(detail);
                };
                onPrefsEv = (ev) => {
                    const detail = parseDetail(ev);
                    if (detail) applyPrefs(detail);
                };
                window.addEventListener('viccs:hud:calendar', onCalendarEv);
                window.addEventListener('viccs:hud:seasonClockPrefs', onPrefsEv);
            }

            return getState();
        }

        function destroy() {
            detachListeners();
            if (pulseTimer) {
                clearTimeout(pulseTimer);
                pulseTimer = null;
            }
            if (hostEl) {
                hostEl.classList.remove('is-transitioning');
                hostEl.replaceChildren();
            }
            hostEl = null;
            refs = null;
            mounted = false;
            hasHydrated = false;
        }

        return {
            init,
            update,
            applyPrefs,
            getState,
            destroy,
            isMounted: () => mounted,
        };
    }

    const defaultInstance = createSeasonClockController();

    return Object.freeze({
        ICONS,
        DEFAULT_PREFS,
        DEFAULT_STATE,
        normalizePrefs,
        normalizeState,
        createSeasonClockController,
        init: defaultInstance.init,
        update: defaultInstance.update,
        applyPrefs: defaultInstance.applyPrefs,
        getState: defaultInstance.getState,
        destroy: defaultInstance.destroy,
    });
});
