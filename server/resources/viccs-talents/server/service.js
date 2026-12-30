// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Servico Autoritativo de Talentos (60 pts, BFS, Personalidade)
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const {
    ALLOWED_EFFECT_HOOKS,
    HOOK_LABELS_PT,
    SECTORS,
    SECTOR_MAP,
    HYBRID_ARCHETYPES,
    TALENT_NODES,
    NODE_MAP,
    TALENT_EDGES,
} = require('./catalog');

function clamp(value, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
}

function round3(value) {
    return Math.round(Number(value) * 1000) / 1000;
}

/**
 * Calcula o teto de pontos de talento autoritativo para um nível.
 * Regra confirmada: 1 ponto já no nível 1 e +1 por level-up até o 60 (teto: 60).
 * Ignora deliberadamente hmp-progression.maximumTalentPoints (100).
 */
function computeAvailablePoints(level, progressionCfg = defaultConfig.progression) {
    const maxLevel = Math.max(1, Math.min(60, Math.trunc(Number(progressionCfg?.maxLevel) || 60)));
    const maxTalentPoints = Math.max(1, Math.min(60, Math.trunc(Number(progressionCfg?.maxTalentPoints) || 60)));
    const startPts = Math.max(0, Math.trunc(Number(progressionCfg?.startingPointsAtLevel1 ?? 1)));
    const perLevel = Math.max(0, Math.trunc(Number(progressionCfg?.pointsPerLevelUp ?? 1)));
    const cleanLevel = Math.max(1, Math.min(maxLevel, Math.trunc(Number(level) || 1)));
    const earned = startPts + (cleanLevel - 1) * perLevel;
    return Math.min(maxTalentPoints, earned);
}

function computePointsSpent(unlockedIds) {
    let total = 0;
    const seen = new Set();
    for (const id of Array.isArray(unlockedIds) ? unlockedIds : []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const node = NODE_MAP[id];
        if (node) total += Math.max(1, Math.trunc(Number(node.cost) || 1));
    }
    return total;
}

function computeRespecCost(pointsSpent, respecCfg = defaultConfig.respec) {
    const spent = Math.max(0, Math.trunc(Number(pointsSpent) || 0));
    if (spent <= 0) return 0;
    const perPoint = Math.max(0, Math.trunc(Number(respecCfg?.costPerUnlockedPoint ?? 15)));
    const minCost = Math.max(0, Math.trunc(Number(respecCfg?.minCostGalleons ?? 25)));
    const maxCost = Math.max(minCost, Math.trunc(Number(respecCfg?.maxCostGalleons ?? 600)));
    return Math.min(maxCost, Math.max(minCost, spent * perPoint));
}

/**
 * Valida conectividade a partir das raízes via BFS.
 * Impede pular pré-requisitos ou desbloquear nós desconectados mesmo se o BD tiver estado parcial.
 */
function computeReachableUnlockedSet(unlockedIds) {
    const unlockedSet = new Set(Array.isArray(unlockedIds) ? unlockedIds : []);
    const connected = new Set();
    const queue = [];

    for (const node of TALENT_NODES) {
        if (node.isRoot && unlockedSet.has(node.id)) {
            connected.add(node.id);
            queue.push(node.id);
        }
    }

    while (queue.length > 0) {
        const cur = queue.shift();
        for (const node of TALENT_NODES) {
            if (connected.has(node.id) || !unlockedSet.has(node.id)) continue;
            if (!node.requires.includes(cur)) continue;
            if (node.requires.every((req) => connected.has(req))) {
                connected.add(node.id);
                queue.push(node.id);
            }
        }
    }

    return connected;
}

