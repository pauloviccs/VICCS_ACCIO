// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Colecionáveis, Desafios e Baús Idempotentes
// Arquivo: server/catalog.js
// Descrição: Catálogo das 5 categorias (collectibles, combat,
//            exploration, beasts, field_guide) e desafios por
//            categoria com ícones raw originais do Hogwarts Legacy.
// ═══════════════════════════════════════════════════════════════

'use strict';

const path = require('node:path');

const HL_ASSETS = 'fw://resources/viccs-ui/ui/assets/hl';
const HL_COL = `${HL_ASSETS}/collectibles`;
const HL_CHA = `${HL_ASSETS}/challenges`;
const HL_ICONS = `${HL_ASSETS}/icons`;

const REGION_ICON_MAP = Object.freeze({
    Hogwarts: `${HL_CHA}/UI_T_FGC_Pages_Hogwarts.png`,
    Hogsmeade: `${HL_CHA}/UI_T_FGC_Pages_Hogsmeade.png`,
    'Terras Altas': `${HL_CHA}/UI_T_FGC_Pages_Overland.png`,
});

const FIELD_GUIDE_PAGE_ENTRIES = Object.freeze([
    // Hogwarts — Revelio & Accio
    {
        key: 'fgpage:HW_GreatHall_Lectern',
        pageId: 'HW_GreatHall_Lectern',
        label: 'Púlpito do Salão Principal',
        method: 'revelio',
        region: 'Hogwarts',
        hint: 'Perto da mesa dos professores, onde o diretor conduz os anúncios.',
        icon: REGION_ICON_MAP.Hogwarts,
    },
    {
        key: 'fgpage:HW_GreatHall_Hourglasses',
        pageId: 'HW_GreatHall_Hourglasses',
        label: 'Ampulhetas das Casas',
        method: 'revelio',
        region: 'Hogwarts',
        hint: 'Observe as joias que medem os pontos no saguão de entrada.',
        icon: REGION_ICON_MAP.Hogwarts,
    },
    {
        key: 'fgpage:HW_Astronomy_Telescope',
        pageId: 'HW_Astronomy_Telescope',
        label: 'Telescópio da Torre de Astronomia',
        method: 'revelio',
        region: 'Hogwarts',
        hint: 'No ponto mais alto acessível da Ala de Astronomia.',
        icon: REGION_ICON_MAP.Hogwarts,
    },
    {
        key: 'fgpage:HW_Flying_ViaductPage',
        pageId: 'HW_Flying_ViaductPage',
        label: 'Página Voadora do Viaduto',
        method: 'accio',
        region: 'Hogwarts',
        hint: 'Uma página alada plana acima do pátio da ponte de pedra.',
        icon: REGION_ICON_MAP.Hogwarts,
    },
    {
        key: 'fgpage:HW_Flying_LibraryAtrium',
        pageId: 'HW_Flying_LibraryAtrium',
        label: 'Página Voadora da Biblioteca',
        method: 'accio',
        region: 'Hogwarts',
        hint: 'Pairando entre as galerias superiores e as estantes altas.',
        icon: REGION_ICON_MAP.Hogwarts,
    },
    {
        key: 'fgpage:HW_Flying_Greenhouse',
        pageId: 'HW_Flying_Greenhouse',
        label: 'Página Voadora das Estufas',
        method: 'accio',
        region: 'Hogwarts',
        hint: 'Sobrevoa a cúpula de vidro e os vasos centrais de Herbologia.',
        icon: REGION_ICON_MAP.Hogwarts,
    },
    // Hogsmeade — Revelio & Accio
    {
        key: 'fgpage:HM_ThreeBroomsticks',
        pageId: 'HM_ThreeBroomsticks',
        label: 'Taverna Três Vassouras',
        method: 'revelio',
        region: 'Hogsmeade',
        hint: 'A fachada movimentada onde bruxos buscam cerveja amanteigada.',
        icon: REGION_ICON_MAP.Hogsmeade,
    },
    {
        key: 'fgpage:HM_Honeydukes',
        pageId: 'HM_Honeydukes',
        label: 'Confeitaria Dedosdemel',
        method: 'revelio',
        region: 'Hogsmeade',
        hint: 'Próximo às vitrines doces na rua principal do vilarejo.',
        icon: REGION_ICON_MAP.Hogsmeade,
    },
    {
        key: 'fgpage:HM_Ollivanders',
        pageId: 'HM_Ollivanders',
        label: 'Loja de Varinhas Olivaras',
        method: 'revelio',
        region: 'Hogsmeade',
        hint: 'Diante da antiga placa que celebra o ofício das varinhas.',
        icon: REGION_ICON_MAP.Hogsmeade,
    },
    {
        key: 'fgpage:HM_Flying_TownSquare',
        pageId: 'HM_Flying_TownSquare',
        label: 'Página Voadora da Praça',
        method: 'accio',
        region: 'Hogsmeade',
        hint: 'Circula acima da fonte e dos telhados no centro de Hogsmeade.',
        icon: REGION_ICON_MAP.Hogsmeade,
    },
    {
        key: 'fgpage:HM_Flying_TomesAndScrolls',
        pageId: 'HM_Flying_TomesAndScrolls',
        label: 'Página Voadora de Tomos e Pergaminhos',
        method: 'accio',
        region: 'Hogsmeade',
        hint: 'Desliza rente ao telhado da livraria ao sul da praça.',
        icon: REGION_ICON_MAP.Hogsmeade,
    },
    {
        key: 'fgpage:HM_Flying_RiverBridge',
        pageId: 'HM_Flying_RiverBridge',
        label: 'Página Voadora da Ponte do Riacho',
        method: 'accio',
        region: 'Hogsmeade',
        hint: 'Sobrevoa a passagem de pedra que leva às trilhas externas.',
        icon: REGION_ICON_MAP.Hogsmeade,
    },
    // Terras Altas — Revelio & Accio
    {
        key: 'fgpage:OL_HogsmeadeValley_Ruins',
        pageId: 'OL_HogsmeadeValley_Ruins',
        label: 'Ruínas do Vale de Hogsmeade',
        method: 'revelio',
        region: 'Terras Altas',
        hint: 'Arcos antigos espalhados pelas colinas a leste do vilarejo.',
        icon: REGION_ICON_MAP['Terras Altas'],
    },
    {
        key: 'fgpage:OL_ForbiddenForest_Shrine',
        pageId: 'OL_ForbiddenForest_Shrine',
        label: 'Santuário da Floresta Proibida',
        method: 'revelio',
        region: 'Terras Altas',
        hint: 'Escondido entre árvores densas e névoa além da borda norte.',
        icon: REGION_ICON_MAP['Terras Altas'],
    },
    {
        key: 'fgpage:OL_SouthSeaBog_Cairn',
        pageId: 'OL_SouthSeaBog_Cairn',
        label: 'Marco do Pântano do Mar do Sul',
        method: 'revelio',
        region: 'Terras Altas',
        hint: 'Perto das tábuas submersas que cruzam a área alagadiça.',
        icon: REGION_ICON_MAP['Terras Altas'],
    },
    {
        key: 'fgpage:OL_Flying_NorthFordBog',
        pageId: 'OL_Flying_NorthFordBog',
        label: 'Página Voadora do Brejo Norte',
        method: 'accio',
        region: 'Terras Altas',
        hint: 'Flutua junto às pontes antigas no caminho até Pitt-Upon-Ford.',
        icon: REGION_ICON_MAP['Terras Altas'],
    },
    {
        key: 'fgpage:OL_Flying_Feldcroft',
        pageId: 'OL_Flying_Feldcroft',
        label: 'Página Voadora de Feldcroft',
        method: 'accio',
        region: 'Terras Altas',
        hint: 'Paira sobre os campos cultivados da vila ao sudoeste.',
        icon: REGION_ICON_MAP['Terras Altas'],
    },
    {
        key: 'fgpage:OL_Flying_CoastalCaverns',
        pageId: 'OL_Flying_CoastalCaverns',
        label: 'Página Voadora da Costa Poidsear',
        method: 'accio',
        region: 'Terras Altas',
        hint: 'Acompanha a brisa entre os penhascos próximos ao oceano.',
        icon: REGION_ICON_MAP['Terras Altas'],
    },
]);

