// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Colecionáveis, Desafios e Baús Idempotentes
// Arquivo: server/catalog.js
// Descrição: Catálogo das 4 categorias (collectibles, combat,
//            exploration, beasts) e desafios por categoria com
//            ícones raw originais do Hogwarts Legacy.
// ═══════════════════════════════════════════════════════════════

'use strict';

const path = require('node:path');

const HL_ASSETS = 'fw://resources/viccs-ui/ui/assets/hl';
const HL_COL = `${HL_ASSETS}/collectibles`;
const HL_CHA = `${HL_ASSETS}/challenges`;

const COMBAT_ENTRIES = Object.freeze([
    {
        key: 'Spider_Venomous',
        label: 'Aranha Venenosa',
        group: 'spiders',
        icon: `${HL_COL}/UI_T_COL_SpiderVenomous_Drawing.png`,
        matchIds: ['spider_venomous', 'spidervenomous'],
    },
    {
        key: 'Spider_Acromantula',
        label: 'Acromântula',
        group: 'spiders',
        icon: `${HL_COL}/UI_T_COL_SpiderAccromantula_Drawing.png`,
        matchIds: ['spider_acromantula', 'acromantula', 'spider_matriarch', 'spider_woodlouse_tank'],
    },
    {
        key: 'Wolf',
        label: 'Lobo Sombrio',
        group: 'wolves',
        icon: `${HL_COL}/UI_T_COL_Wolf_Drawing.png`,
        matchIds: ['wolf', 'mongrel'],
    },
    {
        key: 'Dugbog_Marsh',
        label: 'Dugbog do Pântano',
        group: 'dugbogs',
        icon: `${HL_COL}/UI_T_COL_Dugbog_Marsh_Drawing.png`,
        matchIds: ['dugbog_marsh', 'dugbog_coast', 'dugbog_lake', 'dugbog'],
    },
    {
        key: 'Inferius',
        label: 'Inferius',
        group: 'inferius',
        icon: `${HL_COL}/UI_T_COL_Inferius_Drawing.png`,
        matchIds: ['inferius'],
    },
    {
        key: 'Troll_Forest',
        label: 'Trasgo da Floresta',
        group: 'trolls',
        icon: `${HL_COL}/UI_T_COL_Troll_Forest_Drawing.png`,
        matchIds: ['troll_forest', 'troll_mountain', 'troll_river', 'troll_armored', 'troll'],
    },
    {
        key: 'Goblin_Grunt',
        label: 'Goblin Batedor',
        group: 'goblins',
        icon: `${HL_COL}/UI_T_COL_GoblinMeleeKL_Drawing.png`,
        matchIds: ['goblin_grunt', 'goblin_melee'],
    },
    {
        key: 'Goblin_Assassin',
        label: 'Goblin Assassino',
        group: 'goblins',
        icon: `${HL_COL}/UI_T_COL_GoblinAssassin_Drawing.png`,
        matchIds: ['goblin_assassin'],
    },
    {
        key: 'Goblin_Sniper',
        label: 'Goblin Atirador',
        group: 'goblins',
        icon: `${HL_COL}/UI_T_COL_GoblinSniper_Drawing.png`,
        matchIds: ['goblin_sniper'],
    },
    {
        key: 'Goblin_Mage',
        label: 'Goblin Mago',
        group: 'goblins',
        icon: `${HL_COL}/UI_T_COL_GoblinMageKL_Drawing.png`,
        matchIds: ['goblin_mage'],
    },
    {
        key: 'Goblin_Chieftain',
        label: 'Goblin Chefe',
        group: 'goblins',
        icon: `${HL_COL}/UI_T_COL_GoblinChieftainKL_Drawing.png`,
        matchIds: ['goblin_chieftain'],
    },
    {
        key: 'Poacher_Grunt',
        label: 'Caçador Furtivo',
        group: 'dark_wizards',
        icon: `${HL_COL}/UI_T_COL_DW_Poacher_GruntKL_Drawing.png`,
        matchIds: ['poacher_grunt', 'poacher_soldier', 'poacher_sniper', 'poacher_mage', 'poacher_tank', 'poacher_captain'],
    },
    {
        key: 'Extortionist_Mage',
        label: 'Bruxo de Rookwood',
        group: 'dark_wizards',
        icon: `${HL_COL}/UI_T_COL_DW_Extortionist_Mage_Drawing.png`,
        matchIds: ['extortionist_mage', 'extortionist_grunt', 'extortionist_soldier', 'thief_grunt', 'thief_soldier'],
    },
]);

