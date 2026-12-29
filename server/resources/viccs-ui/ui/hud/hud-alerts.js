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
    const MAX_FEEDBACK_QUEUE = 4;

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

    function createFeedbackQueue({
        xpCoalesceMs = DEFAULT_XP_COALESCE_MS,
        xpTtlMs = DEFAULT_XP_TTL_MS,
        levelTtlMs = DEFAULT_LEVEL_TTL_MS,
        spellTtlMs = DEFAULT_SPELL_TTL_MS,
        maxQueue = MAX_FEEDBACK_QUEUE,
    } = {}) {
        let active = null;
        const queue = [];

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

        function getActive(now = Date.now()) {
            return advance(now);
        }

        function getPendingCount() {
            return queue.length;
        }

        return {
            pushXp,
            pushSpellLearned,
            getActive,
            getPendingCount,
        };
    }

    return {
        DEFAULT_COOLDOWN_MS,
        THRESHOLDS,
        createNeedsAlertTracker,
        createFeedbackQueue,
        evaluateAxisSeverity,
        toPct,
    };
});