const COMBAT_ENTRIES = Object.freeze([
    {
        key: 'Spider_Venomous',
        label: 'Aranha Venenosa',
        group: 'spiders',
        region: 'Terras Altas',
        hint: 'Costuma emboscar viajantes em bosques fechados e cavernas úmidas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_SpiderVenomous_Drawing.png`,
        matchIds: ['spider_venomous', 'spidervenomous'],
    },
    {
        key: 'Spider_Acromantula',
        label: 'Acromântula',
        group: 'spiders',
        region: 'Terras Altas',
        hint: 'Predadora colossal encontrada apenas nas profundezas da Floresta Proibida.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_SpiderAccromantula_Drawing.png`,
        matchIds: ['spider_acromantula', 'acromantula', 'spider_matriarch', 'spider_woodlouse_tank'],
    },
    {
        key: 'Wolf',
        label: 'Lobo Sombrio',
        group: 'wolves',
        region: 'Terras Altas',
        hint: 'Ronda clareiras e trilhas isoladas em matilhas ágeis.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_Wolf_Drawing.png`,
        matchIds: ['wolf', 'mongrel'],
    },
    {
        key: 'Dugbog_Marsh',
        label: 'Dugbog do Pântano',
        group: 'dugbogs',
        region: 'Terras Altas',
        hint: 'Fica camuflado em águas rasas e terrenos alagados.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_Dugbog_Marsh_Drawing.png`,
        matchIds: ['dugbog_marsh', 'dugbog_coast', 'dugbog_lake', 'dugbog'],
    },
    {
        key: 'Inferius',
        label: 'Inferius',
        group: 'inferius',
        region: 'Terras Altas',
        hint: 'Guarda ruínas antigas e covis sombrios; vulnerável ao fogo.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_Inferius_Drawing.png`,
        matchIds: ['inferius'],
    },
    {
        key: 'Troll_Forest',
        label: 'Trasgo da Floresta',
        group: 'trolls',
        region: 'Terras Altas',
        hint: 'Criatura pesada que patrulha morros rochosos e tocas distantes.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_Troll_Forest_Drawing.png`,
        matchIds: ['troll_forest', 'troll_mountain', 'troll_river', 'troll_armored', 'troll'],
    },
    {
        key: 'Goblin_Grunt',
        label: 'Goblin Batedor',
        group: 'goblins',
        region: 'Terras Altas',
        hint: 'Linha de frente dos acampamentos lealistas ao longo do vale.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_GoblinMeleeKL_Drawing.png`,
        matchIds: ['goblin_grunt', 'goblin_melee'],
    },
    {
        key: 'Goblin_Assassin',
        label: 'Goblin Assassino',
        group: 'goblins',
        region: 'Terras Altas',
        hint: 'Investe com lâminas rápidas para quebrar defesas descuidadas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_GoblinAssassin_Drawing.png`,
        matchIds: ['goblin_assassin'],
    },
    {
        key: 'Goblin_Sniper',
        label: 'Goblin Atirador',
        group: 'goblins',
        region: 'Terras Altas',
        hint: 'Prefere posições elevadas nos postos avançados de Ranrok.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_GoblinSniper_Drawing.png`,
        matchIds: ['goblin_sniper'],
    },
    {
        key: 'Goblin_Mage',
        label: 'Goblin Mago',
        group: 'goblins',
        region: 'Terras Altas',
        hint: 'Canaliza magia antiga avermelhada para apoiar grupos lealistas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_GoblinMageKL_Drawing.png`,
        matchIds: ['goblin_mage'],
    },
    {
        key: 'Goblin_Chieftain',
        label: 'Goblin Chefe',
        group: 'goblins',
        region: 'Terras Altas',
        hint: 'Comanda os acampamentos mais fortificados dos rebeldes.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_GoblinChieftainKL_Drawing.png`,
        matchIds: ['goblin_chieftain'],
    },
    {
        key: 'Poacher_Grunt',
        label: 'Caçador Furtivo',
        group: 'dark_wizards',
        region: 'Terras Altas',
        hint: 'Monta vigias próximos a tocas de feras mágicas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_DW_Poacher_GruntKL_Drawing.png`,
        matchIds: ['poacher_grunt', 'poacher_soldier', 'poacher_sniper', 'poacher_mage', 'poacher_tank', 'poacher_captain'],
    },
    {
        key: 'Extortionist_Mage',
        label: 'Bruxo de Rookwood',
        group: 'dark_wizards',
        region: 'Terras Altas',
        hint: 'Atua nas estradas e acampamentos afastados de Hogsmeade.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_DW_Extortionist_Mage_Drawing.png`,
        matchIds: ['extortionist_mage', 'extortionist_grunt', 'extortionist_soldier', 'thief_grunt', 'thief_soldier'],
    },
]);

