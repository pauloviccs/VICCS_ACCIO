// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Serviço Autoritativo de Life Skills (Motor)
// Arquivo: server/resources/viccs-lifeskills/server/service.js
//
// Regras invioláveis:
//  - Fonte única de nível/XP (nunca duplica em viccs-classes).
//  - Lê academic_year de viccs-characters.profiles.get(charId).
//  - Lê profissão de viccs-classes.professions.get(charId).
//  - Bloqueio total de Cristais (CRYSTALS_FORBIDDEN).
//  - Taxa Hogwarts = 0 G; Hogsmeade > 0 G via debitWithGuardrail + estorno.
//  - Venda NPC via creditWithGuardrail + rollback se falhar.
//  - Ledger idempotente por `ref`.
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('node:crypto');
const defaultConfig = require('../config/default.json');
const {
    SKILL_IDS,
    SKILL_META,
    normalizeSkillId,
    formatSkillLabelPt,
    formatToolLabelPt,
    xpRequiredForLevel,
    getTierForLevel,
    getTierNumber,
    getLevelCapForYear,
    applyXp,
    computeCraftQuality,
    getProfessionBonus,
} = require('./scale');
const { resolveRitualSpec } = require('./gather-ritual');

const GATHER_SKILL_LABELS_PT = Object.freeze({
    herbology: 'Herbologia',
    mining: 'Mineração',
    woodcutting: 'Corte de Madeira',
});

const SEASON_YIELD_KEY_BY_SKILL = Object.freeze({
    herbology: 'herbologyYield',
    mining: 'miningYield',
    woodcutting: 'woodcuttingYield',
});

function resolveCalendarModifiers(raw, skillId) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const yieldKey = SEASON_YIELD_KEY_BY_SKILL[skillId] || null;
    const rawYield = yieldKey && raw[yieldKey] !== undefined && raw[yieldKey] !== null
        ? Number(raw[yieldKey])
        : 1.0;
    const yieldMult = Number.isFinite(rawYield)
        ? Math.max(0.5, Math.min(2.5, rawYield))
        : 1.0;
    const rawRareBonus = raw.rareDropChanceBonus !== undefined && raw.rareDropChanceBonus !== null
        ? Number(raw.rareDropChanceBonus)
        : 0;
    const rareDropChanceBonus = Number.isFinite(rawRareBonus)
        ? Math.max(0, Math.min(0.5, rawRareBonus))
        : 0;
    return {
        yieldMult,
        rareDropChanceBonus,
        yieldKey,
        season: typeof raw.season === 'string' && raw.season.trim()
            ? raw.season.trim().toLowerCase()
            : null,
        crystalAllowed: false,
    };
}

function resolveGatherSkillLabel(skillId) {
    const clean = String(skillId || '').trim().toLowerCase();
    return GATHER_SKILL_LABELS_PT[clean] || SKILL_META[clean]?.label || clean;
}

const QUALITY_POTION_BONUS = Object.freeze({
    common: 1.0,
    fine: 1.15,
    superior: 1.32,
    masterwork: 1.5,
});

function toInt(value, fallback = 0) {
    const n = Math.trunc(Number(value));
    return Number.isFinite(n) ? n : fallback;
}

