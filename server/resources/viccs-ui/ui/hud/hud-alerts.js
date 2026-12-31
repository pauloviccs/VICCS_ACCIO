// ═══════════════════════════════════════════════════════════════
// VICCS Accio — HUD Diegetic Alerts & Feedback Engine (Pure Logic)
// Arquivo: ui/hud/hud-alerts.js
// Compartilhado entre CEF (window.ViccsHudAlerts) e Node (node:test).
// Zero estado duplicado: apenas analisa snapshots de viccs-needs,
// viccs-core (XP/nível) e viccs-spells (feitiços aprendidos).
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsHudAlerts = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, () => {
    'use strict';

    const DEFAULT_COOLDOWN_MS = 45_000; // >= 45s por eixo (sem spam)
    const DEFAULT_DISPLAY_MS = 4_800;
    const DEFAULT_XP_COALESCE_MS = 2_200;
    const DEFAULT_XP_TTL_MS = 3_200;
    const DEFAULT_LEVEL_TTL_MS = 4_600;
    const DEFAULT_SPELL_TTL_MS = 4_400;
    const DEFAULT_LEVEL_UP_BANNER_TTL_MS = 4_800;
    const MAX_FEEDBACK_QUEUE = 4;
    const MAX_LEVEL_UP_BANNER_QUEUE = 6;

    const LEVEL_UP_ICONS = Object.freeze({
        character: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_TalentPointIcon.png',
        lifeskill: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FG_Collections.png',
        aptitude: 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png',
        collectible: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FG_Collections.png',
    });

    const SEVERITY_RANK = Object.freeze({
        none: 0,
        warning: 1,
        critical: 2,
        severe: 3,
    });

    const THRESHOLDS = Object.freeze({
        healthCriticalPct: 25,
        healthSeverePct: 15,
        healthRecoverPct: 30,
        hungerCritical: 20,
        hungerRecover: 25,
        thirstCritical: 20,
        thirstRecover: 25,
        manaCriticalPct: 15,
        manaRecoverPct: 22,
    });

    function toPct(val, max = 100) {
        const n = Number(val);
        const m = Number(max);
        if (!Number.isFinite(n) || !Number.isFinite(m) || m <= 0) return 100;
        return Math.max(0, Math.min(100, (n / m) * 100));
    }

    function evaluateAxisSeverity({ healthPct, hunger, thirst, manaPct, warnings = {} }) {
        let health = 'none';
        if (healthPct <= THRESHOLDS.healthSeverePct) health = 'severe';
        else if (healthPct <= THRESHOLDS.healthCriticalPct) health = 'critical';

        let hungerSev = 'none';
        if (Boolean(warnings.starving) || hunger <= 0) hungerSev = 'severe';
        else if (Boolean(warnings.hungerCritical) || hunger <= THRESHOLDS.hungerCritical) hungerSev = 'warning';

        let thirstSev = 'none';
        if (Boolean(warnings.dehydrated) || thirst <= 0) thirstSev = 'severe';
        else if (Boolean(warnings.thirstCritical) || thirst <= THRESHOLDS.thirstCritical) thirstSev = 'warning';

        let mana = 'none';
        if (Boolean(warnings.manaLow) || manaPct <= THRESHOLDS.manaCriticalPct) mana = 'warning';

        return { health, hunger: hungerSev, thirst: thirstSev, mana };
    }

    function isAxisRecovered(axis, metrics) {
        if (axis === 'health') return metrics.healthPct > THRESHOLDS.healthRecoverPct;
        if (axis === 'hunger') return metrics.hunger > THRESHOLDS.hungerRecover;
        if (axis === 'thirst') return metrics.thirst > THRESHOLDS.thirstRecover;
        if (axis === 'mana') return metrics.manaPct > THRESHOLDS.manaRecoverPct;
        return true;
    }

    function formatAxisMessage(axis, severity) {
        if (axis === 'health') {
            return severity === 'severe'
                ? 'Vitalidade em risco crítico'
                : 'Vitalidade baixa';
        }
        if (axis === 'hunger') {
            return severity === 'severe'
                ? 'Fome zerada — perdendo vida'
                : 'Fome crítica';
        }
        if (axis === 'thirst') {
            return severity === 'severe'
                ? 'Sede zerada — perdendo vida'
                : 'Sede crítica';
        }
        if (axis === 'mana') {
            return 'Mana esgotando';
        }
        return '';
    }

    function createNeedsAlertTracker({
        cooldownMs = DEFAULT_COOLDOWN_MS,
        displayMs = DEFAULT_DISPLAY_MS,
    } = {}) {
        const safeCooldownMs = Math.max(DEFAULT_COOLDOWN_MS, Number(cooldownMs) || DEFAULT_COOLDOWN_MS);
        const safeDisplayMs = Math.max(1500, Number(displayMs) || DEFAULT_DISPLAY_MS);
        const axisState = {
            health: { armed: true, lastSeverity: 'none', lastNotifiedAt: -Infinity },
            hunger: { armed: true, lastSeverity: 'none', lastNotifiedAt: -Infinity },
            thirst: { armed: true, lastSeverity: 'none', lastNotifiedAt: -Infinity },
            mana: { armed: true, lastSeverity: 'none', lastNotifiedAt: -Infinity },
        };
        let activeAlert = null;

        function evaluate(input = {}, now = Date.now()) {
            const hp = Number.isFinite(Number(input.health)) ? Number(input.health) : 100;
            const maxHp = Number.isFinite(Number(input.maxHealth)) && Number(input.maxHealth) > 0
                ? Number(input.maxHealth)
                : 100;
            const needs = input.needs && typeof input.needs === 'object' ? input.needs : {};
            const hunger = Number.isFinite(Number(needs.hunger)) ? Number(needs.hunger) : 100;
            const thirst = Number.isFinite(Number(needs.thirst)) ? Number(needs.thirst) : 100;
            const manaVal = Number.isFinite(Number(needs.manaExact ?? needs.mana))
                ? Number(needs.manaExact ?? needs.mana)
                : 100;
            const manaMax = Number.isFinite(Number(needs.manaMax)) && Number(needs.manaMax) > 0
                ? Number(needs.manaMax)
                : 100;

            const metrics = {
                healthPct: toPct(hp, maxHp),
                hunger,
                thirst,
                manaPct: toPct(manaVal, manaMax),
                warnings: needs.warnings || {},
            };
            const severities = evaluateAxisSeverity(metrics);

            // Histerese e re-arme por eixo
            const triggered = [];
            for (const axis of ['health', 'hunger', 'thirst', 'mana']) {
                const st = axisState[axis];
                const sev = severities[axis];
                const prevRank = SEVERITY_RANK[st.lastSeverity] || 0;
                const nextRank = SEVERITY_RANK[sev] || 0;

                if (sev === 'none') {
                    if (isAxisRecovered(axis, metrics)) {
                        st.armed = true;
                        st.lastSeverity = 'none';
                    }
                    continue;
                }

                const escalated = nextRank > prevRank && prevRank > 0;
                const cooldownElapsed = (now - st.lastNotifiedAt) >= safeCooldownMs;

                // Dispara apenas em:
                //  (a) escalada real para severidade maior (ex: warning -> severe), OU
                //  (b) eixo re-armado/recuperado ou cooldown >= 45s expirado
                if (escalated || (st.armed && cooldownElapsed)) {
                    st.armed = false;
                    st.lastSeverity = sev;
                    st.lastNotifiedAt = now;
                    triggered.push({ axis, severity: sev, rank: nextRank, message: formatAxisMessage(axis, sev) });
                } else if (cooldownElapsed && nextRank >= prevRank) {
                    // Continua em risco real apos cooldown completo >= 45s
                    st.lastSeverity = sev;
                    st.lastNotifiedAt = now;
                    triggered.push({ axis, severity: sev, rank: nextRank, message: formatAxisMessage(axis, sev) });
                } else if (nextRank < prevRank) {
                    // Reduziu severidade sem recuperar totalmente -> nao re-dispara
                    st.lastSeverity = sev;
                }
            }

            if (triggered.length > 0) {
                triggered.sort((a, b) => b.rank - a.rank);
                const top = triggered[0];
                const extraCount = triggered.length - 1;
                activeAlert = {
                    axis: top.axis,
                    severity: top.severity,
                    text: extraCount > 0 ? `${top.message} (+${extraCount})` : top.message,
                    axes: triggered.map((t) => t.axis),
                    expiresAt: now + safeDisplayMs,
                    createdAt: now,
                };
            } else if (activeAlert && now >= activeAlert.expiresAt) {
                activeAlert = null;
            } else if (activeAlert && severities[activeAlert.axis] === 'none' && isAxisRecovered(activeAlert.axis, metrics)) {
                activeAlert = null;
            }

            return {
                bars: {
                    healthCritical: severities.health === 'critical' || severities.health === 'severe',
                    healthSevere: severities.health === 'severe',
                    hungerCritical: severities.hunger !== 'none',
                    hungerSevere: severities.hunger === 'severe',
                    thirstCritical: severities.thirst !== 'none',
                    thirstSevere: severities.thirst === 'severe',
                    manaCritical: severities.mana !== 'none',
                },
                activeAlert,
                triggeredCount: triggered.length,
            };
        }

        function reset() {
            for (const axis of ['health', 'hunger', 'thirst', 'mana']) {
                axisState[axis] = { armed: true, lastSeverity: 'none', lastNotifiedAt: -Infinity };
            }
            activeAlert = null;
        }

        return {
            evaluate,
            reset,
            getCooldownMs: () => safeCooldownMs,
        };
    }

    function normalizeBannerVariant(raw) {
        const clean = String(raw || '').trim().toLowerCase();
        if (clean === 'lifeskill' || clean === 'life_skill' || clean === 'skill' || clean === 'oficio' || clean === 'craft') {
            return 'lifeskill';
        }
        if (clean === 'aptitude' || clean === 'aptidao' || clean === 'apt') {
            return 'aptitude';
        }
        if (clean === 'collectible' || clean === 'collectibles' || clean === 'category_completed' || clean === 'colecionavel' || clean === 'colecionaveis') {
            return 'collectible';
        }
        return 'character';
    }

    function normalizeGainsList(raw) {
        if (!Array.isArray(raw)) return [];
        const out = [];
        for (const item of raw) {
            const text = String(item || '').trim().slice(0, 72);
            if (text && !out.includes(text)) out.push(text);
            if (out.length >= 4) break;
        }
        return out;
    }

    function normalizeLevelUpBanner(payload = {}, options = {}) {
        const src = payload && typeof payload === 'object' ? payload : {};
        const variant = normalizeBannerVariant(src.variant ?? src.kind ?? src.type);
        const rawAfter = Number(src.levelAfter ?? src.newLevel ?? src.level);
        const levelAfter = Number.isFinite(rawAfter) && rawAfter >= 1 ? Math.round(rawAfter) : null;
        const rawBefore = Number(src.levelBefore ?? src.oldLevel ?? src.previousLevel);
        let levelBefore = Number.isFinite(rawBefore) && rawBefore >= 0 ? Math.round(rawBefore) : null;
        if (levelBefore === null && levelAfter !== null && levelAfter > 1) {
            levelBefore = levelAfter - 1;
        }

        const customGains = [
            ...normalizeGainsList(src.gains),
            ...normalizeGainsList(src.rewards),
            ...normalizeGainsList(src.unlocks),
        ];
        const gains = [];
        const pushGain = (txt) => {
            const clean = String(txt || '').trim().slice(0, 72);
            if (clean && !gains.includes(clean) && gains.length < 4) gains.push(clean);
        };

        const beforeLabel = typeof src.before === 'string' && src.before.trim()
            ? src.before.trim().slice(0, 16)
            : null;
        const afterLabel = typeof src.after === 'string' && src.after.trim()
            ? src.after.trim().slice(0, 16)
            : null;

        let eyebrow = 'Ascensão Bruxa';
        let title = 'Nível Bruxo';
        let subtitle = 'Sua jornada em Hogwarts evoluiu';
        let toastTitle = levelAfter !== null ? `Nível ${levelAfter} Alcançado` : 'Nível Alcançado';
        let toastSubtitle = subtitle;
        let icon = src.icon ? String(src.icon) : LEVEL_UP_ICONS[variant];

        if (variant === 'character') {
            eyebrow = String(src.eyebrow || 'Ascensão Bruxa').trim().slice(0, 36);
            title = String(src.title || 'Nível Bruxo').trim().slice(0, 48);
            const rawPts = src.talentPoints;
            if (rawPts !== undefined && rawPts !== null && rawPts !== '') {
                const pts = Math.max(0, Math.round(Number(rawPts) || 0));
                if (pts > 0) {
                    pushGain(pts === 1 ? '+1 Ponto de Talento' : `+${pts} Pontos de Talento`);
                }
            } else if (customGains.length === 0) {
                pushGain('+1 Ponto de Talento');
            }
            for (const g of customGains) pushGain(g);
            if (gains.length === 0) pushGain('+1 Ponto de Talento');
            toastTitle = levelAfter !== null ? `Nível ${levelAfter} Alcançado` : title;
            toastSubtitle = gains[0] || subtitle;
        } else if (variant === 'lifeskill') {
            const skillName = String(src.skillName || src.name || src.skill || src.label || 'Ofício').trim().slice(0, 44);
            eyebrow = String(src.eyebrow || 'Maestria de Ofício').trim().slice(0, 36);
            title = String(src.title || skillName).trim().slice(0, 48);
            const tierLabel = String(src.tierLabel || src.tierUnlocked || src.tierName || '').trim().slice(0, 44);
            const tierNum = Number(src.tier);
            if (tierLabel) {
                pushGain(`Tier liberado: ${tierLabel}`);
            } else if (Number.isFinite(tierNum) && tierNum > 0) {
                pushGain(`Tier ${Math.round(tierNum)} liberado`);
            }
            for (const g of customGains) pushGain(g);
            subtitle = levelAfter !== null ? `${skillName} Nv. ${levelAfter}` : skillName;
            toastTitle = `${skillName} Nv. ${levelAfter ?? ''}`.trim();
            toastSubtitle = gains[0] || 'Maestria aprimorada';
        } else if (variant === 'collectible') {
            const label = String(src.title || src.label || src.name || 'Categoria Completa').trim().slice(0, 48);
            eyebrow = String(src.eyebrow || 'GUIA DE COLECIONÁVEIS').trim().slice(0, 36);
            title = label;
            for (const g of customGains) pushGain(g);
            if (gains.length === 0) pushGain('Categoria 100% concluída');
            subtitle = gains[0] || 'Categoria 100% concluída';
            toastTitle = title;
            toastSubtitle = gains[0] || 'Categoria 100% concluída';
        } else {
            eyebrow = String(src.eyebrow || 'Evolução Arcana').trim().slice(0, 36);
            title = String(src.title || 'Aptidão Elevada').trim().slice(0, 48);
            const rawApt = src.points ?? src.amount ?? src.aptitudeDelta;
            const aptPts = rawApt !== undefined && rawApt !== null && rawApt !== ''
                ? Math.max(1, Math.round(Number(rawApt) || 1))
                : 1;
            pushGain(aptPts === 1 ? '+1 Aptitude' : `+${aptPts} Aptitude`);
            for (const g of customGains) pushGain(g);
            subtitle = gains[0] || '+1 Aptitude';
            toastTitle = title;
            toastSubtitle = gains[0] || '+1 Aptitude';
        }

        const defaultTtl = Number(options.defaultTtlMs) || DEFAULT_LEVEL_UP_BANNER_TTL_MS;
        const requestedTtl = Number(src.ttlMs);
        const ttlMs = Number.isFinite(requestedTtl) && requestedTtl >= 1500
            ? Math.min(12_000, Math.round(requestedTtl))
            : defaultTtl;

        return {
            kind: 'level_up_banner',
            variant,
            eyebrow,
            title,
            subtitle,
            icon,
            levelBefore,
            levelAfter,
            ...(beforeLabel ? { beforeLabel } : {}),
            ...(afterLabel ? { afterLabel } : {}),
            gains,
            hint: 'Clique ou Esc para pular',
            toastTitle,
            toastSubtitle,
            ttlMs,
            suppressToastIfNatural: Boolean(src.suppressToastIfNatural),
        };
    }

    function createLevelUpBannerQueue({
        defaultTtlMs = DEFAULT_LEVEL_UP_BANNER_TTL_MS,
        maxQueue = MAX_LEVEL_UP_BANNER_QUEUE,
    } = {}) {
        let active = null;
        let nextSeq = 1;
        const queue = [];

        function activateNext(now = Date.now()) {
            if (active || queue.length === 0) return active;
            const next = queue.shift();
            active = {
                ...next,
                shownAt: now,
                expiresAt: now + next.ttlMs,
            };
            return active;
        }

        function advance(now = Date.now()) {
            if (active && now >= active.expiresAt) {
                active = null;
            }
            return active;
        }

        function pushLevelUpBanner(payload = {}, now = Date.now()) {
            advance(now);
            const entry = normalizeLevelUpBanner(payload, { defaultTtlMs });
            entry.id = nextSeq++;
            entry.queuedAt = now;
            if (queue.length >= maxQueue) {
                // Prioriza nunca descartar level up de personagem se houver fila cheia
                const dropIdx = queue.findIndex((item) => item.variant !== 'character');
                if (dropIdx >= 0) queue.splice(dropIdx, 1);
                else queue.shift();
            }
            queue.push(entry);
            return entry;
        }

        function shiftLevelUpBanner(now = Date.now()) {
            advance(now);
            return activateNext(now);
        }

        function skipLevelUpBanner(now = Date.now()) {
            const skipped = active;
            active = null;
            const next = activateNext(now);
            return { skipped, next };
        }

        function getActive(now = Date.now()) {
            return advance(now);
        }

        function getPendingCount() {
            return queue.length;
        }

        function clear() {
            active = null;
            queue.length = 0;
        }

        return {
            pushLevelUpBanner,
            shiftLevelUpBanner,
            skipLevelUpBanner,
            getActive,
            getPendingCount,
            clear,
        };
    }

    function createFeedbackQueue({
        xpCoalesceMs = DEFAULT_XP_COALESCE_MS,
        xpTtlMs = DEFAULT_XP_TTL_MS,
        levelTtlMs = DEFAULT_LEVEL_TTL_MS,
        spellTtlMs = DEFAULT_SPELL_TTL_MS,
        bannerTtlMs = DEFAULT_LEVEL_UP_BANNER_TTL_MS,
        maxQueue = MAX_FEEDBACK_QUEUE,
    } = {}) {
        let active = null;
        const queue = [];
        const bannerQueue = createLevelUpBannerQueue({ defaultTtlMs: bannerTtlMs });

        function advance(now = Date.now()) {
            if (active && now >= active.expiresAt) {
                active = null;
            }
            if (!active && queue.length > 0) {
                const next = queue.shift();
                active = {
                    ...next,
                    shownAt: now,
                    expiresAt: now + next.ttlMs,
                };
            }
            return active;
        }

        function enqueue(item, now = Date.now()) {
            advance(now);
            if (!active) {
                active = {
                    ...item,
                    shownAt: now,
                    expiresAt: now + item.ttlMs,
                };
                return active;
            }
            if (queue.length >= maxQueue) {
                // Prioriza nunca descartar level_up ou spell_learned se houver xp comum
                const dropIdx = queue.findIndex((q) => q.kind === 'xp');
                if (dropIdx >= 0) queue.splice(dropIdx, 1);
                else queue.shift();
            }
            queue.push(item);
            return active;
        }

        function pushXp(payload = {}, now = Date.now()) {
            const amount = Math.max(0, Math.round(Number(payload.amount) || 0));
            const leveledUp = Boolean(payload.leveledUp);
            const levelAfter = Number.isFinite(Number(payload.levelAfter ?? payload.level))
                ? Math.max(1, Math.round(Number(payload.levelAfter ?? payload.level)))
                : null;
            const reason = String(payload.reason || '').trim().slice(0, 64);

            advance(now);

            if (amount > 0) {
                // Coalesce com XP ativo se dentro da janela
                if (active && active.kind === 'xp' && (now - active.lastUpdatedAt) <= xpCoalesceMs) {
                    active.amount += amount;
                    active.count += 1;
                    active.lastUpdatedAt = now;
                    active.expiresAt = now + xpTtlMs;
                    active.title = `+${active.amount} XP`;
                    if (reason && active.count === 1) active.subtitle = reason;
                    else if (active.count > 1) active.subtitle = `${active.count} ganhos recentes`;
                } else {
                    const queuedXp = queue.find((q) => q.kind === 'xp');
                    if (queuedXp && (now - queuedXp.lastUpdatedAt) <= xpCoalesceMs) {
                        queuedXp.amount += amount;
                        queuedXp.count += 1;
                        queuedXp.lastUpdatedAt = now;
                        queuedXp.title = `+${queuedXp.amount} XP`;
                        queuedXp.subtitle = `${queuedXp.count} ganhos recentes`;
                    } else {
                        enqueue({
                            kind: 'xp',
                            tone: 'xp',
                            amount,
                            count: 1,
                            title: `+${amount} XP`,
                            subtitle: reason || 'Experiência recebida',
                            lastUpdatedAt: now,
                            ttlMs: xpTtlMs,
                        }, now);
                    }
                }
            }

            if (leveledUp && levelAfter !== null) {
                enqueue({
                    kind: 'level_up',
                    tone: 'gold',
                    level: levelAfter,
                    title: `Nível ${levelAfter} Alcançado`,
                    subtitle: 'Sua jornada em Hogwarts evoluiu',
                    lastUpdatedAt: now,
                    ttlMs: levelTtlMs,
                }, now);
            }

            return advance(now);
        }

        function pushSpellLearned(payload = {}, now = Date.now()) {
            const name = String(payload.name || payload.spellId || 'Novo Feitiço').trim().slice(0, 48);
            const icon = payload.icon ? String(payload.icon) : null;
            return enqueue({
                kind: 'spell_learned',
                tone: 'gold',
                spellId: String(payload.spellId || name),
                icon,
                title: 'Feitiço Aprendido',
                subtitle: name,
                lastUpdatedAt: now,
                ttlMs: spellTtlMs,
            }, now);
        }

        function pushNotice({ kind = 'level_up', tone = 'gold', title = '', subtitle = '', icon = null, ttlMs = levelTtlMs } = {}, now = Date.now()) {
            const cleanTitle = String(title || '').trim().slice(0, 64);
            if (!cleanTitle) return advance(now);
            return enqueue({
                kind: String(kind || 'level_up'),
                tone: tone === 'xp' ? 'xp' : 'gold',
                icon: icon ? String(icon) : null,
                title: cleanTitle,
                subtitle: String(subtitle || '').trim().slice(0, 72),
                lastUpdatedAt: now,
                ttlMs: Math.max(1200, Number(ttlMs) || levelTtlMs),
            }, now);
        }

        function dismissActiveIfKind(kind, now = Date.now()) {
            advance(now);
            if (active && active.kind === kind) {
                active = null;
                return advance(now);
            }
            const idx = queue.findIndex((item) => item.kind === kind);
            if (idx >= 0) queue.splice(idx, 1);
            return active;
        }

        function getActive(now = Date.now()) {
            return advance(now);
        }

        function getPendingCount() {
            return queue.length;
        }

        return {
            pushXp,
            pushSpellLearned,
            pushNotice,
            dismissActiveIfKind,
            getActive,
            getPendingCount,
            pushLevelUpBanner: (payload, now) => bannerQueue.pushLevelUpBanner(payload, now),
            shiftLevelUpBanner: (now) => bannerQueue.shiftLevelUpBanner(now),
            skipLevelUpBanner: (now) => bannerQueue.skipLevelUpBanner(now),
            getActiveLevelUpBanner: (now) => bannerQueue.getActive(now),
            getLevelUpBannerCount: () => bannerQueue.getPendingCount(),
            clearLevelUpBanners: () => bannerQueue.clear(),
        };
    }

    return {
        DEFAULT_COOLDOWN_MS,
        DEFAULT_LEVEL_UP_BANNER_TTL_MS,
        LEVEL_UP_ICONS,
        THRESHOLDS,
        createNeedsAlertTracker,
        createFeedbackQueue,
        createLevelUpBannerQueue,
        normalizeLevelUpBanner,
        evaluateAxisSeverity,
        toPct,
    };
});

