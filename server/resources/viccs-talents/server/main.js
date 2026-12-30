// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Talent Tree Server Entry Point
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const {
    ALLOWED_EFFECT_HOOKS,
    SECTORS,
    TALENT_NODES,
    NODE_MAP,
    TALENT_EDGES,
    validateCatalogIntegrity,
    getCountsBySector,
} = require('./catalog');
const { createDatabase } = require('./database');
const {
    createTalentService,
    computePersonality,
    computeAvailablePoints,
    computeRespecCost,
} = require('./service');

const RESOURCE_NAME = 'viccs-talents';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const Core = Imports.get('hmp-core');
const MySQL = Imports.get('hmp-mysql');
const ViccsCore = Imports.get('viccs-core');
const ViccsUi = Imports.get('viccs-ui');
const logger = Hmp.logger.create(RESOURCE_NAME);

function safeImport(name) {
    try {
        if (ViccsCore?.safeImport) return ViccsCore.safeImport(name);
        return Imports.get(name);
    } catch (_) {
        return null;
    }
}

const Banking = safeImport('hmp-banking');
const Economy = safeImport('viccs-economy');
const Spells = safeImport('viccs-spells');
const Needs = safeImport('viccs-needs');

let config;
try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (err) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${err instanceof Error ? err.message : String(err)}`);
    config = defaultConfig;
}

const database = createDatabase({ mysql: MySQL, logger });
const talentService = createTalentService({
    database,
    config,
    audit: ViccsCore?.audit,
    logger,
});

const actionRateLimiter = Hmp.rateLimit?.create
    ? Hmp.rateLimit.create({ limit: 8, windowMs: 1000 })
    : { allow: () => true };

let ready = false;
const disposers = [];

function resolveActiveCharacter(player) {
    try {
        return Core?.characters?.active?.(player) || null;
    } catch (_) {
        return null;
    }
}

async function resolveCharacterLevel(charId, player = null) {
    const cid = Math.trunc(Number(charId) || 0);
    if (cid <= 0) return 1;
    try {
        if (ViccsCore?.xp?.get) {
            const xpProfile = await ViccsCore.xp.get(cid);
            const lvl = Number(xpProfile?.level);
            if (Number.isFinite(lvl) && lvl >= 1) {
                return Math.min(config.progression?.maxLevel || 60, Math.trunc(lvl));
            }
        }
    } catch (_) {}
    if (player) {
        try {
            const eco = ViccsCore?.ecosystem?.getPlayerBookSnapshot
                ? await ViccsCore.ecosystem.getPlayerBookSnapshot(player)
                : null;
            const lvl = Number(eco?.progression?.level);
            if (Number.isFinite(lvl) && lvl >= 1) {
                return Math.min(config.progression?.maxLevel || 60, Math.trunc(lvl));
            }
        } catch (_) {}
    }
    return 1;
}

async function resolvePlayerGalleons(player) {
    if (!player || !Banking?.accounts?.personal) return null;
    try {
        const acc = await Banking.accounts.personal(player, 'galleons');
        if (acc && Number.isFinite(Number(acc.balance))) {
            return Math.trunc(Number(acc.balance));
        }
    } catch (_) {}
    return null;
}

async function debitPlayerGalleons(player, amount, meta = {}) {
    const cost = Math.max(0, Math.trunc(Number(amount) || 0));
    if (cost <= 0) return { ok: true, balanceAfter: await resolvePlayerGalleons(player) };
    if (!player || !Banking?.accounts?.personal || !Banking?.transactions?.debit) {
        return { ok: false, code: 'banking_unavailable', reason: 'Banco de Gringotts indisponível para cobrança.' };
    }
    try {
        const acc = await Banking.accounts.personal(player, 'galleons');
        const balance = Math.trunc(Number(acc?.balance ?? 0));
        if (!acc || balance < cost) {
            return {
                ok: false,
                code: 'insufficient_galleons',
                reason: `Saldo insuficiente em Gringotts. Necessário: ${cost} Galeões (saldo: ${balance} G).`,
            };
        }
        const reference = `talents:respec:${meta.characterId || player.id}:${Date.now()}`;
        await Banking.transactions.debit(acc, cost, {
            resource: RESOURCE_NAME,
            reference,
            memo: meta.reason || 'Redefinição de talentos',
            actor: player,
        });
        try {
            Events.emit('hmp:banking:changed', { player, playerId: player.id });
        } catch (_) {}
        return { ok: true, balanceAfter: Math.max(0, balance - cost) };
    } catch (err) {
        logger.warn(`Falha ao debitar ${cost}G para respec do player #${player.id}: ${err instanceof Error ? err.message : String(err)}`);
        return { ok: false, code: 'debit_failed', reason: 'Não foi possível concluir o débito em Galeões.' };
    }
}

