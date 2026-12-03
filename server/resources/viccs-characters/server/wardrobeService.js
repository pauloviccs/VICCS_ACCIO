// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Creator Wardrobe Policy, Filtering & Zero-Stats Service
// Arquivo: server/wardrobeService.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');

const TIER_RANK = Object.freeze({
    basic: 0,
    common: 1,
    uncommon: 2,
    rare: 3,
    epic: 4,
    legendary: 5,
});

const FALLBACK_WARDROBE_CONFIG = Object.freeze({
    initialStats: {
        enforceZeroBonusStats: true,
        maxRarityTier: 'Common',
        maxGearOffense: 0,
        maxGearDefense: 0,
        allowStatModifiers: false,
        baseCharacterStats: {
            health: 100,
            mana: 100,
            offense: 0,
            defense: 0,
        },
    },
    blockedCategories: [],
    blockedTags: ['house', 'uniform', 'school_uniform', 'professor', 'staff', 'legendary', 'epic', 'rare'],
    blockedPatterns: [
        '*_Gryffindor*',
        '*_Slytherin*',
        '*_Ravenclaw*',
        '*_Hufflepuff*',
        '*House*',
        '*Uniform*',
        '*Professor*',
        '*Hogwarts*',
        '*School*',
        '*Legendary*',
        '*Epic*',
        '*Rare*',
        'Outfit_001*',
    ],
    blockedItems: ['Outfit_001_Basic', 'Outfit_001_Common', 'Outfit_013_Basic', 'Outfit_013_Common', 'Outfit_016_Basic', 'Outfit_016_Common', 'Outfit_017_Basic', 'Outfit_017_Common', 'Back_001_Basic', 'Back_001_Common', 'Neck_001_Basic', 'Neck_001_Common'],
    defaults: {
        outfit: 'Outfit_003_Basic',
        back: '',
        neck: '',
        head: '',
        hand: '',
        face: '',
        hoodUp: false,
    },
    slots: [
        {
            slot: 'outfit',
            label: 'Roupa',
            hint: 'Peça principal obrigatória (civil, sem Casa)',
            clearable: false,
            options: [
                { id: 'Outfit_002_Basic', label: 'Traje Cotidiano Sóbrio', sub: 'Camisa e calça simples', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_003_Basic', label: 'Conjunto Urbano Clássico', sub: 'Colete neutro de viagem', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_004_Basic', label: 'Traje de Passeio', sub: 'Corte discreto sem brasão', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_005_Basic', label: 'Veste de Linho', sub: 'Acabamento rústico', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_006_Basic', label: 'Túnica Civil Simples', sub: 'Sem insígnias escolares', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_007_Basic', label: 'Traje Prático de Rua', sub: 'Leve e confortável', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_008_Basic', label: 'Veste Xadrez Discreta', sub: 'Tecido tradicional escocês', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_009_Basic', label: 'Sobretudo Leve Urbano', sub: 'Estilo clássico de Londres', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_010_Basic', label: 'Clássico das Terras Altas', sub: 'Malha de viagem neutra', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_011_Basic', label: 'Veste de Lã Fina', sub: 'Corte conservador', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_012_Basic', label: 'Conjunto Noturno', sub: 'Tonalidade escura neutra', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_014_Basic', label: 'Traje Londrino Tradicional', sub: 'Peça comum de época', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Outfit_015_Basic', label: 'Indumentária Cotidiana', sub: 'Modelo neutro sem Casa', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
            ],
        },
        {
            slot: 'back',
            label: 'Capa',
            hint: 'Casaco ou manto externo opcional',
            clearable: true,
            options: [
                { id: '', label: 'Sem Capa', sub: 'Somente roupa principal', tier: 'Basic', tags: ['none'], stats: { offense: 0, defense: 0 } },
                { id: 'Back_003_Basic', label: 'Manto Simples de Lã', sub: 'Corte aberto neutro', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Back_004_Basic', label: 'Capa Escura de Viagem', sub: 'Tecido resistente comum', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Back_005_Basic', label: 'Manto Leve Aberto', sub: 'Caimento fluido sem brasão', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Back_012_Basic', label: 'Capa Tradicional Lisa', sub: 'Detalhe discreto na gola', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Back_014_Basic', label: 'Casaco de Chuva', sub: 'Modelo britânico simples', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Back_018_Basic', label: 'Capa Curta Informal', sub: 'Acabamento básico', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
            ],
        },
        {
            slot: 'neck',
            label: 'Cachecol',
            hint: 'Acessório de pescoço opcional',
            clearable: true,
            options: [
                { id: '', label: 'Sem Cachecol', sub: 'Gola livre', tier: 'Basic', tags: ['none'], stats: { offense: 0, defense: 0 } },
                { id: 'Neck_012_Basic', label: 'Cachecol de Lã Liso', sub: 'Malha simples', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Neck_014_Basic', label: 'Cachecol Trançado', sub: 'Trama neutra', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Neck_015_Basic', label: 'Lenço de Pescoço', sub: 'Estilo discreto de viagem', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Neck_017_Basic', label: 'Cachecol Clássico', sub: 'Tecido liso sem cor de Casa', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Neck_025_Basic', label: 'Cachecol de Inverno', sub: 'Tricô simples', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
            ],
        },
        {
            slot: 'head',
            label: 'Chapéu',
            hint: 'Acessório de cabeça opcional',
            clearable: true,
            options: [
                { id: '', label: 'Sem Chapéu', sub: 'Cabelo livre', tier: 'Basic', tags: ['none'], stats: { offense: 0, defense: 0 } },
                { id: 'Head_008_Basic', label: 'Boina Clássica', sub: 'Feltro simples', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Head_010_Basic', label: 'Chapéu de Feltro', sub: 'Aba média britânica', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Head_015_Basic', label: 'Chapéu de Abas Largas', sub: 'Elegância tradicional', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Head_017_Basic', label: 'Gorro de Lã', sub: 'Casual de inverno', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Head_034_Basic', label: 'Boina de Beco', sub: 'Estilo londrino', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
            ],
        },
        {
            slot: 'hand',
            label: 'Luvas',
            hint: 'Acessório para as mãos opcional',
            clearable: true,
            options: [
                { id: '', label: 'Sem Luvas', sub: 'Mãos livres', tier: 'Basic', tags: ['none'], stats: { offense: 0, defense: 0 } },
                { id: 'Hand_007_Basic', label: 'Luvas de Lã', sub: 'Tecido básico', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Hand_008_Basic', label: 'Luvas de Couro Clássicas', sub: 'Modelo tradicional', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Hand_009_Basic', label: 'Luvas Sem Dedos', sub: 'Prática para cidade', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Hand_013_Basic', label: 'Luvas Forradas', sub: 'Uso cotidiano', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Hand_014_Basic', label: 'Luvas Escuras de Couro', sub: 'Costura simples', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
            ],
        },
        {
            slot: 'face',
            label: 'Óculos',
            hint: 'Acessório facial opcional',
            clearable: true,
            options: [
                { id: '', label: 'Sem Óculos', sub: 'Rosto livre', tier: 'Basic', tags: ['none'], stats: { offense: 0, defense: 0 } },
                { id: 'Face_004_Basic', label: 'Óculos Redondos Simples', sub: 'Armação fina básica', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Face_005_Basic', label: 'Óculos de Leitura', sub: 'Armação clássica escura', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Face_006_Basic', label: 'Óculos Ovais Discretos', sub: 'Estilo acadêmico neutro', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Face_007_Basic', label: 'Armação Retangular', sub: 'Modelo tradicional', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                { id: 'Face_008_Basic', label: 'Lentes Clássicas', sub: 'Acabamento em latão', tier: 'Basic', tags: ['civil'], stats: { offense: 0, defense: 0 } },
            ],
        },
    ],
});

function wildcardToRegex(pattern) {
    const escaped = String(pattern || '').trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return escaped ? new RegExp(`^${escaped}$`, 'i') : null;
}

function inferTierFromId(itemId, explicitTier) {
    if (explicitTier) return String(explicitTier).trim().toLowerCase();
    const parts = String(itemId || '').split('_');
    const tail = (parts[parts.length - 1] || 'basic').toLowerCase();
    return Object.prototype.hasOwnProperty.call(TIER_RANK, tail) ? tail : 'basic';
}

function loadWardrobeConfig({ configLoader = null, cwd = process.cwd() } = {}) {
    const fallback = JSON.parse(JSON.stringify(FALLBACK_WARDROBE_CONFIG));
    if (typeof configLoader === 'function') {
        try {
            const loaded = configLoader('viccs-creator-wardrobe', fallback);
            if (loaded && Array.isArray(loaded.slots) && loaded.slots.length > 0) return loaded;
            if (loaded && typeof loaded === 'object') return { ...fallback, ...loaded, slots: loaded.slots?.length ? loaded.slots : fallback.slots };
        } catch (_) {}
    }

    const filePath = path.resolve(cwd, 'data', 'viccs-creator-wardrobe.json');
    if (fs.existsSync(filePath)) {
        try {
            const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            if (raw && typeof raw === 'object') {
                return {
                    ...fallback,
                    ...raw,
                    initialStats: { ...fallback.initialStats, ...(raw.initialStats || {}), baseCharacterStats: { ...fallback.initialStats.baseCharacterStats, ...(raw.initialStats?.baseCharacterStats || {}) } },
                    defaults: { ...fallback.defaults, ...(raw.defaults || {}) },
                    slots: Array.isArray(raw.slots) && raw.slots.length > 0 ? raw.slots : fallback.slots,
                };
            }
        } catch (_) {}
    }
    return fallback;
}

function isOptionBlocked(opt, cfg) {
    if (!opt || typeof opt !== 'object') return true;
    const itemId = String(opt.id || '').trim();
    if (!itemId) return false; // empty "" (unequip) option stays valid for clearable slots

    const blockedItems = new Set((cfg.blockedItems || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean));
    if (blockedItems.has(itemId.toLowerCase())) return true;

    const patternRegexes = (cfg.blockedPatterns || []).map(wildcardToRegex).filter(Boolean);
    if (patternRegexes.some((rx) => rx.test(itemId))) return true;

    const blockedTags = new Set((cfg.blockedTags || []).map((t) => String(t || '').trim().toLowerCase()).filter(Boolean));
    const optTags = Array.isArray(opt.tags) ? opt.tags.map((t) => String(t || '').trim().toLowerCase()) : [];
    if (optTags.some((t) => blockedTags.has(t))) return true;

    const init = cfg.initialStats || {};
    const maxTier = String(init.maxRarityTier || 'Basic').trim().toLowerCase();
    const maxTierRank = Object.prototype.hasOwnProperty.call(TIER_RANK, maxTier) ? TIER_RANK[maxTier] : 0;
    const itemTierRank = TIER_RANK[inferTierFromId(itemId, opt.tier)] ?? 0;
    if (itemTierRank > maxTierRank) return true;

    if (init.enforceZeroBonusStats !== false) {
        const stats = opt.stats && typeof opt.stats === 'object' ? opt.stats : {};
        const maxOff = Number(init.maxGearOffense) || 0;
        const maxDef = Number(init.maxGearDefense) || 0;
        if ((Number(stats.offense) || 0) > maxOff) return true;
        if ((Number(stats.defense) || 0) > maxDef) return true;
        if ((Number(stats.healthBonus) || 0) > 0 || (Number(stats.manaBonus) || 0) > 0) return true;
    }

    return false;
}

function filterWardrobeCatalog(rawConfig) {
    const cfg = rawConfig && typeof rawConfig === 'object' ? rawConfig : FALLBACK_WARDROBE_CONFIG;
    const blockedCats = new Set((cfg.blockedCategories || []).map((c) => String(c || '').trim().toLowerCase()).filter(Boolean));
    const init = {
        enforceZeroBonusStats: cfg.initialStats?.enforceZeroBonusStats !== false,
        maxRarityTier: String(cfg.initialStats?.maxRarityTier || 'Common'),
        maxGearOffense: Number(cfg.initialStats?.maxGearOffense) || 0,
        maxGearDefense: Number(cfg.initialStats?.maxGearDefense) || 0,
        allowStatModifiers: Boolean(cfg.initialStats?.allowStatModifiers),
        baseCharacterStats: {
            health: Number(cfg.initialStats?.baseCharacterStats?.health) || 100,
            mana: Number(cfg.initialStats?.baseCharacterStats?.mana) || 100,
            offense: Number(cfg.initialStats?.baseCharacterStats?.offense) || 0,
            defense: Number(cfg.initialStats?.baseCharacterStats?.defense) || 0,
        },
    };

    const categories = [];
    for (const cat of Array.isArray(cfg.slots) ? cfg.slots : []) {
        const slot = String(cat?.slot || '').trim().toLowerCase();
        if (!slot || blockedCats.has(slot)) continue;

        const cleanOpts = [];
        const seen = new Set();
        for (const opt of Array.isArray(cat.options) ? cat.options : []) {
            const id = String(opt?.id || '').trim();
            if (seen.has(id)) continue;
            if (id === '' && !cat.clearable) continue;
            if (isOptionBlocked(opt, cfg)) continue;
            seen.add(id);
            cleanOpts.push({
                id,
                label: String(opt?.label || id || 'Sem peça'),
                sub: String(opt?.sub || 'Cosmético inicial'),
                stats: init.enforceZeroBonusStats
                    ? { offense: Math.min(init.maxGearOffense, Number(opt?.stats?.offense) || 0), defense: Math.min(init.maxGearDefense, Number(opt?.stats?.defense) || 0) }
                    : { ...(opt?.stats || { offense: 0, defense: 0 }) },
            });
        }

        if (cleanOpts.length > 0) {
            categories.push({
                slot,
                label: String(cat.label || slot),
                hint: String(cat.hint || 'Escolha individual por peça'),
                clearable: Boolean(cat.clearable),
                options: cleanOpts,
            });
        }
    }

    const allowedBySlot = {};
    const resolvedDefaults = {
        outfit: '',
        back: '',
        neck: '',
        head: '',
        hand: '',
        face: '',
        hoodUp: false,
    };

    for (const cat of categories) {
        const set = new Set(cat.options.map((o) => o.id));
        allowedBySlot[cat.slot] = set;
        const requestedDefault = String(cfg.defaults?.[cat.slot] || '').trim();
        if (set.has(requestedDefault)) {
            resolvedDefaults[cat.slot] = requestedDefault;
        } else {
            const firstNonEmpty = cat.options.find((o) => o.id !== '');
            resolvedDefaults[cat.slot] = cat.clearable ? '' : (firstNonEmpty?.id || '');
        }
    }
    resolvedDefaults.hoodUp = Boolean(resolvedDefaults.back && cfg.defaults?.hoodUp);

    return {
        initialStats: init,
        defaults: resolvedDefaults,
        categories,
        allowedBySlot,
    };
}

function sanitizeCreatorWardrobeSelection(raw, filteredCatalog) {
    const catalog = filteredCatalog?.categories ? filteredCatalog : filterWardrobeCatalog(rawConfigFallback(filteredCatalog));
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = { ...catalog.defaults };

    for (const cat of catalog.categories) {
        const set = catalog.allowedBySlot[cat.slot];
        const candidate = String(src[cat.slot] ?? out[cat.slot] ?? '').trim();
        if (set && set.has(candidate)) {
            out[cat.slot] = candidate;
        }
    }
    out.hoodUp = Boolean(out.back && src.hoodUp);
    return out;
}

function rawConfigFallback(maybeCfg) {
    return maybeCfg && Array.isArray(maybeCfg.slots) ? maybeCfg : FALLBACK_WARDROBE_CONFIG;
}

module.exports = {
    FALLBACK_WARDROBE_CONFIG,
    loadWardrobeConfig,
    isOptionBlocked,
    filterWardrobeCatalog,
    sanitizeCreatorWardrobeSelection,
};

