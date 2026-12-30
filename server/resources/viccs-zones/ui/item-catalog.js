// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Studio Item Catalog & Loot Validation
// Arquivo: ui/item-catalog.js
// Descrição: Catálogo estático fiel a HL_COLLECTIBLES (46 itens)
//            + itens curados de hmp-inventory (9 itens), merge
//            opcional com presets.items do servidor e helpers de
//            normalização idênticos a shared/geometry.js.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const FALLBACK_ICON = 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';

    const RARITY_META = Object.freeze({
        common: { label: 'Comum', color: '#c2b6aa' },
        uncommon: { label: 'Incomum', color: '#7eb87a' },
        rare: { label: 'Raro', color: '#6ba8e5' },
        arcane: { label: 'Arcano', color: '#c792f5' },
        unknown: { label: 'Fora do catálogo', color: '#f3c46b' },
    });

    const STATIC_ITEM_CATALOG = Object.freeze([
        // Colecionáveis (fonte: viccs-ui/server/hl-collectibles.js)
        { id: 'demiguise_moon', label: 'Lua de Demiguise', category: 'Colecionáveis', rarity: 'arcane', maxStack: 30, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/demiguise-moon.jpg', source: 'hl-collectibles' },
        { id: 'daedalian_key', label: 'Chave Dédala Alada', category: 'Colecionáveis', rarity: 'rare', maxStack: 20, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/daedalian-key.jpg', source: 'hl-collectibles' },
        { id: 'house_token', label: 'Ficha do Baú da Casa', category: 'Colecionáveis', rarity: 'rare', maxStack: 20, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/house-token.jpg', source: 'hl-collectibles' },
        { id: 'field_guide_page', label: 'Página do Guia de Campo', category: 'Colecionáveis', rarity: 'uncommon', maxStack: 150, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/field-guide-page.jpg', source: 'hl-collectibles' },
        { id: 'gobstone_set', label: 'Bola de Gobstone', category: 'Colecionáveis', rarity: 'uncommon', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/gobstone.jpg', source: 'hl-collectibles' },
        { id: 'astronomy_chart', label: 'Carta Astronômica', category: 'Colecionáveis', rarity: 'rare', maxStack: 20, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/astronomy-chart.png', source: 'hl-collectibles' },
        { id: 'treasure_map', label: 'Mapa do Tesouro Antigo', category: 'Colecionáveis', rarity: 'rare', maxStack: 15, icon: 'fw://resources/viccs-ui/ui/assets/hl/icons/map.png', source: 'hl-collectibles' },
        { id: 'ancient_magic_trace', label: 'Vestígio de Magia Antiga', category: 'Colecionáveis', rarity: 'arcane', maxStack: 50, icon: 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png', source: 'hl-collectibles' },
        { id: 'landing_platform_crest', label: 'Brasão de Plataforma de Pouso', category: 'Colecionáveis', rarity: 'rare', maxStack: 20, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/landing-crest.png', source: 'hl-collectibles' },
        { id: 'merlin_trial_stone', label: 'Relíquia da Prova de Merlin', category: 'Colecionáveis', rarity: 'rare', maxStack: 30, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/merlin-stone.png', source: 'hl-collectibles' },
        { id: 'conjuration_recipe', label: 'Pergaminho de Conjuração', category: 'Colecionáveis', rarity: 'rare', maxStack: 99, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/conjuration-scroll.png', source: 'hl-collectibles' },
        { id: 'infamous_foe_trophy', label: 'Troféu de Inimigo Infame', category: 'Colecionáveis', rarity: 'arcane', maxStack: 25, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/foe-trophy.jpg', source: 'hl-collectibles' },
        { id: 'wand_handle_collectible', label: 'Cabo de Varinha Colecionável', category: 'Colecionáveis', rarity: 'rare', maxStack: 50, icon: 'fw://resources/viccs-ui/ui/assets/wands/cutouts/orbicular-gold.png', source: 'hl-collectibles' },

        // Ingredientes, Ervas, Plantas e Subprodutos (fonte: viccs-ui/server/hl-collectibles.js)
        { id: 'moonstone', label: 'Pedra da Lua', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/moonstone.png', source: 'hl-collectibles' },
        { id: 'ashwinder_eggs', label: 'Ovos de Cinzal', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/ashwinder-eggs.png', source: 'hl-collectibles' },
        { id: 'horklump_juice', label: 'Suco de Horklump', category: 'Ingredientes & Outros', rarity: 'common', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/horklump-juice.png', source: 'hl-collectibles' },
        { id: 'lacewing_flies', label: 'Moscas Crisopídeas', category: 'Ingredientes & Outros', rarity: 'common', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/lacewing-flies.png', source: 'hl-collectibles' },
        { id: 'leech_juice', label: 'Suco de Sanguessuga', category: 'Ingredientes & Outros', rarity: 'common', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/leech-juice.png', source: 'hl-collectibles' },
        { id: 'mallowsweet', label: 'Folhas de Malva-Doce', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/mallowsweet.png', source: 'hl-collectibles' },
        { id: 'leaping_toadstool_caps', label: 'Cogumelo Saltador', category: 'Ingredientes & Outros', rarity: 'common', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/leaping-toadstool.jpg', source: 'hl-collectibles' },
        { id: 'dittany_leaves', label: 'Folhas de Ditamno', category: 'Ingredientes & Outros', rarity: 'common', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/dittany-leaves.jpg', source: 'hl-collectibles' },
        { id: 'fluxweed_stem', label: 'Caule de Erva-de-Fluxo', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/fluxweed-stem.png', source: 'hl-collectibles' },
        { id: 'knotgrass_sprig', label: 'Ramo de Centinódia', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/knotgrass-sprig.png', source: 'hl-collectibles' },
        { id: 'shrivelfig_fruit', label: 'Fruto de Figo-Seco', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/shrivelfig-fruit.png', source: 'hl-collectibles' },
        { id: 'chomping_cabbage', label: 'Repolho Glutão Chinês', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/chomping-cabbage.jpg', source: 'hl-collectibles' },
        { id: 'mandrake', label: 'Mandrágora', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/mandrake.jpg', source: 'hl-collectibles' },
        { id: 'venomous_tentacula', label: 'Tentácula Venenosa', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/venomous-tentacula.jpg', source: 'hl-collectibles' },
        { id: 'spider_fang', label: 'Presa de Aranha', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/spider-fang.png', source: 'hl-collectibles' },
        { id: 'acromantula_venom', label: 'Veneno de Acromântula', category: 'Ingredientes & Outros', rarity: 'arcane', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/UI_T_COL_SpiderAccromantula_Drawing.png', source: 'hl-collectibles' },
        { id: 'troll_bogeys', label: 'Meleca de Trasgo', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/troll-bogeys.png', source: 'hl-collectibles' },
        { id: 'dugbog_tongue', label: 'Língua de Dugbog', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/dugbog-tongue.jpg', source: 'hl-collectibles' },
        { id: 'mongrel_fur', label: 'Pelo de Cão-Lobo (Mongrel)', category: 'Ingredientes & Outros', rarity: 'common', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/mongrel-fur.jpg', source: 'hl-collectibles' },
        { id: 'stench_of_the_dead', label: 'Fedor dos Mortos', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/stench-of-the-dead.jpg', source: 'hl-collectibles' },
        { id: 'diricawl_feather', label: 'Pena de Diricawl', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/diricawl-feather.jpg', source: 'hl-collectibles' },
        { id: 'fwooper_feather', label: 'Pena de Fwooper', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/fwooper-feather.jpg', source: 'hl-collectibles' },
        { id: 'giant_purple_toad_warts', label: 'Verrugas de Sapo Roxo Gigante', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/toad-warts.png', source: 'hl-collectibles' },
        { id: 'graphorn_horn', label: 'Chifre de Arpéu (Graphorn)', category: 'Ingredientes & Outros', rarity: 'arcane', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/graphorn-horn.png', source: 'hl-collectibles' },
        { id: 'hippogriff_feather', label: 'Pena de Hipogrifo', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/hippogriff-feather.png', source: 'hl-collectibles' },
        { id: 'jobberknoll_feather', label: 'Pena de Jobberknoll', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/jobberknoll-feather.jpg', source: 'hl-collectibles' },
        { id: 'kneazle_fur', label: 'Pelo de Amasso (Kneazle)', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/kneazle-fur.jpg', source: 'hl-collectibles' },
        { id: 'mooncalf_fur', label: 'Pelo de Bezerro Apaixonado', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/mooncalf-fur.jpg', source: 'hl-collectibles' },
        { id: 'niffler_fur', label: 'Pelo de Pelúcio (Niffler)', category: 'Ingredientes & Outros', rarity: 'uncommon', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/niffler-fur.png', source: 'hl-collectibles' },
        { id: 'phoenix_feather', label: 'Pena de Fênix', category: 'Ingredientes & Outros', rarity: 'arcane', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/phoenix-feather.png', source: 'hl-collectibles' },
        { id: 'puffskein_fur', label: 'Pelo de Pufoso (Puffskein)', category: 'Ingredientes & Outros', rarity: 'common', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/puffskein-fur.png', source: 'hl-collectibles' },
        { id: 'thestral_hair', label: 'Crina de Testrálio', category: 'Ingredientes & Outros', rarity: 'rare', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/thestral-hair.png', source: 'hl-collectibles' },
        { id: 'unicorn_hair', label: 'Crina de Unicórnio', category: 'Ingredientes & Outros', rarity: 'arcane', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/collectibles/unicorn-hair.png', source: 'hl-collectibles' },

        // Poções, Fertilizante e Moeda (fonte: hmp-inventory/dist/server.js curated)
        { id: 'focus_potion', label: 'Poção do Foco', category: 'Poções', rarity: 'uncommon', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/potions/focus.jpg', source: 'hmp-inventory' },
        { id: 'thunderbrew', label: 'Poção Trovão', category: 'Poções', rarity: 'rare', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/potions/thunderbrew.jpg', source: 'hmp-inventory' },
        { id: 'edurus_potion', label: 'Poção Edurus', category: 'Poções', rarity: 'uncommon', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/potions/edurus.jpg', source: 'hmp-inventory' },
        { id: 'felix_felicis', label: 'Felix Felicis', category: 'Poções', rarity: 'arcane', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/potions/felix-felicis.jpg', source: 'hmp-inventory' },
        { id: 'invisibility_potion', label: 'Poção de Invisibilidade', category: 'Poções', rarity: 'rare', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/potions/invisibility.jpg', source: 'hmp-inventory' },
        { id: 'maxima_potion', label: 'Poção Maxima', category: 'Poções', rarity: 'rare', maxStack: 12, icon: 'fw://resources/viccs-ui/ui/assets/hl/potions/maxima.jpg', source: 'hmp-inventory' },
        { id: 'wiggenweld_potion', label: 'Poção Wiggenweld', category: 'Poções', rarity: 'common', maxStack: 25, icon: 'fw://resources/viccs-ui/ui/assets/hl/potions/wiggenweld.jpg', source: 'hmp-inventory' },
        { id: 'fertiliser', label: 'Fertilizante', category: 'Ingredientes & Outros', rarity: 'common', maxStack: 999, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/fertiliser.png', source: 'hmp-inventory' },
        { id: 'galleons', label: 'Galeões', category: 'Moeda', rarity: 'common', maxStack: 999999, icon: 'fw://resources/viccs-ui/ui/assets/hl/items/galleons.png', source: 'hmp-inventory' },
    ].map((item) => Object.freeze(item)));

    function round2(n) {
        const val = Number(n);
        if (!Number.isFinite(val)) return 0;
        return Math.round(val * 100) / 100;
    }

    function clampNumber(value, min, max, fallback) {
        const num = Number(value);
        if (!Number.isFinite(num)) return fallback;
        return Math.max(min, Math.min(max, num));
    }

    function normalizeServerItem(raw, prev = null) {
        if (!raw || typeof raw !== 'object') return null;
        const id = String(raw.id || raw.name || '').trim().slice(0, 80);
        if (!id) return null;
        const rarityRaw = raw.rarity !== undefined ? String(raw.rarity || '').trim().toLowerCase() : '';
        const rarity = (RARITY_META[rarityRaw] && rarityRaw !== 'unknown')
            ? rarityRaw
            : (prev?.rarity || 'common');
        const label = raw.label !== undefined && String(raw.label).trim()
            ? String(raw.label).trim().slice(0, 100)
            : (prev?.label || id);
        const category = raw.category !== undefined && String(raw.category).trim()
            ? String(raw.category).trim().slice(0, 60)
            : (prev?.category || 'Ingredientes & Outros');
        const maxStack = Number(raw.maxStack) > 0
            ? Math.max(1, Math.trunc(Number(raw.maxStack)))
            : (prev?.maxStack || 999);
        const icon = raw.icon !== undefined && String(raw.icon).trim()
            ? String(raw.icon).trim()
            : (prev?.icon || FALLBACK_ICON);
        return Object.freeze({
            id,
            label,
            category,
            rarity,
            maxStack,
            icon,
            source: String(raw.source || 'server').trim(),
        });
    }

    function getCatalog(serverItems = null) {
        const byId = new Map();
        for (const item of STATIC_ITEM_CATALOG) {
            byId.set(item.id, item);
        }
        if (Array.isArray(serverItems)) {
            for (const raw of serverItems) {
                const candidateId = String(raw?.id || raw?.name || '').trim().slice(0, 80);
                const prev = candidateId ? byId.get(candidateId) : null;
                const normalized = normalizeServerItem(raw, prev);
                if (normalized) {
                    byId.set(normalized.id, normalized);
                }
            }
        }
        return Array.from(byId.values());
    }

    function resolveItemMeta(itemId, catalog = STATIC_ITEM_CATALOG) {
        const clean = String(itemId || '').trim();
        const list = Array.isArray(catalog) ? catalog : STATIC_ITEM_CATALOG;
        const found = list.find((item) => item.id === clean);
        if (found) {
            return { ...found, unknown: false };
        }
        return {
            id: clean,
            label: clean || 'Item sem ID',
            category: 'Fora do catálogo',
            rarity: 'unknown',
            maxStack: 999,
            icon: FALLBACK_ICON,
            source: 'unknown',
            unknown: true,
        };
    }

    function getCategories(catalog = STATIC_ITEM_CATALOG) {
        const seen = new Set();
        const out = [];
        for (const item of (Array.isArray(catalog) ? catalog : STATIC_ITEM_CATALOG)) {
            const cat = String(item?.category || 'Ingredientes & Outros');
            if (!seen.has(cat)) {
                seen.add(cat);
                out.push(cat);
            }
        }
        return out;
    }

    function normalizeLootEntry(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const itemId = String(raw.itemId || '').trim().slice(0, 80);
        if (!itemId) return null;
        const min = Math.max(1, Math.trunc(Number(raw.min) || 1));
        const max = Math.max(min, Math.trunc(Number(raw.max) || min));
        const chanceNum = Number(raw.chance);
        const chance = round2(clampNumber(Number.isFinite(chanceNum) ? chanceNum : 1.0, 0.01, 1.0, 1.0));
        return { itemId, chance, min, max };
    }

    function normalizeLootTable(list) {
        if (!Array.isArray(list)) return [];
        return list.map(normalizeLootEntry).filter(Boolean);
    }

    function normalizeResourceVariant(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const propAsset = String(raw.propAsset || '').trim().slice(0, 220);
        const itemId = String(raw.itemId || '').trim().slice(0, 80);
        if (!propAsset || !itemId) return null;
        const minYield = Math.max(1, Math.trunc(Number(raw.minYield) || 1));
        const maxYield = Math.max(minYield, Math.trunc(Number(raw.maxYield) || minYield));
        // Espelha exatamente shared/geometry.js:609 (`Math.max(1, Math.trunc(Number(v.weight) || 10))`)
        const weight = Math.max(1, Math.trunc(Number(raw.weight) || 10));
        return { weight, propAsset, itemId, minYield, maxYield };
    }

    function normalizeResourceVariants(list) {
        if (!Array.isArray(list)) return [];
        return list.map(normalizeResourceVariant).filter(Boolean);
    }

    function computeVariantPercentages(variants) {
        const list = Array.isArray(variants) ? variants : [];
        if (!list.length) return [];
        const weights = list.map((v) => Math.max(1, Math.trunc(Number(v?.weight) || 1)));
        const total = weights.reduce((acc, w) => acc + w, 0) || 1;
        return weights.map((w) => round2((w / total) * 100));
    }

    function extractAssetShortName(propAsset) {
        const clean = String(propAsset || '').trim();
        if (!clean) return 'Asset indefinido';
        const parts = clean.split('/').filter(Boolean);
        const last = parts[parts.length - 1] || clean;
        return last.split('.')[0] || last;
    }

    function formatLootLines(list) {
        return normalizeLootTable(list)
            .map((l) => `${l.itemId}:${l.chance}:${l.min}:${l.max}`)
            .join('\n');
    }

    function parseLootLines(text) {
        const lines = String(text || '').split(/\r?\n/);
        const entries = [];
        const errors = [];

        lines.forEach((rawLine, idx) => {
            const line = rawLine.trim();
            if (!line) return;
            const parts = line.split(':').map((s) => s.trim());
            if (parts.length !== 4) {
                errors.push(`Linha ${idx + 1}: use o formato itemId:chance:min:max.`);
                return;
            }
            const [itemId, chanceStr, minStr, maxStr] = parts;
            if (!itemId) {
                errors.push(`Linha ${idx + 1}: itemId vazio.`);
                return;
            }
            const chance = Number(chanceStr);
            const min = Number(minStr);
            const max = Number(maxStr);
            if (!Number.isFinite(chance) || chance < 0.01 || chance > 1.0) {
                errors.push(`Linha ${idx + 1}: chance deve estar entre 0.01 e 1.00.`);
                return;
            }
            if (!Number.isInteger(min) || min < 1) {
                errors.push(`Linha ${idx + 1}: min deve ser um inteiro >= 1.`);
                return;
            }
            if (!Number.isInteger(max) || max < min) {
                errors.push(`Linha ${idx + 1}: max deve ser um inteiro >= min (${min}).`);
                return;
            }
            entries.push(normalizeLootEntry({ itemId, chance, min, max }));
        });

        return { ok: errors.length === 0, entries, errors };
    }

    function parseLootJson(text) {
        const trimmed = String(text || '').trim();
        if (!trimmed) return { ok: true, entries: [], errors: [] };
        let parsed;
        try {
            parsed = JSON.parse(trimmed);
        } catch (err) {
            return { ok: false, entries: [], errors: [`JSON inválido: ${err?.message || String(err)}`] };
        }
        if (!Array.isArray(parsed)) {
            return { ok: false, entries: [], errors: ['O JSON precisa ser um array de objetos de loot.'] };
        }
        const entries = [];
        const errors = [];
        parsed.forEach((raw, idx) => {
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
                errors.push(`Item #${idx + 1}: precisa ser um objeto.`);
                return;
            }
            const itemId = String(raw.itemId || '').trim();
            const chance = Number(raw.chance);
            const min = Number(raw.min);
            const max = Number(raw.max);
            if (!itemId) errors.push(`Item #${idx + 1}: itemId obrigatório.`);
            else if (!Number.isFinite(chance) || chance < 0.01 || chance > 1.0) errors.push(`Item #${idx + 1}: chance deve estar entre 0.01 e 1.00.`);
            else if (!Number.isInteger(min) || min < 1) errors.push(`Item #${idx + 1}: min deve ser inteiro >= 1.`);
            else if (!Number.isInteger(max) || max < min) errors.push(`Item #${idx + 1}: max deve ser inteiro >= min (${min}).`);
            else entries.push(normalizeLootEntry({ itemId, chance, min, max }));
        });
        return { ok: errors.length === 0, entries, errors };
    }

    function formatVariantLines(list) {
        return normalizeResourceVariants(list)
            .map((v) => `${v.weight} | ${v.propAsset} | ${v.itemId} | ${v.minYield} | ${v.maxYield}`)
            .join('\n');
    }

    function parseVariantLines(text) {
        const lines = String(text || '').split(/\r?\n/);
        const variants = [];
        const errors = [];

        lines.forEach((rawLine, idx) => {
            const line = rawLine.trim();
            if (!line) return;
            const parts = line.split('|').map((s) => s.trim());
            if (parts.length !== 5) {
                errors.push(`Linha ${idx + 1}: use o formato peso | propAsset | itemId | min | max.`);
                return;
            }
            const [weightStr, propAsset, itemId, minStr, maxStr] = parts;
            const weight = Number(weightStr);
            const minYield = Number(minStr);
            const maxYield = Number(maxStr);
            if (!Number.isInteger(weight) || weight < 1) {
                errors.push(`Linha ${idx + 1}: peso deve ser um inteiro >= 1.`);
                return;
            }
            if (!propAsset) {
                errors.push(`Linha ${idx + 1}: propAsset obrigatório.`);
                return;
            }
            if (!itemId) {
                errors.push(`Linha ${idx + 1}: itemId obrigatório.`);
                return;
            }
            if (!Number.isInteger(minYield) || minYield < 1) {
                errors.push(`Linha ${idx + 1}: min deve ser um inteiro >= 1.`);
                return;
            }
            if (!Number.isInteger(maxYield) || maxYield < minYield) {
                errors.push(`Linha ${idx + 1}: max deve ser um inteiro >= min (${minYield}).`);
                return;
            }
            variants.push(normalizeResourceVariant({ weight, propAsset, itemId, minYield, maxYield }));
        });

        if (errors.length === 0 && variants.length === 0) {
            errors.push('O pool de recursos precisa de pelo menos 1 variante válida.');
        }

        return { ok: errors.length === 0, variants, errors };
    }

    function parseVariantJson(text) {
        const trimmed = String(text || '').trim();
        if (!trimmed) {
            return { ok: false, variants: [], errors: ['O pool de recursos precisa de pelo menos 1 variante válida.'] };
        }
        let parsed;
        try {
            parsed = JSON.parse(trimmed);
        } catch (err) {
            return { ok: false, variants: [], errors: [`JSON inválido: ${err?.message || String(err)}`] };
        }
        if (!Array.isArray(parsed) || parsed.length === 0) {
            return { ok: false, variants: [], errors: ['O JSON precisa ser um array não vazio de variantes.'] };
        }
        const variants = [];
        const errors = [];
        parsed.forEach((raw, idx) => {
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
                errors.push(`Variante #${idx + 1}: precisa ser um objeto.`);
                return;
            }
            const weight = Number(raw.weight);
            const propAsset = String(raw.propAsset || '').trim();
            const itemId = String(raw.itemId || '').trim();
            const minYield = Number(raw.minYield);
            const maxYield = Number(raw.maxYield);
            if (!Number.isInteger(weight) || weight < 1) errors.push(`Variante #${idx + 1}: weight deve ser inteiro >= 1.`);
            else if (!propAsset) errors.push(`Variante #${idx + 1}: propAsset obrigatório.`);
            else if (!itemId) errors.push(`Variante #${idx + 1}: itemId obrigatório.`);
            else if (!Number.isInteger(minYield) || minYield < 1) errors.push(`Variante #${idx + 1}: minYield deve ser inteiro >= 1.`);
            else if (!Number.isInteger(maxYield) || maxYield < minYield) errors.push(`Variante #${idx + 1}: maxYield deve ser inteiro >= minYield (${minYield}).`);
            else variants.push(normalizeResourceVariant({ weight, propAsset, itemId, minYield, maxYield }));
        });
        return { ok: errors.length === 0, variants, errors };
    }

    const api = Object.freeze({
        FALLBACK_ICON,
        RARITY_META,
        STATIC_ITEM_CATALOG,
        getCatalog,
        getCategories,
        resolveItemMeta,
        normalizeLootEntry,
        normalizeLootTable,
        normalizeResourceVariant,
        normalizeResourceVariants,
        computeVariantPercentages,
        extractAssetShortName,
        formatLootLines,
        parseLootLines,
        parseLootJson,
        formatVariantLines,
        parseVariantLines,
        parseVariantJson,
    });

    global.ViccsItemCatalog = api;
    global.__viccsZonesItemCatalog = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