const EXPLORATION_VEIN_ENTRIES = Object.freeze([
    {
        key: 'vein:moonstone',
        label: 'Veio de Pedra da Lua',
        itemId: 'moonstone',
        kind: 'resource',
        region: 'Terras Altas',
        hint: 'Brilho azulado visível em encostas rochosas e cavernas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_Moonstone_Drawing.png`,
    },
    {
        key: 'vein:horklump_juice',
        label: 'Colônia de Horklumps',
        itemId: 'horklump_juice',
        kind: 'resource',
        region: 'Terras Altas',
        hint: 'Cogumelos rosados que brotam perto de cavernas úmidas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_HorklumpJuice_Drawing.png`,
    },
    {
        key: 'vein:lacewing_flies',
        label: 'Ninho de Moscas-Crisopas',
        itemId: 'lacewing_flies',
        kind: 'resource',
        region: 'Terras Altas',
        hint: 'Enxames dourados junto a arbustos floridos nas trilhas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_LacewingFlies_Drawing.png`,
    },
    {
        key: 'vein:ashwinder_eggs',
        label: 'Ninho de Ovos de Cinzal',
        itemId: 'ashwinder_eggs',
        kind: 'resource',
        region: 'Terras Altas',
        hint: 'Fumos alaranjados próximos a pedras quentes e ruínas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_AshwinderEggs_Drawing.png`,
    },
    {
        key: 'vein:leech_juice',
        label: 'Banco de Sanguessugas',
        itemId: 'leech_juice',
        kind: 'resource',
        region: 'Terras Altas',
        hint: 'Encontrado nas margens lamacentas de lagos e brejos.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_LeechJuice_Drawing.png`,
    },
    {
        key: 'vein:mallowsweet',
        label: 'Arbusto de Malva-Doce',
        itemId: 'mallowsweet',
        kind: 'resource',
        region: 'Terras Altas',
        hint: 'Cresce em campos abertos próximos a povoados rurais.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_Mallowsweet_Drawing.png`,
    },
    {
        key: 'vein:chomping_cabbage',
        label: 'Canteiro de Repolho Glutão',
        itemId: 'chomping_cabbage',
        kind: 'resource',
        region: 'Hogwarts',
        hint: 'Cultivado em canteiros de Herbologia e estufas protegidas.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_ChompingCabbage_Plant_Drawing.png`,
    },
    {
        key: 'vein:mandrake',
        label: 'Canteiro de Mandrágora',
        itemId: 'mandrake',
        kind: 'resource',
        region: 'Hogwarts',
        hint: 'Raízes barulhentas mantidas em vasos nos jardins de estudo.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_Mandrake_Drawing.png`,
    },
    {
        key: 'vein:venomous_tentacula',
        label: 'Canteiro de Tentáculo Venenoso',
        itemId: 'venomous_tentacula',
        kind: 'resource',
        region: 'Hogwarts',
        hint: 'Espécie agressiva observada em bancadas fechadas de botânica.',
        method: null,
        icon: `${HL_COL}/UI_T_COL_VenomousTentacula_Drawing.png`,
    },
]);

