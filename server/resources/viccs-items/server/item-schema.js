// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Schema e Normalização Canônica de Itens
// Arquivo: server/item-schema.js
// Descrição: Validação pura e rígida de itemDef para a Fonte Única
//            da Verdade (viccs-items). Bloqueia HTML, emojis, path
//            traversal, esquemas inseguros e preço/uso em Cristais.
// ═══════════════════════════════════════════════════════════════

'use strict';

const ID_REGEX = /^[a-z0-9][a-z0-9:_-]{0,63}$/;
const HTML_TAG_REGEX = /<[^>]*>/;
const EMOJI_REGEX = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/u;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const CANONICAL_CATEGORIES = Object.freeze([
    'Consumíveis',
    'Poções',
    'Equipamentos',
    'Feitiços & Livros',
    'Missão & Cartas',
    'Colecionáveis',
    'Ingredientes & Outros',
    'Ferramentas',
    'Materiais',
]);

const STAGES = Object.freeze(['raw', 'refined', 'final', 'none']);
const QUALITIES = Object.freeze(['common', 'fine', 'superior', 'masterwork']);
const RARITIES = Object.freeze(['common', 'uncommon', 'rare', 'arcane', 'legendary']);
const KINDS = Object.freeze(['item', 'gear', 'tool', 'mount', 'consumable']);
const EQUIP_SLOTS = Object.freeze(['Head', 'Face', 'Neck', 'Hand', 'Outfit', 'Back', 'Tool']);
const OWNERS = Object.freeze(['viccs-items', 'viccs-ui', 'viccs-needs', 'viccs-quests', 'viccs-economy', 'hmp-inventory']);
const SOULBOUND_BOOL_FIELDS = Object.freeze(['soulbound', 'droppable', 'deletable', 'tradable', 'sellable']);

const CATEGORY_SET = new Set(CANONICAL_CATEGORIES);
const STAGE_SET = new Set(STAGES);
const QUALITY_SET = new Set(QUALITIES);
const RARITY_SET = new Set(RARITIES);
const KIND_SET = new Set(KINDS);
const EQUIP_SLOT_SET = new Set(EQUIP_SLOTS);
const OWNER_SET = new Set(OWNERS);

const CATEGORY_ALIASES = Object.freeze({
    alimentos: 'Consumíveis',
    bebidas: 'Consumíveis',
    comida: 'Consumíveis',
    consumables: 'Consumíveis',
    consumiveis: 'Consumíveis',
    consumível: 'Consumíveis',
    food: 'Consumíveis',
    drink: 'Consumíveis',
    potions: 'Poções',
    pocoes: 'Poções',
    poção: 'Poções',
    potionusable: 'Poções',
    gear: 'Equipamentos',
    equipment: 'Equipamentos',
    equipamento: 'Equipamentos',
    equipamentos: 'Equipamentos',
    mount: 'Equipamentos',
    broom: 'Equipamentos',
    tool: 'Ferramentas',
    tools: 'Ferramentas',
    ferramenta: 'Ferramentas',
    ferramentas: 'Ferramentas',
    books: 'Feitiços & Livros',
    livros: 'Feitiços & Livros',
    spells: 'Feitiços & Livros',
    feitiços: 'Feitiços & Livros',
    'materiais escolares': 'Equipamentos',
    quest: 'Missão & Cartas',
    correspondência: 'Missão & Cartas',
    correspondencia: 'Missão & Cartas',
    evidências: 'Missão & Cartas',
    evidencias: 'Missão & Cartas',
    artefatos: 'Missão & Cartas',
    colecionáveis: 'Colecionáveis',
    colecionaveis: 'Colecionáveis',
    collectible: 'Colecionáveis',
    collectibles: 'Colecionáveis',
    relíquias: 'Colecionáveis',
    reliquias: 'Colecionáveis',
    resource: 'Ingredientes & Outros',
    resources: 'Ingredientes & Outros',
    ingredient: 'Ingredientes & Outros',
    ingredients: 'Ingredientes & Outros',
    forageable: 'Ingredientes & Outros',
    plantusable: 'Ingredientes & Outros',
    sanctuaryitem: 'Ingredientes & Outros',
    miscellaneous: 'Ingredientes & Outros',
    diversos: 'Ingredientes & Outros',
    special: 'Ingredientes & Outros',
    material: 'Materiais',
    materiais: 'Materiais',
});