const EXPLORATION_VEIN_ENTRIES = Object.freeze([
    { key: 'vein:moonstone', label: 'Veio de Pedra da Lua', itemId: 'moonstone', kind: 'resource', icon: `${HL_COL}/UI_T_COL_Moonstone_Drawing.png` },
    { key: 'vein:horklump_juice', label: 'Colônia de Horklumps', itemId: 'horklump_juice', kind: 'resource', icon: `${HL_COL}/UI_T_COL_HorklumpJuice_Drawing.png` },
    { key: 'vein:lacewing_flies', label: 'Ninho de Moscas-Crisopas', itemId: 'lacewing_flies', kind: 'resource', icon: `${HL_COL}/UI_T_COL_LacewingFlies_Drawing.png` },
    { key: 'vein:ashwinder_eggs', label: 'Ninho de Ovos de Cinzal', itemId: 'ashwinder_eggs', kind: 'resource', icon: `${HL_COL}/UI_T_COL_AshwinderEggs_Drawing.png` },
    { key: 'vein:leech_juice', label: 'Banco de Sanguessugas', itemId: 'leech_juice', kind: 'resource', icon: `${HL_COL}/UI_T_COL_LeechJuice_Drawing.png` },
    { key: 'vein:mallowsweet', label: 'Arbusto de Malva-Doce', itemId: 'mallowsweet', kind: 'resource', icon: `${HL_COL}/UI_T_COL_Mallowsweet_Drawing.png` },
    { key: 'vein:chomping_cabbage', label: 'Canteiro de Repolho Glutão', itemId: 'chomping_cabbage', kind: 'resource', icon: `${HL_COL}/UI_T_COL_ChompingCabbage_Plant_Drawing.png` },
    { key: 'vein:mandrake', label: 'Canteiro de Mandrágora', itemId: 'mandrake', kind: 'resource', icon: `${HL_COL}/UI_T_COL_Mandrake_Drawing.png` },
    { key: 'vein:venomous_tentacula', label: 'Canteiro de Tentáculo Venenoso', itemId: 'venomous_tentacula', kind: 'resource', icon: `${HL_COL}/UI_T_COL_VenomousTentacula_Drawing.png` },
]);

const BEAST_ENTRIES = Object.freeze([
    { key: 'Niffler', label: 'Pelúcio (Niffler)', icon: `${HL_COL}/UI_T_COL_Niffler_Drawing.png` },
    { key: 'Puffskein', label: 'Pufoso (Puffskein)', icon: `${HL_COL}/UI_T_COL_Puffskein_Drawing.png` },
    { key: 'Mooncalf', label: 'Bezerro Apaixonado (Mooncalf)', icon: `${HL_COL}/UI_T_COL_Mooncalf_Drawing.png` },
    { key: 'Kneazle', label: 'Amasso (Kneazle)', icon: `${HL_COL}/UI_T_COL_Kneazle_Drawing.png` },
    { key: 'Jobberknoll', label: 'Jobberknoll', icon: `${HL_COL}/UI_T_COL_Jobberknoll_Drawing.png` },
    { key: 'Diricawl', label: 'Diricawl', icon: `${HL_COL}/UI_T_COL_Diricawl_Drawing.png` },
    { key: 'Fwooper', label: 'Fwooper', icon: `${HL_COL}/UI_T_COL_Fwooper_Drawing.png` },
    { key: 'GiantPurpleToad', label: 'Sapo Roxo Gigante', icon: `${HL_COL}/UI_T_COL_GiantPurpleToad_Drawing.png` },
    { key: 'Hippogriff', label: 'Hipogrifo', icon: `${HL_COL}/UI_T_COL_Hippogriff_Drawing.png` },
    { key: 'Graphorn', label: 'Arpéu (Graphorn)', icon: `${HL_COL}/UI_T_COL_Graphorn_Drawing.png` },
    { key: 'Thestral', label: 'Testrálio (Thestral)', icon: `${HL_COL}/UI_T_COL_Thestral_Drawing.png` },
    { key: 'Unicorn', label: 'Unicórnio', icon: `${HL_COL}/UI_T_COL_Unicorn_Drawing.png` },
    { key: 'Phoenix', label: 'Fênix', icon: `${HL_COL}/UI_T_COL_Phoenix_Drawing.png` },
]);

