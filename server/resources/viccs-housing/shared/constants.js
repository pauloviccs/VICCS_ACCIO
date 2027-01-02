// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Shared Constants & Contracts
// Arquivo: shared/constants.js
// Descrição: Contratos fechados compartilhados entre Servidor,
//            Cliente/UI, Catálogo, Economia e ACL do viccs-housing.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const RESOURCE_NAME = 'viccs-housing';
    const RESOURCE_VERSION = '1.0.0';
    const VIRTUAL_WORLD_BASE = 30000;

    const HOUSING_TIERS = Object.freeze({
        cottage_entry: Object.freeze({
            id: 'cottage_entry',
            label: 'Casa de Entrada',
            rooms: 'Sala e quarto',
            maxProps: 60,
            rentGalleons: 1500,
            buyGalleons: 18000,
            gridCols: 12,
            gridRows: 10,
            maxStorageSlots: 40,
            bounds: Object.freeze({ minX: -650, maxX: 650, minY: -550, maxY: 550, minZ: -50, maxZ: 480 }),
        }),
        hogsmeade_home: Object.freeze({
            id: 'hogsmeade_home',
            label: 'Casa em Hogsmeade',
            rooms: 'Sala, quarto e estudo',
            maxProps: 120,
            rentGalleons: 4500,
            buyGalleons: 55000,
            gridCols: 18,
            gridRows: 14,
            maxStorageSlots: 70,
            bounds: Object.freeze({ minX: -950, maxX: 950, minY: -750, maxY: 750, minZ: -50, maxZ: 560 }),
        }),
        manor_prestige: Object.freeze({
            id: 'manor_prestige',
            label: 'Mansão de Prestígio',
            rooms: 'Salão, quartos, escritório e oficina',
            maxProps: 220,
            rentGalleons: 12000,
            buyGalleons: 150000,
            gridCols: 24,
            gridRows: 20,
            maxStorageSlots: 100,
            bounds: Object.freeze({ minX: -1400, maxX: 1400, minY: -1150, maxY: 1150, minZ: -50, maxZ: 720 }),
        }),
    });

    const HOUSING_CATEGORIES = Object.freeze([
        Object.freeze({
            id: 'mobilia',
            label: 'Mobília',
            shortLabel: 'Mobília',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurniture.png',
            defaultFunctionalTag: 'storage',
            description: 'Armários, guarda-roupas, estantes estruturais e mobiliário principal.',
        }),
        Object.freeze({
            id: 'cadeiras',
            label: 'Cadeiras',
            shortLabel: 'Cadeiras',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurnitureChairs.png',
            defaultFunctionalTag: 'social',
            description: 'Poltronas, sofás, bancos e assentos para descanso e convivência.',
        }),
        Object.freeze({
            id: 'mesas',
            label: 'Mesas',
            shortLabel: 'Mesas',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurnitureTables.png',
            defaultFunctionalTag: 'study',
            description: 'Escrivaninhas, mesas de apoio, mesas de jantar e bancadas.',
        }),
        Object.freeze({
            id: 'camas',
            label: 'Camas',
            shortLabel: 'Camas',
            icon: 'fw://resources/viccs-builder/ui/assets/hl-props/UI_T_TransfigureBed3.png',
            defaultFunctionalTag: 'bed',
            description: 'Camas e leitos para recuperação de energia e mana dentro da moradia.',
        }),
        Object.freeze({
            id: 'estantes_livros',
            label: 'Estantes & Livros',
            shortLabel: 'Estantes',
            icon: 'fw://resources/viccs-builder/ui/assets/hl-props/UI_T_Sanc_Bookcase_01_Dwiz.png',
            defaultFunctionalTag: 'study',
            description: 'Estantes, pilhas de tomos, pergaminhos, lousas e itens de estudo.',
        }),
        Object.freeze({
            id: 'iluminacao',
            label: 'Iluminação',
            shortLabel: 'Iluminação',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancLights.png',
            defaultFunctionalTag: 'decor',
            description: 'Lustres, arandelas, braseiros, lanternas e velas decorativas.',
        }),
        Object.freeze({
            id: 'pocoes_alquimia',
            label: 'Poções & Alquimia',
            shortLabel: 'Poções',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_PotionsCategory.png',
            defaultFunctionalTag: 'crafting',
            description: 'Caldeirões, estações de poções, destiladores, almofarizes e ingredientes.',
        }),
        Object.freeze({
            id: 'plantas_herbologia',
            label: 'Plantas & Herbologia',
            shortLabel: 'Herbologia',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_HerbologyCategory.png',
            defaultFunctionalTag: 'decor',
            description: 'Vasos, palmeiras, topiárias, regadores e espécies botânicas.',
        }),
        Object.freeze({
            id: 'decoracao',
            label: 'Decoração',
            shortLabel: 'Decoração',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancDecorations.png',
            defaultFunctionalTag: 'decor',
            description: 'Globos, telescópios, relógios, urnas, vasos e ornamentos mágicos.',
        }),
        Object.freeze({
            id: 'tapetes_brasoes',
            label: 'Tapetes & Brasões',
            shortLabel: 'Tapetes',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFloorCoverings.png',
            defaultFunctionalTag: 'decor',
            description: 'Tapetes trançados, tapeçarias, cortinas e brasões de parede.',
        }),
        Object.freeze({
            id: 'baus_recipientes',
            label: 'Baús & Recipientes',
            shortLabel: 'Baús',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Chests.png',
            defaultFunctionalTag: 'storage',
            description: 'Baús encantados, caixas, cofres e pilhas de armazenamento.',
        }),
        Object.freeze({
            id: 'artes_trevas',
            label: 'Artes das Trevas',
            shortLabel: 'Trevas',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancStatues.png',
            defaultFunctionalTag: 'decor',
            description: 'Curiosidades macabras, máscaras, crânios e esqueletos ornamentais.',
        }),
        Object.freeze({
            id: 'quadribol_trofeus',
            label: 'Quadribol & Troféus',
            shortLabel: 'Quadribol',
            icon: 'fw://resources/viccs-builder/ui/assets/hl-props/UI_T_Gift_Trophy.png',
            defaultFunctionalTag: 'social',
            description: 'Taças, troféus, bolas, bastões e recordações de Quadribol.',
        }),
        Object.freeze({
            id: 'estruturas_arquitetura',
            label: 'Estruturas / Arquitetura',
            shortLabel: 'Estruturas',
            icon: 'fw://resources/viccs-builder/ui/assets/hl-props/UI_T_Sanc_Arch_01_Dwiz.png',
            defaultFunctionalTag: 'decor',
            description: 'Divisórias, corrimãos, mísulas, portões e peças arquitetônicas.',
        }),
        Object.freeze({
            id: 'natureza_pedras_arvores',
            label: 'Natureza / Pedras / Árvores',
            shortLabel: 'Natureza',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_BiomeGroundSurfaces.png',
            defaultFunctionalTag: 'decor',
            description: 'Pedras da lua, ninhos e elementos naturais de ambiente.',
        }),
    ]);

    const ADVANTAGE_CAPS = Object.freeze({
        bedManaRegenBonusPct: 15,
        studyXpBonusPct: 8,
        craftingSpeedBonusPct: 10,
        storageBonusSlots: 40,
        socialNeedsDecayReductionPct: 12,
    });

    const FUNCTIONAL_TAGS = Object.freeze({
        bed: Object.freeze({
            id: 'bed',
            label: 'Descanso',
            advantageLabel: 'Regeneração de mana',
            capKey: 'bedManaRegenBonusPct',
            capValue: ADVANTAGE_CAPS.bedManaRegenBonusPct,
            capDescription: 'Até +15% de regeneração de mana ao descansar na moradia.',
        }),
        study: Object.freeze({
            id: 'study',
            label: 'Estudo',
            advantageLabel: 'XP de estudo',
            capKey: 'studyXpBonusPct',
            capValue: ADVANTAGE_CAPS.studyXpBonusPct,
            capDescription: 'Até +8% de XP em atividades de estudo dentro da moradia.',
        }),
        crafting: Object.freeze({
            id: 'crafting',
            label: 'Ofício',
            advantageLabel: 'Velocidade de preparo',
            capKey: 'craftingSpeedBonusPct',
            capValue: ADVANTAGE_CAPS.craftingSpeedBonusPct,
            capDescription: 'Até +10% de velocidade de preparo em bancadas e caldeirões.',
        }),
        storage: Object.freeze({
            id: 'storage',
            label: 'Baú',
            advantageLabel: 'Espaço extra',
            capKey: 'storageBonusSlots',
            capValue: ADVANTAGE_CAPS.storageBonusSlots,
            capDescription: 'Até +40 compartimentos extras no armazenamento da moradia.',
        }),
        social: Object.freeze({
            id: 'social',
            label: 'Social',
            advantageLabel: 'Conforto social',
            capKey: 'socialNeedsDecayReductionPct',
            capValue: ADVANTAGE_CAPS.socialNeedsDecayReductionPct,
            capDescription: 'Até -12% na perda de conforto/necessidades ao receber visitas.',
        }),
        decor: Object.freeze({
            id: 'decor',
            label: 'Decor',
            advantageLabel: 'Somente prestígio visual',
            capKey: null,
            capValue: 0,
            capDescription: 'Sem bônus funcional; contribui apenas para harmonia e prestígio visual.',
        }),
    });

    const RARITIES = Object.freeze({
        common: Object.freeze({
            id: 'common',
            label: 'Comum · Loja',
            shortLabel: 'Comum',
            origin: 'shop',
            scoreWeight: 1.0,
            color: '#b8b0a0',
        }),
        uncommon: Object.freeze({
            id: 'uncommon',
            label: 'Incomum · Loja',
            shortLabel: 'Incomum',
            origin: 'shop',
            scoreWeight: 1.25,
            color: '#6fb87e',
        }),
        rare: Object.freeze({
            id: 'rare',
            label: 'Raro · Marcenaria',
            shortLabel: 'Raro',
            origin: 'crafting',
            scoreWeight: 1.6,
            color: '#6ba8e5',
        }),
        collectible: Object.freeze({
            id: 'collectible',
            label: 'Colecionável · Troca',
            shortLabel: 'Colecionável',
            origin: 'trade',
            scoreWeight: 1.9,
            color: '#d4a359',
        }),
        cosmetic: Object.freeze({
            id: 'cosmetic',
            label: 'Cosmético · Cristais',
            shortLabel: 'Cosmético',
            origin: 'cosmetic',
            scoreWeight: 1.15,
            color: '#4fc3c7',
            functionalAdvantageAllowed: false,
        }),
    });

    const ORIGINS = Object.freeze(['shop', 'crafting', 'trade', 'cosmetic']);

    const HOUSE_ACL_ROLES = Object.freeze({
        owner: Object.freeze({
            id: 'owner',
            label: 'Proprietário',
            permissions: Object.freeze(['enter', 'place', 'move', 'remove', 'buy', 'store', 'manageAcl', 'payRent', 'sellHouse']),
        }),
        decorator: Object.freeze({
            id: 'decorator',
            label: 'Decorador',
            permissions: Object.freeze(['enter', 'place', 'move', 'remove']),
        }),
        visitor: Object.freeze({
            id: 'visitor',
            label: 'Visitante',
            permissions: Object.freeze(['enter']),
        }),
    });

    const SCORE_RULES = Object.freeze({
        rarity: Object.freeze({
            common: 1.0,
            uncommon: 1.25,
            rare: 1.6,
            collectible: 1.9,
            cosmetic: 1.15,
        }),
        setBonus: Object.freeze({
            minPieces: 3,
            bonusPerPiece: 6,
            fullSetThreshold: 5,
            fullSetBonus: 25,
            maxTotalSetBonus: 120,
        }),
        harmony: Object.freeze({
            distinctCategoryBonus: 8,
            maxDistinctCategories: 10,
            lightingPairBonus: 12,
            focalPointBonus: 15,
        }),
        functional: Object.freeze({
            bed: 14,
            study: 12,
            crafting: 16,
            storage: 10,
            social: 9,
            decor: 0,
            maxFunctionalScore: 140,
        }),
        antiSpam: Object.freeze({
            samePropFreeCopies: 2,
            samePropDecayFactor: 0.45,
            samePropMinMultiplier: 0.1,
            sameCategorySoftCap: 8,
            sameCategoryDecayFactor: 0.75,
            sameCategoryMinMultiplier: 0.25,
        }),
    });

    const EXCLUDED_HOUSING_AREAS = Object.freeze({
        keywords: Object.freeze(['commonroom', 'common_room', 'common-room', 'salacomunal', 'dormitory', 'dormitorio', 'dorm', 'hogwarts', 'castle_interior', 'ft_hw_', 'sanctuary_hw']),
        reason: 'Dormitórios e salas comunais de Hogwarts não podem ser privatizados como moradia.',
        rules: Object.freeze([
            Object.freeze({ id: 'commonroom', match: 'commonroom', label: 'Salas Comunais de Hogwarts' }),
            Object.freeze({ id: 'dormitory', match: 'dormitory', label: 'Dormitórios de Hogwarts' }),
            Object.freeze({ id: 'hogwarts', match: 'hogwarts', label: 'Interiores do Castelo de Hogwarts' }),
            Object.freeze({ id: 'ft_hw_', match: 'ft_hw_', label: 'Regiões internas de Hogwarts (FT_HW_*)' }),
        ]),
    });

    const HOUSE_SETS = Object.freeze({
        library_scholar: Object.freeze({ id: 'library_scholar', label: 'Biblioteca do Erudito', theme: 'Estantes, livros, lousas e escrivaninhas' }),
        potions_atelier: Object.freeze({ id: 'potions_atelier', label: 'Ateliê de Poções', theme: 'Caldeirões, destiladores, frascos e ingredientes' }),
        herbology_conservatory: Object.freeze({ id: 'herbology_conservatory', label: 'Conservatório de Herbologia', theme: 'Vasos, plantas, topiárias e regadores' }),
        gryffindor_chamber: Object.freeze({ id: 'gryffindor_chamber', label: 'Aposento da Grifinória', theme: 'Mobília e estofados vermelhos e dourados' }),
        slytherin_chamber: Object.freeze({ id: 'slytherin_chamber', label: 'Aposento da Sonserina', theme: 'Mobília e estofados verde-esmeralda' }),
        ravenclaw_chamber: Object.freeze({ id: 'ravenclaw_chamber', label: 'Aposento da Corvinal', theme: 'Mobília e estofados azul e bronze' }),
        hufflepuff_chamber: Object.freeze({ id: 'hufflepuff_chamber', label: 'Aposento da Lufa-Lufa', theme: 'Mobília e estofados âmbar e carvalho' }),
        hogsmeade_cottage: Object.freeze({ id: 'hogsmeade_cottage', label: 'Chalé de Hogsmeade', theme: 'Mobília rústica e acolhedora da vila' }),
        carpentry_artisan: Object.freeze({ id: 'carpentry_artisan', label: 'Oficina de Marcenaria', theme: 'Móveis artesanais produzidos na Marcenaria' }),
        quidditch_lounge: Object.freeze({ id: 'quidditch_lounge', label: 'Salão de Quadribol', theme: 'Troféus, bolas e bastões de Quadribol' }),
        dark_curiosities: Object.freeze({ id: 'dark_curiosities', label: 'Gabinete de Curiosidades', theme: 'Máscaras, relíquias e peças sombrias' }),
        sanctuary_noble: Object.freeze({ id: 'sanctuary_noble', label: 'Santuário Nobre', theme: 'Peças ornamentais e colecionáveis de prestígio' }),
    });

    const DEFAULT_FALLBACK_ICON = 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Collections_Conjurations.png';

    function getHouseVirtualWorld(houseId) {
        const id = Number(houseId);
        if (!Number.isFinite(id) || id < 0) return VIRTUAL_WORLD_BASE;
        return VIRTUAL_WORLD_BASE + Math.floor(id);
    }

    function isExcludedHousingArea(areaOrId) {
        const hay = String(areaOrId || '').trim().toLowerCase();
        if (!hay) return false;
        return EXCLUDED_HOUSING_AREAS.keywords.some((kw) => hay.includes(kw));
    }

    const api = Object.freeze({
        RESOURCE_NAME,
        RESOURCE_VERSION,
        VIRTUAL_WORLD_BASE,
        HOUSING_TIERS,
        HOUSING_CATEGORIES,
        FUNCTIONAL_TAGS,
        RARITIES,
        ORIGINS,
        ADVANTAGE_CAPS,
        HOUSE_ACL_ROLES,
        SCORE_RULES,
        EXCLUDED_HOUSING_AREAS,
        HOUSE_SETS,
        DEFAULT_FALLBACK_ICON,
        getHouseVirtualWorld,
        isExcludedHousingArea,
    });

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global && typeof global === 'object') {
        global.VICCS_HOUSING_CONSTANTS = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
