// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Contrato Único de XP & Curva de Nível
// Arquivo: server/xpService.js
//
// Fontes ativas: spell_learned, lesson_completed, milestone_completed, quest_completed, mob_defeated, item_collected
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { deepMergePlain } = require('./service');
const { resolveOverridesDir } = require('./balanceManifest');

const DEFAULT_XP_CONFIG = Object.freeze({
    curve: {
        baseLevelXp: 100,
        stepXpPerLevel: 75,
        maxLevel: 60,
    },
    limits: {
        maxQuestXp: 500,
        maxStepXp: 200,
    },
    sources: {
        spell_learned: { label: 'Feitiço aprendido no minigame', defaultAmount: 50, enabled: true, ready: true },
        lesson_completed: { label: 'Lição / aula concluída', defaultAmount: 40, enabled: true, ready: true },
        milestone_completed: { label: 'Marco escolar concluído', defaultAmount: 100, enabled: true, ready: true },
        mob_defeated: { label: 'Criatura derrotada no mundo aberto', defaultAmount: 25, enabled: true, ready: true },
        item_collected: { label: 'Item coletado', defaultAmount: 10, enabled: true, ready: true },
        quest_completed: { label: 'Missão concluída', defaultAmount: 80, enabled: true, ready: true },
    },
});

function normalizeXpConfig(rawParsed = null) {
    const base = deepMergePlain({}, DEFAULT_XP_CONFIG);
    const merged = rawParsed && typeof rawParsed === 'object'
        ? deepMergePlain(base, rawParsed)
        : base;

    return {
        curve: {
            baseLevelXp: Math.max(10, Math.trunc(Number(merged.curve?.baseLevelXp) || DEFAULT_XP_CONFIG.curve.baseLevelXp)),
            stepXpPerLevel: Math.max(0, Math.trunc(Number(merged.curve?.stepXpPerLevel ?? DEFAULT_XP_CONFIG.curve.stepXpPerLevel))),
            maxLevel: Math.max(1, Math.min(200, Math.trunc(Number(merged.curve?.maxLevel) || DEFAULT_XP_CONFIG.curve.maxLevel))),
        },
        limits: {
            maxQuestXp: Math.max(10, Math.min(10000, Math.trunc(Number(merged.limits?.maxQuestXp) || DEFAULT_XP_CONFIG.limits.maxQuestXp))),
            maxStepXp: Math.max(5, Math.min(5000, Math.trunc(Number(merged.limits?.maxStepXp) || DEFAULT_XP_CONFIG.limits.maxStepXp))),
        },
        sources: merged.sources && typeof merged.sources === 'object'
            ? deepMergePlain({}, merged.sources)
            : deepMergePlain({}, DEFAULT_XP_CONFIG.sources),
    };
}

function loadXpConfig(dataFilePath = null) {
    const overridesDir = resolveOverridesDir(path.resolve(__dirname, '..', '..', '..'));
    const candidates = [
        dataFilePath,
        path.join(overridesDir, 'viccs-xp.json'),
        path.resolve(__dirname, '..', '..', '..', 'data', 'viccs-xp.json'),
        path.resolve(process.cwd(), 'data', 'viccs-xp.json'),
        path.resolve(process.cwd(), 'server', 'data', 'viccs-xp.json'),
    ].filter(Boolean);

    for (const file of candidates) {
        try {
            if (!fs.existsSync(file)) continue;
            const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                return normalizeXpConfig(parsed);
            }
        } catch (_) {}
    }
    return normalizeXpConfig(null);
}

function xpRequiredForNextLevel(level, config = DEFAULT_XP_CONFIG) {
    const lvl = Math.max(1, Math.trunc(Number(level) || 1));
    const base = Math.max(10, Math.trunc(Number(config?.curve?.baseLevelXp) || 100));
    const step = Math.max(0, Math.trunc(Number(config?.curve?.stepXpPerLevel ?? 75)));
    return base + (lvl - 1) * step;
}

function computeLevelFromTotalXp(totalXp, config = DEFAULT_XP_CONFIG) {
    const maxLevel = Math.max(1, Math.trunc(Number(config?.curve?.maxLevel) || 60));
    let remaining = Math.max(0, Math.trunc(Number(totalXp) || 0));
    let level = 1;
    let req = xpRequiredForNextLevel(level, config);

    while (level < maxLevel && remaining >= req) {
        remaining -= req;
        level += 1;
        req = xpRequiredForNextLevel(level, config);
    }

    const isMax = level >= maxLevel;
    const xpPct = isMax ? 100 : Math.max(0, Math.min(100, Math.round((remaining / Math.max(1, req)) * 100)));

    return {
        xpTotal: Math.max(0, Math.trunc(Number(totalXp) || 0)),
        level,
        xpIntoLevel: isMax ? req : remaining,
        xpForNextLevel: req,
        xpPct,
        isMaxLevel: isMax,
    };
}