function safeLoadHlCollectibles({ collectiblesLoader = null, getOptApi = null } = {}) {
    if (typeof collectiblesLoader === 'function') {
        try {
            const loaded = collectiblesLoader();
            if (Array.isArray(loaded)) return loaded;
        } catch (_) {}
    }

    if (typeof getOptApi === 'function') {
        try {
            const uiApi = getOptApi('viccs-ui');
            const raw = uiApi?.collectibles;
            if (typeof raw === 'function') {
                const loaded = raw();
                if (Array.isArray(loaded)) return loaded;
            } else if (Array.isArray(raw)) {
                return raw;
            }
        } catch (_) {}
    }

    try {
        const modPath = path.resolve(__dirname, '..', '..', 'viccs-ui', 'server', 'hl-collectibles.js');
        const mod = require(modPath);
        if (Array.isArray(mod?.HL_COLLECTIBLES)) return mod.HL_COLLECTIBLES;
    } catch (_) {}

    return [];
}

function normalizeChestDefinitions(rawChests = []) {
    const out = [];
    const seen = new Set();
    for (const raw of (Array.isArray(rawChests) ? rawChests : [])) {
        if (!raw) continue;
        const key = typeof raw === 'string'
            ? raw.trim()
            : String(raw.key || raw.id || '').trim();
        if (!key) continue;
        const entryKey = key.startsWith('chest:') ? key : `chest:${key}`;
        if (seen.has(entryKey)) continue;
        seen.add(entryKey);
        out.push({
            key: entryKey,
            chestKey: key.replace(/^chest:/, ''),
            label: (typeof raw === 'object' && raw.label) ? String(raw.label).trim() : `Baú Oficial (${key.replace(/^chest:/, '')})`,
            kind: 'chest',
            icon: `${HL_CHA}/UI_T_TreasureChest.png`,
        });
    }
    return out;
}

