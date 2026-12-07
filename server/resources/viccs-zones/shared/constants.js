// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Shared Constants)
// Arquivo: shared/constants.js
// Descrição: Enums, presets visuais, arquétipos e defaults de zonas
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const ZONE_TYPES = Object.freeze({
        POLY: 'poly',
        BOX: 'box',
        SPHERE: 'sphere',
    });

    const DANGER_PRESETS = Object.freeze({
        safe: {
            id: 'safe',
            label: 'Santuário Seguro',
            badge: 'Zona Segura',
            accentColor: '#7eb87a',
            borderColor: 'rgba(126, 184, 122, 0.55)',
            glowColor: 'rgba(126, 184, 122, 0.24)',
            defaultSound: 'UI_Location_Discover_Safe',
            defaultVfx: 'gold_vignette_subtle',
        },
        caution: {
            id: 'caution',
            label: 'Cautela Arcana',
            badge: 'Cautela',
            accentColor: '#e2b154',
            borderColor: 'rgba(226, 177, 84, 0.6)',
            glowColor: 'rgba(226, 177, 84, 0.26)',
            defaultSound: 'UI_Location_Discover_Caution',
            defaultVfx: 'amber_vignette_subtle',
        },
        dangerous: {
            id: 'dangerous',
            label: 'Território Hostil',
            badge: 'Perigo',
            accentColor: '#d95b52',
            borderColor: 'rgba(217, 91, 82, 0.68)',
            glowColor: 'rgba(217, 91, 82, 0.30)',
            defaultSound: 'UI_Location_Discover_Danger',
            defaultVfx: 'crimson_vignette_subtle',
        },
        lethal: {
            id: 'lethal',
            label: 'Domínio Letal',
            badge: 'Letal',
            accentColor: '#b57be8',
            borderColor: 'rgba(181, 123, 232, 0.72)',
            glowColor: 'rgba(130, 62, 195, 0.34)',
            defaultSound: 'UI_Location_Discover_Dark',
            defaultVfx: 'obsidian_vignette_heavy',
        },
    });

    const HARVEST_METHODS = Object.freeze(['interact', 'spell', 'spell_or_interact']);
    const ACTIVE_TIMES = Object.freeze(['any', 'day', 'night']);
    const SPELL_CATEGORIES = Object.freeze(['control', 'force', 'damage', 'utility', 'unforgivable', 'transfiguration']);
    const HOUSE_SLUGS = Object.freeze(['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']);

    const DEFAULT_ZONE_RULES = Object.freeze({
        pvpAllowed: true,
        allowBroomFlight: true,
        blockedSpellCategories: [],
        manaRegenMultiplier: 1.0,
        allowedHouses: [],
    });

    const DEFAULT_BANNER = Object.freeze({
        enabled: true,
        title: 'Nova Região',
        subtitle: 'Território Mágico Descoberto',
        dangerLevel: 'safe',
        theme: 'dark-arcane',
        durationMs: 4500,
        soundEvent: 'UI_Location_Discover_Safe',
        screenVfx: 'gold_vignette_subtle',
    });

    const ARCHETYPE_PRESETS = Object.freeze([
        // Criaturas & Feras de Hogwarts Legacy
        { id: 'Spider_Venomous', category: 'Criaturas & Feras', label: 'Aranha Venenosa (Spider_Venomous)', defaultName: 'Aranha Venenosa', spawnerSlug: 'aranha_venenosa', level: 18, maxHealth: 850, maxAlive: 4, respawnSec: 45, scale: 1.05, lootTable: [{ itemId: 'spider_fang', chance: 0.75, min: 1, max: 2 }, { itemId: 'galleons', chance: 0.5, min: 6, max: 18 }] },
        { id: 'Wolf', category: 'Criaturas & Feras', label: 'Lobo Sombrio (Wolf)', defaultName: 'Lobo Sombrio', spawnerSlug: 'lobo_sombrio', level: 10, maxHealth: 480, maxAlive: 4, respawnSec: 45, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.45, min: 4, max: 12 }] },
        { id: 'Dugbog_Marsh', category: 'Criaturas & Feras', label: 'Dugbog do Pântano (Dugbog_Marsh)', defaultName: 'Dugbog do Pântano', spawnerSlug: 'dugbog', level: 14, maxHealth: 780, maxAlive: 3, respawnSec: 60, scale: 1.0, lootTable: [{ itemId: 'leech_juice', chance: 0.6, min: 1, max: 2 }] },
        { id: 'Inferius', category: 'Criaturas & Feras', label: 'Inferius (Inferius)', defaultName: 'Inferius', spawnerSlug: 'inferius', level: 16, maxHealth: 620, maxAlive: 5, respawnSec: 50, scale: 1.0, lootTable: [{ itemId: 'ashwinder_eggs', chance: 0.4, min: 1, max: 2 }] },
        { id: 'Troll_Forest', category: 'Criaturas & Feras', label: 'Trasgo da Floresta (~1100 PV) (Troll_Forest)', defaultName: 'Trasgo da Floresta', spawnerSlug: 'trasgo_floresta', level: 24, maxHealth: 1100, maxAlive: 1, respawnSec: 180, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 1.0, min: 35, max: 75 }, { itemId: 'wiggenweld_potion', chance: 0.5, min: 1, max: 2 }] },
        { id: 'Mannequin', category: 'Criaturas & Feras', label: 'Manequim Animado (Mannequin)', defaultName: 'Manequim Animado', spawnerSlug: 'manequim', level: 18, maxHealth: 650, maxAlive: 3, respawnSec: 60, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.5, min: 8, max: 20 }] },
        { id: 'TombProtector_Grunt', category: 'Criaturas & Feras', label: 'Guardião da Tumba (TombProtector_Grunt)', defaultName: 'Guardião da Tumba', spawnerSlug: 'guardiao_tumba', level: 20, maxHealth: 950, maxAlive: 2, respawnSec: 90, scale: 1.0, lootTable: [{ itemId: 'moonstone', chance: 0.7, min: 2, max: 5 }] },

        // Goblins (Lealistas de Ranrok)
        { id: 'Goblin_Grunt', category: 'Goblins (Lealistas)', label: 'Goblin Batedor (Goblin_Grunt)', defaultName: 'Goblin Batedor', spawnerSlug: 'goblin_batedor', level: 12, maxHealth: 520, maxAlive: 4, respawnSec: 45, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.7, min: 8, max: 20 }] },
        { id: 'Goblin_Assassin', category: 'Goblins (Lealistas)', label: 'Goblin Assassino (Goblin_Assassin)', defaultName: 'Goblin Assassino', spawnerSlug: 'goblin_assassino', level: 15, maxHealth: 580, maxAlive: 3, respawnSec: 50, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.75, min: 10, max: 25 }] },
        { id: 'Goblin_Sniper', category: 'Goblins (Lealistas)', label: 'Goblin Atirador / Besta (Goblin_Sniper)', defaultName: 'Goblin Atirador', spawnerSlug: 'goblin_atirador', level: 15, maxHealth: 480, maxAlive: 2, respawnSec: 50, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.7, min: 10, max: 22 }] },
        { id: 'Goblin_Mage', category: 'Goblins (Lealistas)', label: 'Goblin Mago (Goblin_Mage)', defaultName: 'Goblin Mago', spawnerSlug: 'goblin_mago', level: 17, maxHealth: 620, maxAlive: 2, respawnSec: 60, scale: 1.0, lootTable: [{ itemId: 'focus_potion', chance: 0.35, min: 1, max: 1 }, { itemId: 'galleons', chance: 0.8, min: 12, max: 28 }] },
        { id: 'Goblin_Chieftain', category: 'Goblins (Lealistas)', label: 'Goblin Chefe Pesado (Goblin_Chieftain)', defaultName: 'Goblin Chefe', spawnerSlug: 'goblin_chefe', level: 22, maxHealth: 1300, maxAlive: 1, respawnSec: 120, scale: 1.08, lootTable: [{ itemId: 'galleons', chance: 1.0, min: 25, max: 55 }, { itemId: 'edurus_potion', chance: 0.4, min: 1, max: 1 }] },

        // Caçadores Furtivos (Poachers)
        { id: 'Poacher_Grunt', category: 'Caçadores Furtivos', label: 'Caçador Furtivo (Poacher_Grunt)', defaultName: 'Caçador Furtivo', spawnerSlug: 'cacador_furtivo', level: 12, maxHealth: 520, maxAlive: 4, respawnSec: 45, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.65, min: 6, max: 18 }] },
        { id: 'Poacher_Soldier', category: 'Caçadores Furtivos', label: 'Soldado Caçador (Poacher_Soldier)', defaultName: 'Soldado Caçador', spawnerSlug: 'cacador_soldado', level: 15, maxHealth: 660, maxAlive: 3, respawnSec: 50, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.7, min: 10, max: 24 }] },
        { id: 'Poacher_Sniper', category: 'Caçadores Furtivos', label: 'Atirador Caçador (Poacher_Sniper)', defaultName: 'Atirador Caçador', spawnerSlug: 'cacador_atirador', level: 15, maxHealth: 500, maxAlive: 2, respawnSec: 55, scale: 1.0, lootTable: [{ itemId: 'lacewing_flies', chance: 0.45, min: 1, max: 2 }] },
        { id: 'Poacher_Mage', category: 'Caçadores Furtivos', label: 'Caçador Mago (Poacher_Mage)', defaultName: 'Caçador Mago', spawnerSlug: 'cacador_mago', level: 17, maxHealth: 640, maxAlive: 2, respawnSec: 60, scale: 1.0, lootTable: [{ itemId: 'wiggenweld_potion', chance: 0.4, min: 1, max: 1 }] },
        { id: 'Poacher_Tank', category: 'Caçadores Furtivos', label: 'Caçador Tanque (Poacher_Tank)', defaultName: 'Caçador Tanque', spawnerSlug: 'cacador_tanque', level: 20, maxHealth: 1100, maxAlive: 1, respawnSec: 90, scale: 1.05, lootTable: [{ itemId: 'galleons', chance: 0.9, min: 20, max: 45 }] },
        { id: 'Poacher_Captain', category: 'Caçadores Furtivos', label: 'Capitão dos Caçadores (Poacher_Captain)', defaultName: 'Capitão dos Caçadores', spawnerSlug: 'cacador_capitao', level: 22, maxHealth: 1250, maxAlive: 1, respawnSec: 120, scale: 1.05, lootTable: [{ itemId: 'maxima_potion', chance: 0.45, min: 1, max: 1 }, { itemId: 'galleons', chance: 1.0, min: 25, max: 60 }] },

        // Bruxos de Rookwood & Ladrões
        { id: 'Extortionist_Grunt', category: 'Bruxos de Rookwood', label: 'Extorsionário Rookwood (Extortionist_Grunt)', defaultName: 'Extorsionário de Rookwood', spawnerSlug: 'rookwood_extorsionario', level: 14, maxHealth: 560, maxAlive: 3, respawnSec: 50, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.75, min: 8, max: 22 }] },
        { id: 'Extortionist_Soldier', category: 'Bruxos de Rookwood', label: 'Soldado Rookwood (Extortionist_Soldier)', defaultName: 'Soldado de Rookwood', spawnerSlug: 'rookwood_soldado', level: 16, maxHealth: 680, maxAlive: 3, respawnSec: 55, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.8, min: 12, max: 28 }] },
        { id: 'Extortionist_Mage', category: 'Bruxos de Rookwood', label: 'Mago das Trevas Rookwood (Extortionist_Mage)', defaultName: 'Mago das Trevas', spawnerSlug: 'rookwood_mago', level: 18, maxHealth: 700, maxAlive: 2, respawnSec: 60, scale: 1.0, lootTable: [{ itemId: 'ashwinder_eggs', chance: 0.5, min: 1, max: 2 }] },
        { id: 'Thief_Grunt', category: 'Bruxos de Rookwood', label: 'Ladrão Rookwood (Thief_Grunt)', defaultName: 'Ladrão de Rookwood', spawnerSlug: 'rookwood_ladrao', level: 12, maxHealth: 500, maxAlive: 3, respawnSec: 45, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.85, min: 10, max: 25 }] },
        { id: 'Thief_Soldier', category: 'Bruxos de Rookwood', label: 'Ladrão Armado Rookwood (Thief_Soldier)', defaultName: 'Ladrão Armado', spawnerSlug: 'rookwood_ladrao_armado', level: 15, maxHealth: 640, maxAlive: 2, respawnSec: 50, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 0.9, min: 14, max: 32 }] },

        // Chefes & Entidades Únicas
        { id: 'Dragon_GreenWelsh', category: 'Chefes & Únicos', label: 'Dragão Verde Galês ~2600 PV (Dragon_GreenWelsh)', defaultName: 'Dragão Verde Galês', spawnerSlug: 'dragao_verde_gales', level: 35, maxHealth: 2600, maxAlive: 1, respawnSec: 360, scale: 1.0, lootTable: [{ itemId: 'moonstone', chance: 1.0, min: 8, max: 15 }, { itemId: 'galleons', chance: 1.0, min: 80, max: 160 }] },
        { id: 'Ranrak', category: 'Chefes & Únicos', label: 'Ranrok Chefe ~8700 PV (Ranrak)', defaultName: 'Ranrok', spawnerSlug: 'chefe_ranrok', level: 40, maxHealth: 8700, maxAlive: 1, respawnSec: 600, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 1.0, min: 150, max: 300 }] },
        { id: 'Boss_Rookwood', category: 'Chefes & Únicos', label: 'Victor Rookwood (Boss_Rookwood)', defaultName: 'Victor Rookwood', spawnerSlug: 'chefe_rookwood', level: 32, maxHealth: 3200, maxAlive: 1, respawnSec: 420, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 1.0, min: 90, max: 180 }] },
        { id: 'Boss_Harlow', category: 'Chefes & Únicos', label: 'Theophilus Harlow (Boss_Harlow)', defaultName: 'Theophilus Harlow', spawnerSlug: 'chefe_harlow', level: 30, maxHealth: 2800, maxAlive: 1, respawnSec: 360, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 1.0, min: 70, max: 140 }] },
        { id: 'Boss_Cassandra', category: 'Chefes & Únicos', label: 'Cassandra Mason (Boss_Cassandra)', defaultName: 'Cassandra Mason', spawnerSlug: 'chefe_cassandra', level: 28, maxHealth: 2400, maxAlive: 1, respawnSec: 300, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 1.0, min: 60, max: 120 }] },
        { id: 'Boss_Solomon', category: 'Chefes & Únicos', label: 'Solomon Sallow (Boss_Solomon)', defaultName: 'Solomon Sallow', spawnerSlug: 'chefe_solomon', level: 28, maxHealth: 2500, maxAlive: 1, respawnSec: 300, scale: 1.0, lootTable: [{ itemId: 'galleons', chance: 1.0, min: 60, max: 120 }] },
        { id: 'Death', category: 'Chefes & Únicos', label: 'A Morte ~103k PV (Death)', defaultName: 'A Morte', spawnerSlug: 'entidade_morte', level: 50, maxHealth: 103000, maxAlive: 1, respawnSec: 900, scale: 1.0, lootTable: [{ itemId: 'felix_felicis', chance: 0.75, min: 1, max: 1 }] },
        { id: 'DeathMinion', category: 'Chefes & Únicos', label: 'Lacaio da Morte (DeathMinion)', defaultName: 'Lacaio da Morte', spawnerSlug: 'lacaio_morte', level: 26, maxHealth: 1200, maxAlive: 3, respawnSec: 90, scale: 1.0, lootTable: [{ itemId: 'invisibility_potion', chance: 0.35, min: 1, max: 1 }] },
        { id: 'DeathlyDreamer', category: 'Chefes & Únicos', label: 'Sonhador Mortal (DeathlyDreamer)', defaultName: 'Sonhador Mortal', spawnerSlug: 'sonhador_mortal', level: 24, maxHealth: 950, maxAlive: 2, respawnSec: 120, scale: 1.0, lootTable: [] },
        { id: 'DeathlyNightmare', category: 'Chefes & Únicos', label: 'Pesadelo Mortal [Experimental] (DeathlyNightmare)', defaultName: 'Pesadelo Mortal', spawnerSlug: 'pesadelo_mortal', level: 28, maxHealth: 1400, maxAlive: 1, respawnSec: 150, scale: 1.0, lootTable: [] },
        { id: 'IslaMacFusty', category: 'Chefes & Únicos', label: 'Isla MacFusty [História] (IslaMacFusty)', defaultName: 'Isla MacFusty', spawnerSlug: 'isla_macfusty', level: 20, maxHealth: 800, maxAlive: 1, respawnSec: 180, scale: 1.0, lootTable: [] },

        // Plantas de Combate & Objetos Estáticos
        { id: 'ChompingCabbage', category: 'Plantas de Combate', label: 'Repolho Glutão Chinês (ChompingCabbage)', defaultName: 'Repolho Glutão Selvagem', spawnerSlug: 'repolho_glutao', level: 12, maxHealth: 420, maxAlive: 3, respawnSec: 45, scale: 1.0, lootTable: [{ itemId: 'chomping_cabbage', chance: 0.85, min: 1, max: 2 }] },
        { id: 'VenomousTentacula', category: 'Plantas de Combate', label: 'Tentáculo Venenoso (VenomousTentacula)', defaultName: 'Tentáculo Venenoso', spawnerSlug: 'tentacula_venenosa', level: 16, maxHealth: 620, maxAlive: 2, respawnSec: 60, scale: 1.0, lootTable: [{ itemId: 'venomous_tentacula', chance: 0.85, min: 1, max: 2 }] },
        { id: 'LeapingToadstool', category: 'Plantas de Combate', label: 'Cogumelo Saltador (LeapingToadstool)', defaultName: 'Cogumelo Saltador', spawnerSlug: 'cogumelo_saltador', level: 8, maxHealth: 300, maxAlive: 4, respawnSec: 40, scale: 1.0, lootTable: [{ itemId: 'horklump_juice', chance: 0.65, min: 1, max: 2 }] },
        { id: 'Mandrake', category: 'Plantas de Combate', label: 'Mandrágora Estática (Mandrake)', defaultName: 'Mandrágora', spawnerSlug: 'mandragora', level: 5, maxHealth: 250, maxAlive: 3, respawnSec: 60, scale: 1.0, lootTable: [{ itemId: 'mandrake', chance: 1.0, min: 1, max: 1 }] },
        { id: 'Flitterbloom', category: 'Plantas de Combate', label: 'Voadora Estática (Flitterbloom)', defaultName: 'Flitterbloom', spawnerSlug: 'flitterbloom', level: 5, maxHealth: 250, maxAlive: 3, respawnSec: 60, scale: 1.0, lootTable: [{ itemId: 'lacewing_flies', chance: 0.8, min: 1, max: 2 }] },
    ]);

    const RESOURCE_PROP_PRESETS = Object.freeze([
        // Minérios & Cristais HL (Blueprints oficiais aceitas por WorldObject.create)
        {
            id: 'moonstone_small',
            category: 'Minérios & Cristais HL',
            label: 'Pedra da Lua Pequena (moonstone)',
            defaultPoolId: 'veio_pedra_lua_peq',
            defaultLabel: 'Veio de Pedra da Lua',
            propAsset: '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C',
            itemId: 'moonstone',
            harvestMethod: 'spell_or_interact',
            requiredSpells: ['diffindo', 'confringo', 'depulso'],
            hitsRequired: 2,
            minYield: 2,
            maxYield: 4,
        },
        {
            id: 'moonstone_medium',
            category: 'Minérios & Cristais HL',
            label: 'Pedra da Lua Média (moonstone)',
            defaultPoolId: 'veio_pedra_lua_med',
            defaultLabel: 'Veio Médio de Pedra da Lua',
            propAsset: '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_M.BP_Moonstone_M_C',
            itemId: 'moonstone',
            harvestMethod: 'spell_or_interact',
            requiredSpells: ['diffindo', 'confringo', 'depulso'],
            hitsRequired: 2,
            minYield: 3,
            maxYield: 6,
        },
        {
            id: 'moonstone_large',
            category: 'Minérios & Cristais HL',
            label: 'Pedra da Lua Grande (moonstone)',
            defaultPoolId: 'veio_pedra_lua_gr',
            defaultLabel: 'Grande Afloramento de Pedra da Lua',
            propAsset: '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_L.BP_Moonstone_L_C',
            itemId: 'moonstone',
            harvestMethod: 'spell_or_interact',
            requiredSpells: ['diffindo', 'confringo', 'bombarda'],
            hitsRequired: 3,
            minYield: 5,
            maxYield: 8,
        },
        // Herbologia & Ingredientes Nativos (Blueprints Forageables oficiais + hmp-inventory)
        {
            id: 'horklump_juice',
            category: 'Herbologia & Ingredientes HL',
            label: 'Fungo Horklump (horklump_juice)',
            defaultPoolId: 'colheita_horklump',
            defaultLabel: 'Colônia de Horklumps',
            propAsset: '/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_Horklump.BP_Horklump_C',
            itemId: 'horklump_juice',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 3,
        },
        {
            id: 'lacewing_flies',
            category: 'Herbologia & Ingredientes HL',
            label: 'Arbusto de Moscas-Crisopas (lacewing_flies)',
            defaultPoolId: 'colheita_moscas_crisopas',
            defaultLabel: 'Ninho de Moscas-Crisopas',
            propAsset: '/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_LacewingFly.BP_LacewingFly_C',
            itemId: 'lacewing_flies',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 3,
        },
        {
            id: 'ashwinder_eggs',
            category: 'Herbologia & Ingredientes HL',
            label: 'Ovos de Cinzal (ashwinder_eggs)',
            defaultPoolId: 'ninho_ashwinder',
            defaultLabel: 'Ninho de Ovos de Cinzal',
            propAsset: '/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_AshwinderEgg_Nest.BP_AshwinderEgg_Nest_C',
            itemId: 'ashwinder_eggs',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 2,
        },
        {
            id: 'leech_juice',
            category: 'Herbologia & Ingredientes HL',
            label: 'Suco de Sanguessuga (leech_juice)',
            defaultPoolId: 'ponto_sanguessuga',
            defaultLabel: 'Banco de Sanguessugas',
            propAsset: '/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_LeechForagable.BP_LeechForagable_C',
            itemId: 'leech_juice',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 3,
        },
        {
            id: 'mallowsweet',
            category: 'Herbologia & Ingredientes HL',
            label: 'Malva-Doce (mallowsweet)',
            defaultPoolId: 'canteiro_malva_doce',
            defaultLabel: 'Arbusto de Malva-Doce',
            propAsset: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_DriedHerbs1.SM_HW_PC_PotionsIngredient_DriedHerbs1',
            itemId: 'mallowsweet',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 2,
        },
        {
            id: 'fertiliser',
            category: 'Herbologia & Ingredientes HL',
            label: 'Fertilizante de Estrume Lunar (fertiliser)',
            defaultPoolId: 'deposito_fertilizante',
            defaultLabel: 'Depósito de Fertilizante',
            propAsset: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Leaves.SM_HW_PC_PotionsIngredient_Leaves',
            itemId: 'fertiliser',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 3,
        },
        // Plantas de Combate Colhíveis HL
        {
            id: 'chomping_cabbage',
            category: 'Plantas de Combate HL',
            label: 'Repolho Glutão Chinês (chomping_cabbage)',
            defaultPoolId: 'canteiro_repolho',
            defaultLabel: 'Canteiro de Repolho Glutão',
            propAsset: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Plants1.SM_HW_PC_PotionsIngredient_Plants1',
            itemId: 'chomping_cabbage',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 2,
        },
        {
            id: 'mandrake',
            category: 'Plantas de Combate HL',
            label: 'Mandrágora (mandrake)',
            defaultPoolId: 'canteiro_mandragora',
            defaultLabel: 'Canteiro de Mandrágora',
            propAsset: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Plants2.SM_HW_PC_PotionsIngredient_Plants2',
            itemId: 'mandrake',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 2,
        },
        {
            id: 'venomous_tentacula',
            category: 'Plantas de Combate HL',
            label: 'Tentáculo Venenoso (venomous_tentacula)',
            defaultPoolId: 'canteiro_tentacula',
            defaultLabel: 'Canteiro de Tentáculo Venenoso',
            propAsset: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Plants3.SM_HW_PC_PotionsIngredient_Plants3',
            itemId: 'venomous_tentacula',
            harvestMethod: 'spell_or_interact',
            requiredSpells: ['diffindo', 'incendio'],
            hitsRequired: 2,
            minYield: 1,
            maxYield: 2,
        },
        // Suprimentos & Tesouros HL
        {
            id: 'wiggenweld_potion',
            category: 'Suprimentos & Poções HL',
            label: 'Suprimento Poção Wiggenweld (wiggenweld_potion)',
            defaultPoolId: 'suprimento_wiggenweld',
            defaultLabel: 'Baú de Poções Wiggenweld',
            propAsset: '/Game/Environment/Hogwarts/Meshes/Containers/Hogwarts/BP_Container_HW_Chest_A.BP_Container_HW_Chest_A_C',
            itemId: 'wiggenweld_potion',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 2,
        },
        {
            id: 'focus_potion',
            category: 'Suprimentos & Poções HL',
            label: 'Suprimento Poção do Foco (focus_potion)',
            defaultPoolId: 'suprimento_foco',
            defaultLabel: 'Baú de Poções do Foco',
            propAsset: '/Game/Environment/Hogwarts/Meshes/Containers/Hogwarts/BP_Container_HW_Chest_A.BP_Container_HW_Chest_A_C',
            itemId: 'focus_potion',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 1,
            maxYield: 1,
        },
        {
            id: 'galleons_cache',
            category: 'Suprimentos & Poções HL',
            label: 'Tesouro de Galeões (galleons)',
            defaultPoolId: 'tesouro_galeoes',
            defaultLabel: 'Caixa de Galeões',
            propAsset: '/Game/Gameplay/Blueprints/Universal/BP_LootDrop_Container.BP_LootDrop_Container_C',
            itemId: 'galleons',
            harvestMethod: 'interact',
            requiredSpells: [],
            hitsRequired: 1,
            minYield: 15,
            maxYield: 45,
        },
    ]);

    const WWISE_BANNER_PRESETS = Object.freeze([
        { id: 'UI_Location_Discover_Safe', label: 'Descoberta Serena (Santuário)' },
        { id: 'UI_Location_Discover_Caution', label: 'Descoberta Tensa (Cautela)' },
        { id: 'UI_Location_Discover_Danger', label: 'Descoberta Hostil (Perigo)' },
        { id: 'UI_Location_Discover_Dark', label: 'Descoberta Sombria (Letal)' },
        { id: 'COM_38_Chest_Appearing_Stinger', label: 'Acorde Místico (Stinger)' },
        { id: 'UI_Menu_Open', label: 'Sino Suave de Pergaminho' },
    ]);

    const api = Object.freeze({
        ZONE_TYPES,
        DANGER_PRESETS,
        HARVEST_METHODS,
        ACTIVE_TIMES,
        SPELL_CATEGORIES,
        HOUSE_SLUGS,
        DEFAULT_ZONE_RULES,
        DEFAULT_BANNER,
        ARCHETYPE_PRESETS,
        RESOURCE_PROP_PRESETS,
        WWISE_BANNER_PRESETS,
    });

    global.__viccsZonesConstants = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);

