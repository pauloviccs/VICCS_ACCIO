// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Area Modifiers)
// Arquivo: server/modifiers.js
// Descrição: Aplica regras de área (PvP, categorias de feitiços
//            bloqueadas, voo de vassoura, casas e multiplicador de mana).
// ═══════════════════════════════════════════════════════════════

'use strict';

const FALLBACK_SPELL_CATEGORIES = Object.freeze({
    levioso: 'control',
    arrestomomentum: 'control',
    glacius: 'control',
    transformation: 'transfiguration',
    accio: 'force',
    depulso: 'force',
    descendo: 'force',
    flipendo: 'force',
    confringo: 'damage',
    diffindo: 'damage',
    expelliarmus: 'damage',
    bombarda: 'damage',
    incendio: 'damage',
    expulso: 'damage',
    firestorm: 'damage',
    reparo: 'utility',
    lumos: 'utility',
    disillusionment: 'utility',
    wingardium: 'utility',
    revelio: 'utility',
    alohomora: 'utility',
    protego: 'utility',
    avadakedavra: 'unforgivable',
    crucio: 'unforgivable',
    imperius: 'unforgivable',
});

const NO_FLY_REPEAT_COOLDOWN_MS = 1500;
const NO_FLY_REPORT_COOLDOWN_MS = 2000;
const NO_FLY_NOTIFY_COOLDOWN_MS = 3000;
const ALLOWED_NO_FLY_REPORT_ACTIONS = new Set([
    'ground_entry',
    'safe_landing_started',
    'safe_landing_completed',
    'deferred_no_ground',
    'degraded_no_ground',
    'warn_only_no_protection',
]);
const NO_FLY_DEFAULTS = Object.freeze({
    groundThresholdCm: 250,
    landOffsetCm: 95,
    descentCmPerSec: 1200,
    maxLandingMs: 10000,
    retryIntervalMs: 2000,
    maxRetries: 3,
});

function parseJsonSafe(raw, fallback = {}) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw || '{}');
    } catch (_) {
        return fallback;
    }
}

