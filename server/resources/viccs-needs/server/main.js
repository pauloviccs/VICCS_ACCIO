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
    computeManaRegenMultiplier,
    computeStarvationHealthDelta,
    resolvePlayerHealthSnapshot,
    isPlayerInvulnerableState,
    resolveEffectiveStarvationHp,
    evaluateStarvationStep,
    absorbDamageWithShield,
    applyNeedsTick,
    applyConsumableEffects,
    evaluateNeedsWarnings,
    tryConsumeMana,
    tryDrainMana,
    tryRefundMana,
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
const starvationTrackerByChar = new Map();
const starvationRecoveryPausedChars = new Set();
const lastStarvationSetHpByChar = new Map();
const lastStarvationDiagWarnAt = new Map();
const lastShieldNotifyAt = new Map();
const lastObservedHpByChar = new Map();
const manaLockByChar = new Set();
let ready = false;
let decayTimer = null;
let manaTimer = null;
let starvationTimer = null;
let hpMonitorTimer = null;
let pvpShieldUnregister = null;

function getPvpApi() {
    return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('hmp-pvp') : ViccsCore.safeImport('hmp-pvp');
}

function getZonesApi() {
    return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('viccs-zones') : ViccsCore.safeImport('viccs-zones');
}

function getAdminApi() {
    return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi('viccs-admin') : ViccsCore.safeImport('viccs-admin');
}

function isPlayerGodProtected(player) {
    if (!player) return false;
    let adminGodActive = false;
    try {
        const admin = getAdminApi();
        adminGodActive = Boolean(admin?.god?.isActive?.(player));
    } catch (_) { }
    return isPlayerInvulnerableState(player, adminGodActive);
}

function readPlayerHealthSnapshot(player) {
    if (!player) return null;
    let pvpVitals = null;
    let nativeVitals = null;
    try {
        const pvp = getPvpApi();
        if (typeof pvp?.vitals === 'function') {
            pvpVitals = pvp.vitals(player.id);
        }
    } catch (_) { }
    try {
        if (typeof Pvp !== 'undefined' && typeof Pvp?.getVitals === 'function') {
            nativeVitals = Pvp.getVitals(player.id);
        }
    } catch (_) { }
    return resolvePlayerHealthSnapshot(player, { pvpVitals, nativeVitals });
}

function restoreStarvationStateForChar(charId, player = null) {
    const id = Number(charId);
    if (!id) return;
    starvationTrackerByChar.delete(id);
    lastStarvationSetHpByChar.delete(id);
    lastStarvationDiagWarnAt.delete(id);
    if (starvationRecoveryPausedChars.delete(id) && player && typeof player.setHealthRecovery === 'function') {
        try {
            player.setHealthRecovery(true);
        } catch (_) { }
    }
}