function createXpService({
    database,
    events = null,
    getProgressionApi = () => null,
    getPlayerByCharId = () => null,
    getActiveCharacterId = (player) => Number(player?.characterId || 0),
    logger = { info() {}, warn() {}, debug() {} },
    config = null,
    configPath = null,
} = {}) {
    let xpConfig = config ? normalizeXpConfig(config) : loadXpConfig(configPath);

    function reloadConfig() {
        xpConfig = loadXpConfig(configPath);
        return getConfig();
    }

    function getConfig() {
        return {
            curve: { ...xpConfig.curve },
            limits: { ...DEFAULT_XP_CONFIG.limits, ...(xpConfig.limits || {}) },
            sources: Object.fromEntries(
                Object.entries(xpConfig.sources).map(([k, v]) => [k, { ...v }]),
            ),
        };
    }

    function resolveCharId(target) {
        if (typeof target === 'number' || typeof target === 'string') {
            const n = Math.trunc(Number(target));
            return Number.isSafeInteger(n) && n > 0 ? n : 0;
        }
        if (target && typeof target === 'object') {
            const active = Math.trunc(Number(getActiveCharacterId(target) || 0));
            if (active > 0) return active;
            const direct = Math.trunc(Number(target.characterId || target.id || 0));
            return Number.isSafeInteger(direct) && direct > 0 ? direct : 0;
        }
        return 0;
    }

    async function get(target) {
        const charId = resolveCharId(target);
        if (!charId) {
            return { characterId: 0, ...computeLevelFromTotalXp(0, xpConfig) };
        }
        const row = database?.getCharacterXp
            ? await database.getCharacterXp(charId)
            : null;
        const total = Math.max(0, Math.trunc(Number(row?.xp_total ?? row?.xpTotal ?? 0)));
        return {
            characterId: charId,
            ...computeLevelFromTotalXp(total, xpConfig),
            updatedAt: row?.updated_at || null,
        };
    }

    async function history(target, limit = 25) {
        const charId = resolveCharId(target);
        if (!charId || !database?.listXpHistory) return [];
        const rows = await database.listXpHistory(charId, Math.max(1, Math.min(100, Number(limit) || 25)));
        return (Array.isArray(rows) ? rows : []).map((r) => ({
            id: Number(r.id || 0),
            reference: String(r.reference || ''),
            characterId: Number(r.character_id || charId),
            source: String(r.source || ''),
            amount: Number(r.amount || 0),
            levelBefore: Number(r.level_before || 1),
            levelAfter: Number(r.level_after || 1),
            reason: String(r.reason || ''),
            metadata: (() => {
                try { return r.metadata_json ? JSON.parse(r.metadata_json) : {}; } catch (_) { return {}; }
            })(),
            createdAt: r.created_at || null,
        }));
    }

    async function grant({
        characterId = null,
        player = null,
        source = '',
        amount = null,
        reason = '',
        reference = '',
        metadata = {},
    } = {}) {
        const charId = resolveCharId(characterId || player);
        const cleanSource = String(source || '').trim().toLowerCase();
        const cleanRef = String(reference || '').trim().slice(0, 160);
        const cleanReason = String(reason || '').trim().slice(0, 240);

        if (!charId) {
            return { ok: false, reason: 'invalid_character', message: 'Personagem inválido para concessão de XP.' };
        }
        const sourceDef = xpConfig.sources[cleanSource];
        if (!sourceDef || sourceDef.enabled === false) {
            logger.warn?.(`[viccs-core][xp] char=#${charId} source=${cleanSource || '-'} ref=${cleanRef || '-'} accepted=false reason=invalid_source`);
            return { ok: false, reason: 'invalid_source', message: `Fonte de XP inválida ou desativada: ${cleanSource}` };
        }
        if (sourceDef.ready === false) {
            logger.warn?.(`[viccs-core][xp] char=#${charId} source=${cleanSource} ref=${cleanRef || '-'} accepted=false reason=source_not_ready`);
            return { ok: false, reason: 'source_not_ready', message: `Fonte de XP ainda não está ativa: ${cleanSource}` };
        }
        if (!cleanRef) {
            return { ok: false, reason: 'missing_reference', message: 'Referência idempotente obrigatória para concessão de XP.' };
        }
        if (!cleanReason) {
            return { ok: false, reason: 'missing_reason', message: 'Motivo obrigatório para concessão de XP.' };
        }

        const effectiveAmount = amount === null || amount === undefined
            ? Math.trunc(Number(sourceDef.defaultAmount) || 0)
            : Math.trunc(Number(amount));
        if (!Number.isFinite(effectiveAmount) || effectiveAmount <= 0 || effectiveAmount > 100000) {
            return { ok: false, reason: 'invalid_amount', message: 'Quantidade de XP inválida.' };
        }

        const existing = database?.getXpLedgerByReference
            ? await database.getXpLedgerByReference(cleanRef)
            : null;
        if (existing) {
            const profile = await get(charId);
            logger.info?.(
                `[viccs-core][xp] char=#${charId} source=${cleanSource} amount=${effectiveAmount} total=${profile.xpTotal} level=${profile.level}->${profile.level} ref=${cleanRef} accepted=false reason=duplicate_reference`,
            );
            return {
                ok: true,
                duplicate: true,
                granted: false,
                amount: 0,
                profile,
                leveledUp: false,
            };
        }

        const before = await get(charId);
        const nextTotal = before.xpTotal + effectiveAmount;
        const computed = computeLevelFromTotalXp(nextTotal, xpConfig);
        const metaJson = (() => {
            try { return JSON.stringify(metadata && typeof metadata === 'object' ? metadata : {}); } catch (_) { return '{}'; }
        })();

        const writeRes = await database.recordXpGrantAtomic({
            reference: cleanRef,
            characterId: charId,
            source: cleanSource,
            amount: effectiveAmount,
            levelBefore: before.level,
            levelAfter: computed.level,
            xpTotalAfter: nextTotal,
            reason: cleanReason,
            metadataJson: metaJson,
        });

        if (writeRes?.duplicate) {
            const profile = await get(charId);
            return {
                ok: true,
                duplicate: true,
                granted: false,
                amount: 0,
                profile,
                leveledUp: false,
            };
        }

        const profile = { characterId: charId, ...computed };
        const leveledUp = computed.level > before.level;

        logger.info?.(
            `[viccs-core][xp] char=#${charId} source=${cleanSource} amount=${effectiveAmount} total=${computed.xpTotal} level=${before.level}->${computed.level} ref=${cleanRef} accepted=true reason=${cleanReason}`,
        );

        // Espelhamento best-effort em hmp-progression (nunca bloqueia)
        const targetPlayer = player || getPlayerByCharId(charId) || null;
        const progApi = getProgressionApi?.();
        if (progApi?.progression?.add) {
            try {
                await progApi.progression.add(charId, effectiveAmount, {
                    reference: `viccs-xp:${cleanRef}`,
                    resource: 'viccs-core',
                    reason: `${cleanSource}: ${cleanReason}`,
                    metadata: { source: cleanSource, levelAfter: computed.level },
                });
                if (leveledUp && targetPlayer && typeof progApi.progression.setLevel === 'function') {
                    await progApi.progression.setLevel(targetPlayer, Math.min(40, computed.level), {
                        reference: `viccs-xp-lvl:${cleanRef}`,
                        resource: 'viccs-core',
                        reason: `Nível Accio ${computed.level}`,
                    }).catch(() => {});
                }
            } catch (_) {}
        }

        const eventPayload = {
            characterId: charId,
            playerId: targetPlayer?.id ?? null,
            player: targetPlayer,
            source: cleanSource,
            amount: effectiveAmount,
            reason: cleanReason,
            reference: cleanRef,
            levelBefore: before.level,
            levelAfter: computed.level,
            leveledUp,
            profile,
        };

        try {
            events?.emit?.('viccs:xp:changed', eventPayload);
        } catch (_) {}
        if (targetPlayer && targetPlayer.connected !== false && typeof targetPlayer.emit === 'function') {
            try {
                const { player: _drop, ...wirePayload } = eventPayload;
                targetPlayer.emit('viccs:xp:changed', JSON.stringify(wirePayload));
            } catch (_) {}
        }

        return {
            ok: true,
            duplicate: false,
            granted: true,
            amount: effectiveAmount,
            levelBefore: before.level,
            levelAfter: computed.level,
            leveledUp,
            profile,
        };
    }

    return Object.freeze({
        get,
        grant,
        history,
        getConfig,
        reloadConfig,
        computeLevel: (total) => computeLevelFromTotalXp(total, xpConfig),
        xpRequiredForNextLevel: (lvl) => xpRequiredForNextLevel(lvl, xpConfig),
    });
}

module.exports = {
    createXpService,
    loadXpConfig,
    xpRequiredForNextLevel,
    computeLevelFromTotalXp,
    DEFAULT_XP_CONFIG,
};

