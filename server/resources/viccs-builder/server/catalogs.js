// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Server Catalog Aggregator
// Arquivo: server/catalogs.js
// Descrição: Agrega catálogos reais do servidor (hmp-inventory,
//            viccs-spells, hmp-shops, hmp-core, viccs-core,
//            flags/diálogos, SFX e VFX HL) para listas no Studio.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');

const {
    HOUSE_OPTIONS,
    DEFAULT_GROUP_OPTIONS,
    DEFAULT_FLAG_PRESETS,
    CURATED_SFX_CUES,
    CURATED_VFX_ASSETS,
    CURATED_NPC_INTERACT_ANIMATIONS,
    NPC_INTERACTION_MODES,
    NPC_ROLES,
    REWARD_TYPES,
    CONDITION_TYPES,
} = require('../shared/constants');

const FALLBACK_SPELLS = [
    { id: 'lumos', name: 'Lumos', category: 'utility' },
    { id: 'revelio', name: 'Revelio', category: 'utility' },
    { id: 'accio', name: 'Accio', category: 'force' },
    { id: 'depulso', name: 'Depulso', category: 'force' },
    { id: 'levioso', name: 'Levioso', category: 'control' },
    { id: 'wingardium_leviosa', name: 'Wingardium Leviosa', category: 'utility' },
    { id: 'reparo', name: 'Reparo', category: 'utility' },
    { id: 'incendio', name: 'Incendio', category: 'damage' },
    { id: 'confringo', name: 'Confringo', category: 'damage' },
    { id: 'expelliarmus', name: 'Expelliarmus', category: 'damage' },
    { id: 'protego', name: 'Protego', category: 'defense' },
    { id: 'stupefy', name: 'Estupefaça', category: 'control' },
    { id: 'alohomora', name: 'Alohomora', category: 'utility' },
    { id: 'disillusionment', name: 'Desiludir', category: 'utility' },
    { id: 'expecto_patronum', name: 'Expecto Patronum', category: 'defense' },
];