function applyBroomModifiersDefensive(player, modifiers) {
    if (!player || config.featureToggles?.applyBroomModifiers === false) return false;
    const speedMult = Number(modifiers?.broom?.speedMult ?? 1);
    const tierBonus = Math.trunc(Number(modifiers?.broom?.upgradeTierBonus ?? 0));
    let applied = false;
    try {
        if (typeof player.broom?.setSpeedMultiplier === 'function') {
            player.broom.setSpeedMultiplier(speedMult);
            applied = true;
        }
    } catch (_) {}
    try {
        if (typeof player.broom?.setUpgradeTierBonus === 'function') {
            player.broom.setUpgradeTierBonus(tierBonus);
            applied = true;
        }
    } catch (_) {}
    try {
        player.emit?.('viccs:talents:modifiers', JSON.stringify({
            broom: modifiers?.broom || { speedMult: 1, upgradeTierBonus: 0 },
            spells: modifiers?.spells || {},
            needs: modifiers?.needs || {},
            economy: modifiers?.economy || {},
            xp: modifiers?.xp || {},
        }));
    } catch (_) {}
    return applied;
}

function emitModifiersChanged(player, charId, modifiers) {
    applyBroomModifiersDefensive(player, modifiers);
    try {
        Events.emit('viccs:talents:modifiersChanged', {
            characterId: charId,
            playerId: player?.id ?? null,
            player: player || null,
            modifiers,
        });
    } catch (_) {}
    try {
        ViccsUi?.hub?.notifyBadgeChanged?.(player || charId);
    } catch (_) {}
}

function playFeedbackAudio(player, cue) {
    try {
        ViccsUi?.audioCue?.(player, cue, 1.0);
    } catch (_) {}
}

async function emitStateToPlayer(player, { openPanel = false } = {}) {
    if (!player || player.connected === false) return null;
    const char = resolveActiveCharacter(player);
    if (!char?.id) {
        if (openPanel) {
            ViccsUi?.notify?.(player, {
                title: 'Talentos',
                description: 'Entre com um personagem ativo para abrir a Árvore de Talentos.',
                tone: 'warning',
            });
        }
        return null;
    }
    const level = await resolveCharacterLevel(char.id, player);
    const galleons = await resolvePlayerGalleons(player);
    const state = await talentService.buildClientState(char.id, { level, galleons });
    try {
        player.emit('viccs:talents:state', JSON.stringify(state));
        if (openPanel) {
            player.emit('viccs:talents:open', JSON.stringify({ state }));
        }
    } catch (_) {}
    applyBroomModifiersDefensive(player, state.modifiers);
    return state;
}

async function handleUnlockForPlayer(player, rawPayload) {
    if (!player || player.connected === false) return { ok: false };
    if (!actionRateLimiter.allow(player.id)) {
        return { ok: false, code: 'rate_limited', reason: 'Aguarde um instante antes de tentar novamente.' };
    }
    const char = resolveActiveCharacter(player);
    if (!char?.id) return { ok: false, code: 'no_character', reason: 'Nenhum personagem ativo.' };

    let payload = rawPayload;
    if (typeof rawPayload === 'string') {
        try { payload = JSON.parse(rawPayload || '{}'); } catch (_) { payload = {}; }
    }
    const nodeId = String(payload?.nodeId || '').trim();
    const level = await resolveCharacterLevel(char.id, player);
    const galleons = await resolvePlayerGalleons(player);
    const result = await talentService.unlockNode(char.id, nodeId, { level, galleons });

    playFeedbackAudio(player, result.ok ? 'uiConfirm' : 'denied');
    try {
        player.emit('viccs:talents:feedback', JSON.stringify({
            ok: result.ok,
            action: 'unlock',
            code: result.code || null,
            message: result.ok ? result.message : result.reason,
        }));
    } catch (_) {}
    if (result.ok && result.state) {
        try { player.emit('viccs:talents:state', JSON.stringify(result.state)); } catch (_) {}
        emitModifiersChanged(player, char.id, result.modifiers);
    }
    return result;
}