function canUnlockNode(nodeId, unlockedIds, availablePoints) {
    const node = NODE_MAP[String(nodeId || '').trim()];
    if (!node) {
        return { ok: false, code: 'node_not_found', reason: 'Talento não encontrado no catálogo.' };
    }
    const unlockedSet = new Set(Array.isArray(unlockedIds) ? unlockedIds : []);
    if (unlockedSet.has(node.id)) {
        return { ok: false, code: 'already_unlocked', reason: 'Este talento já está desbloqueado.' };
    }

    const connected = computeReachableUnlockedSet(unlockedIds);
    if (!node.isRoot) {
        const missing = node.requires.filter((req) => !connected.has(req));
        if (missing.length > 0) {
            const missingNames = missing.map((id) => NODE_MAP[id]?.name || id).join(', ');
            return {
                ok: false,
                code: 'prerequisite_missing',
                missing,
                reason: `Requer conexão ativa desde a raiz: ${missingNames}.`,
            };
        }
    }

    const spent = computePointsSpent(unlockedIds);
    const remaining = Math.max(0, Math.trunc(Number(availablePoints) || 0) - spent);
    if (remaining < node.cost) {
        return {
            ok: false,
            code: 'insufficient_points',
            required: node.cost,
            remaining,
            reason: `Pontos insuficientes (necessário: ${node.cost}, disponível: ${remaining}).`,
        };
    }

    return { ok: true, node, cost: node.cost, remainingAfter: remaining - node.cost };
}

function formatEffectLabel(hook, value) {
    const meta = HOOK_LABELS_PT[hook] || { label: hook, kind: 'flat', unit: '', positiveGood: true };
    const num = Number(value) || 0;
    const sign = num > 0 ? '+' : '';
    if (meta.kind === 'pct') {
        const pct = Math.round(num * 100);
        return `${sign}${pct}% ${meta.label}`;
    }
    if (meta.kind === 'pctRaw') {
        const pct = Math.round(num);
        return `${sign}${pct}% ${meta.label}`;
    }
    return `${sign}${num}${meta.unit || ''} ${meta.label}`;
}

/**
 * Calcula todos os modificadores reais agregados a partir dos talentos desbloqueados.
 */