const BEAST_ENTRIES = Object.freeze([
    { key: 'Niffler', label: 'Pelúcio (Niffler)', region: 'Terras Altas', hint: 'Atrai-se por objetos brilhantes em tocas próximas a riachos.', method: null, icon: `${HL_COL}/UI_T_COL_Niffler_Drawing.png` },
    { key: 'Puffskein', label: 'Pufoso (Puffskein)', region: 'Terras Altas', hint: 'Criatura dócil comum em clareiras tranquilas.', method: null, icon: `${HL_COL}/UI_T_COL_Puffskein_Drawing.png` },
    { key: 'Mooncalf', label: 'Bezerro Apaixonado (Mooncalf)', region: 'Terras Altas', hint: 'Surge principalmente sob o luar em campos silenciosos.', method: null, icon: `${HL_COL}/UI_T_COL_Mooncalf_Drawing.png` },
    { key: 'Kneazle', label: 'Amasso (Kneazle)', region: 'Terras Altas', hint: 'Felino astuto que vigia colinas gramadas e rochas.', method: null, icon: `${HL_COL}/UI_T_COL_Kneazle_Drawing.png` },
    { key: 'Jobberknoll', label: 'Jobberknoll', region: 'Terras Altas', hint: 'Ave azul silenciosa pousada em bosques arborizados.', method: null, icon: `${HL_COL}/UI_T_COL_Jobberknoll_Drawing.png` },
    { key: 'Diricawl', label: 'Diricawl', region: 'Terras Altas', hint: 'Desaparece em um estalo quando assustada em vales abertos.', method: null, icon: `${HL_COL}/UI_T_COL_Diricawl_Drawing.png` },
    { key: 'Fwooper', label: 'Fwooper', region: 'Terras Altas', hint: 'Pássaro vibrante que nidifica longe do movimento das vilas.', method: null, icon: `${HL_COL}/UI_T_COL_Fwooper_Drawing.png` },
    { key: 'GiantPurpleToad', label: 'Sapo Roxo Gigante', region: 'Terras Altas', hint: 'Habita áreas alagadas e margens sombrias de brejos.', method: null, icon: `${HL_COL}/UI_T_COL_GiantPurpleToad_Drawing.png` },
    { key: 'Hippogriff', label: 'Hipogrifo', region: 'Terras Altas', hint: 'Repousa em pastos elevados com ampla visão do horizonte.', method: null, icon: `${HL_COL}/UI_T_COL_Hippogriff_Drawing.png` },
    { key: 'Graphorn', label: 'Arpéu (Graphorn)', region: 'Terras Altas', hint: 'Enormes chifres vistos apenas em enclaves costeiros remotos.', method: null, icon: `${HL_COL}/UI_T_COL_Graphorn_Drawing.png` },
    { key: 'Thestral', label: 'Testrálio (Thestral)', region: 'Terras Altas', hint: 'Ronda clareiras enevoadas em áreas pantanosas e florestais.', method: null, icon: `${HL_COL}/UI_T_COL_Thestral_Drawing.png` },
    { key: 'Unicorn', label: 'Unicórnio', region: 'Terras Altas', hint: 'Avistado raramente no coração silencioso da Floresta Proibida.', method: null, icon: `${HL_COL}/UI_T_COL_Unicorn_Drawing.png` },
    { key: 'Phoenix', label: 'Fênix', region: 'Terras Altas', hint: 'Ave lendária ligada a cumes montanhosos e cavernas antigas.', method: null, icon: `${HL_COL}/UI_T_COL_Phoenix_Drawing.png` },
]);

