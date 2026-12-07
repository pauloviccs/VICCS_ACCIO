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

function createModifiersController({
    resourceName,
    config,
    zoneManager,
    events,
    getOptApi,
    resolveOnlinePlayer,
    logger,
}) {
    let pvpUnregister = null;
    const disposers = [];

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
        if (config?.featureToggles?.enableZoneModifiers === false) return undefined;
        const casterRules = hit?.casterId ? zoneManager.buildEffectivePlayerRules(hit.casterId) : null;
        const victimRules = hit?.victimId ? zoneManager.buildEffectivePlayerRules(hit.victimId) : null;

        if ((casterRules && casterRules.pvpAllowed === false) || (victimRules && victimRules.pvpAllowed === false)) {
            return { allow: false };
        }
        return undefined;
    }

    function checkSpellAllowed(player, spellName) {
        if (config?.featureToggles?.enableZoneModifiers === false || !player) {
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
        if (config?.featureToggles?.enableZoneModifiers === false || !payload?.playerId) return;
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
            try {
                player.emit('viccs:zones:enforceNoFly', JSON.stringify({ zoneId: payload.zoneId }));
            } catch (_) {}
        }
    }

    function onSpellCast(payload) {
        if (config?.featureToggles?.enableZoneModifiers === false) return;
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
        }

        if (events?.on) {
            const enterHandler = (payload) => onZoneEnter(payload);
            const spellHandler = (payload) => onSpellCast(payload);
            events.on('viccs:zones:enter', enterHandler);
            events.on('hmp:spells:cast', spellHandler);
            events.on('viccs:spells:cast', spellHandler);
            disposers.push(() => {
                events.off?.('viccs:zones:enter', enterHandler);
                events.off?.('hmp:spells:cast', spellHandler);
                events.off?.('viccs:spells:cast', spellHandler);
            });
        }
    }

    function stop() {
        if (typeof pvpUnregister === 'function') {
            try { pvpUnregister(); } catch (_) {}
            pvpUnregister = null;
        }
        for (const dispose of disposers) {
            try { dispose(); } catch (_) {}
        }
        disposers.length = 0;
    }

    return {
        register,
        stop,
        evaluatePvpHit,
        checkSpellAllowed,
        resolveSpellCategory,
        getPlayerModifiers: (playerId) => zoneManager.buildEffectivePlayerRules(playerId),
    };
}

module.exports = { createModifiersController };