function computeModifiersFromUnlocked(unlockedIds, limitsCfg = defaultConfig.limits) {
    const lim = { ...defaultConfig.limits, ...(limitsCfg || {}) };
    const raw = {};
    for (const hook of ALLOWED_EFFECT_HOOKS) raw[hook] = 0;

    const seen = new Set();
    for (const id of Array.isArray(unlockedIds) ? unlockedIds : []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const node = NODE_MAP[id];
        if (!node?.effects) continue;
        for (const [hook, delta] of Object.entries(node.effects)) {
            if (Object.prototype.hasOwnProperty.call(raw, hook)) {
                raw[hook] += Number(delta) || 0;
            }
        }
    }

    const flat = {
        'spells.damageMult': round3(clamp(1 + raw['spells.damageMult'], lim.damageMultMin, lim.damageMultMax)),
        'spells.pvpDamageMult': round3(clamp(1 + raw['spells.pvpDamageMult'], lim.pvpDamageMultMin, lim.pvpDamageMultMax)),
        'spells.healMult': round3(clamp(1 + raw['spells.healMult'], lim.healMultMin, lim.healMultMax)),
        'spells.manaCostMult': round3(clamp(1 + raw['spells.manaCostMult'], lim.manaCostMultMin, lim.manaCostMultMax)),
        'spells.cooldownMult': round3(clamp(1 + raw['spells.cooldownMult'], lim.cooldownMultMin, lim.cooldownMultMax)),
        'spells.drainMult': round3(clamp(1 + raw['spells.drainMult'], lim.drainMultMin, lim.drainMultMax)),
        'needs.manaMaxBonus': Math.round(clamp(raw['needs.manaMaxBonus'], lim.manaMaxBonusMin, lim.manaMaxBonusMax)),
        'needs.manaRegenMult': round3(clamp(1 + raw['needs.manaRegenMult'], lim.manaRegenMultMin, lim.manaRegenMultMax)),
        'needs.shieldMaxBonus': Math.round(clamp(raw['needs.shieldMaxBonus'], lim.shieldMaxBonusMin, lim.shieldMaxBonusMax)),
        'needs.hungerDecayMult': round3(clamp(1 + raw['needs.hungerDecayMult'], lim.hungerDecayMultMin, lim.hungerDecayMultMax)),
        'needs.thirstDecayMult': round3(clamp(1 + raw['needs.thirstDecayMult'], lim.thirstDecayMultMin, lim.thirstDecayMultMax)),
        'xp.sourceMult.spell_learned': round3(clamp(1 + raw['xp.sourceMult.spell_learned'], lim.xpSourceMultMin, lim.xpSourceMultMax)),
        'xp.sourceMult.lesson_completed': round3(clamp(1 + raw['xp.sourceMult.lesson_completed'], lim.xpSourceMultMin, lim.xpSourceMultMax)),
        'xp.sourceMult.quest_completed': round3(clamp(1 + raw['xp.sourceMult.quest_completed'], lim.xpSourceMultMin, lim.xpSourceMultMax)),
        'xp.sourceMult.mob_defeated': round3(clamp(1 + raw['xp.sourceMult.mob_defeated'], lim.xpSourceMultMin, lim.xpSourceMultMax)),
        'xp.sourceMult.item_collected': round3(clamp(1 + raw['xp.sourceMult.item_collected'], lim.xpSourceMultMin, lim.xpSourceMultMax)),
        'broom.speedMult': round3(clamp(1 + raw['broom.speedMult'], lim.broomSpeedMultMin, lim.broomSpeedMultMax)),
        'broom.upgradeTierBonus': Math.round(clamp(raw['broom.upgradeTierBonus'], lim.broomUpgradeTierBonusMin, lim.broomUpgradeTierBonusMax)),
        'economy.questBonusPct': Math.round(clamp(raw['economy.questBonusPct'], lim.economyQuestBonusPctMin, lim.economyQuestBonusPctMax)),
    };

    return {
        flat,
        spells: {
            damageMult: flat['spells.damageMult'],
            pvpDamageMult: flat['spells.pvpDamageMult'],
            healMult: flat['spells.healMult'],
            manaCostMult: flat['spells.manaCostMult'],
            cooldownMult: flat['spells.cooldownMult'],
            drainMult: flat['spells.drainMult'],
        },
        needs: {
            manaMaxBonus: flat['needs.manaMaxBonus'],
            manaRegenMult: flat['needs.manaRegenMult'],
            shieldMaxBonus: flat['needs.shieldMaxBonus'],
            hungerDecayMult: flat['needs.hungerDecayMult'],
            thirstDecayMult: flat['needs.thirstDecayMult'],
        },
        xp: {
            sourceMult: {
                spell_learned: flat['xp.sourceMult.spell_learned'],
                lesson_completed: flat['xp.sourceMult.lesson_completed'],
                quest_completed: flat['xp.sourceMult.quest_completed'],
                mob_defeated: flat['xp.sourceMult.mob_defeated'],
                item_collected: flat['xp.sourceMult.item_collected'],
            },
        },
        broom: {
            speedMult: flat['broom.speedMult'],
            upgradeTierBonus: flat['broom.upgradeTierBonus'],
        },
        economy: {
            questBonusPct: flat['economy.questBonusPct'],
        },
    };
}

/**
 * Calcula a Personalidade Emergente do personagem a partir dos talentos desbloqueados.
 */