const FALLBACK_ITEMS = [
    { id: 'wiggenweld_potion', label: 'Poção Wiggenweld', category: 'Potions', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png', referenceValue: 35, maxStack: 25, custom: false },
    { id: 'sealed_letter', label: 'Carta de Hogwarts Selada', category: 'Quest', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/sealed-letter.png', referenceValue: 1, maxStack: 1, custom: true },
    { id: 'pumpkin_juice', label: 'Suco de Abóbora', category: 'Consumables', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/pumpkin-juice.png', referenceValue: 12, maxStack: 20, custom: true },
    { id: 'cornish_pasty', label: 'Pastelão da Cornualha', category: 'Consumables', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/cornish-pasty.png', referenceValue: 15, maxStack: 20, custom: true },
    { id: 'cauldron_cake', label: 'Bolo de Caldeirão', category: 'Consumables', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/cauldron-cake.png', referenceValue: 18, maxStack: 20, custom: true },
    { id: 'spring_water_flask', label: 'Cantil de Água Pura', category: 'Consumables', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/spring-water-flask.png', referenceValue: 8, maxStack: 10, custom: true },
    { id: 'diagon_cauldron', label: 'Caldeirão de Estanho (Tam. 2)', category: 'Equipment', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/pewter-cauldron.png', referenceValue: 45, maxStack: 5, custom: true },
    { id: 'diagon_spellbook_y1', label: 'Livro Padrão de Feitiços (1º Ano)', category: 'Books', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/spellbook-y1.png', referenceValue: 25, maxStack: 5, custom: true },
    { id: 'magic_bag_expander', label: 'Expansor de Mochila Mágica', category: 'Equipment', kind: 'item', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png', referenceValue: 180, maxStack: 5, custom: true },
];

function resolveItemIcon(raw) {
    const icon = String(raw?.icon || '').trim();
    if (icon) return icon;
    const id = String(raw?.name || raw?.id || '').toLowerCase();
    if (id.includes('galleon')) return 'fw://resources/viccs-ui/ui/assets/hl/items/galleons.png';
    if (id.includes('letter') || id.includes('carta')) return 'fw://resources/viccs-ui/ui/assets/hl/items/sealed-letter.png';
    if (id.includes('pumpkin')) return 'fw://resources/viccs-ui/ui/assets/hl/items/pumpkin-juice.png';
    if (id.includes('cauldron_cake')) return 'fw://resources/viccs-ui/ui/assets/hl/items/cauldron-cake.png';
    if (id.includes('cauldron')) return 'fw://resources/viccs-ui/ui/assets/hl/items/pewter-cauldron.png';
    if (id.includes('wand')) return 'fw://resources/viccs-ui/ui/assets/hl/items/apprentice-wand.png';
    if (id.includes('robe') || id.includes('cloak') || id.includes('outfit')) return 'fw://resources/viccs-ui/ui/assets/hl/items/school-robe.png';
    if (id.includes('expander') || id.includes('mochila') || id.includes('bag')) return 'fw://resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png';
    if (id.includes('book') || id.includes('tome')) return 'fw://resources/viccs-ui/ui/assets/hl/items/spellbook-y1.png';
    return 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';
}

function createCatalogService({
    getInventoryApi,
    getSpellsApi,
    getCoreApi,
    getViccsCore,
    getShopsApi,
    getAudioApi = null,
    getQuestsApi = null,
    locationsFilePath = null,
}) {
    function buildAllItems() {
        const inv = getInventoryApi?.();
        const rawList = typeof inv?.items?.list === 'function' ? inv.items.list() : [];
        if (!Array.isArray(rawList) || rawList.length === 0) {
            return [...FALLBACK_ITEMS];
        }

        const out = [];
        const seen = new Set();
        for (const def of rawList) {
            if (!def || !def.name) continue;
            const id = String(def.name).trim();
            if (!id || seen.has(id.toLowerCase())) continue;
            seen.add(id.toLowerCase());
            out.push({
                id,
                label: String(def.label || id),
                description: String(def.description || ''),
                category: String(def.category || 'Miscellaneous'),
                kind: String(def.kind || 'item'),
                icon: resolveItemIcon(def),
                referenceValue: Number.isFinite(Number(def.referenceValue)) ? Number(def.referenceValue) : null,
                maxStack: Math.max(1, Number(def.maxStack) || 1),
                native: Boolean(def.native),
                custom: !def.native,
            });
        }

        out.sort((a, b) => {
            if (a.custom !== b.custom) return a.custom ? -1 : 1;
            return String(a.label).localeCompare(String(b.label), 'pt-BR');
        });
        return out;
    }

    function queryItems(opts = {}) {
        const all = buildAllItems();
        const q = String(opts.query || opts.search || '').trim().toLowerCase();
        const cat = String(opts.category || '').trim().toLowerCase();
        const limit = Math.max(1, Math.min(400, Math.trunc(Number(opts.limit) || 120)));
        const offset = Math.max(0, Math.trunc(Number(opts.offset) || 0));

        const categoryCounts = new Map();
        for (const item of all) {
            const c = String(item.category || 'Miscellaneous');
            categoryCounts.set(c, (categoryCounts.get(c) || 0) + 1);
        }

        const filtered = all.filter((item) => {
            if (cat && cat !== 'all' && String(item.category || '').toLowerCase() !== cat) {
                return false;
            }
            if (!q) return true;
            return (
                item.id.toLowerCase().includes(q)
                || item.label.toLowerCase().includes(q)
                || item.category.toLowerCase().includes(q)
            );
        });

        const categories = [...categoryCounts.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([name, count]) => ({ name, count }));

        return {
            total: all.length,
            filtered: filtered.length,
            offset,
            limit,
            categories,
            items: filtered.slice(offset, offset + limit),
        };
    }

    function resolveItemsByIds(ids = []) {
        const inv = getInventoryApi?.();
        const list = [];
        const seen = new Set();
        for (const rawId of ids) {
            const id = String(rawId || '').trim();
            if (!id || seen.has(id.toLowerCase())) continue;
            seen.add(id.toLowerCase());
            const def = typeof inv?.items?.get === 'function' ? inv.items.get(id) : null;
            if (def) {
                list.push({
                    id: String(def.name || id),
                    label: String(def.label || id),
                    description: String(def.description || ''),
                    category: String(def.category || 'Miscellaneous'),
                    kind: String(def.kind || 'item'),
                    icon: resolveItemIcon(def),
                    referenceValue: Number.isFinite(Number(def.referenceValue)) ? Number(def.referenceValue) : null,
                    maxStack: Math.max(1, Number(def.maxStack) || 1),
                    native: Boolean(def.native),
                    custom: !def.native,
                });
            }
        }
        return list;
    }

    function getSpellsCatalog() {
        const sp = getSpellsApi?.();
        const raw = typeof sp?.spells?.getCatalog === 'function'
            ? sp.spells.getCatalog()
            : (typeof sp?.getCatalog === 'function' ? sp.getCatalog() : []);
        const list = Array.isArray(raw) && raw.length > 0 ? raw : FALLBACK_SPELLS;
        return list.map((s) => ({
            id: String(s.id || s.name || '').toLowerCase(),
            label: String(s.name || s.label || s.id || ''),
            category: String(s.category || 'utility'),
            description: String(s.description || ''),
        })).filter((s) => s.id);
    }

    function getGroupsCatalog() {
        const byId = new Map(DEFAULT_GROUP_OPTIONS.map((g) => [g.id, { ...g }]));
        try {
            const core = getCoreApi?.();
            const live = typeof core?.groups?.list === 'function' ? core.groups.list() : [];
            if (Array.isArray(live)) {
                for (const g of live) {
                    const id = String(g?.name || g?.id || g || '').trim().toLowerCase();
                    if (!id) continue;
                    const existing = byId.get(id);
                    byId.set(id, {
                        id,
                        label: String(g?.label || existing?.label || id),
                    });
                }
            }
        } catch (_) { }
        return [...byId.values()];
    }

    function getErasCatalog() {
        const out = [
            { id: '1890', label: '1890 — Ano Letivo Base' },
            { id: 'hogwarts_1890', label: 'Era 1890 (Hogwarts)' },
            { id: 'modern', label: 'Era Moderna' },
        ];
        const seen = new Set(out.map((e) => e.id));
        try {
            const vc = getViccsCore?.();
            const cur = typeof vc?.era?.getCurrentEra === 'function' ? vc.era.getCurrentEra() : '';
            if (cur && !seen.has(cur)) {
                seen.add(cur);
                out.unshift({ id: cur, label: `${cur} (Era Atual)` });
            }
            const eras = typeof vc?.era?.listEras === 'function' ? vc.era.listEras() : [];
            if (Array.isArray(eras)) {
                for (const e of eras) {
                    const id = String(e?.id || e || '').trim();
                    if (!id || seen.has(id)) continue;
                    seen.add(id);
                    out.push({ id, label: String(e?.label || id) });
                }
            }
        } catch (_) { }
        return out;
    }

    function getFlagsCatalog(dialogues = []) {
        const byId = new Map(DEFAULT_FLAG_PRESETS.map((f) => [f.id, { ...f }]));
        for (const dlg of dialogues) {
            const nodes = dlg?.nodes && typeof dlg.nodes === 'object' ? Object.values(dlg.nodes) : [];
            for (const node of nodes) {
                for (const opt of (Array.isArray(node?.options) ? node.options : [])) {
                    for (const c of (Array.isArray(opt?.conditions) ? opt.conditions : [])) {
                        if (c?.type === 'flag' && c.value) {
                            const id = String(c.value).trim();
                            if (id && !byId.has(id)) byId.set(id, { id, label: `${id} (em diálogo)` });
                        }
                    }
                    for (const r of (Array.isArray(opt?.rewards) ? opt.rewards : [])) {
                        if (r?.type === 'flag' && r.flagKey) {
                            const id = String(r.flagKey).trim();
                            if (id && !byId.has(id)) byId.set(id, { id, label: `${id} (recompensa)` });
                        }
                    }
                }
            }
        }
        return [...byId.values()];
    }

    function getExternalShopsCatalog(excludeShopIds = new Set()) {
        const out = [];
        try {
            const shopsApi = getShopsApi?.();
            const list = typeof shopsApi?.shops?.list === 'function' ? shopsApi.shops.list() : [];
            if (Array.isArray(list)) {
                for (const s of list) {
                    const id = String(s?.id || '').trim();
                    if (!id || excludeShopIds.has(id)) continue;
                    out.push({
                        shopId: id,
                        label: String(s?.label || id),
                        description: String(s?.description || ''),
                        resource: String(s?.resource || 'hmp-shops'),
                        offerCount: Array.isArray(s?.offers) ? s.offers.length : 0,
                        external: true,
                    });
                }
            }
        } catch (_) { }
        return out;
    }

    function collectReferencedItemIds(dialogues = [], shops = []) {
        const ids = [];
        for (const dlg of dialogues) {
            const nodes = dlg?.nodes && typeof dlg.nodes === 'object' ? Object.values(dlg.nodes) : [];
            for (const n of nodes) {
                for (const opt of (Array.isArray(n?.options) ? n.options : [])) {
                    for (const c of (Array.isArray(opt?.conditions) ? opt.conditions : [])) {
                        if (c?.type === 'hasItem' && c.value) ids.push(c.value);
                    }
                    for (const r of (Array.isArray(opt?.rewards) ? opt.rewards : [])) {
                        if (r?.type === 'item' && r.itemId) ids.push(r.itemId);
                    }
                }
            }
        }
        for (const s of shops) {
            for (const offer of (Array.isArray(s?.offers) ? s.offers : [])) {
                if (offer?.item) ids.push(offer.item);
            }
        }
        return ids;
    }

    function getSfxCatalog() {
        const out = CURATED_SFX_CUES.map((c) => ({ ...c }));
        const seen = new Set(out.map((c) => String(c.id).toLowerCase()));
        try {
            const audioApi = getAudioApi?.();
            const entries = typeof audioApi?.catalog?.list === 'function' ? audioApi.catalog.list() : [];
            if (Array.isArray(entries)) {
                for (const entry of entries) {
                    const rawEvent = typeof entry === 'string'
                        ? entry
                        : String(entry?.event || entry?.name || entry?.alias || '').trim();
                    const alias = typeof entry === 'object' ? String(entry?.alias || entry?.key || '').trim() : '';
                    const id = rawEvent || alias;
                    if (!id || seen.has(id.toLowerCase())) continue;
                    seen.add(id.toLowerCase());
                    out.push({
                        id,
                        label: alias && rawEvent && alias !== rawEvent ? `${alias} → ${rawEvent}` : id,
                        category: 'Atalhos do Servidor (hmp-audio)',
                    });
                }
            }
        } catch (_) { }
        return out;
    }

    function buildLocalBuiltinLocationInteractions(gringottsAreaId = 'Sil_LondonDungeon_DungeonMap') {
        const bankAreaId = gringottsAreaId || 'Sil_LondonDungeon_DungeonMap';
        return [
            {
                id: 'gringottes_vault',
                source: 'viccs-economy.gringottes.vault',
                category: 'Gringotts · Cofre Pessoal',
                label: 'Gringottes · Abrir Cofre Pessoal (Baú)',
                description: 'Abre o baú pessoal do personagem vinculado ao banco (exige Chave do Cofre soulbound no inventário).',
                areaId: bankAreaId,
                suggestedPrompt: 'Acessar meu Cofre em Gringottes',
            },
            {
                id: 'gringottes_issue_key',
                source: 'viccs-economy.gringottes.issueKey',
                category: 'Gringotts · Cofre Pessoal',
                label: 'Gringottes · Emitir Chave do Cofre (Soulbound)',
                description: 'Abre a conta em Gringotts (se ainda não aberta) e entrega a Chave do Cofre vinculada ao personagem.',
                areaId: bankAreaId,
                suggestedPrompt: 'Retirar Chave do Cofre de Gringottes',
            },
            {
                id: 'market_open',
                source: 'viccs-economy.market.open',
                category: 'Comércio & Mercado Global',
                label: 'Mercado Global · Abrir Balcão de Comércio',
                description: 'Abre o Mercado Global entre jogadores (escrow, order book, compra atômica e entregas em Galeões).',
                areaId: bankAreaId,
                suggestedPrompt: 'Acessar o Mercado Global',
            },
            {
                id: 'housing_shop',
                source: 'viccs-housing.shop.open',
                category: 'Housing & Moradias',
                label: 'Housing · Mercado de Mobílias (Hogsmeade)',
                description: 'Abre a loja NPC de mobília em Galeões, venda de volta e hook de Marcenaria (Cristais só cosméticos).',
                areaId: 'Overland',
                suggestedPrompt: 'Comprar mobília para minha casa',
            },
            {
                id: 'housing_broker',
                source: 'viccs-housing.hub.open',
                category: 'Housing & Moradias',
                label: 'Housing · Corretor de Moradias (Painel)',
                description: 'Abre o painel de moradia (tiers 60/120/220 fora de Hogwarts, ACL e ranking de prestígio).',
                areaId: 'Overland',
                suggestedPrompt: 'Gerenciar minha moradia',
            },
        ];
    }

    function mergeLocationInteractionsById(primary = [], secondary = []) {
        const merged = [];
        const seen = new Set();
        const pushUnique = (entry) => {
            const id = String(entry?.id || '').trim();
            if (!id || seen.has(id)) return;
            seen.add(id);
            merged.push(entry);
        };
        for (const entry of Array.isArray(primary) ? primary : []) pushUnique(entry);
        for (const entry of Array.isArray(secondary) ? secondary : []) pushUnique(entry);
        return merged;
    }

    function readLocationInteractionsFallback() {
        const candidates = [
            locationsFilePath,
            path.resolve(__dirname, '../../../data/viccs-locations.json'),
        ].filter(Boolean);
        for (const filePath of candidates) {
            try {
                if (!fs.existsSync(filePath)) continue;
                const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                const entries = [];
                const interactions = raw?.interactions && typeof raw.interactions === 'object' ? raw.interactions : {};
                const seen = new Set();
                const pushEntry = (entry) => {
                    if (!entry?.id || seen.has(entry.id)) return;
                    seen.add(entry.id);
                    entries.push(entry);
                };
                if (interactions.ollivandersStage) {
                    pushEntry({
                        id: 'ollivanders_stage',
                        source: 'viccs-locations.interactions.ollivandersStage',
                        category: 'Experiências do Beco Diagonal',
                        label: `${interactions.ollivandersStage.label || 'Palco Olivaras'} · Experiência da Varinha`,
                        description: 'Inicia a cerimônia interativa completa de escolha e consagração da varinha (Ollivanders HL).',
                        areaId: interactions.ollivandersStage.areaId || 'Sil_LondonDungeon_DungeonMap',
                        suggestedPrompt: 'Iniciar Experiência da Varinha (Olivaras)',
                    });
                }
                if (interactions.gringottsCounter) {
                    pushEntry({
                        id: 'gringotts_counter',
                        source: 'viccs-locations.interactions.gringottsCounter',
                        category: 'Experiências do Beco Diagonal',
                        label: `${interactions.gringottsCounter.label || 'Balcão de Gringotts'} · Bolsa & Chave de Portal`,
                        description: 'Abre o atendimento de Gringotts para retirar Bolsa de Estudante, Galeões e Chave de Portal.',
                        areaId: interactions.gringottsCounter.areaId || 'Sil_LondonDungeon_DungeonMap',
                        suggestedPrompt: 'Falar com Atendente de Gringotts',
                    });
                }
                const gringottsAreaId = interactions.gringottsCounter?.areaId || 'Sil_LondonDungeon_DungeonMap';
                for (const entry of buildLocalBuiltinLocationInteractions(gringottsAreaId)) {
                    pushEntry(entry);
                }
                for (const [key, def] of Object.entries(interactions)) {
                    if (!key || key === 'ollivandersStage' || key === 'gringottsCounter') continue;
                    if (!def || typeof def !== 'object' || def.enabled === false) continue;
                    pushEntry({
                        id: String(def.behaviorId || `interaction:${key}`),
                        interactionKey: key,
                        source: `viccs-locations.interactions.${key}`,
                        category: 'Experiências & Interações (viccs-locations)',
                        label: `${def.label || key} (${key})`,
                        description: def.description || 'Interação configurada em viccs-locations.json (interactions).',
                        areaId: def.areaId || 'Sil_LondonDungeon_DungeonMap',
                        suggestedPrompt: def.suggestedPrompt || `Interagir: ${def.label || key}`,
                    });
                }
                const shops = raw?.diagonShops && typeof raw.diagonShops === 'object' ? raw.diagonShops : {};
                for (const [shopKey, def] of Object.entries(shops)) {
                    if (!def || def.enabled === false) continue;
                    const id = String(def.id || shopKey).trim();
                    if (!id) continue;
                    pushEntry({
                        id: `shop:${id}`,
                        shopId: id,
                        source: `viccs-locations.diagonShops.${id}`,
                        category: 'Lojas do Beco Diagonal (viccs-locations)',
                        label: `${def.label || id} (${id})`,
                        description: def.description || 'Abre a loja oficial configurada em viccs-locations.json.',
                        areaId: def.areaId || 'Sil_LondonDungeon_DungeonMap',
                        suggestedPrompt: `Visitar ${def.label || id}`,
                    });
                }
                if (raw?.spawns?.hogsmeadeStation) {
                    pushEntry({
                        id: 'portkey_hogsmeade',
                        source: 'viccs-locations.spawns.hogsmeadeStation',
                        category: 'Viagem & Onboarding HL',
                        label: `${raw.spawns.hogsmeadeStation.label || 'Hogsmeade'} · Chave de Portal`,
                        description: 'Ativa o teleporte de Chave de Portal para a Estação de Hogsmeade (requer Quest 3).',
                        areaId: raw.spawns.hogsmeadeStation.areaId || 'Overland',
                        suggestedPrompt: 'Ativar Chave de Portal para Hogsmeade',
                    });
                }
                const spawns = raw?.spawns && typeof raw.spawns === 'object' ? raw.spawns : {};
                for (const [spawnKey, def] of Object.entries(spawns)) {
                    if (!spawnKey || spawnKey === 'londonDiagonAlley' || spawnKey === 'hogsmeadeStation') continue;
                    if (!def || typeof def !== 'object' || def.enabled === false || !def.position) continue;
                    pushEntry({
                        id: String(def.behaviorId || `spawn:${spawnKey}`),
                        spawnKey,
                        source: `viccs-locations.spawns.${spawnKey}`,
                        category: 'Pontos de Viagem (viccs-locations)',
                        label: `${def.label || spawnKey} (${spawnKey})`,
                        description: def.description || 'Viaja para ponto configurado em viccs-locations.json.',
                        areaId: def.areaId || 'Overland',
                        suggestedPrompt: def.suggestedPrompt || `Ir para ${def.label || spawnKey}`,
                    });
                }
                pushEntry({
                    id: 'letter_intro',
                    source: 'viccs-quests.letter',
                    category: 'Viagem & Onboarding HL',
                    label: 'Carta de Instruções · Missão 1',
                    description: 'Abre o pergaminho da Carta de Instruções de Hogwarts.',
                    areaId: spawns.londonDiagonAlley?.areaId || 'Sil_LondonDungeon_DungeonMap',
                    suggestedPrompt: 'Ler Carta de Instruções',
                });
                pushEntry({
                    id: 'terms_modal',
                    source: 'viccs-quests.terms',
                    category: 'Viagem & Onboarding HL',
                    label: 'Pergaminho de Termos & Boas-Vindas',
                    description: 'Abre os Termos de Uso & Conduta do servidor.',
                    areaId: spawns.londonDiagonAlley?.areaId || 'Sil_LondonDungeon_DungeonMap',
                    suggestedPrompt: 'Ler Termos e Regras',
                });
                return entries;
            } catch (_) { }
        }
        return [];
    }

    function getLocationInteractionsCatalog() {
        let live = null;
        try {
            const questsApi = getQuestsApi?.();
            const fn = typeof questsApi?.listLocationInteractions === 'function'
                ? questsApi.listLocationInteractions
                : questsApi?.quests?.listLocationInteractions;
            if (typeof fn === 'function') {
                const result = fn();
                if (Array.isArray(result) && result.length > 0) live = result;
            }
        } catch (_) { }
        const base = live || readLocationInteractionsFallback();
        const gringottsAreaId = base.find((e) => e?.id === 'gringotts_counter')?.areaId
            || base.find((e) => e?.id === 'gringottes_vault')?.areaId
            || 'Sil_LondonDungeon_DungeonMap';
        return mergeLocationInteractionsById(base, buildLocalBuiltinLocationInteractions(gringottsAreaId));
    }

    function buildStudioCatalogs({ dialogues = [], shops = [], locationInteractions = null } = {}) {
        const initialQuery = queryItems({ limit: 220, offset: 0 });
        const refIds = collectReferencedItemIds(dialogues, shops);
        const byId = new Map(initialQuery.items.map((item) => [item.id.toLowerCase(), item]));
        for (const extra of resolveItemsByIds(refIds)) {
            if (!byId.has(extra.id.toLowerCase())) {
                byId.set(extra.id.toLowerCase(), extra);
            }
        }
        const builderIds = new Set(shops.map((s) => String(s.shopId || '')));

        return {
            items: {
                total: initialQuery.total,
                categories: initialQuery.categories,
                list: [...byId.values()],
            },
            spells: getSpellsCatalog(),
            groups: getGroupsCatalog(),
            eras: getErasCatalog(),
            flags: getFlagsCatalog(dialogues),
            houses: HOUSE_OPTIONS,
            sfx: getSfxCatalog(),
            vfx: CURATED_VFX_ASSETS,
            npcRoles: NPC_ROLES,
            interactionModes: NPC_INTERACTION_MODES,
            interactAnimations: CURATED_NPC_INTERACT_ANIMATIONS,
            rewardTypes: REWARD_TYPES,
            conditionTypes: CONDITION_TYPES,
            externalShops: getExternalShopsCatalog(builderIds),
            locationInteractions: Array.isArray(locationInteractions) ? locationInteractions : getLocationInteractionsCatalog(),
        };
    }

    return {
        resolveItemIcon,
        queryItems,
        resolveItemsByIds,
        getSpellsCatalog,
        getGroupsCatalog,
        getErasCatalog,
        getFlagsCatalog,
        getExternalShopsCatalog,
        getLocationInteractionsCatalog,
        buildStudioCatalogs,
    };
}

module.exports = {
    createCatalogService,
};