function warnStarvationDiagOnce(charId, message, now = Date.now()) {
    const prev = lastStarvationDiagWarnAt.get(charId) || 0;
    if ((now - prev) < 60000) return;
    lastStarvationDiagWarnAt.set(charId, now);
    logger.warn(message);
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

function resolveManaUnlockThreshold(manaMax) {
    const max = Math.max(1, Number(manaMax) || 100);
    const pct = Math.max(1, Math.min(100, Number(config.vitals?.manaUnlockPercent ?? 10)));
    return { pct, threshold: Math.round(((max * pct) / 100) * 100) / 100 };
}

function evaluateManaLockTransition(player, state) {
    if (!state || !state.characterId) return;
    const charId = Number(state.characterId);
    const manaMax = Math.max(1, Number(state.manaMax) || 100);
    const manaExact = Math.max(0, Number(state.mana) || 0);
    const { pct: unlockPercent, threshold: unlockThreshold } = resolveManaUnlockThreshold(manaMax);
    const wasLocked = manaLockByChar.has(charId);

    if (config.featureToggles?.manaEnabled === false) {
        if (wasLocked) {
            manaLockByChar.delete(charId);
            try {
                Events.emit('viccs:needs:manaRecovered', {
                    playerId: player?.id ?? null,
                    characterId: charId,
                    mana: manaExact,
                    manaMax,
                    unlockPercent,
                    unlockThreshold,
                    reason: 'mana_disabled',
                });
            } catch (_) { }
            try {
                player?.emit?.('viccs:needs:manaState', JSON.stringify({
                    locked: false,
                    mana: manaExact,
                    manaMax,
                    unlockPercent,
                    unlockThreshold,
                    reason: 'mana_disabled',
                }));
            } catch (_) { }
        }
        return;
    }

    if (!wasLocked && manaExact <= 0.01) {
        manaLockByChar.add(charId);
        try {
            Events.emit('viccs:needs:manaDepleted', {
                playerId: player?.id ?? null,
                characterId: charId,
                mana: 0,
                manaMax,
                unlockPercent,
                unlockThreshold,
                reason: 'mana_depleted',
            });
        } catch (_) { }
        try {
            player?.emit?.('viccs:needs:manaState', JSON.stringify({
                locked: true,
                mana: 0,
                manaMax,
                unlockPercent,
                unlockThreshold,
                reason: 'mana_depleted',
            }));
        } catch (_) { }
        return;
    }

    if (wasLocked && manaExact >= unlockThreshold) {
        manaLockByChar.delete(charId);
        try {
            Events.emit('viccs:needs:manaRecovered', {
                playerId: player?.id ?? null,
                characterId: charId,
                mana: manaExact,
                manaMax,
                unlockPercent,
                unlockThreshold,
                reason: 'mana_recovered',
            });
        } catch (_) { }
        try {
            player?.emit?.('viccs:needs:manaState', JSON.stringify({
                locked: false,
                mana: manaExact,
                manaMax,
                unlockPercent,
                unlockThreshold,
                reason: 'mana_recovered',
            }));
        } catch (_) { }
    }
}

function syncNeedsToPlayer(player, state) {
    if (!player || player.connected === false || !state) return;
    evaluateManaLockTransition(player, state);
    const vitals = readPlayerHealthSnapshot(player);
    const payload = buildNeedsHudPayload(state, vitals, config.vitals || {});
    if (!payload) return;

    try {
        player.emit('viccs:needs:state', JSON.stringify(payload));
    } catch (_) { }

    try {
        Events.emit('viccs:needs:updated', {
            playerId: player.id,
            characterId: state.characterId,
            needs: payload,
        });
    } catch (_) { }

    if (config.featureToggles?.notifyCritical !== false) {
        const warn = evaluateNeedsWarnings(state, config.vitals || {});
        const now = Date.now();
        const cooldown = Math.max(15000, Number(config.vitals?.criticalNotifyCooldownMs) || 120000);
        const prevAlert = lastCriticalAlertAt.get(state.characterId) || 0;
        const starvationActive = config.featureToggles?.starvationEnabled !== false && config.vitals?.starvationEnabled !== false;
        const criticalOnlyHunger = warn.hungerCritical && !(starvationActive && warn.starving);
        const criticalOnlyThirst = warn.thirstCritical && !(starvationActive && warn.dehydrated);
        if ((criticalOnlyHunger || criticalOnlyThirst) && (now - prevAlert) >= cooldown) {
            lastCriticalAlertAt.set(state.characterId, now);
            const msgs = [];
            if (criticalOnlyHunger) msgs.push('Fome crítica');
            if (criticalOnlyThirst) msgs.push('Sede crítica');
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
    const state = normalizeNeedsRow(charId, row, getEffectiveVitalsConfig());
    if (!row) {
        await database.saveNeeds(state);
    }
    activeByCharacter.set(charId, state);
    return state;
}

function getEffectiveVitalsConfig() {
    return {
        ...(config.vitals || {}),
        shieldEnabled: config.featureToggles?.shieldEnabled !== false,
    };
}

function registerConsumableItems() {
    if (config.featureToggles?.registerConsumables === false || !Inventory?.items?.register) return;
    const list = Array.isArray(config.consumables) ? config.consumables : [];
    for (const def of list) {
        if (!def?.name) continue;
        const itemName = String(def.name);
        try {
            const existing = typeof Inventory.items.get === 'function' ? Inventory.items.get(itemName) : null;
            if (existing && existing.resource === RESOURCE_NAME) continue;
            Inventory.items.register({
                name: itemName,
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
                    if (applied.state.hunger > 0 && applied.state.thirst > 0) {
                        restoreStarvationStateForChar(charId, p);
                    }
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
        let zoneManaMultiplier = 1;
        if (regenMana && !pauseMana) {
            try {
                const zonesApi = getZonesApi();
                const mods = zonesApi?.modifiers?.getPlayerModifiers?.(player.id);
                if (mods && Number.isFinite(Number(mods.manaRegenMultiplier))) {
                    zoneManaMultiplier = Number(mods.manaRegenMultiplier);
                }
            } catch (_) { }
        }
        const prevShield = Number(current.shield || 0);
        const next = applyNeedsTick(current, getEffectiveVitalsConfig(), {
            decayNeeds: decayNeeds && config.featureToggles?.decayEnabled !== false,
            regenMana: regenMana && !pauseMana && config.featureToggles?.manaEnabled !== false,
            zoneManaMultiplier,
        });
        if (!next) continue;
        activeByCharacter.set(charId, next);
        if (prevShield <= 0 && next.shield > 0) {
            const now = Date.now();
            if ((now - (lastShieldNotifyAt.get(charId) || 0)) >= 30000) {
                lastShieldNotifyAt.set(charId, now);
                ViccsUi?.notify?.(player, {
                    title: 'Escudo Mágico Ativado',
                    description: `Sua saciedade plena concedeu uma sobrevida arcana (+${Math.round(next.shieldMax || 40)} Escudo).`,
                    tone: 'inform',
                    duration: 4200,
                });
            }
        }
        if (decayNeeds) {
            void database.saveNeeds(next).catch(() => { });
            if (config.featureToggles?.starvationEnabled !== false && config.vitals?.starvationEnabled !== false) {
                if (next.hunger > 0 && next.thirst > 0) {
                    restoreStarvationStateForChar(charId, player);
                } else if (!starvationTrackerByChar.has(charId)) {
                    processStarvationForChar(charId, player, next, Date.now(), { warnOnly: true });
                }
            }
        }
        syncNeedsToPlayer(player, next);
    }
}

function processStarvationForChar(charId, player, current, now = Date.now(), { warnOnly = false } = {}) {
    if (!player || player.connected === false || !current) return;
    if (typeof player.isDead === 'function' && player.isDead()) {
        restoreStarvationStateForChar(charId, player);
        return;
    }
    if (isPlayerGodProtected(player)) {
        restoreStarvationStateForChar(charId, player);
        return;
    }

    const tracker = starvationTrackerByChar.get(charId) || null;
    const step = evaluateStarvationStep(current, tracker, config.vitals || {}, now);
    if (!step.active) {
        restoreStarvationStateForChar(charId, player);
        return;
    }

    if (step.phase === 'grace' || warnOnly) {
        if (step.phase === 'grace') {
            starvationTrackerByChar.set(charId, step.nextTracker);
            if (step.shouldNotify) {
                const secs = Math.max(1, Math.ceil(step.graceRemainingMs / 1000));
                const causeText = step.causes.join(' e ');
                ViccsUi?.notify?.(player, {
                    title: 'Alerta de Sobrevivência',
                    description: `Você está com ${causeText}! Alimente-se ou hidrate-se em até ${secs}s antes de começar a perder vida.`,
                    tone: 'warning',
                    duration: 6000,
                });
                try {
                    const warnPayload = {
                        playerId: player.id,
                        characterId: charId,
                        phase: 'grace',
                        starving: step.starving,
                        dehydrated: step.dehydrated,
                        graceRemainingMs: step.graceRemainingMs,
                    };
                    Events.emit('viccs:needs:starvationWarning', warnPayload);
                    player?.emit?.('viccs:needs:starvationWarning', JSON.stringify(warnPayload));
                } catch (_) { }
            }
        }
        return;
    }

    if (!step.shouldDamage || step.damage <= 0) return;

    try {
        if (ViccsCore?.downed?.isDowned?.(player)) return;
    } catch (_) { }

    const hpSnap = readPlayerHealthSnapshot(player);
    if (!hpSnap) {
        warnStarvationDiagOnce(charId, `Fome/sede zeradas para char #${charId}, mas snapshot de vida (Pvp.getVitals) indisponível.`, now);
        return;
    }
    const effectiveHp = resolveEffectiveStarvationHp(hpSnap, lastStarvationSetHpByChar.get(charId) || null, now);
    if (!Number.isFinite(effectiveHp) || effectiveHp <= 0) return;

    if (typeof player.setHealth !== 'function') {
        warnStarvationDiagOnce(charId, `Fome/sede zeradas para char #${charId}, mas player.setHealth não está disponível.`, now);
        return;
    }

    starvationTrackerByChar.set(charId, step.nextTracker);

    if (!starvationRecoveryPausedChars.has(charId) && typeof player.setHealthRecovery === 'function') {
        try {
            player.setHealthRecovery(false);
            starvationRecoveryPausedChars.add(charId);
        } catch (_) { }
    }

    const nextHp = Math.max(0, Math.round((effectiveHp - step.damage) * 100) / 100);
    lastObservedHpByChar.set(charId, nextHp);
    lastStarvationSetHpByChar.set(charId, { hp: nextHp, at: now });
    try {
        player.setHealth(nextHp);
    } catch (err) {
        warnStarvationDiagOnce(charId, `Falha em player.setHealth(${nextHp}) para char #${charId}: ${err instanceof Error ? err.message : String(err)}`, now);
        return;
    }

    logger.debug(`Starvation tick char #${charId}: ${effectiveHp} -> ${nextHp} (-${step.damage}, starving=${step.starving}, dehydrated=${step.dehydrated}, source=${hpSnap.source})`);

    if (nextHp <= 0 && current.shield > 0) {
        const deadState = { ...current, shield: 0, updatedAt: now };
        activeByCharacter.set(charId, deadState);
        void database.saveNeeds(deadState).catch(() => { });
    }
    syncNeedsToPlayer(player, activeByCharacter.get(charId) || current);

    if (step.shouldNotify) {
        const causeText = step.causes.join(' e ');
        ViccsUi?.audioCue?.(player, 'denied', 1.2);
        ViccsUi?.notify?.(player, {
            title: 'Risco Mortal',
            description: `Você está perdendo vida (-${step.damage} HP) por ${causeText}! Alimente-se ou hidrate-se imediatamente.`,
            tone: 'error',
            duration: 5500,
        });
        try {
            const dmgPayload = {
                playerId: player.id,
                characterId: charId,
                phase: 'damage',
                damage: step.damage,
                hp: nextHp,
                starving: step.starving,
                dehydrated: step.dehydrated,
            };
            Events.emit('viccs:needs:starvationWarning', dmgPayload);
            player?.emit?.('viccs:needs:starvationWarning', JSON.stringify(dmgPayload));
        } catch (_) { }
    }
}

function runStarvationTick() {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (config.featureToggles?.starvationEnabled === false || config.vitals?.starvationEnabled === false) return;

    const now = Date.now();
    for (const [charId, current] of activeByCharacter.entries()) {
        const playerId = playerByCharacter.get(charId);
        const player = playerId ? resolveOnlinePlayer(playerId) : null;
        if (!player || player.connected === false) continue;
        processStarvationForChar(charId, player, current, now, { warnOnly: false });
    }
}

function runHpShieldMonitorTick() {
    if (!ready || config.featureToggles?.enabled === false) return;
    if (config.featureToggles?.shieldEnabled === false || config.vitals?.shieldEnabled === false) return;

    for (const [charId, current] of activeByCharacter.entries()) {
        const playerId = playerByCharacter.get(charId);
        const player = playerId ? resolveOnlinePlayer(playerId) : null;
        if (!player || player.connected === false) continue;

        const snap = readPlayerHealthSnapshot(player);
        if (!snap) continue;

        if ((typeof player.isDead === 'function' && player.isDead()) || snap.hp <= 0) {
            lastObservedHpByChar.set(charId, 0);
            if (current.shield > 0) {
                const cleared = { ...current, shield: 0, updatedAt: Date.now() };
                activeByCharacter.set(charId, cleared);
                syncNeedsToPlayer(player, cleared);
            }
            continue;
        }

        const prevHp = lastObservedHpByChar.get(charId);
        if (prevHp === undefined) {
            lastObservedHpByChar.set(charId, snap.hp);
            continue;
        }

        if (snap.hp < prevHp && current.shield > 0 && !isPlayerGodProtected(player)) {
            const { damage: starvingDmg } = computeStarvationHealthDelta(current, config.vitals || {});
            // Se não está em inanição direta, o Escudo Mágico absorve danos recebidos antes da vida real
            if (starvingDmg <= 0) {
                const lostHp = Math.round((prevHp - snap.hp) * 100) / 100;
                const absorbedRes = absorbDamageWithShield(current, lostHp);
                if (absorbedRes.absorbed > 0 && typeof player.setHealth === 'function') {
                    activeByCharacter.set(charId, absorbedRes.state);
                    const restoredHp = Math.min(snap.max, Math.round((snap.hp + absorbedRes.absorbed) * 100) / 100);
                    lastObservedHpByChar.set(charId, restoredHp);
                    try {
                        player.setHealth(restoredHp);
                    } catch (_) { }
                    void database.saveNeeds(absorbedRes.state).catch(() => { });
                    syncNeedsToPlayer(player, absorbedRes.state);
                    continue;
                }
            }
        }
        lastObservedHpByChar.set(charId, snap.hp);
    }
}

function registerPvpShieldPolicy() {
    const pvp = getPvpApi();
    if (!pvp?.policy?.register) return;
    try {
        pvpShieldUnregister = pvp.policy.register({
            id: 'viccs-needs-shield-absorb',
            resource: RESOURCE_NAME,
            priority: 10,
            decide(hit) {
                if (!hit?.victimId || !(Number(hit.damage) > 0)) return undefined;
                if (config.featureToggles?.shieldEnabled === false || config.vitals?.shieldEnabled === false) return undefined;
                const victim = resolveOnlinePlayer(hit.victimId);
                if (!victim || isPlayerGodProtected(victim)) return undefined;
                const char = Core.characters?.active?.(victim);
                const state = char?.id ? activeByCharacter.get(Number(char.id)) : null;
                if (!state || Number(state.shield || 0) <= 0) return undefined;

                const res = absorbDamageWithShield(state, Number(hit.damage));
                if (res.absorbed <= 0) return undefined;
                activeByCharacter.set(Number(char.id), res.state);
                void database.saveNeeds(res.state).catch(() => { });
                syncNeedsToPlayer(victim, res.state);
                return { allow: true, damage: res.remaining };
            },
        });
    } catch (err) {
        logger.warn(`Nao foi possivel registrar escudo PvP em hmp-pvp: ${err instanceof Error ? err.message : String(err)}`);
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
        void database.saveNeeds(res.state).catch(() => { });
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
                void database.saveNeeds(res.state).catch(() => { });
            }
            syncNeedsToPlayer(player, res.state);
        }
        return res;
    },
    async refundMana(player, amount, reason = 'refund') {
        if (!player || config.featureToggles?.manaEnabled === false) {
            return { ok: true, refunded: 0, remaining: 100, reason: String(reason || 'mana_disabled') };
        }
        const char = Core.characters?.active?.(player);
        if (!char?.id) return { ok: false, reason: 'Nenhum personagem ativo.', refunded: 0, remaining: 0 };
        const state = await ensurePlayerNeeds(player, char.id);
        const res = tryRefundMana(state, amount);
        if (!res.ok) return res;
        if (res.refunded > 0 && res.state) {
            activeByCharacter.set(char.id, res.state);
            void database.saveNeeds(res.state).catch(() => { });
            syncNeedsToPlayer(player, res.state);
        }
        return { ...res, reason: String(reason || 'refund') };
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
        const fresh = createDefaultNeedsState(char.id, getEffectiveVitalsConfig());
        activeByCharacter.set(char.id, fresh);
        restoreStarvationStateForChar(char.id, player);
        await database.saveNeeds(fresh);
        syncNeedsToPlayer(player, fresh);
        return true;
    },
    async resetCharacterProgress(characterId) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return false;
        restoreStarvationStateForChar(numericId, null);
        activeByCharacter.delete(numericId);
        playerByCharacter.delete(numericId);
        manaLockByChar.delete(numericId);
        await database.deleteNeeds(numericId);
        return true;
    },
    listConsumables() {
        return Array.isArray(config.consumables) ? config.consumables.map((c) => ({ ...c })) : [];
    },
    absorbDamage(player, damageAmount) {
        const incoming = Math.max(0, Number(damageAmount) || 0);
        if (!player || incoming <= 0) return { ok: true, absorbed: 0, remaining: incoming, shieldRemaining: 0 };
        if (config.featureToggles?.shieldEnabled === false || config.vitals?.shieldEnabled === false) {
            return { ok: true, absorbed: 0, remaining: incoming, shieldRemaining: 0 };
        }
        const char = Core.characters?.active?.(player);
        const charId = Number(char?.id || 0);
        const current = charId ? activeByCharacter.get(charId) : null;
        if (!current || Number(current.shield || 0) <= 0) {
            return { ok: true, absorbed: 0, remaining: incoming, shieldRemaining: 0 };
        }
        const res = absorbDamageWithShield(current, incoming);
        if (res.absorbed > 0) {
            activeByCharacter.set(charId, res.state);
            void database.saveNeeds(res.state).catch(() => { });
            syncNeedsToPlayer(player, res.state);
        }
        return res;
    },
    async saveAll() {
        const states = Array.from(activeByCharacter.values());
        if (states.length === 0) return { saved: 0, failed: 0 };
        const results = await Promise.allSettled(states.map((state) => database.saveNeeds(state)));
        let saved = 0;
        let failed = 0;
        for (const res of results) {
            if (res.status === 'fulfilled') saved += 1;
            else failed += 1;
        }
        return { saved, failed };
    },
    getShieldState(player) {
        const char = player ? Core.characters?.active?.(player) : null;
        const current = char?.id ? activeByCharacter.get(Number(char.id)) : null;
        return current
            ? { shield: Number(current.shield || 0), shieldMax: Number(current.shieldMax || 40) }
            : { shield: 0, shieldMax: Math.max(0, Number(config.vitals?.shieldMax ?? 40)) };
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
        void database.saveNeeds(state).catch(() => { });
    }
    const player = payload?.session?.player || (playerByCharacter.get(charId) ? resolveOnlinePlayer(playerByCharacter.get(charId)) : null);
    restoreStarvationStateForChar(charId, player);
    activeByCharacter.delete(charId);
    playerByCharacter.delete(charId);
    manaRegenPausedChars.delete(charId);
    manaLockByChar.delete(charId);
    lastDrainSaveAt.delete(charId);
    lastObservedHpByChar.delete(charId);
    lastShieldNotifyAt.delete(charId);
});

Events.on('playerDisconnect', (player) => {
    if (!player) return;
    for (const [charId, pid] of playerByCharacter.entries()) {
        if (pid === player.id) {
            const state = activeByCharacter.get(charId);
            if (state) void database.saveNeeds(state).catch(() => { });
            restoreStarvationStateForChar(charId, player);
            activeByCharacter.delete(charId);
            playerByCharacter.delete(charId);
            manaRegenPausedChars.delete(charId);
            manaLockByChar.delete(charId);
            lastDrainSaveAt.delete(charId);
            lastObservedHpByChar.delete(charId);
            lastShieldNotifyAt.delete(charId);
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
        void needsApi.resetCharacterProgress(charId).catch(() => { });
    }
});

Events.on('resourceStart', (name) => {
    if (name === 'hmp-inventory') {
        registerConsumableItems();
    }
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (decayTimer) clearInterval(decayTimer);
    if (manaTimer) clearInterval(manaTimer);
    if (starvationTimer) clearInterval(starvationTimer);
    if (hpMonitorTimer) clearInterval(hpMonitorTimer);
    if (typeof pvpShieldUnregister === 'function') {
        try { pvpShieldUnregister(); } catch (_) { }
        pvpShieldUnregister = null;
    }
    decayTimer = null;
    manaTimer = null;
    starvationTimer = null;
    hpMonitorTimer = null;
    manaLockByChar.clear();
    for (const charId of [...starvationRecoveryPausedChars]) {
        const pid = playerByCharacter.get(charId);
        const player = pid ? resolveOnlinePlayer(pid) : null;
        restoreStarvationStateForChar(charId, player);
    }
    starvationTrackerByChar.clear();
    lastStarvationSetHpByChar.clear();
    lastStarvationDiagWarnAt.clear();
    return needsApi.saveAll().catch((err) => {
        logger.warn(`Falha ao salvar necessidades no resourceStop: ${err instanceof Error ? err.message : String(err)}`);
    });
});

(async function bootstrap() {
    try {
        registerConsumableItems();
        await database.init();
        registerPvpShieldPolicy();
        const decayMs = Math.max(10000, Number(config.vitals?.decayIntervalMs) || 60000);
        const manaMs = Math.max(1500, Number(config.vitals?.manaRegenIntervalMs) || 5000);
        const starvationMs = Math.max(3000, Number(config.vitals?.starvationIntervalMs) || 8000);
        decayTimer = setInterval(() => void runDecayTick({ decayNeeds: true, regenMana: false }), decayMs);
        manaTimer = setInterval(() => void runDecayTick({ decayNeeds: false, regenMana: true }), manaMs);
        starvationTimer = setInterval(() => runStarvationTick(), starvationMs);
        hpMonitorTimer = setInterval(() => runHpShieldMonitorTick(), 1500);

        ready = true;
        ViccsCore.registry?.register?.(RESOURCE_NAME, { version: RESOURCE_VERSION, priority: 42, status });
        logger.info(`Inicializado com sucesso (${Array.isArray(config.consumables) ? config.consumables.length : 0} consumíveis)`);
    } catch (error) {
        logger.error(`Falha na inicialização: ${error instanceof Error ? error.message : String(error)}`);
    }
})();