function buildCatalog({
    collectiblesLoader = null,
    getOptApi = null,
    config = {},
    lootablesProvider = null,
} = {}) {
    const rawCollectibles = safeLoadHlCollectibles({ collectiblesLoader, getOptApi });
    const collectibleEntries = rawCollectibles
        .filter((item) => item && item.name)
        .map((item) => ({
            key: String(item.name).trim(),
            label: String(item.label || item.name).trim(),
            categoryLabel: String(item.category || 'Colecionáveis').trim(),
            rarity: String(item.rarity || 'common').trim().toLowerCase(),
            icon: String(item.icon || `${HL_COL}/UI_T_Collections_Forageables.png`).trim(),
        }));

    const configuredChests = Array.isArray(config?.officialChests) ? config.officialChests : [];
    let runtimeChests = [];
    if (typeof lootablesProvider === 'function') {
        try {
            const list = lootablesProvider();
            runtimeChests = (Array.isArray(list) ? list : [])
                .filter((l) => l && l.key && (!l.kind || l.kind === 'chest'))
                .map((l) => ({ key: l.key, label: l.label || `Baú Oficial (${l.key})` }));
        } catch (_) {}
    } else if (typeof getOptApi === 'function') {
        try {
            const lootApi = getOptApi('hmp-loot');
            const list = lootApi?.lootables?.list?.();
            runtimeChests = (Array.isArray(list) ? list : [])
                .filter((l) => l && l.key && (!l.kind || l.kind === 'chest'))
                .map((l) => ({ key: l.key, label: l.label || `Baú Oficial (${l.key})` }));
        } catch (_) {}
    }

    const chestEntries = normalizeChestDefinitions([...configuredChests, ...runtimeChests]);
    const explorationEntries = [
        ...EXPLORATION_VEIN_ENTRIES.map((e) => ({ ...e })),
        ...chestEntries,
    ];

    const challengeBonus = Math.max(0, Math.trunc(Number(config?.xp?.challengeCompleteBonus ?? 150)));
    const chestKeys = chestEntries.map((c) => c.key);
    const veinKeys = EXPLORATION_VEIN_ENTRIES.map((v) => v.key);

    const categories = [
        {
            id: 'collectibles',
            label: 'Colecionáveis',
            icon: `${HL_COL}/UI_T_Collections_Forageables.png`,
            entries: collectibleEntries,
        },
        {
            id: 'combat',
            label: 'Combate',
            icon: `${HL_COL}/UI_T_Collections_Enemies.png`,
            entries: COMBAT_ENTRIES.map((e) => ({ ...e })),
        },
        {
            id: 'exploration',
            label: 'Exploração',
            icon: `${HL_CHA}/UI_T_TreasureChest.png`,
            entries: explorationEntries,
        },
        {
            id: 'beasts',
            label: 'Feras Mágicas',
            icon: `${HL_COL}/UI_T_Collections_Beasts.png`,
            entries: BEAST_ENTRIES.map((e) => ({ ...e })),
        },
    ];

    const collectibleTotal = collectibleEntries.length;
    const challenges = [
        {
            id: 'collectibles_half',
            category: 'collectibles',
            title: 'Curador Iniciante',
            description: 'Descubra metade dos itens colecionáveis do catálogo.',
            target: Math.max(1, Math.ceil(collectibleTotal / 2)),
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Ancient_Magic.png`,
        },
        {
            id: 'collectibles_master',
            category: 'collectibles',
            title: 'Mestre do Guia de Campo',
            description: 'Registre todos os itens colecionáveis do mundo.',
            target: Math.max(1, collectibleTotal),
            xpReward: challengeBonus * 2,
            icon: `${HL_CHA}/UI_T_FGC_Collect_Demiguise1.png`,
        },
        {
            id: 'combat_spiders',
            category: 'combat',
            title: 'Flagelo dos Aracnídeos',
            description: 'Registre vitória contra espécies de aranhas.',
            target: 2,
            entryKeys: ['Spider_Venomous', 'Spider_Acromantula'],
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Defeat_Spiders.png`,
        },
        {
            id: 'combat_wolves',
            category: 'combat',
            title: 'Domador de Lobos',
            description: 'Derrote Lobos Sombrios em campo aberto.',
            target: 1,
            entryKeys: ['Wolf'],
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Defeat_Wolves.png`,
        },
        {
            id: 'combat_dugbogs',
            category: 'combat',
            title: 'Guardião do Brejo',
            description: 'Derrote Dugbogs nas áreas pantanosas.',
            target: 1,
            entryKeys: ['Dugbog_Marsh'],
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Defeat_Dugbogs.png`,
        },
        {
            id: 'combat_inferius',
            category: 'combat',
            title: 'Caçador de Inferi',
            description: 'Derrote Inferi com magia luminosa e de fogo.',
            target: 1,
            entryKeys: ['Inferius'],
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Defeat_Inferius.png`,
        },
        {
            id: 'combat_trolls',
            category: 'combat',
            title: 'Matador de Trasgos',
            description: 'Derrote um Trasgo da Floresta.',
            target: 1,
            entryKeys: ['Troll_Forest'],
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Defeat_Trolls.png`,
        },
        {
            id: 'combat_goblins',
            category: 'combat',
            title: 'Bastião contra Lealistas',
            description: 'Derrote os 5 tipos de Goblins Lealistas.',
            target: 5,
            entryKeys: ['Goblin_Grunt', 'Goblin_Assassin', 'Goblin_Sniper', 'Goblin_Mage', 'Goblin_Chieftain'],
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Defeat_Goblins.png`,
        },
        {
            id: 'combat_dark_wizards',
            category: 'combat',
            title: 'Defensor contra as Trevas',
            description: 'Derrote Caçadores Furtivos e Bruxos de Rookwood.',
            target: 2,
            entryKeys: ['Poacher_Grunt', 'Extortionist_Mage'],
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Defeat_DarkWizards.png`,
        },
        {
            id: 'exploration_veins',
            category: 'exploration',
            title: 'Botânico e Mineralogista',
            description: 'Extraia recursos de todos os 9 veios e canteiros naturais.',
            target: veinKeys.length,
            entryKeys: veinKeys,
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Pages_Overland.png`,
        },
        {
            id: 'exploration_chests',
            category: 'exploration',
            title: 'Caçador de Relíquias',
            description: 'Abra seu primeiro baú oficial das Terras Altas.',
            target: Math.max(1, Math.min(1, chestKeys.length || 1)),
            mode: 'chests',
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_TreasureChest.png`,
        },
        {
            id: 'exploration_merlin_master',
            category: 'exploration',
            title: 'Explorador Completo',
            description: 'Complete toda a categoria de Exploração.',
            target: Math.max(1, explorationEntries.length),
            xpReward: challengeBonus * 2,
            icon: `${HL_CHA}/UI_T_FGC_Complete_Merlin.png`,
        },
        {
            id: 'beasts_first_trio',
            category: 'beasts',
            title: 'Aprendiz de Magizoologia',
            description: 'Capture 3 espécies diferentes de feras mágicas.',
            target: 3,
            xpReward: challengeBonus,
            icon: `${HL_CHA}/UI_T_FGC_Capture_Beasts.png`,
        },
        {
            id: 'beasts_capture_all',
            category: 'beasts',
            title: 'Mestre dos Vivários',
            description: 'Capture todas as 13 espécies de feras mágicas catalogadas.',
            target: BEAST_ENTRIES.length,
            xpReward: challengeBonus * 2,
            icon: `${HL_CHA}/UI_T_FGC_Capture_Beasts.png`,
        },
    ];

    const categoryById = new Map(categories.map((c) => [c.id, c]));
    const combatLookup = new Map();
    for (const entry of COMBAT_ENTRIES) {
        combatLookup.set(entry.key.toLowerCase(), entry.key);
        for (const alias of (entry.matchIds || [])) {
            combatLookup.set(alias.toLowerCase(), entry.key);
        }
    }
    const collectibleKeySet = new Set(collectibleEntries.map((e) => e.key.toLowerCase()));
    const collectibleKeyMap = new Map(collectibleEntries.map((e) => [e.key.toLowerCase(), e.key]));
    const veinByItemId = new Map(EXPLORATION_VEIN_ENTRIES.map((v) => [v.itemId.toLowerCase(), v.key]));
    const beastKeyMap = new Map(BEAST_ENTRIES.map((b) => [b.key.toLowerCase(), b.key]));

    function resolveCombatEntryKey(archetypeId) {
        const clean = String(archetypeId || '').trim().toLowerCase();
        if (!clean) return null;
        if (combatLookup.has(clean)) return combatLookup.get(clean);
        if (clean.includes('acromantula')) return 'Spider_Acromantula';
        if (clean.includes('spider')) return 'Spider_Venomous';
        if (clean.includes('wolf') || clean.includes('mongrel')) return 'Wolf';
        if (clean.includes('dugbog')) return 'Dugbog_Marsh';
        if (clean.includes('inferi')) return 'Inferius';
        if (clean.includes('troll')) return 'Troll_Forest';
        if (clean.includes('poacher')) return 'Poacher_Grunt';
        if (clean.includes('extortionist') || clean.includes('thief')) return 'Extortionist_Mage';
        return null;
    }

    function resolveCollectibleKey(itemId) {
        const clean = String(itemId || '').trim().replace(/^native:/i, '').toLowerCase();
        return collectibleKeySet.has(clean) ? collectibleKeyMap.get(clean) : null;
    }

    function resolveExplorationVeinKey(itemId) {
        const clean = String(itemId || '').trim().replace(/^native:/i, '').toLowerCase();
        return veinByItemId.get(clean) || null;
    }

    function resolveBeastKey(species) {
        const clean = String(species || '').trim().toLowerCase();
        return beastKeyMap.get(clean) || null;
    }

    return Object.freeze({
        categories,
        challenges,
        getCategory: (id) => categoryById.get(id) || null,
        resolveCombatEntryKey,
        resolveCollectibleKey,
        resolveExplorationVeinKey,
        resolveBeastKey,
    });
}

module.exports = {
    buildCatalog,
    safeLoadHlCollectibles,
    COMBAT_ENTRIES,
    EXPLORATION_VEIN_ENTRIES,
    BEAST_ENTRIES,
};