function computePersonality(unlockedIds) {
    const sectorPoints = {};
    for (const s of SECTORS) sectorPoints[s.id] = 0;

    const tagCounts = new Map();
    const seen = new Set();
    let totalPoints = 0;
    let unlockedCount = 0;
    const activeKeystones = [];

    for (const id of Array.isArray(unlockedIds) ? unlockedIds : []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const node = NODE_MAP[id];
        if (!node) continue;
        unlockedCount += 1;
        const pts = Math.max(1, Math.trunc(Number(node.cost) || 1));
        totalPoints += pts;
        sectorPoints[node.sector] = (sectorPoints[node.sector] || 0) + pts;
        if (node.tier === 'keystone') activeKeystones.push(node.name);
        for (const tag of node.personalityTags || []) {
            tagCounts.set(tag, (tagCounts.get(tag) || 0) + pts);
        }
    }

    const distribution = {};
    if (totalPoints === 0) {
        for (const s of SECTORS) distribution[s.id] = 0;
        return {
            archetypeId: 'awakening_apprentice',
            archetypeLabel: 'Aprendiz em Despertar',
            description: 'Nenhum talento foi desperto ainda. Escolha uma raiz para moldar o seu estilo bruxo.',
            accentColor: '#D89B35',
            dominantSector: null,
            secondarySector: null,
            isHybrid: false,
            unlockedCount: 0,
            pointsSpent: 0,
            distribution,
            tags: [],
            activeKeystones: [],
        };
    }

    // Distribuição percentual com soma exata = 100
    const rawPcts = SECTORS.map((s) => {
        const exact = (sectorPoints[s.id] / totalPoints) * 100;
        return { id: s.id, floor: Math.floor(exact), frac: exact - Math.floor(exact) };
    });
    let remainder = 100 - rawPcts.reduce((acc, item) => acc + item.floor, 0);
    const byFrac = [...rawPcts].sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < byFrac.length && remainder > 0; i += 1) {
        byFrac[i].floor += 1;
        remainder -= 1;
    }
    for (const item of rawPcts) distribution[item.id] = item.floor;

    const ranked = SECTORS
        .map((s) => ({ id: s.id, pts: sectorPoints[s.id], pct: distribution[s.id] }))
        .filter((x) => x.pts > 0)
        .sort((a, b) => b.pts - a.pts || a.id.localeCompare(b.id));

    const dominant = ranked[0];
    const secondary = ranked[1] || null;
    const activeSectorCount = ranked.length;

    let archetypeId;
    let archetypeLabel;
    let description;
    let isHybrid = false;

    if (activeSectorCount >= 3 && dominant.pct <= 38) {
        archetypeId = 'architect_of_balance';
        archetypeLabel = 'Arquiteto do Equilíbrio';
        description = 'Distribui talentos por múltiplos domínios sem se prender a um único dogma arcano.';
        isHybrid = true;
    } else if (secondary && secondary.pct >= 28 && dominant.pct - secondary.pct <= 22) {
        const pairKey = [dominant.id, secondary.id].sort().join('+');
        const hybrid = HYBRID_ARCHETYPES[pairKey];
        if (hybrid) {
            archetypeId = hybrid.id;
            archetypeLabel = hybrid.label;
            description = hybrid.description;
            isHybrid = true;
        } else {
            const def = SECTOR_MAP[dominant.id].archetype;
            archetypeId = def.id;
            archetypeLabel = def.label;
            description = def.description;
        }
    } else {
        const def = SECTOR_MAP[dominant.id].archetype;
        archetypeId = def.id;
        archetypeLabel = def.label;
        description = def.description;
    }

    const tags = [...tagCounts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 4)
        .map(([tag]) => tag);

    return {
        archetypeId,
        archetypeLabel,
        description,
        accentColor: isHybrid && activeSectorCount >= 3 ? '#F5D276' : (SECTOR_MAP[dominant.id]?.colorBright || '#F5D276'),
        dominantSector: dominant.id,
        secondarySector: secondary ? secondary.id : null,
        isHybrid,
        unlockedCount,
        pointsSpent: totalPoints,
        distribution,
        tags,
        activeKeystones,
    };
}

