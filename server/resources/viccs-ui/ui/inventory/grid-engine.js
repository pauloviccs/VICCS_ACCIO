// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Tarkov/DayZ 2D Spatial Inventory Grid Engine (UMD)
// Arquivo: ui/inventory/grid-engine.js
// Descrição: Lógica pura compartilhada (Node + CEF) para dimensões
//            W×H, rotação 90°, colisão AABB, auto-pack largest-first,
//            peso usado/livre e categorias normalizadas.
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsInventoryGrid = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DEFAULT_CATEGORIES = [
        'Todos',
        'Consumíveis',
        'Poções',
        'Equipamentos',
        'Ferramentas',
        'Feitiços & Livros',
        'Missão & Cartas',
        'Colecionáveis',
        'Materiais',
        'Ingredientes & Outros',
    ];

    const STAGE_VALUES = Object.freeze(['raw', 'refined', 'final', 'none']);
    const QUALITY_VALUES = Object.freeze(['common', 'fine', 'superior', 'masterwork']);
    const RARITY_RANK = Object.freeze({
        common: 1,
        uncommon: 2,
        rare: 3,
        arcane: 4,
        legendary: 5,
    });
    const QUALITY_RANK = Object.freeze({
        common: 1,
        fine: 2,
        superior: 3,
        masterwork: 4,
    });

    function normalizeStage(rawStage) {
        const s = String(rawStage || '').trim().toLowerCase();
        if (!s || s === 'none' || s === 'nenhum') return 'none';
        if (s === 'raw' || s === 'bruto' || s === 'bruta') return 'raw';
        if (s === 'refined' || s === 'refinado' || s === 'refinada') return 'refined';
        if (s === 'final' || s === 'finished' || s === 'pronto') return 'final';
        return 'none';
    }

    function normalizeTier(rawTier) {
        if (rawTier === null || rawTier === undefined || rawTier === '') return null;
        const n = Number(rawTier);
        if (!Number.isFinite(n)) return null;
        const t = Math.trunc(n);
        if (t < 1 || t > 5) return null;
        return t;
    }

    function normalizeQuality(rawQuality) {
        const q = String(rawQuality || '').trim().toLowerCase();
        if (!q) return null;
        if (q === 'common' || q === 'comum') return 'common';
        if (q === 'fine' || q === 'boa' || q === 'fino' || q === 'fina') return 'fine';
        if (q === 'superior') return 'superior';
        if (q === 'masterwork' || q === 'obra-prima' || q === 'obra_prima') return 'masterwork';
        return QUALITY_VALUES.includes(q) ? q : null;
    }

    function normalizeRarity(rawRarity) {
        const r = String(rawRarity || '').trim().toLowerCase();
        if (!r) return '';
        if (r === 'comum') return 'common';
        if (r === 'incomum') return 'uncommon';
        if (r === 'raro' || r === 'rara') return 'rare';
        if (r === 'arcano' || r === 'arcana') return 'arcane';
        if (r === 'lendario' || r === 'lendário' || r === 'lendaria' || r === 'lendária') return 'legendary';
        return r;
    }

    function itemInstanceKey(item) {
        if (!item || typeof item !== 'object') return '';
        if (item.source === 'native') {
            return `n:${String(item.itemId || item.name || '').trim()}:${String(item.variation || '').trim()}`;
        }
        const name = String(item.name || item.label || '').trim();
        const instanceId = item.metadata && typeof item.metadata === 'object'
            ? String(item.metadata.instanceId ?? '').trim()
            : '';
        if (instanceId) {
            return `c:${name}:id:${instanceId}`;
        }
        return `c:${name}:${item.slot ?? ''}`;
    }

    function normalizeCategoryName(rawCategory, config = {}) {
        const raw = String(rawCategory || '').trim();
        const lower = raw.toLowerCase();
        const categories = Array.isArray(config.categories) && config.categories.length
            ? config.categories
            : DEFAULT_CATEGORIES;
        const exact = categories.find((c) => c.toLowerCase() === lower);
        if (exact && exact !== 'Todos') return exact;

        const hasCategory = (name) => categories.some((c) => c === name);

        const aliases = config.categoryAliases || {};
        if (lower && aliases[lower]) return aliases[lower];

        if (lower.includes('ferrament') || lower.includes('tools') || lower === 'tool') {
            return hasCategory('Ferramentas') ? 'Ferramentas' : 'Equipamentos';
        }
        if (lower.includes('materi') || lower.includes('reagent') || lower.includes('minér') || lower.includes('miner') || lower.includes('madeira') || lower.includes('couro') || lower.includes('tecido')) {
            return hasCategory('Materiais') ? 'Materiais' : 'Ingredientes & Outros';
        }
        if (lower.includes('poç') || lower.includes('poc') || lower.includes('potion') || lower.includes('elixir')) return 'Poções';
        if (lower.includes('aliment') || lower.includes('bebid') || lower.includes('food') || lower.includes('drink') || lower.includes('consum')) return 'Consumíveis';
        if (lower.includes('gear') || lower.includes('equip') || lower.includes('wand') || lower.includes('varinha') || lower.includes('broom') || lower.includes('veste')) return 'Equipamentos';
        if (lower.includes('book') || lower.includes('livro') || lower.includes('spell') || lower.includes('feiti')) return 'Feitiços & Livros';
        if (lower.includes('colec') || lower.includes('collect') || lower.includes('rel') || lower.includes('trophy')) return 'Colecionáveis';
        if (lower.includes('quest') || lower.includes('miss') || lower.includes('carta') || lower.includes('letter') || lower.includes('evid')) return 'Missão & Cartas';
        return 'Ingredientes & Outros';
    }

    function wildcardToRegExp(pattern) {
        const escaped = String(pattern || '').toLowerCase().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
        return new RegExp(`^${escaped}$`);
    }

    function matchItemRule(keys, rules = {}) {
        for (const k of keys) {
            if (!k) continue;
            if (rules[k]) return rules[k];
        }
        const entries = Object.entries(rules || {});
        for (const [pattern, rule] of entries) {
            if (!pattern.includes('*')) continue;
            const rx = wildcardToRegExp(pattern);
            if (keys.some((k) => k && rx.test(k))) {
                return rule;
            }
        }
        return null;
    }

    function inferHeuristicDimensions(item) {
        const text = `${item?.name || ''} ${item?.itemId || ''} ${item?.label || ''} ${item?.holder || ''} ${item?.kind || ''}`.toLowerCase();
        if (text.includes('broom') || text.includes('vassoura') || text.includes('moontrimmer') || text.includes('mount')) {
            return { w: 4, h: 1, weightKg: 3.1, rotatable: true, rarity: 'rare' };
        }
        if (text.includes('robe') || text.includes('outfit') || text.includes('cloak') || text.includes('capa') || text.includes('túnica')) {
            return { w: 2, h: 3, weightKg: 1.7, rotatable: true, rarity: 'uncommon' };
        }
        if (text.includes('wand') || text.includes('varinha') || text.includes('staff')) {
            return { w: 3, h: 1, weightKg: 0.35, rotatable: true, rarity: 'rare' };
        }
        if (text.includes('cauldron_cake') || text.includes('bolo')) {
            return { w: 1, h: 1, weightKg: 0.25, rotatable: false, rarity: 'common' };
        }
        if (text.includes('cauldron') || text.includes('caldeir') || text.includes('book') || text.includes('livro') || text.includes('tome') || text.includes('expander') || text.includes('mochila')) {
            return { w: 2, h: 2, weightKg: 1.2, rotatable: !text.includes('expander'), rarity: 'uncommon' };
        }
        if (text.includes('letter') || text.includes('carta') || text.includes('portkey')) {
            return { w: 2, h: 1, weightKg: 0.1, rotatable: true, rarity: 'rare' };
        }
        if (text.includes('bottle') || text.includes('beer') || text.includes('cerveja') || text.includes('juice') || text.includes('leech') || text.includes('horklump')) {
            return { w: 1, h: 2, weightKg: 0.35, rotatable: true, rarity: 'common' };
        }
        return { w: 1, h: 1, weightKg: null, rotatable: false, rarity: 'common' };
    }

    function resolveItemSpec(item, config = {}) {
        const rules = config.items || {};
        const nameLower = String(item?.name || '').trim().toLowerCase();
        const idLower = String(item?.itemId || '').trim().toLowerCase();
        const holderLower = String(item?.holder || '').trim().toLowerCase();
        const matched = matchItemRule([nameLower, idLower, holderLower], rules);
        const heuristic = inferHeuristicDimensions(item);

        const w = Math.max(1, Math.min(8, Math.trunc(Number(matched?.w ?? heuristic.w) || 1)));
        const h = Math.max(1, Math.min(8, Math.trunc(Number(matched?.h ?? heuristic.h) || 1)));
        const nativeDefault = Number(config.weight?.nativeDefaultWeightKg ?? 0.4);
        const rawWeight = matched?.weightKg !== undefined
            ? Number(matched.weightKg)
            : (Number.isFinite(Number(item?.weightKg)) && item?.weightKg !== '' && item?.weightKg !== null && item?.weightKg !== undefined
                ? Number(item.weightKg)
                : (Number(item?.weight) > 0
                    ? Number(item.weight)
                    : (item?.source === 'native' ? nativeDefault : (heuristic.weightKg ?? 0.25))));
        const weightKg = Math.max(0, Math.round((Number.isFinite(rawWeight) ? rawWeight : 0.25) * 100) / 100);
        const rotatable = matched?.rotatable !== undefined
            ? Boolean(matched.rotatable)
            : (w !== h && Boolean(heuristic.rotatable));

        const category = matched?.category
            ? normalizeCategoryName(matched.category, config)
            : normalizeCategoryName(item?.category || item?.kind || '', config);

        const meta = item?.metadata && typeof item.metadata === 'object' ? item.metadata : {};
        const stage = normalizeStage(meta.stage ?? item?.stage ?? matched?.stage);
        const tier = normalizeTier(meta.tier ?? item?.tier ?? matched?.tier);
        const quality = normalizeQuality(meta.quality ?? item?.quality ?? matched?.quality);
        const rarity = normalizeRarity(meta.rarity || item?.rarity || matched?.rarity || heuristic.rarity || 'common') || 'common';

        const rawMaxStack = matched?.maxStack ?? item?.maxStack ?? meta.maxStack;
        const parsedMaxStack = rawMaxStack !== undefined && rawMaxStack !== null && rawMaxStack !== ''
            ? Number(rawMaxStack)
            : NaN;
        const maxStack = Number.isFinite(parsedMaxStack) && parsedMaxStack >= 1 ? Math.trunc(parsedMaxStack) : null;

        const rawMaxDur = meta.maxDurability ?? item?.maxDurability ?? item?.durabilityMax ?? matched?.maxDurability ?? matched?.durabilityMax;
        const parsedMaxDur = rawMaxDur !== undefined && rawMaxDur !== null && rawMaxDur !== ''
            ? Number(rawMaxDur)
            : NaN;
        const maxDurability = Number.isFinite(parsedMaxDur) && parsedMaxDur > 0 ? Math.round(parsedMaxDur * 100) / 100 : null;

        const rawDur = meta.durability ?? item?.durability;
        const parsedDur = rawDur !== undefined && rawDur !== null && rawDur !== ''
            ? Number(rawDur)
            : NaN;
        let durability = Number.isFinite(parsedDur)
            ? Math.max(0, Math.round(parsedDur * 100) / 100)
            : (maxDurability !== null ? maxDurability : null);
        if (durability !== null && maxDurability !== null) {
            durability = Math.min(maxDurability, durability);
        }
        const broken = Boolean(
            meta.broken === true
            || item?.broken === true
            || (maxDurability !== null && maxDurability > 0 && durability !== null && durability <= 0),
        );

        const defaults = config.consumeDefaults || {};
        const isPotion = category === 'Poções';
        const isExpander = nameLower === String(config.expanderItem?.name || 'magic_bag_expander').toLowerCase();
        const combinedText = `${nameLower} ${idLower} ${String(item?.label || '').toLowerCase()}`;
        const inferredSfxCategory = matched?.sfxCategory
            ? String(matched.sfxCategory).toLowerCase()
            : (isExpander
                ? 'expansor'
                : (isPotion || /potion|poç|pocao|elixir|wiggenweld|woundcleaning|felix/.test(combinedText)
                    ? 'pocao'
                    : (/juice|suco|butterbeer|cerveja|water|água|agua|flask|frasco|drink|bebid|tea|chá/.test(combinedText)
                        ? 'beber'
                        : (/plant|planta|herb|erva|dittany|ditamno|mallowsweet|malva|fluxweed|knotgrass|leaf|folha|root|raiz/.test(combinedText)
                            ? 'planta'
                            : 'comer'))));
        const defaultSfxByCat = {
            expansor: defaults.expanderSfx || 'UI_OwlMail_Envelope_Open',
            pocao: defaults.potionSfx || 'UI_ActionSelection_Open',
            beber: defaults.drinkSfx || 'UI_Menu_Open',
            planta: defaults.plantSfx || 'UI_OwlMail_Envelope_Open',
            comer: defaults.consumableSfx || 'UI_Menu_Select',
        };

        return {
            w,
            h,
            weightKg,
            rotatable,
            category,
            rarity,
            stage,
            tier,
            quality,
            maxStack,
            durability,
            maxDurability,
            broken,
            label: String(matched?.label || item?.label || item?.name || 'Item'),
            sfxCategory: inferredSfxCategory,
            useSfx: String(matched?.useSfx || defaultSfxByCat[inferredSfxCategory] || 'UI_Menu_Select'),
            useVfx: String(matched?.useVfx || (isExpander ? defaults.expanderVfx : defaults.consumableVfx) || ''),
        };
    }

    function getEffectiveDimensions(spec, rotated = false) {
        const w = Math.max(1, Math.trunc(Number(spec?.w) || 1));
        const h = Math.max(1, Math.trunc(Number(spec?.h) || 1));
        return rotated ? { width: h, height: w } : { width: w, height: h };
    }

    function rectsOverlap(a, b) {
        return a.x < (b.x + b.width)
            && (a.x + a.width) > b.x
            && a.y < (b.y + b.height)
            && (a.y + a.height) > b.y;
    }

    function canPlaceItem(placements, cols, rows, candidate, ignoreKey = null) {
        const c = Math.max(1, Math.trunc(Number(cols) || 10));
        const r = Math.max(1, Math.trunc(Number(rows) || 5));
        const x = Math.trunc(Number(candidate?.x));
        const y = Math.trunc(Number(candidate?.y));
        const width = Math.max(1, Math.trunc(Number(candidate?.width ?? candidate?.w) || 1));
        const height = Math.max(1, Math.trunc(Number(candidate?.height ?? candidate?.h) || 1));

        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        if (x < 0 || y < 0 || (x + width) > c || (y + height) > r) return false;

        const targetRect = { x, y, width, height };
        for (const [key, entry] of Object.entries(placements || {})) {
            if (!entry || (ignoreKey && key === ignoreKey)) continue;
            const eDim = getEffectiveDimensions(entry, Boolean(entry.rotated));
            if (rectsOverlap(targetRect, {
                x: Math.trunc(Number(entry.x) || 0),
                y: Math.trunc(Number(entry.y) || 0),
                width: eDim.width,
                height: eDim.height,
            })) {
                return false;
            }
        }
        return true;
    }

    function findFirstFreeSpot(placements, cols, maxScanRows, spec, preferRotated = false, ignoreKey = null) {
        const orientations = spec.rotatable
            ? (preferRotated ? [true, false] : [false, true])
            : [false];

        for (let y = 0; y < maxScanRows; y++) {
            for (let x = 0; x < cols; x++) {
                for (const rotated of orientations) {
                    const dim = getEffectiveDimensions(spec, rotated);
                    if (canPlaceItem(placements, cols, maxScanRows, { x, y, width: dim.width, height: dim.height }, ignoreKey)) {
                        return { x, y, rotated };
                    }
                }
            }
        }
        return null;
    }

    function reconcilePlacements(items = [], savedPlacements = {}, cols = 10, rows = 5, config = {}) {
        const safeCols = Math.max(4, Math.trunc(Number(cols) || 10));
        const safeRows = Math.max(2, Math.trunc(Number(rows) || 5));
        const placed = {};
        const unplaced = [];
        let effectiveRows = safeRows;

        for (const item of items) {
            const key = itemInstanceKey(item);
            if (!key) continue;
            const spec = resolveItemSpec(item, config);
            const prev = savedPlacements && savedPlacements[key];
            if (prev && Number.isFinite(Number(prev.x)) && Number.isFinite(Number(prev.y))) {
                const rotated = spec.rotatable ? Boolean(prev.rotated) : false;
                const dim = getEffectiveDimensions(spec, rotated);
                const maxAllowedRows = Math.max(effectiveRows, Math.trunc(Number(prev.y)) + dim.height);
                if (canPlaceItem(placed, safeCols, Math.max(safeRows, maxAllowedRows), {
                    x: prev.x,
                    y: prev.y,
                    width: dim.width,
                    height: dim.height,
                })) {
                    placed[key] = {
                        key,
                        x: Math.trunc(Number(prev.x)),
                        y: Math.trunc(Number(prev.y)),
                        w: spec.w,
                        h: spec.h,
                        rotated,
                    };
                    if ((placed[key].y + dim.height) > effectiveRows) {
                        effectiveRows = placed[key].y + dim.height;
                    }
                    continue;
                }
            }
            unplaced.push({ item, key, spec });
        }

        // Organiza não-posicionados começando pelos maiores
        unplaced.sort((a, b) => ((b.spec.w * b.spec.h) - (a.spec.w * a.spec.h))
            || (Math.max(b.spec.w, b.spec.h) - Math.max(a.spec.w, a.spec.h)));

        for (const entry of unplaced) {
            let spot = findFirstFreeSpot(placed, safeCols, effectiveRows, entry.spec, false);
            while (!spot) {
                effectiveRows += 1;
                spot = findFirstFreeSpot(placed, safeCols, effectiveRows, entry.spec, false);
            }
            placed[entry.key] = {
                key: entry.key,
                x: spot.x,
                y: spot.y,
                w: entry.spec.w,
                h: entry.spec.h,
                rotated: spot.rotated,
            };
        }

        return { placements: placed, effectiveRows };
    }

    function autoPackItems(items = [], cols = 10, rows = 5, config = {}) {
        const safeCols = Math.max(4, Math.trunc(Number(cols) || 10));
        let effectiveRows = Math.max(2, Math.trunc(Number(rows) || 5));
        const decorated = [];

        for (const item of items) {
            const key = itemInstanceKey(item);
            if (!key) continue;
            const spec = resolveItemSpec(item, config);
            decorated.push({ item, key, spec });
        }

        decorated.sort((a, b) => {
            const areaDiff = (b.spec.w * b.spec.h) - (a.spec.w * a.spec.h);
            if (areaDiff !== 0) return areaDiff;
            const maxDiff = Math.max(b.spec.w, b.spec.h) - Math.max(a.spec.w, a.spec.h);
            if (maxDiff !== 0) return maxDiff;
            const catDiff = String(a.spec.category).localeCompare(String(b.spec.category));
            if (catDiff !== 0) return catDiff;
            return String(a.spec.label).localeCompare(String(b.spec.label));
        });

        const packed = {};
        for (const entry of decorated) {
            let spot = findFirstFreeSpot(packed, safeCols, effectiveRows, entry.spec, false);
            while (!spot) {
                effectiveRows += 1;
                spot = findFirstFreeSpot(packed, safeCols, effectiveRows, entry.spec, false);
            }
            packed[entry.key] = {
                key: entry.key,
                x: spot.x,
                y: spot.y,
                w: entry.spec.w,
                h: entry.spec.h,
                rotated: spot.rotated,
            };
        }
        return { placements: packed, effectiveRows };
    }

    function rotatePlacement(placements, key, cols, rows, spec = null) {
        const current = placements?.[key];
        if (!current) return { ok: false, reason: 'Item não localizado na grade.' };
        const effectiveSpec = spec || { w: current.w, h: current.h, rotatable: current.w !== current.h };
        if (!effectiveSpec.rotatable && current.w === current.h) {
            return { ok: false, reason: 'Este item possui formato quadrado simétrico.' };
        }
        if (spec && spec.rotatable === false) {
            return { ok: false, reason: 'Este item não pode ser rotacionado.' };
        }

        const nextRotated = !current.rotated;
        const nextDim = getEffectiveDimensions(effectiveSpec, nextRotated);
        const offsets = [
            [0, 0], [-1, 0], [0, -1], [-1, -1],
            [-2, 0], [0, -2], [1, 0], [0, 1],
        ];
        for (const [dx, dy] of offsets) {
            const nx = current.x + dx;
            const ny = current.y + dy;
            if (canPlaceItem(placements, cols, rows, {
                x: nx,
                y: ny,
                width: nextDim.width,
                height: nextDim.height,
            }, key)) {
                return {
                    ok: true,
                    placement: {
                        ...current,
                        x: nx,
                        y: ny,
                        w: effectiveSpec.w,
                        h: effectiveSpec.h,
                        rotated: nextRotated,
                    },
                };
            }
        }
        return { ok: false, reason: 'Sem espaço livre próximo para rotacionar este item.' };
    }

    function computeWeightSummary(items = [], config = {}, bonusWeightKg = 0) {
        const baseMax = Math.max(5, Number(config.weight?.baseMaxKg ?? 35));
        const maxCap = Math.max(baseMax, Number(config.weight?.maxCapKg ?? 85));
        const maxKg = Math.min(maxCap, Math.round((baseMax + Math.max(0, Number(bonusWeightKg) || 0)) * 100) / 100);

        let usedKg = 0;
        for (const item of items) {
            const spec = resolveItemSpec(item, config);
            const qty = Math.max(0, Number(item?.amount ?? item?.count ?? 1) || 0);
            usedKg += spec.weightKg * qty;
        }
        usedKg = Math.round(usedKg * 100) / 100;
        const freeKg = Math.max(0, Math.round((maxKg - usedKg) * 100) / 100);
        const ratio = maxKg > 0 ? Math.min(1, usedKg / maxKg) : 0;
        return {
            usedKg,
            maxKg,
            freeKg,
            ratio,
            overloaded: usedKg > (maxKg + 0.001),
        };
    }

    function filterItemsByStage(items = [], stage = 'all', config = {}) {
        const list = Array.isArray(items) ? items : [];
        const raw = String(stage || '').trim().toLowerCase();
        if (!raw || raw === 'all' || raw === 'todos') {
            return [...list];
        }
        const target = normalizeStage(raw);
        return list.filter((item) => {
            if (!item || typeof item !== 'object') return false;
            const rawItemStage = item.spec?.stage ?? item.metadata?.stage ?? item.stage;
            const itemStage = rawItemStage !== undefined
                ? normalizeStage(rawItemStage)
                : resolveItemSpec(item, config).stage;
            return itemStage === target;
        });
    }

    function sortInventoryItems(items = [], sortBy = 'default', config = {}) {
        const list = Array.isArray(items) ? items : [];
        const mode = String(sortBy || 'default').trim().toLowerCase();
        if (!mode || mode === 'default' || mode === 'padrao' || mode === 'padrão') {
            return [...list];
        }

        const decorated = list.map((item, index) => {
            const spec = (item && item.spec && typeof item.spec === 'object')
                ? { ...resolveItemSpec(item, config), ...item.spec }
                : resolveItemSpec(item, config);
            const qty = Math.max(1, Number(item?.amount ?? item?.count ?? 1) || 1);
            const label = String(spec.label || item?.label || item?.name || item?.itemId || '');
            const category = String(spec.category || 'Ingredientes & Outros');
            const totalWeight = (Number(spec.weightKg) || 0) * qty;
            const rarityRank = RARITY_RANK[normalizeRarity(spec.rarity)] || 0;
            const qualityRank = QUALITY_RANK[normalizeQuality(spec.quality)] || 0;
            const tierRank = normalizeTier(spec.tier) || 0;
            return { item, index, spec, label, category, totalWeight, rarityRank, qualityRank, tierRank };
        });

        decorated.sort((a, b) => {
            if (mode === 'category' || mode === 'categoria') {
                const catCmp = a.category.localeCompare(b.category, 'pt-BR');
                if (catCmp !== 0) return catCmp;
                const nameCmp = a.label.localeCompare(b.label, 'pt-BR');
                if (nameCmp !== 0) return nameCmp;
                return a.index - b.index;
            }
            if (mode === 'name' || mode === 'nome') {
                const nameCmp = a.label.localeCompare(b.label, 'pt-BR');
                if (nameCmp !== 0) return nameCmp;
                const tierDiff = b.tierRank - a.tierRank;
                if (tierDiff !== 0) return tierDiff;
                return a.index - b.index;
            }
            if (mode === 'weight' || mode === 'peso') {
                const wtDiff = b.totalWeight - a.totalWeight;
                if (Math.abs(wtDiff) > 0.0001) return wtDiff;
                const nameCmp = a.label.localeCompare(b.label, 'pt-BR');
                if (nameCmp !== 0) return nameCmp;
                return a.index - b.index;
            }
            if (mode === 'rarity' || mode === 'raridade' || mode === 'quality' || mode === 'qualidade') {
                const rarDiff = b.rarityRank - a.rarityRank;
                if (rarDiff !== 0) return rarDiff;
                const qualDiff = b.qualityRank - a.qualityRank;
                if (qualDiff !== 0) return qualDiff;
                const tierDiff = b.tierRank - a.tierRank;
                if (tierDiff !== 0) return tierDiff;
                const nameCmp = a.label.localeCompare(b.label, 'pt-BR');
                if (nameCmp !== 0) return nameCmp;
                return a.index - b.index;
            }
            return a.index - b.index;
        });

        return decorated.map((d) => d.item);
    }

    return Object.freeze({
        DEFAULT_CATEGORIES,
        STAGE_VALUES,
        QUALITY_VALUES,
        RARITY_RANK,
        QUALITY_RANK,
        itemInstanceKey,
        normalizeCategoryName,
        normalizeStage,
        normalizeTier,
        normalizeQuality,
        normalizeRarity,
        resolveItemSpec,
        filterItemsByStage,
        sortInventoryItems,
        getEffectiveDimensions,
        rectsOverlap,
        canPlaceItem,
        findFirstFreeSpot,
        reconcilePlacements,
        autoPackItems,
        rotatePlacement,
        computeWeightSummary,
    });
});