async function handleRespecForPlayer(player, rawPayload) {
    if (!player || player.connected === false) return { ok: false };
    if (!actionRateLimiter.allow(player.id)) {
        return { ok: false, code: 'rate_limited', reason: 'Aguarde um instante antes de tentar novamente.' };
    }
    const char = resolveActiveCharacter(player);
    if (!char?.id) return { ok: false, code: 'no_character', reason: 'Nenhum personagem ativo.' };

    let payload = rawPayload;
    if (typeof rawPayload === 'string') {
        try { payload = JSON.parse(rawPayload || '{}'); } catch (_) { payload = {}; }
    }
    const paymentCurrency = payload?.currency || payload?.paymentCurrency || 'galleons';
    const level = await resolveCharacterLevel(char.id, player);
    const galleons = await resolvePlayerGalleons(player);
    const result = await talentService.respec(char.id, {
        level,
        paymentCurrency,
        galleons,
        debitGalleons: (cost, meta) => debitPlayerGalleons(player, cost, meta),
    });

    playFeedbackAudio(player, result.ok ? 'uiConfirm' : 'denied');
    try {
        player.emit('viccs:talents:feedback', JSON.stringify({
            ok: result.ok,
            action: 'respec',
            code: result.code || null,
            message: result.ok ? result.message : result.reason,
        }));
    } catch (_) {}
    if (result.ok && result.state) {
        try { player.emit('viccs:talents:state', JSON.stringify(result.state)); } catch (_) {}
        emitModifiersChanged(player, char.id, result.modifiers);
    }
    return result;
}

function registerHubDestination() {
    if (config.featureToggles?.registerHubDestination === false) return;
    if (!ViccsUi?.hub?.registerDestination) return;
    try {
        ViccsUi.hub.registerDestination({
            id: 'talents',
            label: 'Talentos',
            icon: String(config.ui?.hubIcon || 'fw://resources/viccs-talents/ui/assets/hl/talents/UI_T_FG_Talents.png'),
            group: 'progression',
            order: Number(config.ui?.hubOrder) || 55,
            shortcut: 'T',
            description: 'Árvore de Talentos radial (60 pts) e personalidade emergente',
            available: (ctx) => {
                if (config.featureToggles?.enabled === false) {
                    return { ok: false, reason: 'Temporariamente desativado' };
                }
                if (!ctx?.character?.id) {
                    return { ok: false, reason: 'Requer personagem ativo' };
                }
                return { ok: true };
            },
            badge: (ctx) => {
                const cid = Number(ctx?.character?.id || 0);
                const level = Number(ctx?.progression?.level || 1);
                if (!cid || !level) return null;
                const earned = computeAvailablePoints(level, config.progression);
                const cached = talentService.getCachedModifiers(cid);
                if (!cached) return null;
                // Fallback leve síncrono sem bloquear o snapshot do Hub
                const remaining = Math.max(0, earned - 0);
                return ctx?.progression?.talentPointsUnspent ?? (remaining > 0 && level === 1 ? 1 : null);
            },
            action: { type: 'event', target: 'viccs:talents:open' },
            resource: RESOURCE_NAME,
        }, RESOURCE_NAME);
        disposers.push(() => {
            try { ViccsUi?.hub?.unregisterDestination?.('talents', RESOURCE_NAME); } catch (_) {}
        });
    } catch (err) {
        logger.warn(`Não foi possível registrar destino no Hub [ESC]: ${err instanceof Error ? err.message : String(err)}`);
    }
}

function registerCommands() {
    if (config.featureToggles?.registerCommand === false) return;
    if (!Hmp?.command?.createRouter) return;
    const router = Hmp.command.createRouter({ prefix: '[Talentos]', logger });
    const primary = String(config.ui?.command || 'talentos').trim();
    const aliases = Array.isArray(config.ui?.commandAliases) ? config.ui.commandAliases : ['talents'];

    router.register(primary, {
        aliases,
        description: 'Abre a Árvore de Talentos radial (máx. 60 pontos)',
        usage: `/${primary}`,
    }, async ({ player }) => {
        if (!player) return;
        await emitStateToPlayer(player, { openPanel: true });
    });

    Events.on('chatCommand', router.handle);
}