const COLLECTIBLE_META_OVERRIDES = Object.freeze({
    demiguise_moon: { region: 'Hogwarts', hint: 'Estátua que só pode ser recolhida quando a noite cai.' },
    daedalian_key: { region: 'Hogwarts', hint: 'Zune pelos corredores até o armário da casa mais próximo.' },
    house_token: { region: 'Hogwarts', hint: 'Guardada dentro de armários trancados por chaves aladas.' },
    field_guide_page: { region: 'Hogwarts', hint: 'Pergaminho encantado revelado com magia de detecção.' },
    gobstone_set: { region: 'Hogwarts', hint: 'Esferas escondidas em pontos altos dos pátios escolares.' },
    astronomy_chart: { region: 'Terras Altas', hint: 'Registrada em mesas de observação quando as estrelas surgem.' },
    treasure_map: { region: 'Terras Altas', hint: 'Pista desenhada encontrada em acampamentos ou ruínas antigas.' },
    ancient_magic_trace: { region: 'Terras Altas', hint: 'Vestígios luminosos reunidos em locais de energia ancestral.' },
    landing_platform_crest: { region: 'Terras Altas', hint: 'Ativado ao pousar de vassoura sobre plataformas de pedra.' },
    merlin_trial_stone: { region: 'Terras Altas', hint: 'Relacionada aos círculos de pedra ativados com malva-doce.' },
    conjuration_recipe: { region: 'Terras Altas', hint: 'Projeto guardado em baús ornamentados de coleção.' },
    infamous_foe_trophy: { region: 'Terras Altas', hint: 'Conquistado ao vencer ameaças notórias do mapa.' },
    wand_handle_collectible: { region: 'Terras Altas', hint: 'Raro achado em cofres espalhados por castelo, vila e vales.' },
    dittany_leaves: { region: 'Hogwarts', hint: 'Erva comum cultivada em estufas e bancadas de Herbologia.' },
    fluxweed_stem: { region: 'Hogsmeade', hint: 'Encontrada em canteiros raros ou adquirida no vilarejo.' },
    knotgrass_sprig: { region: 'Hogsmeade', hint: 'Erva aromática presente em jardins e boticários.' },
    shrivelfig_fruit: { region: 'Hogsmeade', hint: 'Fruto cultivado em estufas e disponível em mercadores locais.' },
    leaping_toadstool_caps: { region: 'Terras Altas', hint: 'Crescem em florestas sombrias e entradas de cavernas.' },
    spider_fang: { region: 'Terras Altas', hint: 'Restos deixados por aranhas em bosques e covis.' },
    acromantula_venom: { region: 'Terras Altas', hint: 'Obtido de aranhas gigantes nas profundezas da floresta.' },
    troll_bogeys: { region: 'Terras Altas', hint: 'Ingrediente raro recolhido após confrontos com trasgos.' },
    dugbog_tongue: { region: 'Terras Altas', hint: 'Encontrado junto às criaturas anfíbias dos pântanos.' },
    mongrel_fur: { region: 'Terras Altas', hint: 'Deixado por matilhas selvagens nas trilhas externas.' },
    stench_of_the_dead: { region: 'Terras Altas', hint: 'Recolhido em ruínas vigiadas por Inferi.' },
    diricawl_feather: { region: 'Terras Altas', hint: 'Oferecido por Diricawls cuidados no vivário.' },
    fwooper_feather: { region: 'Terras Altas', hint: 'Pluma sonora recolhida de Fwoopers mansos.' },
    giant_purple_toad_warts: { region: 'Terras Altas', hint: 'Obtido ao cuidar de Sapos Roxos Gigantes.' },
    graphorn_horn: { region: 'Terras Altas', hint: 'Concedido por um Arpéu após ser resgatado.' },
    hippogriff_feather: { region: 'Terras Altas', hint: 'Pena trocada por Hipogrifos tratados com respeito.' },
    jobberknoll_feather: { region: 'Terras Altas', hint: 'Coletada de Jobberknolls em ambientes tranquilos.' },
    kneazle_fur: { region: 'Terras Altas', hint: 'Escovado de Amassos abrigados no vivário.' },
    mooncalf_fur: { region: 'Terras Altas', hint: 'Obtido de Bezerros Apaixonados ao anoitecer.' },
    niffler_fur: { region: 'Terras Altas', hint: 'Recolhido de Pelúcios dóceis nos viveiros.' },
    phoenix_feather: { region: 'Terras Altas', hint: 'Relíquia raríssima deixada apenas por uma Fênix.' },
    puffskein_fur: { region: 'Terras Altas', hint: 'Pelagem macia obtida de Pufosos calmos.' },
    thestral_hair: { region: 'Terras Altas', hint: 'Trocado por Testrálios sob seus cuidados.' },
    unicorn_hair: { region: 'Terras Altas', hint: 'Fio precioso recolhido de Unicórnios no vivário.' },
});