function isPlainObject(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function containsUnsafeText(text) {
    return HTML_TAG_REGEX.test(text) || EMOJI_REGEX.test(text) || text.includes('\0');
}

function isSafeAssetPath(value) {
    if (typeof value !== 'string') return false;
    const raw = value.trim();
    if (!raw || raw.length > 512) return false;
    if (raw.includes('\0') || raw.includes('\\') || raw.includes('..')) return false;
    if (/^\s*(javascript|data|vbscript|file):/i.test(raw)) return false;
    if (HTML_TAG_REGEX.test(raw)) return false;

    if (raw.startsWith('fw://')) {
        const rest = raw.slice('fw://'.length);
        return Boolean(rest) && !rest.includes('..') && !rest.includes('//');
    }
    if (raw.startsWith('/assets/')) {
        return !raw.includes('//');
    }
    // Caminho relativo seguro (ex.: "assets/hl/items/moonstone.png" ou "moonstone.png")
    if (raw.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) {
        return false;
    }
    return /^[a-zA-Z0-9._/-]+$/.test(raw);
}

function sanitizeEffect(rawEffect) {
    if (rawEffect === null || rawEffect === undefined) return null;
    if (!isPlainObject(rawEffect)) return null;
    const clean = {};
    for (const [key, val] of Object.entries(rawEffect)) {
        if (UNSAFE_KEYS.has(key)) continue;
        if (!/^[a-zA-Z0-9_]{1,40}$/.test(key)) continue;
        if (typeof val === 'number' && Number.isFinite(val)) {
            clean[key] = val;
        } else if (typeof val === 'boolean') {
            clean[key] = val;
        } else if (typeof val === 'string' && val.length <= 160 && !containsUnsafeText(val)) {
            clean[key] = val.trim();
        }
    }
    return Object.keys(clean).length ? clean : null;
}

function normalizeCategory(rawCategory) {
    const clean = String(rawCategory || '').trim();
    if (!clean) return null;
    if (CATEGORY_SET.has(clean)) return clean;
    const mapped = CATEGORY_ALIASES[clean.toLowerCase()];
    return mapped || null;
}

function isCrystalCurrencyValue(val) {
    if (typeof val !== 'string') return false;
    const norm = val.trim().toLowerCase();
    return norm === 'crystal' || norm === 'crystals' || norm === 'cristal' || norm === 'cristais';
}

function validateItemInput(raw) {
    const errors = [];
    if (!isPlainObject(raw)) {
        return { ok: false, errors: ['itemDef deve ser um objeto JSON.'] };
    }

    // Regra inviolável: nenhum item pode ser precificado ou habilitado em Cristais
    if (raw.crystalAllowed === true) {
        errors.push('crystalAllowed=true é proibido: itens de progressão, equipamentos e materiais não podem usar Cristais.');
    }
    if (raw.crystalAllowed !== undefined && typeof raw.crystalAllowed !== 'boolean') {
        errors.push('crystalAllowed deve ser booleano (sempre false).');
    }
    if (isCrystalCurrencyValue(raw.currency) || isCrystalCurrencyValue(raw.priceCurrency)) {
        errors.push('currency="crystals" é proibido: todos os itens devem usar Galeões.');
    }

    // id
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id || !ID_REGEX.test(id)) {
        errors.push('id inválido: use apenas minúsculas, dígitos, ":", "_" ou "-" (1..64 chars, iniciando por letra ou número).');
    }

    // label
    const label = typeof raw.label === 'string' ? raw.label.trim() : '';
    if (!label) {
        errors.push('label (PT-BR) é obrigatório.');
    } else if (label.length > 80) {
        errors.push('label deve ter no máximo 80 caracteres.');
    } else if (containsUnsafeText(label)) {
        errors.push('label não pode conter HTML, emojis ou caracteres nulos.');
    }

    // description
    if (raw.description !== undefined && raw.description !== null) {
        if (typeof raw.description !== 'string') {
            errors.push('description deve ser string.');
        } else if (raw.description.length > 400) {
            errors.push('description deve ter no máximo 400 caracteres.');
        } else if (containsUnsafeText(raw.description)) {
            errors.push('description não pode conter HTML, emojis ou caracteres nulos.');
        }
    }

    // category
    if (typeof raw.category !== 'string' || !CATEGORY_SET.has(raw.category.trim())) {
        errors.push(`category inválida: deve ser uma das categorias canônicas (${CANONICAL_CATEGORIES.join(', ')}).`);
    }

    // stage
    if (raw.stage !== undefined && !STAGE_SET.has(String(raw.stage))) {
        errors.push(`stage inválido: use ${STAGES.join(' | ')}.`);
    }

    // tier
    if (raw.tier !== undefined) {
        const tier = Number(raw.tier);
        if (!Number.isInteger(tier) || tier < 1 || tier > 5) {
            errors.push('tier deve ser inteiro entre 1 e 5.');
        }
    }

    // quality
    if (raw.quality !== undefined && !QUALITY_SET.has(String(raw.quality))) {
        errors.push(`quality inválida: use ${QUALITIES.join(' | ')}.`);
    }

    // rarity
    if (raw.rarity !== undefined && !RARITY_SET.has(String(raw.rarity))) {
        errors.push(`rarity inválida: use ${RARITIES.join(' | ')}.`);
    }

    // kind
    if (raw.kind !== undefined && !KIND_SET.has(String(raw.kind))) {
        errors.push(`kind inválido: use ${KINDS.join(' | ')}.`);
    }

    // icon & image
    if (raw.icon !== undefined && raw.icon !== null && raw.icon !== '' && !isSafeAssetPath(raw.icon)) {
        errors.push('icon inválido: use somente fw://..., /assets/... ou caminho relativo seguro sem "..", javascript: ou data:.');
    }
    if (raw.image !== undefined && raw.image !== null && raw.image !== '' && !isSafeAssetPath(raw.image)) {
        errors.push('image inválido: use somente fw://..., /assets/... ou caminho relativo seguro sem "..", javascript: ou data:.');
    }

    // grid dimensions
    if (raw.w !== undefined) {
        const w = Number(raw.w);
        if (!Number.isInteger(w) || w < 1 || w > 6) {
            errors.push('w deve ser inteiro entre 1 e 6.');
        }
    }
    if (raw.h !== undefined) {
        const h = Number(raw.h);
        if (!Number.isInteger(h) || h < 1 || h > 6) {
            errors.push('h deve ser inteiro entre 1 e 6.');
        }
    }
    if (raw.rotatable !== undefined && typeof raw.rotatable !== 'boolean') {
        errors.push('rotatable deve ser booleano.');
    }

    // weightKg
    if (raw.weightKg !== undefined) {
        const weight = Number(raw.weightKg);
        if (!Number.isFinite(weight) || weight < 0 || weight > 1000) {
            errors.push('weightKg deve ser número entre 0 e 1000.');
        }
    }

    // maxStack
    if (raw.maxStack !== undefined) {
        const maxStack = Number(raw.maxStack);
        if (!Number.isInteger(maxStack) || maxStack < 1 || maxStack > 10000) {
            errors.push('maxStack deve ser inteiro entre 1 e 10000.');
        }
    }

    // prices (inteiros >= 0 em Galeões)
    if (raw.buyPrice !== undefined) {
        const buyPrice = Number(raw.buyPrice);
        if (!Number.isInteger(buyPrice) || buyPrice < 0) {
            errors.push('buyPrice deve ser inteiro >= 0 (em Galeões).');
        }
    }
    if (raw.sellPrice !== undefined) {
        const sellPrice = Number(raw.sellPrice);
        if (!Number.isInteger(sellPrice) || sellPrice < 0) {
            errors.push('sellPrice deve ser inteiro >= 0 (em Galeões).');
        }
    }

    // equipable / equipSlot / nativeGearId
    if (raw.equipable !== undefined && typeof raw.equipable !== 'boolean') {
        errors.push('equipable deve ser booleano.');
    }
    if (raw.equipSlot !== undefined && raw.equipSlot !== null && !EQUIP_SLOT_SET.has(String(raw.equipSlot))) {
        errors.push(`equipSlot inválido: use ${EQUIP_SLOTS.join(' | ')} ou null.`);
    }
    if (raw.nativeGearId !== undefined && raw.nativeGearId !== null) {
        if (typeof raw.nativeGearId !== 'string' || !/^[a-zA-Z0-9_:-]{1,80}$/.test(raw.nativeGearId.trim())) {
            errors.push('nativeGearId inválido.');
        }
    }

    // consumable / effect / recipeMaterial
    if (raw.consumable !== undefined && typeof raw.consumable !== 'boolean') {
        errors.push('consumable deve ser booleano.');
    }
    if (raw.effect !== undefined && raw.effect !== null && !isPlainObject(raw.effect)) {
        errors.push('effect deve ser objeto simples ou null.');
    }
    if (raw.recipeMaterial !== undefined && typeof raw.recipeMaterial !== 'boolean') {
        errors.push('recipeMaterial deve ser booleano.');
    }

    // durabilityMax / repairMaterial
    if (raw.durabilityMax !== undefined && raw.durabilityMax !== null) {
        const dur = Number(raw.durabilityMax);
        if (!Number.isInteger(dur) || dur <= 0) {
            errors.push('durabilityMax deve ser inteiro positivo ou null.');
        }
    }
    if (raw.repairMaterial !== undefined && raw.repairMaterial !== null) {
        if (typeof raw.repairMaterial !== 'string' || !ID_REGEX.test(raw.repairMaterial.trim())) {
            errors.push('repairMaterial deve ser um ID válido de item ou null.');
        }
    }

    // aliases
    if (raw.aliases !== undefined) {
        if (!Array.isArray(raw.aliases)) {
            errors.push('aliases deve ser um array.');
        } else if (raw.aliases.length > 16) {
            errors.push('aliases deve ter no máximo 16 entradas.');
        } else {
            for (const alias of raw.aliases) {
                if (typeof alias !== 'string' || !ID_REGEX.test(alias.trim())) {
                    errors.push(`alias inválido: "${String(alias)}".`);
                    break;
                }
            }
        }
    }

    // nativePatterns
    if (raw.nativePatterns !== undefined) {
        if (!Array.isArray(raw.nativePatterns)) {
            errors.push('nativePatterns deve ser um array.');
        } else if (raw.nativePatterns.length > 16) {
            errors.push('nativePatterns deve ter no máximo 16 entradas.');
        } else {
            for (const pat of raw.nativePatterns) {
                if (typeof pat !== 'string' || !pat.trim() || pat.length > 80 || containsUnsafeText(pat)) {
                    errors.push(`nativePattern inválido: "${String(pat)}".`);
                    break;
                }
            }
        }
    }

    // owner
    if (raw.owner !== undefined && !OWNER_SET.has(String(raw.owner))) {
        errors.push(`owner inválido: use ${OWNERS.join(' | ')}.`);
    }

    // flags opcionais de vínculo / negociação
    for (const flag of SOULBOUND_BOOL_FIELDS) {
        if (raw[flag] !== undefined && typeof raw[flag] !== 'boolean') {
            errors.push(`${flag} deve ser booleano.`);
        }
    }

    return { ok: errors.length === 0, errors };
}