// Eventos internos (Hub / outros resources)
Events.on('viccs:talents:open', (payload) => {
    const player = payload?.player || null;
    if (player && player.connected !== false) {
        void emitStateToPlayer(player, { openPanel: true });
    }
});

Events.on('viccs:talents:unlock', (payload) => {
    const player = payload?.player || null;
    if (player && player.connected !== false) {
        void handleUnlockForPlayer(player, payload);
    }
});

Events.on('viccs:talents:respec', (payload) => {
    const player = payload?.player || null;
    if (player && player.connected !== false) {
        void handleRespecForPlayer(player, payload);
    }
});

// Eventos vindos do client CEF
Events.onClient('viccs:talents:request', (player) => {
    void emitStateToPlayer(player, { openPanel: false });
});
Events.onClient('viccs:talents:unlock', (player, raw) => {
    void handleUnlockForPlayer(player, raw);
});
Events.onClient('viccs:talents:respec', (player, raw) => {
    void handleRespecForPlayer(player, raw);
});

// Sincronização automática ao carregar personagem / subir de nível
Events.on('hmp:character:loaded', (payload) => {
    const player = payload?.session?.player || payload?.player;
    if (player && player.connected !== false) {
        void emitStateToPlayer(player, { openPanel: false });
    }
});

Events.on('viccs:xp:changed', (payload) => {
    const player = payload?.player || null;
    if (player && player.connected !== false && payload?.leveledUp) {
        void emitStateToPlayer(player, { openPanel: false });
        try { ViccsUi?.hub?.notifyBadgeChanged?.(player); } catch (_) {}
    }
});

Events.on('hmp:character:unloading', (payload) => {
    const cid = payload?.character?.id;
    if (cid) talentService.invalidateCharacter(cid);
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    while (disposers.length) {
        const fn = disposers.pop();
        try { fn(); } catch (_) {}
    }
});

const talentsApi = Object.freeze({
    getPlayerModifiers: (charId) => talentService.getPlayerModifiers(charId),
    getCachedModifiers: (charId) => talentService.getCachedModifiers(charId),
    getPlayerState: (charId, opts) => talentService.buildClientState(charId, opts),
    unlockNode: (charId, nodeId, opts) => talentService.unlockNode(charId, nodeId, opts),
    respec: (charId, opts) => talentService.respec(charId, opts),
    computePersonality,
    computeAvailablePoints: (level) => talentService.computeAvailablePoints(level),
    computeRespecCost: (spent) => computeRespecCost(spent, config.respec),
    getCatalog: () => ({
        sectors: SECTORS,
        nodes: TALENT_NODES,
        edges: TALENT_EDGES,
        allowedHooks: ALLOWED_EFFECT_HOOKS,
        countsBySector: getCountsBySector(),
    }),
    openForPlayer: (player) => emitStateToPlayer(player, { openPanel: true }),
});

function status() {
    const integrity = validateCatalogIntegrity();
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        persistent: database.isPersistent(),
        maxTalentPoints: config.progression?.maxTalentPoints || 60,
        nodeCount: TALENT_NODES.length,
        sectorCounts: getCountsBySector(),
        catalogValid: integrity.ok,
        dependencies: {
            banking: Boolean(Banking),
            economy: Boolean(Economy),
            spells: Boolean(Spells),
            needs: Boolean(Needs),
        },
        uptimeMs: Date.now() - startedAt,
    };
}

Exports.register('talents', talentsApi);
Exports.register('status', status);

(async () => {
    try {
        const integrity = validateCatalogIntegrity();
        if (!integrity.ok) {
            logger.error(`Catálogo de talentos inválido: ${integrity.errors.join(' | ')}`);
            return;
        }
        await database.init();
        registerHubDestination();
        registerCommands();
        ready = true;
        ViccsCore.registry?.register?.(RESOURCE_NAME, {
            version: RESOURCE_VERSION,
            priority: 55,
            status,
        });
        const counts = getCountsBySector();
        logger.info(`Inicializado (${TALENT_NODES.length} nós, teto 60 pts, setores=${JSON.stringify(counts)}, db=${database.isPersistent() ? 'mysql' : 'memoria'})`);
    } catch (err) {
        logger.error(`Falha na inicialização: ${err instanceof Error ? err.message : String(err)}`);
    }
})();