function getCollectibleMeta(name) {
    const clean = String(name || '').trim().toLowerCase();
    const override = COLLECTIBLE_META_OVERRIDES[clean];
    if (override) {
        return {
            region: override.region || 'Terras Altas',
            hint: override.hint || 'Explore o mundo bruxo para registrar esta entrada.',
            method: override.method || null,
        };
    }
    if (clean.includes('moonstone') || clean.includes('horklump') || clean.includes('lacewing') || clean.includes('ashwinder') || clean.includes('leech') || clean.includes('mallowsweet')) {
        return {
            region: 'Terras Altas',
            hint: 'Extraído em pontos naturais e trilhas abertas das Terras Altas.',
            method: null,
        };
    }
    if (clean.includes('mandrake') || clean.includes('cabbage') || clean.includes('tentacula')) {
        return {
            region: 'Hogwarts',
            hint: 'Cultivado nos canteiros protegidos de Herbologia.',
            method: null,
        };
    }
    return {
        region: 'Terras Altas',
        hint: 'Explore Hogwarts, Hogsmeade e as Terras Altas para descobrir.',
        method: null,
    };
}

function inferFieldGuideRegion(rawId) {
    const clean = String(rawId || '').trim().toLowerCase();
    if (!clean) return 'Terras Altas';
    if (
        clean.startsWith('hw_')
        || clean.startsWith('hog_')
        || clean.includes('hogwarts')
        || clean.includes('greathall')
        || clean.includes('great_hall')
        || clean.includes('library')
        || clean.includes('astronomy')
        || clean.includes('greenhouse')
        || clean.includes('courtyard')
        || clean.includes('viaduct')
        || clean.includes('clocktower')
        || clean.includes('dungeon')
        || clean.includes('belltower')
        || clean.includes('slytherin')
        || clean.includes('gryffindor')
        || clean.includes('ravenclaw')
        || clean.includes('hufflepuff')
    ) {
        return 'Hogwarts';
    }
    if (
        clean.startsWith('hm_')
        || clean.includes('hogsmeade')
        || clean.includes('threebroomsticks')
        || clean.includes('honeydukes')
        || clean.includes('ollivander')
        || clean.includes('zonko')
        || clean.includes('gladrags')
        || clean.includes('spintwitches')
        || clean.includes('hoghead')
        || clean.includes('hogshead')
        || clean.includes('tomes')
    ) {
        return 'Hogsmeade';
    }
    return 'Terras Altas';
}