function toFiniteNumber(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function cloneConfig(raw) {
    const base = JSON.parse(JSON.stringify(defaultConfig));
    if (!raw || typeof raw !== 'object') return base;
    return {
        ...base,
        ...raw,
        scale: { ...base.scale, ...(raw.scale || {}) },
        stations: { ...base.stations, ...(raw.stations || {}) },
        tools: { ...base.tools, ...(raw.tools || {}) },
        economy: { ...base.economy, ...(raw.economy || {}) },
        professionBonuses: { ...base.professionBonuses, ...(raw.professionBonuses || {}) },
        mana: {
            ...base.mana,
            ...(raw.mana || {}),
            baseCostBySkill: {
                ...(base.mana?.baseCostBySkill || {}),
                ...(raw.mana?.baseCostBySkill || {}),
            },
        },
        integration: { ...base.integration, ...(raw.integration || {}) },
        gather: { ...base.gather, ...(raw.gather || {}) },
        yearCaps: { ...base.yearCaps, ...(raw.yearCaps || {}) },
        professionSkillMap: { ...base.professionSkillMap, ...(raw.professionSkillMap || {}) },
    };
}

const INVENTORY_ERROR_MESSAGES_PT = Object.freeze({
    HMP_INVENTORY_OVERWEIGHT: 'Sua mochila está pesada demais para carregar este recurso. Libere peso antes de coletar.',
    HMP_INVENTORY_FULL: 'Sem espaço livre na mochila para guardar este recurso.',
    HMP_INVENTORY_NOT_ENOUGH: 'Quantidade insuficiente deste item na mochila.',
    HMP_INVENTORY_ITEM_UNKNOWN: 'Item desconhecido no inventário.',
    HMP_INVENTORY_NO_CHARACTER: 'Nenhum personagem ativo encontrado.',
    HMP_INVENTORY_NATIVE_OFFLINE: 'Itens nativos exigem um jogador conectado.',
    HMP_INVENTORY_SLOT_EMPTY: 'Este espaço da mochila está vazio.',
    HMP_INVENTORY_NOT_USABLE: 'Este item não pode ser usado agora.',
});

function translateInventoryError(err) {
    const code = String(err?.code || '').trim().toUpperCase();
    if (code && INVENTORY_ERROR_MESSAGES_PT[code]) {
        return INVENTORY_ERROR_MESSAGES_PT[code];
    }
    const rawMsg = err instanceof Error ? err.message : String(err ?? '');
    const msg = rawMsg.trim();
    if (/cannot carry that much weight|overweight/i.test(msg)) {
        return INVENTORY_ERROR_MESSAGES_PT.HMP_INVENTORY_OVERWEIGHT;
    }
    if (/not enough inventory slots|inventory full/i.test(msg)) {
        return INVENTORY_ERROR_MESSAGES_PT.HMP_INVENTORY_FULL;
    }
    if (/not enough/i.test(msg)) {
        return INVENTORY_ERROR_MESSAGES_PT.HMP_INVENTORY_NOT_ENOUGH;
    }
    if (/unknown item/i.test(msg)) {
        return INVENTORY_ERROR_MESSAGES_PT.HMP_INVENTORY_ITEM_UNKNOWN;
    }
    if (/no character is active/i.test(msg)) {
        return INVENTORY_ERROR_MESSAGES_PT.HMP_INVENTORY_NO_CHARACTER;
    }
    if (/native items require an online player/i.test(msg)) {
        return INVENTORY_ERROR_MESSAGES_PT.HMP_INVENTORY_NATIVE_OFFLINE;
    }
    if (/slot is empty/i.test(msg)) {
        return INVENTORY_ERROR_MESSAGES_PT.HMP_INVENTORY_SLOT_EMPTY;
    }
    if (/cannot be used/i.test(msg)) {
        return INVENTORY_ERROR_MESSAGES_PT.HMP_INVENTORY_NOT_USABLE;
    }
    return msg || 'Falha ao atualizar a mochila.';
}

function checkCrystalsForbidden(...sources) {
    for (const src of sources) {
        if (!src || typeof src !== 'object') continue;
        if (src.crystalAllowed === true) return 'Operações de ofício não permitem Cristais.';
        if (src.useCrystals === true) return 'Pagamento em Cristais é proibido em ofícios.';
        if (typeof src.crystals === 'number' && src.crystals > 0) return 'Custos em Cristais não são permitidos em ofícios.';
        const cur = String(src.currency || src.currencyId || src.paymentMethod || '').trim().toLowerCase();
        if (cur === 'crystals' || cur === 'crystal' || cur === 'cristais' || cur === 'cristal') {
            return 'Cristais são estritamente bloqueados em ofícios; use apenas Galeões.';
        }
    }
    return null;
}

function makeInstanceId(prefix = 'ls') {
    if (typeof crypto.randomUUID === 'function') {
        return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function makeRef(prefix, charId, targetId = 'op', nowMs = Date.now()) {
    const cleanTarget = String(targetId || 'op').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 48);
    return `ls:${prefix}:${charId}:${cleanTarget}:${nowMs.toString(36)}`;
}

function resolveCharacterId(player, coreApi = null) {
    if (typeof player === 'number' && Number.isInteger(player) && player > 0) return player;
    if (!player || typeof player !== 'object') return 0;

    const direct = toInt(player.characterId ?? player.activeCharacterId ?? player.character?.id, 0);
    if (direct > 0) return direct;

    try {
        const active = coreApi?.characters?.active?.(player);
        const fromCore = toInt(active?.id, 0);
        if (fromCore > 0) return fromCore;
    } catch (_) {}

    return toInt(player.id, 0);
}

function resolveStationTier(station) {
    return getTierNumber(station?.tierMax ?? station?.maxTier ?? station?.tier ?? 1);
}

function getDefSkillId(def) {
    return normalizeSkillId(def?.skillId ?? def?.skill);
}

function getDefMinLevel(def) {
    return Math.max(1, toInt(def?.minLevel ?? def?.requiredLevel, 1));
}

function getStationAreaString(station) {
    return String(station?.hub || station?.region || station?.location || station?.zone || station?.area || '').trim().toLowerCase();
}

function getRecipeInputs(recipe) {
    if (Array.isArray(recipe?.inputs)) return recipe.inputs;
    if (Array.isArray(recipe?.ingredients)) return recipe.ingredients;
    return [];
}

function getRecipeOutputs(recipe) {
    if (Array.isArray(recipe?.outputs) && recipe.outputs.length > 0) return recipe.outputs;
    if (recipe?.output && typeof recipe.output === 'object') return [recipe.output];
    if (recipe?.outputItemId) return [{ itemId: recipe.outputItemId, qty: recipe.outputQty ?? 1 }];
    return [];
}

function resolveRecipeStage(recipe, primaryOutput = null) {
    const explicit = String(recipe?.stage || primaryOutput?.stage || '').trim().toLowerCase();
    if (explicit && explicit !== 'none') return explicit;
    const kind = String(recipe?.kind || recipe?.action || '').trim().toLowerCase();
    if (kind === 'refine') return 'refined';
    return 'final';
}

function matchesToolRequirement(tool, requiredSpec, def = null) {
    const req = String(requiredSpec || '').trim().toLowerCase();
    if (!req) return true;
    const eqId = String(tool?.itemId || '').trim().toLowerCase();
    const eqType = String(tool?.toolType || tool?.metadata?.toolType || def?.toolType || '').trim().toLowerCase();
    if (eqId && eqId === req) return true;
    if (eqType && eqType === req) return true;
    if (req.endsWith('*') && eqId && eqId.startsWith(req.slice(0, -1))) return true;
    const reqTierMatch = req.match(/^([a-z0-9_]+?)_t(\d+)$/);
    if (reqTierMatch) {
        const reqPrefix = `${reqTierMatch[1]}_t`;
        const reqTier = Number(reqTierMatch[2]) || 1;
        if (eqId.startsWith(reqPrefix)) {
            const eqTierMatch = eqId.match(/^([a-z0-9_]+?)_t(\d+)$/);
            if (eqTierMatch && (Number(eqTierMatch[2]) || 1) >= reqTier) return true;
        }
        if (eqType && reqTierMatch[1].endsWith(eqType)) {
            const eqTier = getTierNumber(tool?.tier ?? def?.tier ?? 1);
            if (eqTier >= reqTier) return true;
        }
    }
    if (eqType && req.includes(eqType)) {
        const reqTierNum = req.match(/_t(\d+)$/);
        const eqTier = getTierNumber(tool?.tier ?? def?.tier ?? 1);
        if (!reqTierNum || eqTier >= (Number(reqTierNum[1]) || 1)) return true;
    }
    return false;
}

function resolveNativeBlipIcon(rawIcon) {
    if (typeof rawIcon !== 'string') return undefined;
    const trimmed = rawIcon.trim();
    if (!trimmed || trimmed.includes('://') || trimmed.includes('/')) return undefined;
    return trimmed;
}

function isHogwartsStation(station) {
    if (!station || typeof station !== 'object') return false;
    if (station.isHogwarts === true) return true;
    const hub = getStationAreaString(station);
    return hub === 'hogwarts' || hub.includes('hogwarts');
}

function isHogsmeadeStation(station) {
    if (!station || typeof station !== 'object') return false;
    if (station.isHogsmeade === true) return true;
    const hub = getStationAreaString(station);
    return hub === 'hogsmeade' || hub.includes('hogsmeade');
}

function createLifeSkillService({
    database,
    getCatalogApi = () => null,
    getInventoryApi = () => null,
    getEconomyApi = () => null,
    getCharactersApi = () => null,
    getClassesApi = () => null,
    getToolsApi = () => null,
    getBlipsApi = () => null,
    getCoreApi = () => null,
    getTalentsApi = () => null,
    getXpApi = () => null,
    events = null,
    logger = null,
    config: initialConfig = defaultConfig,
    now = () => Date.now(),
    rng = Math.random,
} = {}) {
    if (!database) {
        throw new Error('[viccs-lifeskills] database é obrigatório para createLifeSkillService.');
    }

    let config = cloneConfig(initialConfig);
    const stationRegistry = new Map(); // stationId -> stationDef (mutated in-place on hot-reload)
    const stationDefaults = new Map(); // stationId -> immutable baseline clone
    let stationOverrides = {}; // stationId -> { x, y, z, mapId?, area? }

    function cloneStation(st) {
        if (!st || typeof st !== 'object') return null;
        const copy = { ...st };
        if (st.position && typeof st.position === 'object') {
            copy.position = { ...st.position };
        }
        return copy;
    }

    function normalizeStationOverrideEntry(raw) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
        const srcPos = raw.position && typeof raw.position === 'object' ? raw.position : raw;
        const x = Number(srcPos.x);
        const y = Number(srcPos.y);
        const z = Number(srcPos.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        if (Math.abs(x) > 2000000 || Math.abs(y) > 2000000 || Math.abs(z) > 2000000) return null;
        const entry = {
            x: Math.abs(x) < 1e-12 ? 0 : Number(x.toFixed(4)),
            y: Math.abs(y) < 1e-12 ? 0 : Number(y.toFixed(4)),
            z: Math.abs(z) < 1e-12 ? 0 : Number(z.toFixed(4)),
        };
        if (typeof raw.mapId === 'string') {
            const cleanMap = raw.mapId.trim();
            if (/^[A-Za-z0-9_.-]{1,64}$/.test(cleanMap) && !cleanMap.includes('..')) {
                entry.mapId = cleanMap;
            }
        }
        if (typeof raw.area === 'string' && raw.area.trim() && !/[<>]/.test(raw.area)) {
            entry.area = raw.area.trim().slice(0, 80);
        }
        return entry;
    }

    function applyEntryToStationInPlace(target, base, ov) {
        // Restore defaults first so removed overrides cleanly revert.
        for (const key of Object.keys(base)) {
            if (key === 'position') {
                target.position = base.position ? { ...base.position } : null;
            } else {
                target[key] = base[key];
            }
        }
        if (ov) {
            target.position = { x: ov.x, y: ov.y, z: ov.z };
            if (ov.mapId) target.mapId = ov.mapId;
            if (ov.area) {
                target.area = ov.area;
            }
        }
    }

    function warn(msg) {
        if (logger && typeof logger.warn === 'function') {
            try { logger.warn(`[viccs-lifeskills] ${msg}`); } catch (_) {}
        }
    }

    function emit(name, payload) {
        if (!events || typeof events.emit !== 'function') return;
        try {
            events.emit(name, payload);
        } catch (err) {
            warn(`Falha ao emitir '${name}': ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    function resolveApi(getter) {
        try {
            return typeof getter === 'function' ? getter() : getter;
        } catch (_) {
            return null;
        }
    }

    function getCharId(player) {
        return resolveCharacterId(player, resolveApi(getCoreApi));
    }

    async function getAcademicYear(charId) {
        const charsApi = resolveApi(getCharactersApi);
        const getter = charsApi?.profiles?.get;
        if (typeof getter !== 'function' || !charId) return 1;
        try {
            const profile = await Promise.resolve(getter(charId));
            const rawYear = toInt(profile?.academic_year ?? profile?.academicYear, 1);
            return Math.max(1, Math.min(7, rawYear || 1));
        } catch (err) {
            warn(`Falha ao ler academic_year do char ${charId}: ${err instanceof Error ? err.message : String(err)}`);
            return 1;
        }
    }

    async function getProfession(charId) {
        const classesApi = resolveApi(getClassesApi);
        const getter = classesApi?.professions?.get;
        if (typeof getter !== 'function' || !charId) return null;
        try {
            const prof = await Promise.resolve(getter(charId));
            if (!prof) return null;
            if (typeof prof === 'string') {
                return { professionId: prof.trim().toLowerCase(), label: prof.trim() };
            }
            const id = String(prof.profession_id || prof.professionId || prof.id || '').trim().toLowerCase();
            if (!id) return null;
            return {
                professionId: id,
                label: String(prof.profession_label || prof.professionLabel || prof.label || id),
                category: String(prof.profession_category || prof.category || ''),
            };
        } catch (err) {
            warn(`Falha ao ler profissão do char ${charId}: ${err instanceof Error ? err.message : String(err)}`);
            return null;
        }
    }

    function computeStationFee(station) {
        if (!station || typeof station !== 'object') return 0;
        if (isHogwartsStation(station)) {
            return Math.max(0, toInt(config.stations.hogwartsBaseFee, 0));
        }
        const base = Math.max(0, toInt(station.feeGalleons ?? station.fee ?? 0, 0));
        if (base <= 0) return 0;
        let fee = base;
        if (isHogsmeadeStation(station)) {
            const mult = Math.max(0, toFiniteNumber(config.stations.hogsmeadeFeeMultiplier, 1));
            fee = Math.max(0, Math.round(base * mult));
        }
        if (fee > 0 && config.integration?.applyEconomyModifiers !== false) {
            const econ = resolveApi(getEconomyApi);
            if (typeof econ?.policy?.computeStationFee === 'function') {
                try {
                    const adjusted = Number(econ.policy.computeStationFee(fee));
                    if (Number.isFinite(adjusted) && adjusted >= 0) {
                        fee = Math.round(adjusted);
                    }
                } catch (_) {}
            }
        }
        return fee;
    }

    function computeRepairCost(missingDurability, maxDurability, basePrice) {
        const missing = Number(missingDurability);
        const maxDur = Number(maxDurability);
        const base = Math.max(0, toFiniteNumber(basePrice, 0));
        if (!Number.isFinite(missing) || missing <= 0 || !Number.isFinite(maxDur) || maxDur <= 0 || base <= 0) {
            return 0;
        }
        const localMult = Math.max(0, toFiniteNumber(config.tools?.repairMultiplier, 1));
        if (localMult <= 0) return 0;
        let cost = null;
        if (config.integration?.applyEconomyModifiers !== false) {
            const econ = resolveApi(getEconomyApi);
            if (typeof econ?.policy?.computeRepairCost === 'function') {
                try {
                    const ecoCost = Number(econ.policy.computeRepairCost(missing, maxDur, base));
                    if (Number.isFinite(ecoCost) && ecoCost >= 0) {
                        cost = ecoCost * localMult;
                    }
                } catch (_) {}
            }
        }
        if (cost === null) {
            cost = base * Math.min(1, missing / maxDur) * localMult;
        }
        return cost <= 0 ? 0 : Math.max(1, Math.round(cost));
    }

    async function resolveTalentModifiers(charId, player, explicitModifiers = null) {
        if (config.integration?.applyTalentModifiers === false) return null;
        if (explicitModifiers && typeof explicitModifiers === 'object') return explicitModifiers;
        const talentsMod = resolveApi(getTalentsApi);
        const svc = talentsMod?.talents || talentsMod;
        if (!svc || typeof svc !== 'object') return null;
        try {
            if (typeof svc.getPlayerModifiers === 'function' && charId) {
                return await Promise.resolve(svc.getPlayerModifiers(charId));
            }
            if (typeof svc.getModifiers === 'function') {
                return await Promise.resolve(svc.getModifiers(player));
            }
            if (typeof svc.getCachedModifiers === 'function' && charId) {
                return svc.getCachedModifiers(charId) || null;
            }
        } catch (_) {}
        return null;
    }

    function clampMultiplier(value, min = 0.5, max = 2.5, fallback = 1) {
        const n = Number(value);
        if (!Number.isFinite(n) || n <= 0) return fallback;
        return Math.max(min, Math.min(max, n));
    }

    async function grantCharacterXpIfEnabled({ player, charId, skillXp, source, reference, reason, metadata = {} }) {
        const ratio = toFiniteNumber(config.integration?.characterXpRatio, 0.25);
        const baseSkillXp = Math.max(0, toFiniteNumber(skillXp, 0));
        if (!(ratio > 0) || !(baseSkillXp > 0) || !charId) return null;
        const xpApi = resolveApi(getXpApi) || resolveApi(getCoreApi)?.xp || null;
        if (typeof xpApi?.grant !== 'function') return null;

        let effectiveSource = String(source || 'item_collected').trim().toLowerCase();
        if (effectiveSource === 'crafting') {
            try {
                const srcCfg = xpApi.getConfig?.()?.sources;
                if (!srcCfg || srcCfg.crafting?.enabled !== true) {
                    effectiveSource = 'item_collected';
                }
            } catch (_) {
                effectiveSource = 'item_collected';
            }
        }

        const amount = Math.max(1, Math.round(baseSkillXp * ratio));
        try {
            return await Promise.resolve(xpApi.grant({
                characterId: charId,
                player,
                source: effectiveSource,
                amount,
                reference,
                reason,
                metadata,
            }));
        } catch (err) {
            warn(`Falha ao conceder XP de personagem (${effectiveSource}): ${err?.message || err}`);
            return null;
        }
    }

    function buildSkillView(skillId, row, { academicYear, profession }) {
        const meta = SKILL_META[skillId];
        const level = row ? Math.max(1, toInt(row.level, 1)) : 1;
        const xp = row ? Math.max(0, toInt(row.xp, 0)) : 0;
        const aptitudeLevel = row ? Math.max(0, toInt(row.aptitude_level, 0)) : 0;
        const aptitudeXp = row ? Math.max(0, toInt(row.aptitude_xp, 0)) : 0;
        const specialized = Boolean(row?.specialized);
        const maxLevel = Math.max(1, toInt(config.scale.maxLevel, 50));
        const specThreshold = Math.max(1, toInt(config.scale.specializationThresholdLevel, 30));
        const yearCap = getLevelCapForYear(academicYear, config.yearCaps);
        const capForYear = config.scale.enforceYearCaps !== false ? Math.min(maxLevel, yearCap) : maxLevel;
        const effectiveCap = (config.scale.enforceSpecializations !== false && !specialized)
            ? Math.min(capForYear, specThreshold)
            : capForYear;
        const bonus = getProfessionBonus(profession, skillId, config);
        const nextLevelXp = level >= maxLevel
            ? Math.max(1, toInt(config.scale.aptitudeXpPerLevel, 1000))
            : xpRequiredForLevel(level, config.scale.baseXpPerLevel);

        return {
            id: skillId,
            label: meta.label,
            chain: meta.chain,
            chainLabel: meta.chainLabel,
            type: meta.type,
            pairedSkill: meta.pairedSkill,
            toolType: meta.toolType,
            icon: meta.icon,
            description: meta.description,
            level,
            xp,
            nextLevelXp,
            tier: getTierForLevel(level),
            aptitudeLevel,
            aptitudeXp,
            aptitudeXpPerLevel: Math.max(1, toInt(config.scale.aptitudeXpPerLevel, 1000)),
            specialized,
            capForYear,
            effectiveCap,
            specializationThresholdLevel: specThreshold,
            bonus,
        };
    }

    async function getSnapshot(player) {
        const charId = getCharId(player);
        if (!charId) {
            return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };
        }

        const [progressRows, discoveries, academicYear, profession] = await Promise.all([
            database.listProgress(charId),
            database.listDiscoveries(charId),
            getAcademicYear(charId),
            getProfession(charId),
        ]);

        const bySkill = new Map(progressRows.map((r) => [r.skill_id, r]));
        let topSpecializationsUsed = 0;
        const skills = SKILL_IDS.map((skillId) => {
            const view = buildSkillView(skillId, bySkill.get(skillId) || null, { academicYear, profession });
            if (view.specialized) topSpecializationsUsed += 1;
            return view;
        });

        const maxTopSpecializations = Math.max(1, toInt(config.scale.maxTopSpecializations, 2));
        const skillsById = Object.fromEntries(skills.map((s) => [s.id, s]));

        return {
            ok: true,
            characterId: charId,
            academicYear,
            profession,
            skills,
            skillsById,
            topSpecializationsUsed,
            maxTopSpecializations,
            specializationThresholdLevel: Math.max(1, toInt(config.scale.specializationThresholdLevel, 30)),
            respecFeeGalleons: Math.max(0, toInt(config.scale.respecFeeGalleons, 150)),
            respecCooldownHours: Math.max(0, toInt(config.scale.respecCooldownHours, 72)),
            discoveredNodesCount: discoveries.length,
            discoveredNodeIds: discoveries.map((d) => d.node_id),
        };
    }

    async function grantSkillXp(player, skillId, baseAmount, opts = {}) {
        const crystalErr = checkCrystalsForbidden(opts);
        if (crystalErr) return { ok: false, code: 'CRYSTALS_FORBIDDEN', reason: crystalErr };

        const charId = getCharId(player);
        if (!charId) return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };

        const cleanSkill = normalizeSkillId(skillId);
        if (!cleanSkill) return { ok: false, code: 'INVALID_SKILL', reason: `Ofício inválido: ${String(skillId)}` };

        const amountBase = Math.max(0, toFiniteNumber(baseAmount, 0));
        const [existing, academicYear, profession] = await Promise.all([
            database.getProgress(charId, cleanSkill),
            getAcademicYear(charId),
            getProfession(charId),
        ]);

        const bonus = getProfessionBonus(profession, cleanSkill, config);
        const globalMult = Math.max(0, toFiniteNumber(config.scale.xpMultiplier, 1));
        const skipMultipliers = opts.raw === true;
        const effectiveAmount = skipMultipliers
            ? Math.round(amountBase)
            : Math.round(amountBase * globalMult * bonus.xpMultiplier);

        const prev = existing || {
            character_id: charId,
            skill_id: cleanSkill,
            level: 1,
            xp: 0,
            aptitude_level: 0,
            aptitude_xp: 0,
            specialized: false,
        };

        const outcome = applyXp({
            level: prev.level,
            xp: prev.xp,
            aptitudeLevel: prev.aptitude_level,
            aptitudeXp: prev.aptitude_xp,
            amount: effectiveAmount,
            academicYear,
            specialized: prev.specialized,
            config,
        });

        await database.upsertProgress(charId, cleanSkill, {
            xp: outcome.xp,
            level: outcome.level,
            aptitude_xp: outcome.aptitudeXp,
            aptitude_level: outcome.aptitudeLevel,
            specialized: prev.specialized,
        });

        const payload = {
            player,
            characterId: charId,
            skillId: cleanSkill,
            source: opts.source || 'action',
            baseAmount: amountBase,
            amount: outcome.appliedXp,
            bonus,
            academicYear,
            level: outcome.level,
            previousLevel: prev.level,
            xp: outcome.xp,
            nextLevelXp: outcome.nextLevelXp,
            tier: outcome.tier,
            aptitudeLevel: outcome.aptitudeLevel,
            aptitudeXp: outcome.aptitudeXp,
            leveledUp: outcome.leveledUp,
            aptitudeUp: outcome.aptitudeUp,
            capped: outcome.capped,
            cappedReason: outcome.cappedReason,
            effectiveCap: outcome.effectiveCap,
        };

        emit('viccs:lifeskill:xpGained', payload);
        if (outcome.leveledUp) {
            emit('viccs:lifeskill:levelUp', payload);
        }
        if (outcome.aptitudeUp) {
            emit('viccs:lifeskill:aptitudeUp', payload);
        }

        return { ok: true, ...payload };
    }

    async function activateSpecialization(player, skillId, opts = {}) {
        const crystalErr = checkCrystalsForbidden(opts);
        if (crystalErr) return { ok: false, code: 'CRYSTALS_FORBIDDEN', reason: crystalErr };

        const charId = getCharId(player);
        if (!charId) return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };

        const cleanSkill = normalizeSkillId(skillId);
        if (!cleanSkill) return { ok: false, code: 'INVALID_SKILL', reason: `Ofício inválido: ${String(skillId)}` };

        const maxSpecs = Math.max(1, toInt(config.scale.maxTopSpecializations, 2));
        const allProgress = await database.listProgress(charId);
        const existing = allProgress.find((r) => r.skill_id === cleanSkill) || null;
        if (existing?.specialized) {
            return {
                ok: true,
                alreadySpecialized: true,
                skillId: cleanSkill,
                topSpecializationsUsed: allProgress.filter((r) => r.specialized).length,
                maxTopSpecializations: maxSpecs,
            };
        }

        const used = allProgress.filter((r) => r.specialized).length;
        if (used >= maxSpecs) {
            return {
                ok: false,
                code: 'MAX_SPECIALIZATIONS_REACHED',
                reason: `Limite máximo de ${maxSpecs} especializações de topo atingido. Use respec para trocar.`,
                topSpecializationsUsed: used,
                maxTopSpecializations: maxSpecs,
            };
        }

        const ref = String(opts.ref || makeRef('spec', charId, cleanSkill, now()));
        const prev = existing || { level: 1, xp: 0, aptitude_level: 0, aptitude_xp: 0 };
        const updated = await database.upsertProgress(charId, cleanSkill, {
            xp: prev.xp,
            level: prev.level,
            aptitude_xp: prev.aptitude_xp,
            aptitude_level: prev.aptitude_level,
            specialized: true,
        });

        await database.appendLedger({
            ref,
            character_id: charId,
            skill_id: cleanSkill,
            action: 'specialize',
            target_id: cleanSkill,
            items: [],
            galleons_delta: 0,
            xp_delta: 0,
        });

        emit('viccs:lifeskill:specialized', {
            player,
            characterId: charId,
            action: 'activate',
            skillId: cleanSkill,
            topSpecializationsUsed: used + 1,
            maxTopSpecializations: maxSpecs,
        });

        return {
            ok: true,
            skillId: cleanSkill,
            progress: updated,
            topSpecializationsUsed: used + 1,
            maxTopSpecializations: maxSpecs,
            ref,
        };
    }

    async function respecSpecialization(player, fromSkillId, toSkillId = null, opts = {}) {
        const crystalErr = checkCrystalsForbidden(opts);
        if (crystalErr) return { ok: false, code: 'CRYSTALS_FORBIDDEN', reason: crystalErr };

        const charId = getCharId(player);
        if (!charId) return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };

        const fromSkill = normalizeSkillId(fromSkillId);
        if (!fromSkill) return { ok: false, code: 'INVALID_SKILL', reason: `Ofício de origem inválido: ${String(fromSkillId)}` };

        const toSkill = toSkillId ? normalizeSkillId(toSkillId) : null;
        if (toSkillId && !toSkill) return { ok: false, code: 'INVALID_TARGET_SKILL', reason: `Ofício de destino inválido: ${String(toSkillId)}` };
        if (toSkill && toSkill === fromSkill) return { ok: false, code: 'SAME_SKILL', reason: 'Origem e destino devem ser diferentes.' };

        const ref = String(opts.ref || makeRef('respec', charId, `${fromSkill}-${toSkill || 'none'}`, now()));
        if (opts.ref && await database.hasLedgerRef(ref)) {
            return { ok: true, idempotent: true, ref, fromSkillId: fromSkill, toSkillId: toSkill };
        }

        const fromRow = await database.getProgress(charId, fromSkill);
        if (!fromRow?.specialized) {
            return { ok: false, code: 'NOT_SPECIALIZED', reason: `O ofício '${fromSkill}' não está especializado.` };
        }

        if (toSkill) {
            const toRow = await database.getProgress(charId, toSkill);
            if (toRow?.specialized) {
                return { ok: false, code: 'ALREADY_SPECIALIZED', reason: `O ofício '${toSkill}' já está especializado.` };
            }
        }

        const cooldownHours = Math.max(0, toInt(config.scale.respecCooldownHours, 72));
        if (cooldownHours > 0 && opts.bypassCooldown !== true) {
            const lastRespecAt = await database.getLastRespecAt(charId);
            if (lastRespecAt) {
                const elapsedMs = now() - lastRespecAt;
                const cooldownMs = cooldownHours * 3600 * 1000;
                if (elapsedMs < cooldownMs) {
                    const remainingMs = cooldownMs - elapsedMs;
                    return {
                        ok: false,
                        code: 'RESPEC_COOLDOWN',
                        reason: `Aguarde ${Math.ceil(remainingMs / 3600000)}h para trocar especialização novamente.`,
                        remainingMs,
                        cooldownHours,
                    };
                }
            }
        }

        const fee = Math.max(0, toInt(config.scale.respecFeeGalleons, 150));
        if (fee > 0) {
            const econ = resolveApi(getEconomyApi);
            if (!econ?.policy?.debitWithGuardrail) {
                return { ok: false, code: 'ECONOMY_UNAVAILABLE', reason: 'Serviço econômico indisponível para cobrar taxa de respec.' };
            }
            const debitRes = await econ.policy.debitWithGuardrail(player, fee, {
                resource: 'viccs-lifeskills',
                currency: 'galleons',
                sink: 'lifeskill_respec',
                reference: `${ref}:fee`,
                memo: `Respec de ofício: ${fromSkill}${toSkill ? ` -> ${toSkill}` : ''}`,
                characterId: charId,
            });
            if (!debitRes?.ok) {
                return {
                    ok: false,
                    code: debitRes?.reason === 'insufficient_funds' ? 'INSUFFICIENT_FUNDS' : 'FEE_DEBIT_FAILED',
                    reason: debitRes?.error || 'Falha ao cobrar taxa em Galeões para respec.',
                    required: fee,
                };
            }
        }

        try {
            // Zera apenas a flag specialized preservando nível histórico seguro (sem apagar progresso).
            await database.upsertProgress(charId, fromSkill, {
                xp: fromRow.xp,
                level: fromRow.level,
                aptitude_xp: fromRow.aptitude_xp,
                aptitude_level: fromRow.aptitude_level,
                specialized: false,
            });

            if (toSkill) {
                const toRow = (await database.getProgress(charId, toSkill)) || {
                    level: 1,
                    xp: 0,
                    aptitude_level: 0,
                    aptitude_xp: 0,
                };
                await database.upsertProgress(charId, toSkill, {
                    xp: toRow.xp,
                    level: toRow.level,
                    aptitude_xp: toRow.aptitude_xp,
                    aptitude_level: toRow.aptitude_level,
                    specialized: true,
                });
            }

            await database.appendLedger({
                ref,
                character_id: charId,
                skill_id: toSkill || fromSkill,
                action: 'respec',
                target_id: `${fromSkill}->${toSkill || 'none'}`,
                items: [],
                galleons_delta: -fee,
                xp_delta: 0,
            });
        } catch (err) {
            if (fee > 0) {
                const econ = resolveApi(getEconomyApi);
                if (econ?.policy?.creditWithGuardrail) {
                    await econ.policy.creditWithGuardrail(player, fee, {
                        resource: 'viccs-lifeskills',
                        reference: `${ref}:refund`,
                        memo: `Estorno respec falho (${fromSkill})`,
                        bypassCap: true,
                        characterId: charId,
                    }).catch((refundErr) => warn(`Falha ao estornar respec: ${refundErr?.message || refundErr}`));
                }
            }
            throw err;
        }

        const used = await database.countTopSpecializations(charId);
        emit('viccs:lifeskill:specialized', {
            player,
            characterId: charId,
            action: 'respec',
            fromSkillId: fromSkill,
            toSkillId: toSkill,
            feeGalleons: fee,
            topSpecializationsUsed: used,
            maxTopSpecializations: Math.max(1, toInt(config.scale.maxTopSpecializations, 2)),
        });

        return {
            ok: true,
            fromSkillId: fromSkill,
            toSkillId: toSkill,
            feeGalleons: fee,
            preservedLevel: fromRow.level,
            topSpecializationsUsed: used,
            ref,
        };
    }

    async function discoverNode(player, nodeDef, opts = {}) {
        const charId = getCharId(player);
        if (!charId) return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };

        const nodeId = String(nodeDef?.id || nodeDef?.nodeId || '').trim();
        if (!nodeId) return { ok: false, code: 'INVALID_NODE', reason: 'Nó inválido para descoberta.' };

        const { inserted } = await database.recordDiscovery(charId, nodeId);

        const blipsApi = opts.blipsApi || resolveApi(getBlipsApi);
        if (blipsApi?.markers?.upsert && nodeDef?.position) {
            try {
                const nativeIcon = resolveNativeBlipIcon(nodeDef.icon);
                const markerPayload = {
                    id: `ls_node_${nodeId}`,
                    resource: 'viccs-lifeskills',
                    kind: 'marker',
                    areaId: String(nodeDef.mapId || 'Overland').trim() || 'Overland',
                    category: 'lifeskill',
                    label: String(nodeDef.label || nodeId),
                    position: nodeDef.position,
                    audience: [player],
                    ttl: 0,
                    showOnHud: false,
                    showDistance: true,
                };
                if (nativeIcon) markerPayload.icon = nativeIcon;
                await Promise.resolve(blipsApi.markers.upsert(markerPayload));
            } catch (err) {
                warn(`Falha ao registrar blip privado do nó '${nodeId}': ${err?.message || err}`);
            }
        }

        if (inserted) {
            emit('viccs:lifeskill:nodeDiscovered', {
                player,
                characterId: charId,
                nodeId,
                skillId: getDefSkillId(nodeDef) || null,
                label: String(nodeDef?.label || nodeId),
                position: nodeDef?.position || null,
            });
        }

        return { ok: true, nodeId, newlyDiscovered: inserted };
    }

    function registerStations(stations = []) {
        if (!Array.isArray(stations)) return 0;
        let count = 0;
        for (const st of stations) {
            const id = String(st?.id || '').trim();
            if (!id) continue;
            const base = cloneStation({ ...st, id });
            stationDefaults.set(id, base);
            const existing = stationRegistry.get(id);
            const ov = stationOverrides[id] || null;
            if (existing) {
                applyEntryToStationInPlace(existing, base, ov);
            } else {
                const live = cloneStation(base);
                applyEntryToStationInPlace(live, base, ov);
                stationRegistry.set(id, live);
            }
            count += 1;
        }
        return count;
    }

    function applyStationOverrides(overrideMap = {}) {
        const rawSource = overrideMap && typeof overrideMap === 'object' && !Array.isArray(overrideMap)
            ? (overrideMap.stations && typeof overrideMap.stations === 'object' && !Array.isArray(overrideMap.stations)
                ? overrideMap.stations
                : overrideMap)
            : {};

        const nextOverrides = {};
        for (const [rawId, rawVal] of Object.entries(rawSource)) {
            if (rawId.startsWith('$') || rawId === 'updatedAt') continue;
            const id = String(rawId || '').trim();
            if (!id) continue;
            const normalized = normalizeStationOverrideEntry(rawVal);
            if (normalized) {
                nextOverrides[id] = normalized;
            }
        }
        stationOverrides = nextOverrides;

        let applied = 0;
        let reset = 0;
        for (const [id, base] of stationDefaults.entries()) {
            const ov = stationOverrides[id] || null;
            let live = stationRegistry.get(id);
            if (!live) {
                live = cloneStation(base);
                stationRegistry.set(id, live);
            }
            applyEntryToStationInPlace(live, base, ov);
            if (ov) applied += 1;
            else reset += 1;
        }

        return { ok: true, applied, reset, total: stationRegistry.size };
    }

    function updateStations(nextStations) {
        if (nextStations && typeof nextStations === 'object' && !Array.isArray(nextStations)) {
            return applyStationOverrides(nextStations);
        }
        if (!Array.isArray(nextStations)) {
            return { ok: false, updated: 0, total: stationRegistry.size, reason: 'nextStations inválido.' };
        }
        let updated = 0;
        for (const rawSt of nextStations) {
            const id = String(rawSt?.id || '').trim();
            if (!id) continue;
            const existing = stationRegistry.get(id);
            const base = stationDefaults.get(id) || cloneStation({ ...rawSt, id });
            if (!stationDefaults.has(id)) {
                stationDefaults.set(id, cloneStation(base));
            }
            const nextPos = rawSt.position && typeof rawSt.position === 'object'
                ? { ...rawSt.position }
                : (base.position ? { ...base.position } : null);
            const target = existing || cloneStation(base);
            for (const key of Object.keys(rawSt)) {
                if (key === 'position') continue;
                target[key] = rawSt[key];
            }
            target.id = id;
            target.position = nextPos;
            if (!existing) {
                stationRegistry.set(id, target);
            }
            updated += 1;
        }
        return { ok: true, updated, total: stationRegistry.size };
    }

    function listStations(filter = {}) {
        const all = [...stationRegistry.values()];
        if (!filter || typeof filter !== 'object') return all;
        const skillFilter = filter.skillId ? normalizeSkillId(filter.skillId) : null;
        const hubFilter = filter.hub ? String(filter.hub).trim().toLowerCase() : null;
        return all.filter((st) => {
            if (skillFilter && getDefSkillId(st) !== skillFilter) return false;
            if (hubFilter) {
                const stHub = getStationAreaString(st);
                if (!stHub.includes(hubFilter)) return false;
            }
            return true;
        });
    }

    function getStation(stationId) {
        const id = String(stationId || '').trim();
        return id ? (stationRegistry.get(id) || null) : null;
    }

    async function publishStationBlips(blipsApiOverride = null) {
        const blipsApi = blipsApiOverride || resolveApi(getBlipsApi);
        if (!blipsApi?.markers?.upsert) {
            return { ok: false, published: 0, reason: 'hmp-blips indisponível.' };
        }
        let published = 0;
        for (const station of stationRegistry.values()) {
            if (!station.position) continue;
            try {
                const nativeIcon = resolveNativeBlipIcon(station.icon);
                const markerPayload = {
                    id: `ls_station_${station.id}`,
                    resource: 'viccs-lifeskills',
                    kind: 'marker',
                    areaId: String(station.mapId || 'Overland').trim() || 'Overland',
                    category: 'lifeskill',
                    label: String(station.label || station.id),
                    position: station.position,
                    audience: 'all',
                    ttl: 0,
                    showOnHud: false,
                    showDistance: true,
                };
                if (nativeIcon) markerPayload.icon = nativeIcon;
                await Promise.resolve(blipsApi.markers.upsert(markerPayload));
                published += 1;
            } catch (err) {
                warn(`Falha ao publicar blip público da estação '${station.id}': ${err?.message || err}`);
            }
        }
        return { ok: true, published };
    }

    async function republishStationBlips(blipsApiOverride = null) {
        return publishStationBlips(blipsApiOverride);
    }

    async function ensureToolReady(player, toolSpec = {}) {
        const requiredType = String(toolSpec.toolType || '').trim().toLowerCase();
        const requiredTier = getTierNumber(toolSpec.toolTier ?? 1);
        const toolSlot = toolSpec.toolSlot || 'main';
        const toolsApi = resolveApi(getToolsApi);
        if (!toolsApi) {
            return { ok: false, code: 'TOOLS_UNAVAILABLE', reason: 'Serviço de ferramentas indisponível.' };
        }

        let tool = null;
        if (typeof toolsApi.getEquippedTool === 'function') {
            tool = await Promise.resolve(toolsApi.getEquippedTool(player, toolSlot));
        } else if (typeof toolsApi.getEquippedTools === 'function') {
            const all = await Promise.resolve(toolsApi.getEquippedTools(player));
            tool = all?.[toolSlot] || Object.values(all || {})[0] || null;
        }

        if (!tool) {
            return {
                ok: false,
                code: 'TOOL_REQUIRED',
                reason: `Equipe uma ferramenta (${formatToolLabelPt(requiredType)}) para realizar esta ação.`,
            };
        }
        if (tool.broken === true || toInt(tool.durability, 1) <= 0) {
            return {
                ok: false,
                code: 'TOOL_BROKEN',
                reason: 'Sua ferramenta equipada está quebrada. Repare-a antes de continuar.',
                tool,
            };
        }

        const catalog = resolveApi(getCatalogApi);
        const def = catalog?.get?.(tool.itemId) || null;
        const requiredSpec = toolSpec.requiredTool || requiredType;
        if (requiredSpec && !matchesToolRequirement(tool, requiredSpec, def)) {
            return {
                ok: false,
                code: 'WRONG_TOOL_TYPE',
                reason: `Ferramenta incompatível. Esperado: ${formatToolLabelPt(requiredSpec)}.`,
                tool,
            };
        }
        const equippedTier = getTierNumber(tool.tier ?? def?.tier ?? 1);
        if (equippedTier < requiredTier) {
            return {
                ok: false,
                code: 'TOOL_TIER_TOO_LOW',
                reason: `Ferramenta Tier ${equippedTier} insuficiente (mínimo Tier ${requiredTier}).`,
                tool,
            };
        }
        return { ok: true, tool, toolSlot: tool.toolSlot || toolSlot, equippedTier };
    }

    async function gatherFromNode(player, nodeDef, opts = {}) {
        const crystalErr = checkCrystalsForbidden(nodeDef, opts, opts.calendarModifiers, opts.talentModifiers);
        if (crystalErr) return { ok: false, code: 'CRYSTALS_FORBIDDEN', reason: crystalErr };

        const charId = getCharId(player);
        if (!charId) return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };

        const nodeId = String(nodeDef?.id || '').trim();
        const skillId = getDefSkillId(nodeDef);
        if (!nodeId || !skillId) {
            return { ok: false, code: 'INVALID_NODE', reason: 'Definição de nó inválida (id/skillId).' };
        }

        const ref = String(opts.ref || makeRef('gather', charId, nodeId, now()));
        if (opts.ref && await database.hasLedgerRef(ref)) {
            return { ok: true, idempotent: true, ref, nodeId, skillId };
        }

        const [progress, profession, talentModifiers] = await Promise.all([
            database.getProgress(charId, skillId),
            getProfession(charId),
            resolveTalentModifiers(charId, player, opts.talentModifiers),
        ]);
        const skillLevel = progress ? progress.level : 1;
        const minLevel = getDefMinLevel(nodeDef);
        if (skillLevel < minLevel) {
            return {
                ok: false,
                code: 'LEVEL_TOO_LOW',
                reason: `Nível ${minLevel} em ${formatSkillLabelPt(skillId)} necessário (atual: ${skillLevel}).`,
                requiredLevel: minLevel,
                currentLevel: skillLevel,
            };
        }

        let toolResult = null;
        let wearResult = null;
        const requiresTool = Boolean(nodeDef.requiredTool || nodeDef.toolType || nodeDef.requireTool !== false);
        const toolsApi = resolveApi(getToolsApi);
        if (opts.requireWand === true) {
            let wandOk = opts.wandReady !== false;
            let wandReason = 'Você precisa estar com a varinha equipada para realizar esta coleta.';
            if (typeof opts.checkWandReady === 'function') {
                try {
                    const wandVerdict = await Promise.resolve(opts.checkWandReady({ player, node: nodeDef, skillId }));
                    wandOk = wandVerdict === true || wandVerdict?.ok === true;
                    if (!wandOk && typeof wandVerdict?.reason === 'string' && wandVerdict.reason.trim()) {
                        wandReason = wandVerdict.reason.trim();
                    }
                } catch (_) {
                    wandOk = false;
                }
            }
            if (!wandOk) {
                return { ok: false, code: 'MISSING_WAND', reason: wandReason };
            }
        }
        if (requiresTool && (nodeDef.requiredTool || nodeDef.toolType || toolsApi)) {
            toolResult = await ensureToolReady(player, {
                toolType: nodeDef.requiredToolType || nodeDef.toolType || SKILL_META[skillId].toolType,
                requiredTool: nodeDef.requiredTool || nodeDef.requiredToolType || nodeDef.toolType || SKILL_META[skillId].toolType,
                toolTier: nodeDef.minToolTier ?? nodeDef.tier ?? 1,
                toolSlot: opts.toolSlot || nodeDef.toolSlot || 'main',
            });
            if (!toolResult.ok) return toolResult;
        }

        const invApi = resolveApi(getInventoryApi);
        if (!invApi?.inventory?.add) {
            return { ok: false, code: 'INVENTORY_UNAVAILABLE', reason: 'Inventário indisponível.' };
        }

        const catalog = resolveApi(getCatalogApi);
        const resolveItemMetaPt = (itemId, fallbackLabel = null) => {
            const def = itemId && (catalog?.get?.(itemId) || catalog?.resolve?.(itemId)) || null;
            const label = String(
                (typeof catalog?.label === 'function' ? catalog.label(itemId, '') : '')
                || def?.label
                || fallbackLabel
                || itemId,
            ).trim();
            const icon = def?.icon || def?.image || null;
            return { label, icon };
        };

        const toolTierResolved = toolResult?.equippedTier ?? getTierNumber(nodeDef.minToolTier ?? nodeDef.tier ?? 1);
        const ritual = resolveRitualSpec({
            skillId,
            tool: toolResult?.tool || null,
            skillLevel,
            toolTier: toolTierResolved,
        });

        // Resolve nós extras de área (apenas T5 / Mestre com maxAreaNodes > 1)
        const extraNodes = [];
        const maxExtras = Math.max(0, (ritual.maxAreaNodes || 1) - 1);
        if (maxExtras > 0) {
            const seenExtraIds = new Set([nodeId]);
            const candidates = [];
            if (Array.isArray(opts.extraNodes)) {
                candidates.push(...opts.extraNodes);
            }
            if (Array.isArray(opts.extraNodeIds) && typeof opts.resolveNodeById === 'function') {
                for (const eid of opts.extraNodeIds) {
                    const resolved = opts.resolveNodeById(String(eid || '').trim());
                    if (resolved) candidates.push(resolved);
                }
            }
            for (const cand of candidates) {
                if (extraNodes.length >= maxExtras) break;
                const candId = String(cand?.id || '').trim();
                const candSkill = getDefSkillId(cand);
                if (!candId || seenExtraIds.has(candId)) continue;
                if (candSkill !== skillId) continue;
                if (checkCrystalsForbidden(cand)) continue;
                seenExtraIds.add(candId);
                extraNodes.push(cand);
            }
        }

        // Desgasta ferramenta antes da entrega de itens (wear controlado em extras de área)
        const wearAmount = Math.max(0, toInt(opts.wearAmount ?? nodeDef.wearPerAction ?? config.tools.wearPerAction, 1));
        const extraWearPerNode = extraNodes.length > 0 ? Math.max(0, Math.round(wearAmount * 0.5)) : 0;
        const totalWearAmount = wearAmount + (extraNodes.length * extraWearPerNode);
        if (toolResult?.ok && totalWearAmount > 0 && toolsApi?.wearTool) {
            wearResult = await toolsApi.wearTool(player, toolResult.tool.instanceId || toolResult.toolSlot, totalWearAmount);
            if (!wearResult?.ok) {
                return {
                    ok: false,
                    code: wearResult?.code || 'TOOL_WEAR_FAILED',
                    reason: wearResult?.reason || 'Falha ao desgastar ferramenta.',
                };
            }
        }

        const bonus = getProfessionBonus(profession, skillId, config);
        const globalYieldMult = Math.max(0.1, toFiniteNumber(config.scale.yieldMultiplier, 1));
        const ritualYieldMult = Math.max(1.0, toFiniteNumber(ritual.yieldMult, 1.0));
        const applySeason = config.integration?.applySeasonModifiers !== false;
        const seasonModifiers = applySeason ? resolveCalendarModifiers(opts.calendarModifiers, skillId) : null;
        const seasonYieldMult = seasonModifiers ? seasonModifiers.yieldMult : 1.0;
        const resolveDropsFor = (targetNode) => (
            Array.isArray(targetNode.drops) && targetNode.drops.length > 0
                ? targetNode.drops
                : (targetNode.itemId ? [{ itemId: targetNode.itemId, min: targetNode.minQty ?? 1, max: targetNode.maxQty ?? targetNode.qty ?? 1 }] : [])
        );

        const delivered = [];
        const areaTargets = [];
        let bonusProc = ritualYieldMult > 1;
        if (!bonusProc && seasonModifiers && seasonModifiers.rareDropChanceBonus > 0) {
            if (rng() < seasonModifiers.rareDropChanceBonus) {
                bonusProc = true;
            }
        }
        try {
            const deliverFromNode = async (targetNode, targetId, isExtra) => {
                const dropsInput = resolveDropsFor(targetNode);
                const targetDelivered = [];
                for (const drop of dropsInput) {
                    const itemId = String(drop.itemId || drop.item || '').trim();
                    if (!itemId) continue;
                    const chance = drop.chance !== undefined ? Math.max(0, Math.min(1, Number(drop.chance))) : 1;
                    if (chance < 1 && rng() > chance) continue;
                    const minQ = Math.max(1, toInt(drop.min ?? drop.qty ?? 1, 1));
                    const maxQ = Math.max(minQ, toInt(drop.max ?? minQ, minQ));
                    const rolled = minQ + Math.floor(rng() * ((maxQ - minQ) + 1));
                    const finalQty = Math.max(1, Math.round(rolled * globalYieldMult * bonus.yieldMultiplier * ritualYieldMult * seasonYieldMult));
                    const itemVis = resolveItemMetaPt(itemId, drop.label || null);
                    const meta = {
                        instanceId: makeInstanceId('itm'),
                        tier: getTierNumber(drop.tier ?? targetNode.tier ?? 1),
                        stage: drop.stage || 'raw',
                        nodeId: targetId,
                        skillId,
                        gatheredAt: now(),
                        ...(isExtra ? { areaGather: true, primaryNodeId: nodeId } : {}),
                    };
                    await invApi.inventory.add(player, itemId, finalQty, { metadata: meta });
                    const entry = {
                        itemId,
                        label: itemVis.label,
                        icon: itemVis.icon,
                        qty: finalQty,
                        metadata: meta,
                    };
                    delivered.push(entry);
                    targetDelivered.push({ itemId, label: itemVis.label, icon: itemVis.icon, qty: finalQty });
                }
                if (isExtra && targetDelivered.length > 0) {
                    bonusProc = true;
                    areaTargets.push({
                        nodeId: targetId,
                        nodeLabel: String(targetNode.label || targetId),
                        position: targetNode.position ? { ...targetNode.position } : null,
                        items: targetDelivered,
                    });
                }
            };

            await deliverFromNode(nodeDef, nodeId, false);
            for (const extraNode of extraNodes) {
                const extraId = String(extraNode.id || '').trim();
                if (!extraId) continue;
                await deliverFromNode(extraNode, extraId, true);
            }
        } catch (err) {
            if (invApi.inventory.remove) {
                for (const d of delivered) {
                    await Promise.resolve(invApi.inventory.remove(player, d.itemId, d.qty, { metadata: d.metadata })).catch(() => {});
                }
            }
            return {
                ok: false,
                code: 'DELIVERY_FAILED',
                reason: translateInventoryError(err),
            };
        }

        const discovery = await discoverNode(player, nodeDef, opts);
        const xpBase = Math.max(0, toInt(nodeDef.xp ?? nodeDef.xpGain ?? 15, 15));
        const extraXpBase = extraNodes.reduce((acc, en) => acc + Math.max(0, Math.round(toInt(en.xp ?? en.xpGain ?? 10, 10) * 0.5)), 0);
        const talentXpMult = (config.integration?.applyTalentModifiers !== false && talentModifiers)
            ? clampMultiplier(talentModifiers?.xp?.sourceMult?.item_collected ?? talentModifiers?.flat?.['xp.sourceMult.item_collected'], 0.5, 2.5, 1)
            : 1;
        const seasonXpMult = (seasonModifiers && opts.calendarModifiers?.classXpMult !== undefined)
            ? clampMultiplier(opts.calendarModifiers.classXpMult, 0.5, 2.5, 1)
            : 1;
        const effectiveGatherXpBase = Math.round((xpBase + extraXpBase) * talentXpMult * seasonXpMult);
        const xpResult = await grantSkillXp(player, skillId, effectiveGatherXpBase, { source: `gather:${nodeId}` });

        const nodeLabel = String(nodeDef.label || nodeId);
        const skillLabel = resolveGatherSkillLabel(skillId);
        const characterXpResult = await grantCharacterXpIfEnabled({
            player,
            charId,
            skillXp: xpResult?.amount || 0,
            source: 'item_collected',
            reference: `${ref}:charxp`,
            reason: `Coleta em ${nodeLabel}`,
            metadata: { skillId, nodeId, lifeskillAction: 'gather' },
        });
        const manaSpent = Math.max(0, toInt(opts.manaSpent, 0));
        const toolSummary = toolResult?.tool
            ? (() => {
                const tVis = resolveItemMetaPt(toolResult.tool.itemId, toolResult.tool.label || toolResult.tool.itemId);
                return {
                    itemId: toolResult.tool.itemId,
                    label: toolResult.tool.label || tVis.label,
                    toolType: toolResult.tool.toolType || SKILL_META[skillId]?.toolType || null,
                    tier: toolResult.equippedTier ?? getTierNumber(toolResult.tool.tier ?? 1),
                };
            })()
            : null;
        const primaryIcon = nodeDef.icon || delivered[0]?.icon || SKILL_META[skillId]?.icon || null;
        const nodePosition = nodeDef.position && typeof nodeDef.position === 'object'
            ? { ...nodeDef.position }
            : null;

        await database.appendLedger({
            ref,
            character_id: charId,
            skill_id: skillId,
            action: 'gather',
            target_id: nodeId,
            items: delivered.map((d) => ({ itemId: d.itemId, qty: d.qty })),
            galleons_delta: 0,
            xp_delta: xpResult?.amount || 0,
        });

        const gatherPayload = {
            player,
            characterId: charId,
            nodeId,
            nodeLabel,
            skillId,
            skillLabel,
            position: nodePosition,
            tool: toolSummary,
            icon: primaryIcon,
            ritual,
            bonusProc,
            areaTargets,
            items: delivered,
            toolWear: wearResult,
            newlyDiscovered: discovery.newlyDiscovered,
            xpResult,
            manaSpent,
            ...(characterXpResult ? { characterXpResult } : {}),
            ...(seasonModifiers ? { seasonModifiers } : {}),
            ref,
        };

        emit('viccs:lifeskill:gathered', gatherPayload);

        return {
            ok: true,
            ref,
            nodeId,
            nodeLabel,
            skillId,
            skillLabel,
            position: nodePosition,
            tool: toolSummary,
            icon: primaryIcon,
            ritual,
            bonusProc,
            areaTargets,
            items: delivered,
            toolWear: wearResult,
            newlyDiscovered: discovery.newlyDiscovered,
            xpResult,
            manaSpent,
            ...(characterXpResult ? { characterXpResult } : {}),
            ...(seasonModifiers ? { seasonModifiers } : {}),
        };
    }

    async function executeRecipe(player, recipe, station, opts = {}) {
        const crystalErr = checkCrystalsForbidden(recipe, station, opts, opts.talentModifiers, opts.calendarModifiers);
        if (crystalErr) return { ok: false, code: 'CRYSTALS_FORBIDDEN', reason: crystalErr };

        const charId = getCharId(player);
        if (!charId) return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };

        const recipeId = String(recipe?.id || '').trim();
        const skillId = getDefSkillId(recipe);
        if (!recipeId || !skillId) {
            return { ok: false, code: 'INVALID_RECIPE', reason: 'Definição de receita inválida (id/skillId).' };
        }
        if (!station || typeof station !== 'object') {
            return { ok: false, code: 'INVALID_STATION', reason: 'Estação inválida para fabricação.' };
        }

        const ref = String(opts.ref || makeRef('craft', charId, recipeId, now()));
        if (opts.ref && await database.hasLedgerRef(ref)) {
            return { ok: true, idempotent: true, ref, recipeId, skillId };
        }

        const recipeTier = getTierNumber(recipe.tier ?? 1);
        const stationTier = resolveStationTier(station);
        if (stationTier < recipeTier) {
            return {
                ok: false,
                code: 'STATION_TIER_TOO_LOW',
                reason: `Estação Tier ${stationTier} insuficiente para receita Tier ${recipeTier}.`,
                stationTier,
                recipeTier,
            };
        }

        const [progress, talentModifiers] = await Promise.all([
            database.getProgress(charId, skillId),
            resolveTalentModifiers(charId, player, opts.talentModifiers),
        ]);
        const skillLevel = progress ? progress.level : 1;
        const aptitudeLevel = progress ? progress.aptitude_level : 0;
        const minLevel = getDefMinLevel(recipe);
        if (skillLevel < minLevel) {
            return {
                ok: false,
                code: 'LEVEL_TOO_LOW',
                reason: `Nível ${minLevel} em ${formatSkillLabelPt(skillId)} necessário (atual: ${skillLevel}).`,
                requiredLevel: minLevel,
                currentLevel: skillLevel,
            };
        }

        if (config.scale.enforceSpecializations !== false && recipeTier >= 4 && !progress?.specialized) {
            return {
                ok: false,
                code: 'SPECIALIZATION_REQUIRED',
                reason: `Receitas Tier ${recipeTier} exigem especialização de topo ativa em ${SKILL_META[skillId].label}.`,
                skillId,
                recipeTier,
            };
        }

        const invApi = resolveApi(getInventoryApi);
        if (!invApi?.inventory?.count || !invApi?.inventory?.remove || !invApi?.inventory?.add) {
            return { ok: false, code: 'INVENTORY_UNAVAILABLE', reason: 'Inventário indisponível.' };
        }

        const ingredients = getRecipeInputs(recipe);
        for (const ing of ingredients) {
            const itemId = String(ing.itemId || ing.item || '').trim();
            const qty = Math.max(1, toInt(ing.qty ?? ing.amount ?? ing.count ?? 1, 1));
            if (!itemId) continue;
            const have = toInt(await invApi.inventory.count(player, itemId), 0);
            if (have < qty) {
                return {
                    ok: false,
                    code: 'MISSING_INGREDIENTS',
                    reason: `Ingrediente insuficiente: ${itemId} (tem ${have}, precisa ${qty}).`,
                    itemId,
                    have,
                    required: qty,
                };
            }
        }

        // Ferramenta opcional da receita
        let toolResult = null;
        const toolsApi = resolveApi(getToolsApi);
        if (recipe.toolType && toolsApi) {
            toolResult = await ensureToolReady(player, {
                toolType: recipe.toolType,
                toolTier: recipe.minToolTier ?? 1,
                toolSlot: opts.toolSlot || recipe.toolSlot || 'main',
            });
            if (!toolResult.ok) return toolResult;
        }

        // Taxa da estação (Hogwarts = 0 G, Hogsmeade = >0 G)
        const feeGalleons = computeStationFee(station);
        const econ = resolveApi(getEconomyApi);
        let feeDebited = false;
        if (feeGalleons > 0) {
            if (!econ?.policy?.debitWithGuardrail) {
                return { ok: false, code: 'ECONOMY_UNAVAILABLE', reason: 'Serviço econômico indisponível para cobrar taxa de estação.' };
            }
            const debitRes = await econ.policy.debitWithGuardrail(player, feeGalleons, {
                resource: 'viccs-lifeskills',
                currency: 'galleons',
                sink: 'station_fee',
                reference: `${ref}:fee`,
                memo: `Taxa estação ${station.label || station.id}: ${recipe.label || recipeId}`,
                characterId: charId,
            });
            if (!debitRes?.ok) {
                return {
                    ok: false,
                    code: debitRes?.reason === 'insufficient_funds' ? 'INSUFFICIENT_FUNDS' : 'FEE_DEBIT_FAILED',
                    reason: debitRes?.error || 'Falha ao cobrar taxa em Galeões da estação.',
                    required: feeGalleons,
                };
            }
            feeDebited = true;
        }

        async function refundStationFee() {
            if (!feeDebited || feeGalleons <= 0 || !econ?.policy?.creditWithGuardrail) return;
            await econ.policy.creditWithGuardrail(player, feeGalleons, {
                resource: 'viccs-lifeskills',
                reference: `${ref}:refund`,
                memo: `Estorno taxa estação (${recipeId})`,
                bypassCap: true,
                characterId: charId,
            }).catch((err) => warn(`Falha ao estornar taxa de estação: ${err?.message || err}`));
        }

        async function restoreIngredients(consumedList) {
            for (const c of consumedList) {
                await Promise.resolve(invApi.inventory.add(player, c.itemId, c.qty)).catch(() => {});
            }
        }

        const consumed = [];
        try {
            for (const ing of ingredients) {
                const itemId = String(ing.itemId || ing.item || '').trim();
                const qty = Math.max(1, toInt(ing.qty ?? ing.amount ?? ing.count ?? 1, 1));
                if (!itemId) continue;
                const removed = await invApi.inventory.remove(player, itemId, qty);
                const removedCount = typeof removed === 'boolean' ? (removed ? qty : 0) : toInt(removed, 0);
                if (removedCount < qty) {
                    if (removedCount > 0) consumed.push({ itemId, qty: removedCount });
                    await restoreIngredients(consumed);
                    await refundStationFee();
                    return {
                        ok: false,
                        code: 'INGREDIENT_CONSUME_FAILED',
                        reason: `Falha ao consumir ingrediente ${itemId}; operação estornada.`,
                    };
                }
                consumed.push({ itemId, qty });
            }
        } catch (err) {
            await restoreIngredients(consumed);
            await refundStationFee();
            return {
                ok: false,
                code: 'INGREDIENT_CONSUME_ERROR',
                reason: translateInventoryError(err),
            };
        }

        let wearResult = null;
        if (toolResult?.ok && toolsApi?.wearTool) {
            const wearAmount = Math.max(0, toInt(recipe.wearPerAction ?? config.tools.wearPerAction, 1));
            if (wearAmount > 0) {
                wearResult = await toolsApi.wearTool(player, toolResult.tool.instanceId || toolResult.toolSlot, wearAmount);
            }
        }

        const qualityResult = computeCraftQuality({
            skillLevel,
            aptitudeLevel,
            toolTier: toolResult?.equippedTier ?? stationTier,
            recipeTier,
            stationTier,
            rng,
        });

        const outputsRaw = getRecipeOutputs(recipe);
        const stage = resolveRecipeStage(recipe, outputsRaw[0] || null);
        const deliveredOutputs = [];
        try {
            for (const outDef of outputsRaw) {
                const outItemId = String(outDef?.itemId || outDef?.item || '').trim();
                const outQty = Math.max(1, toInt(outDef?.qty ?? outDef?.amount ?? outDef?.count ?? 1, 1));
                if (!outItemId) continue;
                const outMeta = {
                    instanceId: makeInstanceId('crf'),
                    tier: getTierNumber(outDef?.tier ?? recipeTier),
                    quality: qualityResult.quality,
                    qualityScore: qualityResult.score,
                    stage: String(outDef?.stage || stage).trim().toLowerCase(),
                    recipeId,
                    skillId,
                    stationId: station.id || null,
                    craftedBy: charId,
                    craftedAt: now(),
                };
                const addRes = await invApi.inventory.add(player, outItemId, outQty, { metadata: outMeta });
                if (addRes === false || (addRes && typeof addRes === 'object' && addRes.ok === false)) {
                    const deliveryErr = new Error(addRes?.reason || `Falha ao entregar item fabricado '${outItemId}'.`);
                    if (addRes?.code) deliveryErr.code = addRes.code;
                    throw deliveryErr;
                }
                deliveredOutputs.push({ itemId: outItemId, qty: outQty, metadata: outMeta });
            }
        } catch (err) {
            for (const d of deliveredOutputs) {
                await Promise.resolve(invApi.inventory.remove(player, d.itemId, d.qty, { metadata: d.metadata })).catch(() => {});
            }
            await restoreIngredients(consumed);
            await refundStationFee();
            return {
                ok: false,
                code: 'OUTPUT_DELIVERY_FAILED',
                reason: `Falha ao entregar produto (${translateInventoryError(err)}); ingredientes e taxa estornados.`,
            };
        }

        const primaryOutput = deliveredOutputs[0] || {
            itemId: '',
            qty: 0,
            metadata: {
                instanceId: makeInstanceId('crf'),
                tier: recipeTier,
                quality: qualityResult.quality,
                qualityScore: qualityResult.score,
                stage,
                recipeId,
                skillId,
                stationId: station.id || null,
                craftedBy: charId,
                craftedAt: now(),
            },
        };
        const outputItemId = primaryOutput.itemId;
        const outputQty = primaryOutput.qty;
        const outputMetadata = primaryOutput.metadata;

        const xpBase = Math.max(0, toInt(recipe.xp ?? recipe.xpGain ?? 25, 25));
        const applySeason = config.integration?.applySeasonModifiers !== false;
        const seasonXpMult = (applySeason && opts.calendarModifiers?.classXpMult !== undefined)
            ? clampMultiplier(opts.calendarModifiers.classXpMult, 0.5, 2.5, 1)
            : 1;
        const talentXpMult = (config.integration?.applyTalentModifiers !== false && talentModifiers)
            ? clampMultiplier(talentModifiers?.xp?.sourceMult?.crafting ?? talentModifiers?.xp?.sourceMult?.item_collected ?? talentModifiers?.flat?.['xp.sourceMult.item_collected'], 0.5, 2.5, 1)
            : 1;
        const effectiveRecipeXpBase = Math.round(xpBase * seasonXpMult * talentXpMult);
        const xpResult = await grantSkillXp(player, skillId, effectiveRecipeXpBase, { source: `recipe:${recipeId}` });
        const action = stage === 'refined' ? 'refine' : 'craft';
        const characterXpResult = await grantCharacterXpIfEnabled({
            player,
            charId,
            skillXp: xpResult?.amount || 0,
            source: 'crafting',
            reference: `${ref}:charxp`,
            reason: `Fabricação: ${recipe.label || recipeId}`,
            metadata: { skillId, recipeId, lifeskillAction: action },
        });

        await database.appendLedger({
            ref,
            character_id: charId,
            skill_id: skillId,
            action,
            target_id: recipeId,
            items: [{ itemId: outputItemId, qty: outputQty, outputs: deliveredOutputs.map((d) => ({ itemId: d.itemId, qty: d.qty })), consumed }],
            galleons_delta: -feeGalleons,
            xp_delta: xpResult?.amount || 0,
            quality: qualityResult.quality,
        });

        const eventName = stage === 'refined' ? 'viccs:lifeskill:refined' : 'viccs:lifeskill:crafted';
        const payload = {
            player,
            characterId: charId,
            recipeId,
            skillId,
            stationId: station.id || null,
            stage,
            feeGalleons,
            consumed,
            output: {
                itemId: outputItemId,
                qty: outputQty,
                metadata: outputMetadata,
            },
            outputs: deliveredOutputs,
            quality: qualityResult,
            toolWear: wearResult,
            xpResult,
            ...(characterXpResult ? { characterXpResult } : {}),
            ref,
        };
        emit(eventName, payload);

        return { ok: true, ...payload };
    }

    async function sellToNpc(player, itemId, qty = 1, opts = {}) {
        const crystalErr = checkCrystalsForbidden(opts);
        if (crystalErr) return { ok: false, code: 'CRYSTALS_FORBIDDEN', reason: crystalErr };

        const charId = getCharId(player);
        if (!charId) return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };

        const cleanItemId = String(itemId || '').trim();
        const quantity = toInt(qty, 0);
        if (!cleanItemId || quantity <= 0) {
            return { ok: false, code: 'INVALID_SALE', reason: 'Item ou quantidade inválidos para venda NPC.' };
        }

        const catalog = resolveApi(getCatalogApi);
        const itemDef = catalog?.get?.(cleanItemId) || catalog?.resolve?.(cleanItemId) || null;
        if (itemDef?.crystalAllowed === true) {
            return { ok: false, code: 'CRYSTALS_FORBIDDEN', reason: 'Itens com Cristais não podem ser vendidos em NPCs de ofício.' };
        }

        const priceInfo = catalog?.price?.(cleanItemId) || null;
        const baseSell = toInt(priceInfo?.sellPrice ?? itemDef?.sellPrice ?? 0, 0);
        const baseBuy = toInt(priceInfo?.buyPrice ?? itemDef?.buyPrice ?? 0, 0);
        const mult = Math.max(0.05, toFiniteNumber(config.economy.npcSellMultiplier, 0.65));

        const unitPrice = baseSell > 0
            ? Math.max(1, Math.round(baseSell * mult))
            : (baseBuy > 0 ? Math.max(1, Math.round(baseBuy * mult)) : 0);

        if (unitPrice <= 0) {
            return { ok: false, code: 'ITEM_NOT_SELLABLE', reason: `O item '${cleanItemId}' não possui preço válido de venda NPC.` };
        }

        const ref = String(opts.ref || makeRef('sell', charId, cleanItemId, now()));
        if (opts.ref && await database.hasLedgerRef(ref)) {
            return { ok: true, idempotent: true, ref, itemId: cleanItemId, qty: quantity };
        }

        const invApi = resolveApi(getInventoryApi);
        const econ = resolveApi(getEconomyApi);
        if (!invApi?.inventory?.count || !invApi?.inventory?.remove || !invApi?.inventory?.add) {
            return { ok: false, code: 'INVENTORY_UNAVAILABLE', reason: 'Inventário indisponível.' };
        }
        if (!econ?.policy?.creditWithGuardrail) {
            return { ok: false, code: 'ECONOMY_UNAVAILABLE', reason: 'Serviço econômico indisponível.' };
        }

        const have = toInt(await invApi.inventory.count(player, cleanItemId), 0);
        if (have < quantity) {
            return {
                ok: false,
                code: 'INSUFFICIENT_ITEMS',
                reason: `Quantidade insuficiente de '${cleanItemId}' (tem ${have}, precisa ${quantity}).`,
            };
        }

        const removedRaw = await invApi.inventory.remove(player, cleanItemId, quantity);
        const removed = typeof removedRaw === 'boolean' ? (removedRaw ? quantity : 0) : toInt(removedRaw, 0);
        if (removed < quantity) {
            if (removed > 0) {
                await Promise.resolve(invApi.inventory.add(player, cleanItemId, removed)).catch(() => {});
            }
            return { ok: false, code: 'ITEM_REMOVE_FAILED', reason: 'Falha ao remover itens do inventário para venda.' };
        }

        const totalGalleons = unitPrice * quantity;
        let creditRes;
        try {
            creditRes = await econ.policy.creditWithGuardrail(player, totalGalleons, {
                resource: 'viccs-lifeskills',
                reference: `${ref}:credit`,
                memo: `Venda NPC: ${quantity}x ${cleanItemId}`,
                characterId: charId,
            });
        } catch (err) {
            creditRes = { ok: false, reason: err instanceof Error ? err.message : String(err) };
        }

        if (!creditRes?.ok) {
            await Promise.resolve(invApi.inventory.add(player, cleanItemId, quantity)).catch(() => {});
            return {
                ok: false,
                code: 'CREDIT_FAILED',
                reason: creditRes?.reason || 'Falha ao creditar Galeões; itens devolvidos ao inventário.',
            };
        }

        await database.appendLedger({
            ref,
            character_id: charId,
            skill_id: opts.skillId ? normalizeSkillId(opts.skillId) : null,
            action: 'sell_npc',
            target_id: cleanItemId,
            items: [{ itemId: cleanItemId, qty: quantity }],
            galleons_delta: totalGalleons,
            xp_delta: 0,
        });

        const payload = {
            player,
            characterId: charId,
            itemId: cleanItemId,
            qty: quantity,
            unitPrice,
            totalGalleons,
            ref,
        };
        emit('viccs:lifeskill:soldToNpc', payload);
        return { ok: true, ...payload };
    }

    function getPotionBonus(_player, _itemId, metadata = {}) {
        const meta = metadata && typeof metadata === 'object' ? metadata : {};
        const quality = String(meta.quality || 'common').trim().toLowerCase();
        const tier = getTierNumber(meta.tier ?? 1);
        const qualityMult = QUALITY_POTION_BONUS[quality] || 1.0;
        const tierMult = 1 + ((tier - 1) * 0.1);
        const totalMult = Math.round(qualityMult * tierMult * 100) / 100;
        return {
            quality,
            tier,
            healMultiplier: totalMult,
            reviveMultiplier: Math.round((1 + ((totalMult - 1) * 0.6)) * 100) / 100,
        };
    }

    async function registerFurniturePlacement(player, data = {}) {
        const charId = getCharId(player);
        if (!charId) return { ok: false, code: 'NO_CHARACTER', reason: 'Personagem ativo não encontrado.' };
        const row = await database.insertFurniture({
            character_id: charId,
            item_id: data.itemId || data.item_id,
            prop_id: data.propId || data.prop_id || null,
            map_id: data.mapId || data.map_id || 'Overland',
            position: data.position || null,
        });
        emit('viccs:lifeskill:furniturePlaced', { player, characterId: charId, furniture: row });
        return { ok: true, furniture: row };
    }

    async function listFurniture(player, opts = {}) {
        const charId = getCharId(player);
        if (!charId) return [];
        return database.listFurnitureByCharacter(charId, opts);
    }

    async function removeFurniturePlacement(player, furnitureId) {
        const charId = getCharId(player);
        if (!charId) return false;
        return database.markFurnitureRemoved(furnitureId, charId);
    }

    async function buildBookPayload(player) {
        const snapshot = await getSnapshot(player);
        if (!snapshot.ok) return snapshot;

        const stations = listStations().map((st) => {
            const stSkill = getDefSkillId(st);
            return {
                id: st.id,
                label: st.label || st.id,
                skillId: stSkill,
                hub: st.hub || st.region || st.area || (isHogwartsStation(st) ? 'hogwarts' : (isHogsmeadeStation(st) ? 'hogsmeade' : 'world')),
                tier: resolveStationTier(st),
                feeGalleons: computeStationFee(st),
                position: st.position || null,
                icon: st.icon || (SKILL_META[stSkill]?.icon || null),
            };
        });

        const recentLedger = await database.listLedger(snapshot.characterId, { limit: 15 });

        return {
            ...snapshot,
            stations,
            recentActivity: recentLedger.map((entry) => ({
                id: entry.id,
                action: entry.action,
                skillId: entry.skill_id,
                targetId: entry.target_id,
                galleonsDelta: entry.galleons_delta,
                xpDelta: entry.xp_delta,
                quality: entry.quality,
                createdAt: entry.created_at,
            })),
        };
    }

    function updateConfig(nextConfig) {
        config = cloneConfig(nextConfig);
        return config;
    }

    return Object.freeze({
        getConfig: () => cloneConfig(config),
        updateConfig,
        getSnapshot,
        grantSkillXp,
        activateSpecialization,
        respecSpecialization,
        discoverNode,
        registerStations,
        applyStationOverrides,
        updateStations,
        listStations,
        getStation,
        publishStationBlips,
        republishStationBlips,
        gatherFromNode,
        executeRecipe,
        sellToNpc,
        getPotionBonus,
        registerFurniturePlacement,
        listFurniture,
        removeFurniturePlacement,
        buildBookPayload,
        computeStationFee,
        computeRepairCost,
    });
}

module.exports = {
    createLifeSkillService,
    checkCrystalsForbidden,
    translateInventoryError,
};