function normalizeItemDef(raw, defaults = {}) {
    if (!isPlainObject(raw)) {
        throw new TypeError('normalizeItemDef exige um objeto itemDef.');
    }

    const id = String(raw.id ?? defaults.id ?? '').trim().toLowerCase();
    const label = String(raw.label ?? defaults.label ?? id).trim().slice(0, 80);
    const description = raw.description === null || raw.description === undefined
        ? String(defaults.description ?? '').trim().slice(0, 400)
        : String(raw.description).trim().slice(0, 400);

    const category = normalizeCategory(raw.category ?? defaults.category) || 'Ingredientes & Outros';
    const stage = STAGE_SET.has(String(raw.stage))
        ? String(raw.stage)
        : (STAGE_SET.has(String(defaults.stage)) ? String(defaults.stage) : 'none');

    const rawTier = raw.tier ?? defaults.tier ?? 1;
    const tier = Math.max(1, Math.min(5, Math.trunc(Number(rawTier) || 1)));

    const quality = QUALITY_SET.has(String(raw.quality))
        ? String(raw.quality)
        : (QUALITY_SET.has(String(defaults.quality)) ? String(defaults.quality) : 'common');

    const rarity = RARITY_SET.has(String(raw.rarity))
        ? String(raw.rarity)
        : (RARITY_SET.has(String(defaults.rarity)) ? String(defaults.rarity) : 'common');

    const kind = KIND_SET.has(String(raw.kind))
        ? String(raw.kind)
        : (KIND_SET.has(String(defaults.kind)) ? String(defaults.kind) : 'item');

    const rawIcon = raw.icon !== undefined ? raw.icon : defaults.icon;
    const icon = isSafeAssetPath(rawIcon) ? rawIcon.trim() : 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';

    const rawImage = raw.image !== undefined ? raw.image : (defaults.image ?? icon);
    const image = isSafeAssetPath(rawImage) ? rawImage.trim() : icon;

    const w = Math.max(1, Math.min(6, Math.trunc(Number(raw.w ?? defaults.w ?? 1) || 1)));
    const h = Math.max(1, Math.min(6, Math.trunc(Number(raw.h ?? defaults.h ?? 1) || 1)));
    const rotatable = typeof raw.rotatable === 'boolean'
        ? raw.rotatable
        : (typeof defaults.rotatable === 'boolean' ? defaults.rotatable : (w !== h));

    const weightRaw = Number(raw.weightKg ?? defaults.weightKg ?? 0.25);
    const weightKg = Number.isFinite(weightRaw)
        ? Math.max(0, Math.min(1000, Math.round(weightRaw * 1000) / 1000))
        : 0.25;

    const maxStackRaw = Math.trunc(Number(raw.maxStack ?? defaults.maxStack ?? 99));
    const maxStack = Number.isFinite(maxStackRaw) ? Math.max(1, Math.min(10000, maxStackRaw)) : 99;

    const buyRaw = Math.trunc(Number(raw.buyPrice ?? defaults.buyPrice ?? 0));
    const buyPrice = Number.isFinite(buyRaw) ? Math.max(0, buyRaw) : 0;

    const sellRaw = Math.trunc(Number(raw.sellPrice ?? defaults.sellPrice ?? 0));
    const sellPrice = Number.isFinite(sellRaw) ? Math.max(0, sellRaw) : 0;

    const equipSlotRaw = raw.equipSlot !== undefined ? raw.equipSlot : defaults.equipSlot;
    const equipSlot = equipSlotRaw && EQUIP_SLOT_SET.has(String(equipSlotRaw))
        ? String(equipSlotRaw)
        : null;

    const equipable = typeof raw.equipable === 'boolean'
        ? raw.equipable
        : Boolean(equipSlot || defaults.equipable);

    const nativeGearRaw = raw.nativeGearId !== undefined ? raw.nativeGearId : defaults.nativeGearId;
    const nativeGearId = typeof nativeGearRaw === 'string' && nativeGearRaw.trim()
        ? nativeGearRaw.trim().slice(0, 80)
        : null;

    const consumable = typeof raw.consumable === 'boolean'
        ? raw.consumable
        : (typeof defaults.consumable === 'boolean' ? defaults.consumable : kind === 'consumable');

    const effect = sanitizeEffect(raw.effect !== undefined ? raw.effect : defaults.effect);

    const recipeMaterial = typeof raw.recipeMaterial === 'boolean'
        ? raw.recipeMaterial
        : (typeof defaults.recipeMaterial === 'boolean' ? defaults.recipeMaterial : stage === 'raw' || stage === 'refined');

    const durRaw = raw.durabilityMax !== undefined ? raw.durabilityMax : defaults.durabilityMax;
    const durabilityMax = durRaw !== null && durRaw !== undefined && Number.isInteger(Number(durRaw)) && Number(durRaw) > 0
        ? Math.trunc(Number(durRaw))
        : null;

    const repairRaw = raw.repairMaterial !== undefined ? raw.repairMaterial : defaults.repairMaterial;
    const repairMaterial = typeof repairRaw === 'string' && ID_REGEX.test(repairRaw.trim().toLowerCase())
        ? repairRaw.trim().toLowerCase()
        : null;

    const aliasSet = new Set();
    const rawAliases = Array.isArray(raw.aliases) ? raw.aliases : (Array.isArray(defaults.aliases) ? defaults.aliases : []);
    for (const a of rawAliases) {
        if (typeof a !== 'string') continue;
        const cleanAlias = a.trim().toLowerCase();
        if (!cleanAlias || cleanAlias === id || !ID_REGEX.test(cleanAlias)) continue;
        aliasSet.add(cleanAlias);
        if (aliasSet.size >= 16) break;
    }

    const patternSet = new Set();
    const rawPatterns = Array.isArray(raw.nativePatterns)
        ? raw.nativePatterns
        : (Array.isArray(defaults.nativePatterns) ? defaults.nativePatterns : []);
    for (const p of rawPatterns) {
        if (typeof p !== 'string') continue;
        const cleanPat = p.trim().toLowerCase();
        if (!cleanPat || cleanPat.length > 80) continue;
        patternSet.add(cleanPat);
        if (patternSet.size >= 16) break;
    }

    const owner = OWNER_SET.has(String(raw.owner))
        ? String(raw.owner)
        : (OWNER_SET.has(String(defaults.owner)) ? String(defaults.owner) : 'viccs-items');

    const normalized = {
        id,
        label,
        description,
        category,
        stage,
        tier,
        quality,
        rarity,
        kind,
        icon,
        image,
        w,
        h,
        rotatable,
        weightKg,
        maxStack,
        buyPrice,
        sellPrice,
        equipable,
        equipSlot,
        nativeGearId,
        consumable,
        effect,
        recipeMaterial,
        durabilityMax,
        repairMaterial,
        aliases: [...aliasSet],
        nativePatterns: [...patternSet],
        owner,
        // REGRA INVIOLÁVEL: sempre false
        crystalAllowed: false,
    };

    for (const flag of SOULBOUND_BOOL_FIELDS) {
        if (typeof raw[flag] === 'boolean') {
            normalized[flag] = raw[flag];
        } else if (typeof defaults[flag] === 'boolean') {
            normalized[flag] = defaults[flag];
        }
    }

    const validation = validateItemInput(normalized);
    if (!validation.ok) {
        throw new TypeError(`itemDef inválido (${id || 'sem-id'}): ${validation.errors.join(' ')}`);
    }

    return normalized;
}

module.exports = {
    validateItemInput,
    normalizeItemDef,
    normalizeCategory,
    isSafeAssetPath,
    CANONICAL_CATEGORIES,
    STAGES,
    QUALITIES,
    RARITIES,
    KINDS,
    EQUIP_SLOTS,
    OWNERS,
};