function inferFieldGuideMethod(rawId) {
    const clean = String(rawId || '').trim().toLowerCase();
    if (!clean) return 'revelio';
    if (
        clean.includes('accio')
        || clean.includes('flying')
        || clean.includes('winged')
        || clean.includes('fly_')
        || clean.includes('soar')
    ) {
        return 'accio';
    }
    return 'revelio';
}

function inferFieldGuideIcon(rawId, prefix = 'fgpage', metadata = null) {
    if (prefix === 'fgcol') {
        const sub = String(metadata?.subcategory || metadata?.category || rawId || '').trim().toLowerCase();
        if (sub.includes('beast') || sub.includes('fera')) return `${HL_COL}/UI_T_Collections_Beasts.png`;
        if (sub.includes('enem') || sub.includes('combat') || sub.includes('foe')) return `${HL_COL}/UI_T_Collections_Enemies.png`;
        if (sub.includes('plant') || sub.includes('herb')) return `${HL_COL}/UI_T_Collections_Plants.png`;
        if (sub.includes('potion') || sub.includes('poc')) return `${HL_COL}/UI_T_Collections_Potions.png`;
        if (sub.includes('broom') || sub.includes('vassoura')) return `${HL_COL}/UI_T_Collections_Brooms.png`;
        if (sub.includes('conjuration') || sub.includes('conjur')) return `${HL_COL}/UI_T_Collections_Conjurations.png`;
        if (sub.includes('gear') || sub.includes('equip') || sub.includes('appear')) return `${HL_COL}/UI_T_Collections_Gear.png`;
        if (sub.includes('trait') || sub.includes('traco')) return `${HL_COL}/UI_T_Collections_Traits.png`;
        if (sub.includes('wand') || sub.includes('varinha')) return `${HL_COL}/UI_T_Collections_Wands.png`;
        if (sub.includes('poi') || sub.includes('point') || sub.includes('landmark') || sub.includes('lugar')) {
            return `${HL_COL}/UI_T_Collections_PointsOfInterest.png`;
        }
        return `${HL_COL}/UI_T_Collections_Generic.png`;
    }
    const region = inferFieldGuideRegion(rawId);
    return REGION_ICON_MAP[region] || `${HL_ICONS}/UI_T_PagesofAncientMagic.png`;
}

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
        const cleanKey = key.replace(/^chest:/, '');
        const region = (typeof raw === 'object' && raw.region)
            ? String(raw.region).trim()
            : inferFieldGuideRegion(cleanKey);
        out.push({
            key: entryKey,
            chestKey: cleanKey,
            label: (typeof raw === 'object' && raw.label) ? String(raw.label).trim() : `Baú Oficial (${cleanKey})`,
            kind: 'chest',
            region,
            hint: (typeof raw === 'object' && raw.hint)
                ? String(raw.hint).trim()
                : `Baú escondido na região de ${region}.`,
            method: null,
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
        .map((item) => {
            const key = String(item.name).trim();
            const meta = getCollectibleMeta(key);
            return {
                key,
                label: String(item.label || item.name).trim(),
                categoryLabel: String(item.category || 'Colecionáveis').trim(),
                rarity: String(item.rarity || 'common').trim().toLowerCase(),
                description: item.description ? String(item.description).trim() : null,
                region: meta.region,
                hint: meta.hint,
                method: meta.method,
                icon: String(item.icon || `${HL_COL}/UI_T_Collections_Forageables.png`).trim(),
            };
        });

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
    const fieldGuideEntries = FIELD_GUIDE_PAGE_ENTRIES.map((e) => ({ ...e }));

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
        {
            id: 'field_guide',
            label: 'Páginas do Guia',
            icon: `${HL_ICONS}/UI_T_PagesofAncientMagic.png`,
            entries: fieldGuideEntries,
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
    const fieldGuideByKey = new Map(fieldGuideEntries.map((e) => [e.key.toLowerCase(), e]));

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

    function resolveFieldGuideEntry(entryKeyOrPageId) {
        const clean = String(entryKeyOrPageId || '').trim().toLowerCase();
        if (!clean) return null;
        return fieldGuideByKey.get(clean) || fieldGuideByKey.get(`fgpage:${clean}`) || null;
    }

    return Object.freeze({
        categories,
        challenges,
        getCategory: (id) => categoryById.get(id) || null,
        resolveCombatEntryKey,
        resolveCollectibleKey,
        resolveExplorationVeinKey,
        resolveBeastKey,
        resolveFieldGuideEntry,
        getCollectibleMeta,
        inferFieldGuideRegion,
        inferFieldGuideMethod,
        inferFieldGuideIcon,
    });
}

module.exports = {
    buildCatalog,
    safeLoadHlCollectibles,
    getCollectibleMeta,
    inferFieldGuideRegion,
    inferFieldGuideMethod,
    inferFieldGuideIcon,
    FIELD_GUIDE_PAGE_ENTRIES,
    COMBAT_ENTRIES,
    EXPLORATION_VEIN_ENTRIES,
    BEAST_ENTRIES,
};