function createTalentService({ database, config = defaultConfig, audit = null, logger = null } = {}) {
    const cfg = {
        ...defaultConfig,
        ...(config || {}),
        progression: { ...defaultConfig.progression, ...(config?.progression || {}) },
        respec: { ...defaultConfig.respec, ...(config?.respec || {}) },
        limits: { ...defaultConfig.limits, ...(config?.limits || {}) },
    };

    const modifierCache = new Map();

    async function loadRecord(charId) {
        const cid = Math.trunc(Number(charId) || 0);
        if (cid <= 0) return { characterId: 0, unlockedIds: [], pointsSpent: 0, respecCount: 0 };
        const rec = await database.getCharacterTalents(cid);
        const validIds = (rec.unlockedIds || []).filter((id) => Boolean(NODE_MAP[id]));
        const spent = computePointsSpent(validIds);
        return {
            characterId: cid,
            unlockedIds: validIds,
            pointsSpent: spent,
            respecCount: Math.max(0, Math.trunc(Number(rec.respecCount) || 0)),
        };
    }

    function updateCache(charId, unlockedIds) {
        const cid = Math.trunc(Number(charId) || 0);
        if (cid <= 0) return null;
        const mods = computeModifiersFromUnlocked(unlockedIds, cfg.limits);
        modifierCache.set(cid, mods);
        return mods;
    }

    async function getPlayerModifiers(charId) {
        const cid = Math.trunc(Number(charId) || 0);
        if (cid <= 0) return computeModifiersFromUnlocked([], cfg.limits);
        if (modifierCache.has(cid)) return modifierCache.get(cid);
        const rec = await loadRecord(cid);
        return updateCache(cid, rec.unlockedIds);
    }

    function getCachedModifiers(charId) {
        const cid = Math.trunc(Number(charId) || 0);
        if (cid <= 0 || !modifierCache.has(cid)) return computeModifiersFromUnlocked([], cfg.limits);
        return modifierCache.get(cid);
    }

    function invalidateCharacter(charId) {
        modifierCache.delete(Math.trunc(Number(charId) || 0));
    }

    async function buildClientState(charId, { level = 1, galleons = null } = {}) {
        const cid = Math.trunc(Number(charId) || 0);
        const cleanLevel = Math.max(1, Math.min(cfg.progression.maxLevel, Math.trunc(Number(level) || 1)));
        const rec = await loadRecord(cid);
        const pointsEarned = computeAvailablePoints(cleanLevel, cfg.progression);
        const pointsSpent = rec.pointsSpent;
        const pointsRemaining = Math.max(0, pointsEarned - pointsSpent);
        const respecCostGalleons = computeRespecCost(pointsSpent, cfg.respec);
        const modifiers = updateCache(cid, rec.unlockedIds) || computeModifiersFromUnlocked([], cfg.limits);
        const personality = computePersonality(rec.unlockedIds);
        const connected = computeReachableUnlockedSet(rec.unlockedIds);
        const unlockedSet = new Set(rec.unlockedIds);

        const nodes = TALENT_NODES.map((node) => {
            const unlocked = unlockedSet.has(node.id);
            const check = unlocked
                ? { ok: false, code: 'already_unlocked' }
                : canUnlockNode(node.id, rec.unlockedIds, pointsEarned);
            const prereqsMet = node.isRoot || node.requires.every((req) => connected.has(req));
            return {
                id: node.id,
                sector: node.sector,
                tier: node.tier,
                cost: node.cost,
                isRoot: node.isRoot,
                name: node.name,
                description: node.description,
                icon: node.icon,
                x: node.x,
                y: node.y,
                requires: [...node.requires],
                effects: { ...node.effects },
                effectsFormatted: Object.entries(node.effects).map(([h, v]) => ({
                    hook: h,
                    value: v,
                    text: formatEffectLabel(h, v),
                    isNegative: Boolean(HOOK_LABELS_PT[h]
                        ? (HOOK_LABELS_PT[h].positiveGood ? Number(v) < 0 : Number(v) > 0)
                        : Number(v) < 0),
                })),
                tradeOff: node.tradeOff,
                personalityTags: [...node.personalityTags],
                status: unlocked
                    ? 'unlocked'
                    : (check.ok ? 'available' : (prereqsMet ? 'reachable_no_points' : 'locked')),
                unlockError: unlocked ? null : (check.reason || null),
            };
        });

        return {
            characterId: cid,
            level: cleanLevel,
            maxLevel: cfg.progression.maxLevel,
            maxTalentPoints: cfg.progression.maxTalentPoints,
            pointsEarned,
            pointsSpent,
            pointsRemaining,
            unlockedIds: [...rec.unlockedIds],
            respecCount: rec.respecCount,
            respecCostGalleons,
            respecCurrency: 'galleons',
            galleons: galleons !== null && Number.isFinite(Number(galleons)) ? Math.trunc(Number(galleons)) : null,
            crystalsNotice: 'Cristais nunca compram pontos, talentos ou XP.',
            sectors: SECTORS.map((s) => ({ ...s, archetype: { ...s.archetype } })),
            edges: TALENT_EDGES.map((e) => ({ ...e })),
            nodes,
            modifiers,
            personality,
        };
    }

    async function unlockNode(charId, nodeId, { level = 1, galleons = null } = {}) {
        const cid = Math.trunc(Number(charId) || 0);
        if (cid <= 0) return { ok: false, code: 'invalid_character', reason: 'Personagem inválido.' };
        const cleanLevel = Math.max(1, Math.min(cfg.progression.maxLevel, Math.trunc(Number(level) || 1)));
        const rec = await loadRecord(cid);
        const availablePoints = computeAvailablePoints(cleanLevel, cfg.progression);
        const check = canUnlockNode(nodeId, rec.unlockedIds, availablePoints);
        if (!check.ok) {
            return { ok: false, code: check.code, reason: check.reason };
        }

        const nextIds = [...rec.unlockedIds, check.node.id];
        const nextSpent = computePointsSpent(nextIds);
        await database.saveCharacterTalents(cid, {
            unlockedIds: nextIds,
            pointsSpent: nextSpent,
            respecCount: rec.respecCount,
        });
        await database.appendLedger({
            characterId: cid,
            action: 'unlock',
            nodeId: check.node.id,
            pointsDelta: -check.node.cost,
            galleonsSpent: 0,
            levelAtAction: cleanLevel,
        });

        const state = await buildClientState(cid, { level: cleanLevel, galleons });
        if (audit?.record && cfg.featureToggles?.auditActions !== false) {
            void audit.record({
                resource: 'viccs-talents',
                action: 'talents.unlock',
                actorCharacterId: cid,
                actorName: `char#${cid}`,
                reason: `Desbloqueou talento '${check.node.name}' (${check.node.cost} pt)`,
                after: { nodeId: check.node.id, pointsSpent: nextSpent, pointsRemaining: state.pointsRemaining },
            }).catch(() => {});
        }
        logger?.info?.(`[viccs-talents] char=#${cid} unlock=${check.node.id} cost=${check.node.cost} spent=${nextSpent}/${availablePoints}`);
        return {
            ok: true,
            node: check.node,
            state,
            modifiers: state.modifiers,
            message: `Talento "${check.node.name}" desbloqueado!`,
        };
    }

    async function respec(charId, { level = 1, paymentCurrency = 'galleons', debitGalleons = null, galleons = null } = {}) {
        const cid = Math.trunc(Number(charId) || 0);
        if (cid <= 0) return { ok: false, code: 'invalid_character', reason: 'Personagem inválido.' };

        const cur = String(paymentCurrency || 'galleons').trim().toLowerCase();
        if (cur !== 'galleons' && cur !== 'galeoes' && cur !== 'galeões') {
            return {
                ok: false,
                code: 'ERR_TALENT_RESPEC_GALLEONS_ONLY',
                reason: 'Redefinição de talentos aceita apenas Galeões. Cristais nunca podem comprar respec.',
            };
        }

        const cleanLevel = Math.max(1, Math.min(cfg.progression.maxLevel, Math.trunc(Number(level) || 1)));
        const rec = await loadRecord(cid);
        if (rec.unlockedIds.length === 0 || rec.pointsSpent === 0) {
            return { ok: false, code: 'nothing_to_respec', reason: 'Nenhum talento para redefinir.' };
        }

        const cost = computeRespecCost(rec.pointsSpent, cfg.respec);
        let nextGalleons = galleons;

        if (cost > 0) {
            if (typeof debitGalleons !== 'function') {
                return { ok: false, code: 'banking_unavailable', reason: 'Cobrança de Galeões indisponível no momento.' };
            }
            const debitRes = await debitGalleons(cost, {
                characterId: cid,
                pointsRefunded: rec.pointsSpent,
                reason: `Redefinição de talentos (${rec.pointsSpent} pts)`,
            });
            if (!debitRes || debitRes.ok === false) {
                return {
                    ok: false,
                    code: debitRes?.code || 'insufficient_galleons',
                    required: cost,
                    reason: debitRes?.reason || `Saldo insuficiente. Necessário: ${cost} Galeões.`,
                };
            }
            if (debitRes.balanceAfter !== undefined && debitRes.balanceAfter !== null) {
                nextGalleons = Number(debitRes.balanceAfter);
            }
        }

        const nextRespecCount = rec.respecCount + 1;
        await database.saveCharacterTalents(cid, {
            unlockedIds: [],
            pointsSpent: 0,
            respecCount: nextRespecCount,
        });
        await database.appendLedger({
            characterId: cid,
            action: 'respec',
            nodeId: null,
            pointsDelta: rec.pointsSpent,
            galleonsSpent: cost,
            levelAtAction: cleanLevel,
        });

        const state = await buildClientState(cid, { level: cleanLevel, galleons: nextGalleons });
        if (audit?.record && cfg.featureToggles?.auditActions !== false) {
            void audit.record({
                resource: 'viccs-talents',
                action: 'talents.respec',
                actorCharacterId: cid,
                actorName: `char#${cid}`,
                reason: `Redefiniu ${rec.pointsSpent} pts por ${cost} Galeões`,
                before: { unlockedCount: rec.unlockedIds.length, pointsSpent: rec.pointsSpent },
                after: { respecCount: nextRespecCount, galleonsSpent: cost },
            }).catch(() => {});
        }
        logger?.info?.(`[viccs-talents] char=#${cid} respec refunded=${rec.pointsSpent} cost=${cost}G count=${nextRespecCount}`);
        return {
            ok: true,
            refundedPoints: rec.pointsSpent,
            galleonsSpent: cost,
            state,
            modifiers: state.modifiers,
            message: `Árvore redefinida! ${rec.pointsSpent} ponto(s) devolvido(s) por ${cost} Galeões.`,
        };
    }

    return Object.freeze({
        computeAvailablePoints: (lvl) => computeAvailablePoints(lvl, cfg.progression),
        computePointsSpent,
        computeRespecCost: (spent) => computeRespecCost(spent, cfg.respec),
        computeReachableUnlockedSet,
        canUnlockNode,
        computeModifiersFromUnlocked: (ids) => computeModifiersFromUnlocked(ids, cfg.limits),
        computePersonality,
        getPlayerModifiers,
        getCachedModifiers,
        invalidateCharacter,
        buildClientState,
        unlockNode,
        respec,
        getConfig: () => JSON.parse(JSON.stringify(cfg)),
    });
}

module.exports = {
    computeAvailablePoints,
    computePointsSpent,
    computeRespecCost,
    computeReachableUnlockedSet,
    canUnlockNode,
    formatEffectLabel,
    computeModifiersFromUnlocked,
    computePersonality,
    createTalentService,
};
