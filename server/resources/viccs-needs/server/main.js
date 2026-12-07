// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Character Needs & Mana Server Entry Point
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const {
    clampStat,
    createDefaultNeedsState,
    normalizeNeedsRow,
    applyNeedsTick,
    applyConsumableEffects,
    evaluateNeedsWarnings,
    tryConsumeMana,
    tryDrainMana,
    buildNeedsHudPayload,
} = require('./service');
const { createDatabase } = require('./database');

const RESOURCE_NAME = 'viccs-needs';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const Inventory = Imports.get('hmp-inventory');
const ViccsCore = Imports.get('viccs-core');
const ViccsUi = Imports.get('viccs-ui');
const ViccsEconomy = ViccsCore.safeImport ? ViccsCore.safeImport('viccs-economy') : Imports.get('viccs-economy');
const logger = Hmp.logger.create(RESOURCE_NAME);

let config;
try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (error) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}
try {
    if (ViccsEconomy?.catalog?.applyToNeedsConfig) {
        config = ViccsEconomy.catalog.applyToNeedsConfig(config);
    }
} catch (error) {
    logger.warn(`Erro ao aplicar viccs-economy em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
}

const database = createDatabase({ mysql: MySQL, logger });
const activeByCharacter = new Map();
const playerByCharacter = new Map();
const lastCriticalAlertAt = new Map();
const manaRegenPausedChars = new Set();
const lastDrainSaveAt = new Map();
let ready = false;
let decayTimer = null;
let manaTimer = null;

function getPvpApi() {
    return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('hmp-pvp') : ViccsCore.safeImport('hmp-pvp');
}

function resolveOnlinePlayer(playerOrId) {
    if (playerOrId && typeof playerOrId === 'object' && 'id' in playerOrId) {
        return playerOrId;
    }
    const id = Number(playerOrId);
    if (!Number.isSafeInteger(id) || id <= 0 || typeof PlayerManager === 'undefined') return null;
    if (typeof PlayerManager.getById === 'function') {
        const direct = PlayerManager.getById(id);
        if (direct) return direct;
    }
    if (typeof PlayerManager.getAll === 'function') {
        const all = PlayerManager.getAll();
        if (Array.isArray(all)) return all.find((p) => Number(p?.id) === id) || null;
    }
    return null;
}

function syncNeedsToPlayer(player, state) {
    if (!player || player.connected === false || !state) return;
    const pvp = getPvpApi();
    const vitals = pvp?.vitals ? pvp.vitals(player.id) : null;
    const payload = buildNeedsHudPayload(state, vitals, config.vitals || {});
    if (!payload) return;

    try {
        player.emit('viccs:needs:state', JSON.stringify(payload));
    } catch (_) {}

    try {
        Events.emit('viccs:needs:updated', {
            playerId: player.id,
            characterId: state.characterId,
            needs: payload,
        });
    } catch (_) {}

    if (config.featureToggles?.notifyCritical !== false) {
        const warn = evaluateNeedsWarnings(state, config.vitals || {});
        const now = Date.now();
        const cooldown = Math.max(15000, Number(config.vitals?.criticalNotifyCooldownMs) || 120000);
        const prevAlert = lastCriticalAlertAt.get(state.characterId) || 0;
        if ((warn.hungerCritical || warn.thirstCritical) && (now - prevAlert) >= cooldown) {
            lastCriticalAlertAt.set(state.characterId, now);
            const msgs = [];
            if (warn.hungerCritical) msgs.push('Fome crítica');
            if (warn.thirstCritical) msgs.push('Sede crítica');
            ViccsUi?.notify?.(player, {
                title: 'Atenção ao Bem-Estar',
                description: `${msgs.join(' e ')}. Procure alimento ou bebida no seu baú ou nas lojas.`,
                tone: 'warning',
                duration: 5000,
            });
        }
    }
}

async function ensurePlayerNeeds(player, characterId) {
    const charId = Number(characterId);
    if (!Number.isSafeInteger(charId) || charId <= 0) return null;
    playerByCharacter.set(charId, player?.id || null);

    if (activeByCharacter.has(charId)) {
        return activeByCharacter.get(charId);
    }

    const row = await database.loadNeeds(charId);
    const state = normalizeNeedsRow(charId, row, config.vitals || {});
    if (!row) {
        await database.saveNeeds(state);
    }
    activeByCharacter.set(charId, state);
    return state;
}

function registerConsumableItems() {
    if (config.featureToggles?.registerConsumables === false || !Inventory?.items?.register) return;
    const list = Array.isArray(config.consumables) ? config.consumables : [];
    for (const def of list) {
        if (!def?.name) continue;
        try {
            Inventory.items.register({
                name: String(def.name),
                label: String(def.label || def.name),
                description: String(def.description || ''),
                icon: String(def.icon || ''),
                category: String(def.category || 'Alimentos'),
                kind: 'item',
                weight: Number(def.weight) || 0.25,
                maxStack: Math.max(1, Number(def.maxStack) || 10),
                referenceValue: Number(def.referenceValue) || 5,
                usable: true,
                consumable: true,
                resource: RESOURCE_NAME,
                async use(ctx) {
                    const p = ctx?.player;
                    const charId = Number(ctx?.character?.id || Core.characters?.active?.(p)?.id || 0);
                    if (!p || !charId) {
                        ctx.cancelled = true;
                        ctx.consume = false;
                        return;
                    }
                    const current = await ensurePlayerNeeds(p, charId);
                    const applied = applyConsumableEffects(current, def, config.vitals || {});
                    if (!applied.ok) {
                        ctx.cancelled = true;
                        ctx.consume = false;
                        return;
                    }
                    activeByCharacter.set(charId, applied.state);
                    await database.saveNeeds(applied.state);
                    syncNeedsToPlayer(p, applied.state);
                    ctx.consume = true;

                    const parts = [];
                    if (applied.deltas.hunger > 0) parts.push(`+${Math.round(applied.deltas.hunger)} Fome`);
                    if (applied.deltas.thirst > 0) parts.push(`+${Math.round(applied.deltas.thirst)} Sede`);
                    if (applied.deltas.mana > 0) parts.push(`+${Math.round(applied.deltas.mana)} Mana`);
                    ViccsUi?.audioCue?.(p, 'uiClick', 1.2);
                    ViccsUi?.notify?.(p, {
                        title: def.label || 'Consumido',
                        description: parts.length ? parts.join(' · ') : 'Consumo registrado.',
                        tone: 'success',
                        duration: 3200,
                    });
                },
            });
        } catch (error) {
            logger.warn(`Erro ao registrar consumível '${def.name}': ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}

async function runDecayTick({ decayNeeds = true, regenMana = false } = {}) {
    if (!ready || config.featureToggles?.enabled === false) return;
    for (const [charId, current] of activeByCharacter.entries()) {
        const playerId = playerByCharacter.get(charId);
        const player = playerId ? resolveOnlinePlayer(playerId) : null;
        if (!player || player.connected === false) continue;

        const pauseMana = regenMana && manaRegenPausedChars.has(charId);
        const next = applyNeedsTick(current, config.vitals || {}, {
            decayNeeds: decayNeeds && config.featureToggles?.decayEnabled !== false,
            regenMana: regenMana && !pauseMana && config.featureToggles?.manaEnabled !== false,
        });
        if (!next) continue;
        activeByCharacter.set(charId, next);
        if (decayNeeds) {
            void database.saveNeeds(next).catch(() => {});
        }
        syncNeedsToPlayer(player, next);
    }
}

const needsApi = Object.freeze({
    async get(playerOrCharId) {
        const isObj = playerOrCharId && typeof playerOrCharId === 'object';
        const player = isObj ? playerOrCharId : null;
        const charId = isObj ? Number(Core.characters?.active?.(player)?.id || 0) : Number(playerOrCharId);
        if (!charId) return null;
        const state = await ensurePlayerNeeds(player, charId);
        const pvp = getPvpApi();
        const vitals = player && pvp?.vitals ? pvp.vitals(player.id) : null;
        return buildNeedsHudPayload(state, vitals, config.vitals || {});
    },
    async consumeMana(player, amount) {
        if (!player || config.featureToggles?.manaEnabled === false) return { ok: true, spent: 0, remaining: 100, depleted: false };
        const char = Core.characters?.active?.(player);
        if (!char?.id) return { ok: false, reason: 'Nenhum personagem ativo.' };
        const state = await ensurePlayerNeeds(player, char.id);
        const res = tryConsumeMana(state, amount);
        if (!res.ok) return res;
        activeByCharacter.set(char.id, res.state);
        void database.saveNeeds(res.state).catch(() => {});
        syncNeedsToPlayer(player, res.state);
        return res;
    },
    async drainMana(player, amount) {
        if (!player || config.featureToggles?.manaEnabled === false) return { ok: true, spent: 0, remaining: 100, depleted: false };
        const char = Core.characters?.active?.(player);
        if (!char?.id) return { ok: false, reason: 'Nenhum personagem ativo.', spent: 0, remaining: 0, depleted: true };
        const state = await ensurePlayerNeeds(player, char.id);
        const res = tryDrainMana(state, amount);
        if (res.state) {
            activeByCharacter.set(char.id, res.state);
            const now = Date.now();
            const lastSave = lastDrainSaveAt.get(char.id) || 0;
            if (res.depleted || (now - lastSave) >= 4000) {
                lastDrainSaveAt.set(char.id, now);
                void database.saveNeeds(res.state).catch(() => {});
            }
            syncNeedsToPlayer(player, res.state);
        }
        return res;
    },
    setManaRegenPaused(playerOrCharId, paused) {
        const isObj = playerOrCharId && typeof playerOrCharId === 'object';
        const charId = isObj ? Number(Core.characters?.active?.(playerOrCharId)?.id || 0) : Number(playerOrCharId);
        if (!charId) return false;
        if (paused) manaRegenPausedChars.add(charId);
        else manaRegenPausedChars.delete(charId);
        return true;
    },
    async restoreAll(player) {
        if (!player) return false;
        const char = Core.characters?.active?.(player);
        if (!char?.id) return false;
        const fresh = createDefaultNeedsState(char.id, config.vitals || {});
        activeByCharacter.set(char.id, fresh);
        await database.saveNeeds(fresh);
        syncNeedsToPlayer(player, fresh);
        return true;
    },
    async resetCharacterProgress(characterId) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return false;
        activeByCharacter.delete(numericId);
        playerByCharacter.delete(numericId);
        await database.deleteNeeds(numericId);
        return true;
    },
    listConsumables() {
        return Array.isArray(config.consumables) ? config.consumables.map((c) => ({ ...c })) : [];
    },
});

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        trackedCharacters: activeByCharacter.size,
        consumablesCount: Array.isArray(config.consumables) ? config.consumables.length : 0,
        uptimeMs: Date.now() - startedAt,
    };
}