function createModifiersController({
    resourceName,
    config,
    zoneManager,
    events,
    getOptApi,
    resolveOnlinePlayer,
    pvpGlobal = undefined,
    logger,
}) {
    let pvpUnregister = null;
    let globalPvpUnregister = null;
    let currentConfig = config && typeof config === 'object' ? config : {};
    const disposers = [];
    const noFlyLastSent = new Map();
    const noFlyActivePlayers = new Set();
    const noFlyLastReported = new Map();
    const noFlyLastNotified = new Map();

    function getPvpConfig() {
        const raw = currentConfig?.pvp && typeof currentConfig.pvp === 'object' ? currentConfig.pvp : {};
        const decision = String(raw.defaultDecision || 'allow').toLowerCase() === 'deny' ? 'deny' : 'allow';
        const multRaw = Number(raw.globalDamageMultiplier);
        const globalDamageMultiplier = Number.isFinite(multRaw)
            ? Math.max(0.1, Math.min(3.0, multRaw))
            : 1.0;
        return {
            defaultDecision: decision,
            lethalMode: raw.lethalMode === true,
            openWorldAllowed: raw.openWorldAllowed !== false,
            globalDamageMultiplier,
        };
    }

    function getHostPvp() {
        return pvpGlobal !== undefined ? pvpGlobal : (typeof Pvp !== 'undefined' ? Pvp : null);
    }

    function applyPvpMode() {
        const pvpCfg = getPvpConfig();
        const pvp = getOptApi?.('hmp-pvp');
        const hostPvp = getHostPvp();
        const openWorldActive = pvpCfg.openWorldAllowed !== false && pvpCfg.defaultDecision !== 'deny';
        let changed = false;

        if (openWorldActive) {
            // IMPORTANTE: Em hmp-pvp, mode.setLethal(false) executa Pvp.configure({ who: 'none' }),
            // o que desliga completamente o PvP global configurado pelo downedService (who:'everyone', defeat:'kneel').
            // Portanto, com mundo aberto ativo:
            //  - lethalMode === false: garante PvP global não-letal (kneel) e NÃO chama setLethal(false).
            //  - lethalMode === true: habilita modo letal em hmp-pvp e defeat:'death'.
            const desired = pvpCfg.lethalMode
                ? { who: 'everyone', defeat: 'death', aim: 'skillshot', curses: 'crosshair' }
                : { who: 'everyone', defeat: 'kneel', kneelHp: 1, kneelSeconds: 0, aim: 'skillshot', curses: 'crosshair' };

            if (typeof hostPvp?.configure === 'function') {
                const current = typeof hostPvp.getRules === 'function' ? hostPvp.getRules() : null;
                const matches = current
                    && current.who === desired.who
                    && current.defeat === desired.defeat
                    && current.aim === desired.aim
                    && current.curses === desired.curses
                    && (desired.kneelHp === undefined || current.kneelHp === desired.kneelHp)
                    && (desired.kneelSeconds === undefined || current.kneelSeconds === desired.kneelSeconds);
                if (!matches) {
                    try {
                        hostPvp.configure(desired);
                        changed = true;
                    } catch (error) {
                        logger?.warn?.(`Não foi possível aplicar Pvp.configure(${JSON.stringify(desired)}): ${error instanceof Error ? error.message : String(error)}`);
                    }
                }
            }

            if (pvpCfg.lethalMode && typeof pvp?.mode?.setLethal === 'function') {
                try {
                    changed = Boolean(pvp.mode.setLethal(true, {
                        resource: resourceName,
                        reason: 'viccs-zones-manifest-lethal',
                    })) || changed;
                } catch (error) {
                    logger?.warn?.(`Não foi possível aplicar hmp-pvp.mode.setLethal(true): ${error instanceof Error ? error.message : String(error)}`);
                }
            }
            return changed;
        }

        // openWorldAllowed === false ou defaultDecision === 'deny': restringe para duelos/consentimento
        if (typeof pvp?.mode?.setLethal === 'function') {
            try {
                changed = Boolean(pvp.mode.setLethal(false, {
                    resource: resourceName,
                    reason: 'viccs-zones-manifest-restricted',
                })) || changed;
            } catch (error) {
                logger?.warn?.(`Não foi possível aplicar hmp-pvp.mode.setLethal(false): ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        if (typeof hostPvp?.configure === 'function') {
            const current = typeof hostPvp.getRules === 'function' ? hostPvp.getRules() : null;
            if (!current || current.who === 'everyone') {
                try {
                    hostPvp.configure({ who: 'none' });
                    changed = true;
                } catch (error) {
                    logger?.warn?.(`Não foi possível aplicar Pvp.configure({ who: 'none' }): ${error instanceof Error ? error.message : String(error)}`);
                }
            }
        }
        return changed;
    }

    function resolveSpellCategory(spellName) {
        const clean = String(spellName || '').trim().toLowerCase();
        if (!clean) return null;

        try {
            const viccsSpells = getOptApi?.('viccs-spells');
            const catalog = viccsSpells?.spells?.getCatalog?.();
            if (Array.isArray(catalog)) {
                const match = catalog.find(
                    (s) => String(s?.id || '').toLowerCase() === clean || String(s?.name || '').toLowerCase() === clean,
                );
                if (match?.category) return String(match.category).toLowerCase();
            }
        } catch (_) {}

        return FALLBACK_SPELL_CATEGORIES[clean] || null;
    }

    function evaluatePvpHit(hit) {
        if (currentConfig?.featureToggles?.enableZoneModifiers === false) return undefined;
        const casterRules = hit?.casterId ? zoneManager.buildEffectivePlayerRules(hit.casterId) : null;
        const victimRules = hit?.victimId ? zoneManager.buildEffectivePlayerRules(hit.victimId) : null;

        if ((casterRules && casterRules.pvpAllowed === false) || (victimRules && victimRules.pvpAllowed === false)) {
            return { allow: false };
        }
        return undefined;
    }

    function evaluateGlobalPvpHit(hit) {
        if (currentConfig?.featureToggles?.enableZoneModifiers === false) return undefined;
        const pvpCfg = getPvpConfig();
        if (pvpCfg.openWorldAllowed === false || pvpCfg.defaultDecision === 'deny') {
            return { allow: false };
        }
        if (Math.abs(pvpCfg.globalDamageMultiplier - 1.0) > 1e-6) {
            const baseDamage = Number(hit?.damage);
            if (Number.isFinite(baseDamage) && baseDamage > 0) {
                return {
                    allow: true,
                    damage: Math.max(0, Math.round(baseDamage * pvpCfg.globalDamageMultiplier * 100) / 100),
                };
            }
        }
        return undefined;
    }

    function reloadConfig(nextConfig) {
        if (nextConfig && typeof nextConfig === 'object') {
            currentConfig = nextConfig;
            applyPvpMode();
        }
        return getPvpConfig();
    }

    function checkSpellAllowed(player, spellName) {
        if (currentConfig?.featureToggles?.enableZoneModifiers === false || !player) {
            return { allowed: true };
        }
        const rules = zoneManager.buildEffectivePlayerRules(player.id);
        if (!rules.blockedSpellCategories.length) {
            return { allowed: true };
        }
        const cat = resolveSpellCategory(spellName);
        if (cat && rules.blockedSpellCategories.includes(cat)) {
            return {
                allowed: false,
                category: cat,
                reason: `Feitiços da categoria '${cat}' estão bloqueados nesta zona.`,
            };
        }
        return { allowed: true };
    }

    function resolvePlayerHouse(player) {
        try {
            if (player?.house) return String(player.house).trim().toLowerCase();
        } catch (_) {}
        try {
            const housesApi = getOptApi?.('hmp-houses');
            const membership = housesApi?.membership?.getSync?.(player);
            if (membership?.house) return String(membership.house).trim().toLowerCase();
        } catch (_) {}
        return null;
    }

    function onZoneEnter(payload) {
        if (currentConfig?.featureToggles?.enableZoneModifiers === false || !payload?.playerId) return;
        const player = resolveOnlinePlayer?.(payload.playerId);
        if (!player) return;

        const rules = payload.rules || {};
        const viccsUi = getOptApi?.('viccs-ui');

        if (Array.isArray(rules.allowedHouses) && rules.allowedHouses.length > 0) {
            const playerHouse = resolvePlayerHouse(player);
            const allowed = playerHouse && rules.allowedHouses.map((h) => String(h).toLowerCase()).includes(playerHouse);
            if (!allowed) {
                viccsUi?.notify?.(player, {
                    title: 'Área Restrita de Casa',
                    description: `Esta área (${payload.label || payload.zoneId}) é reservada para casas específicas.`,
                    tone: 'warning',
                    duration: 4500,
                });
                events?.emit?.('viccs:zones:houseRestrictionTriggered', {
                    playerId: player.id,
                    zoneId: payload.zoneId,
                    playerHouse,
                    allowedHouses: rules.allowedHouses,
                });
            }
        }

        if (rules.allowBroomFlight === false) {
            const now = Date.now();
            const key = `${player.id}:${payload.zoneId}`;
            const prev = noFlyLastSent.get(key) || 0;
            if ((now - prev) >= NO_FLY_REPEAT_COOLDOWN_MS) {
                noFlyLastSent.set(key, now);
                noFlyActivePlayers.add(player.id);
                const noFlyPayload = {
                    zoneId: payload.zoneId,
                    label: payload.label || payload.zoneId,
                    reason: 'zone_no_fly',
                    ...NO_FLY_DEFAULTS,
                };
                try {
                    player.emit('viccs:zones:enforceNoFly', JSON.stringify(noFlyPayload));
                    logger?.info?.(`no-fly aplicado para player=${player.id} zona=${payload.zoneId}`);
                    events?.emit?.('viccs:zones:noFlyEnforced', {
                        playerId: player.id,
                        zoneId: payload.zoneId,
                        label: noFlyPayload.label,
                    });
                } catch (err) {
                    logger?.warn?.(`Falha ao enviar enforceNoFly para player=${player.id} zona=${payload.zoneId}: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        }
    }

    function onZoneExit(payload) {
        if (!payload?.playerId) return;
        const pid = payload.playerId;
        noFlyLastSent.delete(`${pid}:${payload.zoneId}`);
        if (!noFlyActivePlayers.has(pid)) return;

        const effective = zoneManager.buildEffectivePlayerRules(pid);
        if (effective.allowBroomFlight === false) return;

        noFlyActivePlayers.delete(pid);
        const player = resolveOnlinePlayer?.(pid);
        if (player && player.connected !== false) {
            try {
                player.emit('viccs:zones:releaseNoFly', JSON.stringify({ zoneId: payload.zoneId }));
            } catch (_) {}
        }
        logger?.info?.(`no-fly liberado para player=${pid} ao sair de zona=${payload.zoneId}`);
        events?.emit?.('viccs:zones:noFlyReleased', {
            playerId: pid,
            zoneId: payload.zoneId,
        });
    }

    function notifyNoFlyPlayer(player, payload) {
        const now = Date.now();
        const prev = noFlyLastNotified.get(player.id) || 0;
        if ((now - prev) < NO_FLY_NOTIFY_COOLDOWN_MS) return;
        const viccsUi = getOptApi?.('viccs-ui');
        if (!viccsUi?.notify) return;
        noFlyLastNotified.set(player.id, now);
        viccsUi.notify(player, payload);
    }

    function onNoFlyReport(player, raw) {
        if (!player || player.connected === false) return;
        const data = parseJsonSafe(raw, {});
        const action = String(data.action || '').trim();
        if (!action || !ALLOWED_NO_FLY_REPORT_ACTIONS.has(action)) return;

        const now = Date.now();
        const reportKey = `${player.id}:${action}`;
        const prevReport = noFlyLastReported.get(reportKey) || 0;
        if ((now - prevReport) < NO_FLY_REPORT_COOLDOWN_MS) return;
        noFlyLastReported.set(reportKey, now);

        const zoneId = String(data.zoneId || '').trim();
        const label = String(data.label || zoneId || 'zona restrita').trim();
        const aglCm = Number.isFinite(Number(data.aglCm)) ? Number(data.aglCm) : null;
        const timedOut = data.timedOut === true;
        const reason = String(data.reason || '').trim();

        const isWarn = timedOut || action === 'deferred_no_ground' || action === 'degraded_no_ground' || action === 'warn_only_no_protection';
        const logFn = isWarn ? logger?.warn : logger?.info;
        logFn?.(`no-fly report player=${player.id} zona=${zoneId} action=${action}${aglCm !== null ? ` agl=${aglCm}cm` : ''}${reason ? ` reason=${reason}` : ''}${timedOut ? ' timedOut=true' : ''}`);

        events?.emit?.('viccs:zones:noFlyReport', {
            playerId: player.id,
            zoneId,
            label,
            action,
            aglCm,
            timedOut,
            reason,
        });

        if (action === 'safe_landing_started') {
            notifyNoFlyPlayer(player, {
                title: 'Voo Proibido Nesta Área',
                description: `Pousando com segurança em ${label}.`,
                tone: 'warning',
                duration: 3800,
            });
        } else if (action === 'safe_landing_completed') {
            notifyNoFlyPlayer(player, {
                title: 'Voo Desativado',
                description: timedOut
                    ? `Pouso de emergência encerrado em ${label}.`
                    : `Pouso seguro concluído em ${label}.`,
                tone: timedOut ? 'warning' : 'info',
                duration: 3200,
            });
        } else if (action === 'deferred_no_ground' || action === 'degraded_no_ground' || action === 'warn_only_no_protection') {
            notifyNoFlyPlayer(player, {
                title: 'Voo Proibido Nesta Área',
                description: `Pouse manualmente em local seguro em ${label}.`,
                tone: 'warning',
                duration: 4200,
            });
        }
    }

    function clearNoFlyPlayer(playerOrId) {
        const pid = typeof playerOrId === 'object' ? playerOrId?.id : playerOrId;
        if (pid === undefined || pid === null) return;
        const prefix = `${pid}:`;
        for (const key of Array.from(noFlyLastSent.keys())) {
            if (key.startsWith(prefix)) noFlyLastSent.delete(key);
        }
        for (const key of Array.from(noFlyLastReported.keys())) {
            if (key.startsWith(prefix)) noFlyLastReported.delete(key);
        }
        noFlyActivePlayers.delete(pid);
        noFlyLastNotified.delete(pid);
    }

    function onSpellCast(payload) {
        if (currentConfig?.featureToggles?.enableZoneModifiers === false) return;
        const player = payload?.player || resolveOnlinePlayer?.(payload?.playerId);
        if (!player || player.connected === false) return;

        const spellName = String(payload?.spell || payload?.name || '').trim();
        if (!spellName) return;

        const verdict = checkSpellAllowed(player, spellName);
        if (!verdict.allowed) {
            try {
                player.emit('viccs:spells:forceStop', JSON.stringify({ spellId: spellName, reason: 'zone_blocked' }));
            } catch (_) {}
            const viccsUi = getOptApi?.('viccs-ui');
            viccsUi?.notify?.(player, {
                title: 'Magia Restrita na Zona',
                description: verdict.reason,
                tone: 'warning',
                duration: 3200,
            });
            events?.emit?.('viccs:zones:spellBlocked', {
                playerId: player.id,
                spell: spellName,
                category: verdict.category,
            });
        }
    }

    function register() {
        const pvp = getOptApi?.('hmp-pvp');
        if (pvp?.policy?.register) {
            try {
                pvpUnregister = pvp.policy.register({
                    id: `${resourceName}:pvp-guard`,
                    resource: resourceName,
                    priority: 90,
                    decide: evaluatePvpHit,
                });
            } catch (error) {
                logger?.warn?.(`Não foi possível registrar regra PvP em hmp-pvp: ${error instanceof Error ? error.message : String(error)}`);
            }
            try {
                globalPvpUnregister = pvp.policy.register({
                    id: `${resourceName}:global-pvp`,
                    resource: resourceName,
                    priority: 10,
                    decide: evaluateGlobalPvpHit,
                });
            } catch (error) {
                logger?.warn?.(`Não foi possível registrar regra global PvP em hmp-pvp: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        applyPvpMode();

        if (events?.on) {
            const enterHandler = (payload) => onZoneEnter(payload);
            const exitHandler = (payload) => onZoneExit(payload);
            const spellHandler = (payload) => onSpellCast(payload);
            const disconnectHandler = (player) => clearNoFlyPlayer(player);
            events.on('viccs:zones:enter', enterHandler);
            events.on('viccs:zones:exit', exitHandler);
            events.on('hmp:spells:cast', spellHandler);
            events.on('viccs:spells:cast', spellHandler);
            events.on('playerDisconnect', disconnectHandler);
            disposers.push(() => {
                events.off?.('viccs:zones:enter', enterHandler);
                events.off?.('viccs:zones:exit', exitHandler);
                events.off?.('hmp:spells:cast', spellHandler);
                events.off?.('viccs:spells:cast', spellHandler);
                events.off?.('playerDisconnect', disconnectHandler);
            });
        }

        if (typeof events?.onClient === 'function') {
            const noFlyReportHandler = (player, raw) => onNoFlyReport(player, raw);
            events.onClient('viccs:zones:noFlyReport', noFlyReportHandler);
            disposers.push(() => {
                events.offClient?.('viccs:zones:noFlyReport', noFlyReportHandler);
            });
        }
    }

    function stop() {
        if (typeof pvpUnregister === 'function') {
            try { pvpUnregister(); } catch (_) {}
            pvpUnregister = null;
        }
        if (typeof globalPvpUnregister === 'function') {
            try { globalPvpUnregister(); } catch (_) {}
            globalPvpUnregister = null;
        }
        for (const dispose of disposers) {
            try { dispose(); } catch (_) {}
        }
        disposers.length = 0;
        noFlyLastSent.clear();
        noFlyActivePlayers.clear();
        noFlyLastReported.clear();
        noFlyLastNotified.clear();
    }

    return {
        register,
        stop,
        evaluatePvpHit,
        evaluateGlobalPvpHit,
        applyPvpMode,
        getPvpConfig,
        reloadConfig,
        checkSpellAllowed,
        resolveSpellCategory,
        getPlayerModifiers: (playerId) => zoneManager.buildEffectivePlayerRules(playerId),
    };
}

module.exports = { createModifiersController };