Exports.register('needs', needsApi);
Exports.register('status', status);

Events.on('hmp:character:loaded', (payload) => {
    const player = payload?.session?.player;
    const char = payload?.character;
    if (!player || !char?.id) return;
    void ensurePlayerNeeds(player, char.id).then((state) => {
        if (state) syncNeedsToPlayer(player, state);
    }).catch((err) => {
        logger.warn(`Erro ao carregar necessidades do char #${char.id}: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('hmp:character:unloading', (payload) => {
    const charId = Number(payload?.character?.id || 0);
    if (!charId) return;
    const state = activeByCharacter.get(charId);
    if (state) {
        void database.saveNeeds(state).catch(() => {});
    }
    activeByCharacter.delete(charId);
    playerByCharacter.delete(charId);
    manaRegenPausedChars.delete(charId);
    lastDrainSaveAt.delete(charId);
});

Events.on('playerDisconnect', (player) => {
    if (!player) return;
    for (const [charId, pid] of playerByCharacter.entries()) {
        if (pid === player.id) {
            const state = activeByCharacter.get(charId);
            if (state) void database.saveNeeds(state).catch(() => {});
            activeByCharacter.delete(charId);
            playerByCharacter.delete(charId);
            manaRegenPausedChars.delete(charId);
            lastDrainSaveAt.delete(charId);
        }
    }
});

Events.on('viccs:needs:restoreAll', (payload) => {
    const player = payload?.player || resolveOnlinePlayer(payload?.playerId);
    if (player) {
        void needsApi.restoreAll(player);
    }
});

Events.on('viccs:characters:resetCreationCleanup', (payload) => {
    const charId = Number(payload?.characterId || 0);
    if (charId > 0) {
        void needsApi.resetCharacterProgress(charId).catch(() => {});
    }
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (decayTimer) clearInterval(decayTimer);
    if (manaTimer) clearInterval(manaTimer);
    decayTimer = null;
    manaTimer = null;
    for (const state of activeByCharacter.values()) {
        void database.saveNeeds(state).catch(() => {});
    }
});

(async function bootstrap() {
    try {
        registerConsumableItems();
        await database.init();
        const decayMs = Math.max(10000, Number(config.vitals?.decayIntervalMs) || 60000);
        const manaMs = Math.max(1500, Number(config.vitals?.manaRegenIntervalMs) || 5000);
        decayTimer = setInterval(() => void runDecayTick({ decayNeeds: true, regenMana: false }), decayMs);
        manaTimer = setInterval(() => void runDecayTick({ decayNeeds: false, regenMana: true }), manaMs);

        ready = true;
        ViccsCore.registry?.register?.(RESOURCE_NAME, { version: RESOURCE_VERSION, priority: 42, status });
        logger.info(`Inicializado com sucesso (${Array.isArray(config.consumables) ? config.consumables.length : 0} consumíveis)`);
    } catch (error) {
        logger.error(`Falha na inicialização: ${error instanceof Error ? error.message : String(error)}`);
    }
})();

