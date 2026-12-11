// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Shared Constants & Catalog Presets
// Arquivo: shared/constants.js
// Descrição: Constantes, enums, personagens humanos HL verificados
//            e presets de animações em loop para o viccs-builder.
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-builder';
const RESOURCE_VERSION = '1.0.0';

const GIZMO_MODES = Object.freeze(['translate', 'rotate', 'scale']);
const GIZMO_SPACES = Object.freeze(['world', 'local']);

const NPC_ENGINE_TYPES = Object.freeze(['human', 'archetype', 'beast']);
const NPC_ROLES = Object.freeze([
    { id: 'generic', label: 'Cidadão / Figurante' },
    { id: 'professor', label: 'Professor(a) / Instrutor(a)' },
    { id: 'shopkeeper', label: 'Comerciante / Lojista' },
    { id: 'questgiver', label: 'Missões & Narrativa' },
    { id: 'guard', label: 'Guarda / Monitor / Auror' },
    { id: 'creature', label: 'Criatura / Fera Mágica' },
]);

const NPC_BEHAVIORS = Object.freeze([
    { id: 'idle', label: 'Parado (Idle)' },
    { id: 'wander', label: 'Vagar em Área (Wander)' },
    { id: 'patrol', label: 'Patrulha por Pontos (Patrol)' },
    { id: 'follow', label: 'Seguir Alvo (Follow)' },
]);

const NPC_GAITS = Object.freeze(['walk', 'jog', 'sprint']);
const NPC_DISPOSITIONS = Object.freeze(['friendly', 'hostile']);
const ANIM_MODES = Object.freeze(['loop', 'sequence', 'random', 'idleThenRandom']);

const REWARD_TYPES = Object.freeze([
    { id: 'item', label: 'Item no Inventário' },
    { id: 'galleons', label: 'Galeões (Economia)' },
    { id: 'spell', label: 'Ensinar Feitiço' },
    { id: 'housePoints', label: 'Pontos da Casa' },
    { id: 'flag', label: 'Definir Flag / Progresso' },
    { id: 'notify', label: 'Notificação Diegética' },
]);

const CONDITION_TYPES = Object.freeze([
    { id: 'notClaimed', label: 'Ainda não resgatado (único / cooldown)' },
    { id: 'house', label: 'Casa específica' },
    { id: 'group', label: 'Grupo / Cargo mínimo' },
    { id: 'hasItem', label: 'Possui Item no Inventário' },
    { id: 'hasSpell', label: 'Conhece Feitiço' },
    { id: 'minGalleons', label: 'Mínimo de Galeões' },
    { id: 'flag', label: 'Flag de Diálogo/Progresso' },
    { id: 'era', label: 'Era Histórica específica' },
]);

const HOUSES = Object.freeze(['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']);

const MAP_OPTIONS = Object.freeze([
    'Overland',
    'Hogwarts',
    'Hogsmeade',
    'Sil_LondonDungeon',
    'SANCTUARY_Hogwarts',
]);

// IDs verificados diretamente em Character.isAllowed no servidor ArcaneMP
const HUMAN_CHARACTER_CATALOG = Object.freeze([
    // Professores & Direção
    { id: 'EleazarFig', label: 'Prof. Eleazar Fig', group: 'Professores' },
    { id: 'MatildaWeasley', label: 'Profª. Matilda Weasley', group: 'Professores' },
    { id: 'DinahHecat', label: 'Profª. Dinah Hecat', group: 'Professores' },
    { id: 'AesopSharp', label: 'Prof. Aesop Sharp', group: 'Professores' },
    { id: 'MirabelGarlick', label: 'Profª. Mirabel Garlick', group: 'Professores' },
    { id: 'AbrahamRonen', label: 'Prof. Abraham Ronen', group: 'Professores' },
    { id: 'MudiwaOnai', label: 'Profª. Mudiwa Onai', group: 'Professores' },
    { id: 'SatyavatiShah', label: 'Profª. Satyavati Shah', group: 'Professores' },
    { id: 'CuthbertBinns', label: 'Prof. Cuthbert Binns', group: 'Professores' },
    { id: 'ChiyoKogawa', label: 'Profª. Chiyo Kogawa', group: 'Professores' },
    { id: 'BaiHowin', label: 'Profª. Bai Howin', group: 'Professores' },
    { id: 'PhineasBlack', label: 'Diretor Phineas Nigellus Black', group: 'Professores' },
    { id: 'NoreenBlainey', label: 'Enfermeira Noreen Blainey', group: 'Professores' },
    { id: 'AgnesScriven', label: 'Agnes Scriven', group: 'Professores' },
    { id: 'GladwinMoon', label: 'Gladwin Moon (Zelador)', group: 'Professores' },

    // Alunos & Monitores
    { id: 'SebastianSallow', label: 'Sebastian Sallow', group: 'Alunos' },
    { id: 'OminisGaunt', label: 'Ominis Gaunt', group: 'Alunos' },
    { id: 'NatsaiOnai', label: 'Natsai Onai', group: 'Alunos' },
    { id: 'PoppySweeting', label: 'Poppy Sweeting', group: 'Alunos' },
    { id: 'AmitKakkar', label: 'Amit Kakkar', group: 'Alunos' },
    { id: 'GarrethWeasley', label: 'Garreth Weasley', group: 'Alunos' },
    { id: 'ImeldaReyes', label: 'Imelda Reyes', group: 'Alunos' },
    { id: 'LeanderPrewett', label: 'Leander Prewett', group: 'Alunos' },
    { id: 'NellieOggspire', label: 'Nellie Oggspire', group: 'Alunos' },
    { id: 'LucanBrattleby', label: 'Lucan Brattleby', group: 'Alunos' },
    { id: 'EverettClopton', label: 'Everett Clopton', group: 'Alunos' },
    { id: 'SamanthaDale', label: 'Samantha Dale', group: 'Alunos' },
    { id: 'AdelaideOakes', label: 'Adelaide Oakes', group: 'Alunos' },
    { id: 'CressidaBlume', label: 'Cressida Blume', group: 'Alunos' },
    { id: 'LenoraAbbott', label: 'Lenora Abbott', group: 'Alunos' },
    { id: 'SophroniaFranklin', label: 'Sophronia Franklin', group: 'Alunos' },
    { id: 'ZenobiaNoke', label: 'Zenobia Noke', group: 'Alunos' },
    { id: 'DuncanHobhouse', label: 'Duncan Hobhouse', group: 'Alunos' },
    { id: 'NeridaRoberts', label: 'Nerida Roberts', group: 'Alunos' },
    { id: 'GracePinchSmedley', label: 'Grace Pinch-Smedley', group: 'Alunos' },
    { id: 'AstoriaCrickett', label: 'Astoria Crickett', group: 'Alunos' },
    { id: 'ArthurPlummly', label: 'Arthur Plummly', group: 'Alunos' },
    { id: 'CharlotteMorrison', label: 'Charlotte Morrison', group: 'Alunos' },
    { id: 'MahendraPehlwaan', label: 'Mahendra Pehlwaan', group: 'Alunos' },
    { id: 'AnneSallow', label: 'Anne Sallow', group: 'Alunos' },
    { id: 'GenericGryffindorPrefectBoy', label: 'Monitor da Grifinória (M)', group: 'Monitores' },
    { id: 'GenericGryffindorPrefectGirl', label: 'Monitora da Grifinória (F)', group: 'Monitores' },
    { id: 'GenericSlytherinPrefectBoy', label: 'Monitor da Sonserina (M)', group: 'Monitores' },
    { id: 'GenericSlytherinPrefectGirl', label: 'Monitora da Sonserina (F)', group: 'Monitores' },
    { id: 'GenericRavenclawPrefectBoy', label: 'Monitor da Corvinal (M)', group: 'Monitores' },
    { id: 'GenericRavenclawPrefectGirl', label: 'Monitora da Corvinal (F)', group: 'Monitores' },
    { id: 'GenericHufflepuffPrefectBoy', label: 'Monitor da Lufa-Lufa (M)', group: 'Monitores' },
    { id: 'GenericHufflepuffPrefectGirl', label: 'Monitora da Lufa-Lufa (F)', group: 'Monitores' },

    // Comerciantes & Vila (Hogsmeade / Vale)
    { id: 'GerboldOllivander', label: 'Gerbold Olivaras (Varinhas)', group: 'Comerciantes' },
    { id: 'Sirona', label: 'Sirona Ryan (Três Vassouras)', group: 'Comerciantes' },
    { id: 'AlbieWeekes', label: 'Albie Weekes (Spintwitches)', group: 'Comerciantes' },
    { id: 'AugustusHill', label: 'Augustus Hill (Trapos & Roupas)', group: 'Comerciantes' },
    { id: 'ThomasBrown', label: 'Thomas Brown (Tomos & Pergaminhos)', group: 'Comerciantes' },
    { id: 'ParryPippin', label: 'Parry Pippin (Alternativo)', group: 'Comerciantes' },
    { id: 'PercivalPippin', label: 'J. Pippin (Poções)', group: 'Comerciantes' },
    { id: 'ClaireBeaumont', label: 'Claire Beaumont', group: 'Comerciantes' },
    { id: 'LeopoldBabcocke', label: 'Leopold Babcocke', group: 'Comerciantes' },
    { id: 'IndiraChoudhary', label: 'Indira Choudhary', group: 'Comerciantes' },
    { id: 'JalalSehmi', label: 'Jalal Sehmi', group: 'Comerciantes' },
    { id: 'BernardNdiaye', label: 'Bernard Ndiaye', group: 'Comerciantes' },
    { id: 'TimothyTeasdale', label: 'Timothy Teasdale', group: 'Comerciantes' },
    { id: 'CrispinDunne', label: 'Crispin Dunne', group: 'Comerciantes' },
    { id: 'VENDORCauldronShop', label: 'Lojista de Caldeirões', group: 'Comerciantes' },
    { id: 'VENDORJokeShop', label: 'Lojista da Zonko', group: 'Comerciantes' },
    { id: 'VENDORMusicShop', label: 'Lojista de Música', group: 'Comerciantes' },
    { id: 'VENDORQuillShop', label: 'Lojista de Penas', group: 'Comerciantes' },
    { id: 'VENDORSecondHandShop1', label: 'Lojista de Usados', group: 'Comerciantes' },
    { id: 'VENDORTeaShop', label: 'Lojista da Casa de Chá', group: 'Comerciantes' },

    // Fantasmas, Elfos, Goblins & Especiais do Castelo
    { id: 'NearlyHeadlessNick', label: 'Nick Quase-Sem-Cabeça', group: 'Fantasmas & Especiais' },
    { id: 'BloodyBaron', label: 'Barão Sangrento', group: 'Fantasmas & Especiais' },
    { id: 'FatFriar', label: 'Frei Gorducho', group: 'Fantasmas & Especiais' },
    { id: 'HelenaRavenclaw', label: 'Helena Ravenclaw (Dama Cinzenta)', group: 'Fantasmas & Especiais' },
    { id: 'Deek', label: 'Deek (Elfo Doméstico)', group: 'Fantasmas & Especiais' },
    { id: 'Scrope', label: 'Scrope (Elfo Doméstico)', group: 'Fantasmas & Especiais' },
    { id: 'SortingHat', label: 'Chapéu Seletor', group: 'Fantasmas & Especiais' },
    { id: 'Howler', label: 'Berrador (Carta)', group: 'Fantasmas & Especiais' },
    { id: 'Lodgok', label: 'Lodgok (Goblin)', group: 'Fantasmas & Especiais' },
    { id: 'Arn', label: 'Arn (Goblin Pintor)', group: 'Fantasmas & Especiais' },

    // Autoridades, Bruxos & Multidão HL
    { id: 'RuthSinger', label: 'Oficial Ruth Singer (Ministério)', group: 'Autoridades' },
    { id: 'HectorFawley', label: 'Hector Fawley', group: 'Autoridades' },
    { id: 'GeorgeOsric', label: 'George Osric (Ministério)', group: 'Autoridades' },
    { id: 'NiamhFitzgerald', label: 'Diretora Niamh Fitzgerald', group: 'Autoridades' },
    { id: 'IgnatiaFlooTravel', label: 'Ignatia Wildsmith (Chamas de Flu)', group: 'Autoridades' },
    { id: 'NoraTreadwell', label: 'Nora Treadwell', group: 'Habitantes' },
    { id: 'PriyaTreadwell', label: 'Priya Treadwell', group: 'Habitantes' },
    { id: 'RowlandOakes', label: 'Rowland Oakes', group: 'Habitantes' },
    { id: 'SolomonSallow', label: 'Solomon Sallow', group: 'Habitantes' },
    { id: 'CassandraMason', label: 'Cassandra Mason', group: 'Habitantes' },
    { id: 'T2AuthorityMale1', label: 'Autoridade Masculina 1', group: 'Multidão HL' },
    { id: 'T2AuthorityMale2', label: 'Autoridade Masculina 2', group: 'Multidão HL' },
    { id: 'T2AuthorityFemale1', label: 'Autoridade Feminina 1', group: 'Multidão HL' },
    { id: 'T2AuthorityFemale2', label: 'Autoridade Feminina 2', group: 'Multidão HL' },
    { id: 'T3TownspersonMale1', label: 'Cidadão Hogsmeade (M1)', group: 'Multidão HL' },
    { id: 'T3TownspersonFemale1', label: 'Cidadã Hogsmeade (F1)', group: 'Multidão HL' },
    { id: 'T3StudentMale1', label: 'Estudante Hogwarts (M1)', group: 'Multidão HL' },
    { id: 'T3StudentFemale1', label: 'Estudante Hogwarts (F1)', group: 'Multidão HL' },
    { id: 'T3WorkerMale1', label: 'Trabalhador do Vale (M1)', group: 'Multidão HL' },
]);

// Arquétipos oficiais completos (hmp-npcs / NPC.create)
const ARCHETYPE_NPC_CATALOG = Object.freeze([
    { id: 'Goblin_Grunt', label: 'Goblin Batedor (Corpo a Corpo)', group: 'Goblins' },
    { id: 'Goblin_Assassin', label: 'Goblin Assassino', group: 'Goblins' },
    { id: 'Goblin_Sniper', label: 'Goblin Atirador (Besta)', group: 'Goblins' },
    { id: 'Goblin_Mage', label: 'Goblin Mago', group: 'Goblins' },
    { id: 'Goblin_Chieftain', label: 'Goblin Chefe (Pesado)', group: 'Goblins' },
    { id: 'Poacher_Grunt', label: 'Caçador Furtivo', group: 'Caçadores Furtivos' },
    { id: 'Poacher_Captain', label: 'Capitão dos Caçadores', group: 'Caçadores Furtivos' },
    { id: 'Poacher_Mage', label: 'Caçador Furtivo Mago', group: 'Caçadores Furtivos' },
    { id: 'Poacher_Sniper', label: 'Caçador Furtivo Atirador', group: 'Caçadores Furtivos' },
    { id: 'Poacher_Soldier', label: 'Soldado dos Caçadores', group: 'Caçadores Furtivos' },
    { id: 'Poacher_Tank', label: 'Caçador Furtivo Tanque', group: 'Caçadores Furtivos' },
    { id: 'Extortionist_Grunt', label: 'Extorsionário de Rookwood', group: 'Bruxos das Trevas' },
    { id: 'Extortionist_Mage', label: 'Mago Extorsionário de Rookwood', group: 'Bruxos das Trevas' },
    { id: 'Extortionist_Soldier', label: 'Soldado Extorsionário de Rookwood', group: 'Bruxos das Trevas' },
    { id: 'Thief_Grunt', label: 'Ladrão de Rookwood', group: 'Bruxos das Trevas' },
    { id: 'Thief_Soldier', label: 'Soldado Ladrão de Rookwood', group: 'Bruxos das Trevas' },
    { id: 'Wolf', label: 'Lobo Selvagem', group: 'Criaturas Hostis' },
    { id: 'Troll_Forest', label: 'Trasgo da Floresta (~1100 PV)', group: 'Criaturas Hostis' },
    { id: 'Spider_Venomous', label: 'Aranha Venenosa', group: 'Criaturas Hostis' },
    { id: 'Dugbog_Marsh', label: 'Dugbog do Pântano', group: 'Criaturas Hostis' },
    { id: 'Inferius', label: 'Inferius (Morto-Vivo)', group: 'Criaturas Hostis' },
    { id: 'Mannequin', label: 'Manequim Animado', group: 'Guardiões & Estatutos' },
    { id: 'TombProtector_Grunt', label: 'Guardião da Tumba (Armadura)', group: 'Guardiões & Estatutos' },
    { id: 'Dragon_GreenWelsh', label: 'Dragão Verde Galês (Chefe)', group: 'Chefes & Vilões' },
    { id: 'Ranrak', label: 'Ranrok (Chefe Goblin)', group: 'Chefes & Vilões' },
    { id: 'Boss_Rookwood', label: 'Victor Rookwood (Chefe)', group: 'Chefes & Vilões' },
    { id: 'Boss_Harlow', label: 'Theophilus Harlow (Chefe)', group: 'Chefes & Vilões' },
    { id: 'Boss_Cassandra', label: 'Cassandra Mason (Chefe)', group: 'Chefes & Vilões' },
    { id: 'Boss_Solomon', label: 'Solomon Sallow (Chefe)', group: 'Chefes & Vilões' },
    { id: 'Death', label: 'Morte (Chefe Final)', group: 'Chefes & Vilões' },
    { id: 'DeathMinion', label: 'Lacaio da Morte', group: 'Chefes & Vilões' },
    { id: 'DeathlyDreamer', label: 'Sonhador Mortal (Aliado)', group: 'Especiais' },
    { id: 'DeathlyNightmare', label: 'Pesadelo Mortal', group: 'Especiais' },
    { id: 'IslaMacFusty', label: 'Isla MacFusty (História)', group: 'Especiais' },
    { id: 'ChompingCabbage', label: 'Repolho Glutão Chinês (Planta)', group: 'Plantas Mágicas' },
    { id: 'VenomousTentacula', label: 'Tentácula Venenosa (Planta)', group: 'Plantas Mágicas' },
    { id: 'LeapingToadstool', label: 'Cogumelo Saltador (Planta)', group: 'Plantas Mágicas' },
    { id: 'Mandrake', label: 'Mandrágora (Inerte)', group: 'Plantas Mágicas' },
    { id: 'Flitterbloom', label: 'Flor Voadora (Inerte)', group: 'Plantas Mágicas' },
]);

// Feras mágicas oficiais do Hogwarts Legacy (Beast.create / BeastSpecies)
const BEAST_CATALOG = Object.freeze([
    { id: 'Hippogriff', label: 'Hipogrifo', group: 'Montarias & Alados' },
    { id: 'HippogriffOffspring', label: 'Filhote de Hipogrifo', group: 'Filhotes' },
    { id: 'Thestral', label: 'Testrálio', group: 'Montarias & Alados' },
    { id: 'ThestralOffspring', label: 'Filhote de Testrálio', group: 'Filhotes' },
    { id: 'Phoenix', label: 'Fênix', group: 'Lendárias' },
    { id: 'Unicorn', label: 'Unicórnio', group: 'Lendárias' },
    { id: 'UnicornOffspring', label: 'Filhote de Unicórnio', group: 'Filhotes' },
    { id: 'Graphorn', label: 'Arpéu (Graphorn)', group: 'Montarias & Alados' },
    { id: 'GraphornOffspring', label: 'Filhote de Arpéu', group: 'Filhotes' },
    { id: 'Niffler', label: 'Pelúcio (Niffler)', group: 'Feras Mágicas' },
    { id: 'NifflerOffspring', label: 'Filhote de Pelúcio', group: 'Filhotes' },
    { id: 'Kneazle', label: 'Amasso (Kneazle)', group: 'Feras Mágicas' },
    { id: 'KneazleOffspring', label: 'Filhote de Amasso', group: 'Filhotes' },
    { id: 'Mooncalf', label: 'Bezerro Apaixonado (Mooncalf)', group: 'Feras Mágicas' },
    { id: 'MooncalfOffspring', label: 'Filhote de Mooncalf', group: 'Filhotes' },
    { id: 'Puffskein', label: 'Pufoso (Puffskein)', group: 'Feras Mágicas' },
    { id: 'PuffskeinOffspring', label: 'Filhote de Pufoso', group: 'Filhotes' },
    { id: 'Diricawl', label: 'Diricawl', group: 'Aves Mágicas' },
    { id: 'DiricawlOffspring', label: 'Filhote de Diricawl', group: 'Filhotes' },
    { id: 'Fwooper', label: 'Fwooper (Passarinho)', group: 'Aves Mágicas' },
    { id: 'FwooperOffspring', label: 'Filhote de Fwooper', group: 'Filhotes' },
    { id: 'Jobberknoll', label: 'Jobberknoll', group: 'Aves Mágicas' },
    { id: 'JobberknollOffspring', label: 'Filhote de Jobberknoll', group: 'Filhotes' },
    { id: 'GiantPurpleToad', label: 'Sapo Roxo Gigante', group: 'Feras Mágicas' },
    { id: 'GiantPurpleToadOffspring', label: 'Filhote de Sapo Roxo', group: 'Filhotes' },
]);

// Clipes verificados de /Game/Animation/Human (emote_assets.json)
const CURATED_NPC_ANIMATIONS = Object.freeze([
    {
        id: 'idle_hands_back',
        label: 'Parado · Mãos nas Costas',
        category: 'Idles Gerais',
        clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsBack/Idles/HU_YM_CONV_HndsBack_Idle_anm.HU_YM_CONV_HndsBack_Idle_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'idle_hands_clasp',
        label: 'Parado · Mãos Unidas à Frente',
        category: 'Idles Gerais',
        clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsClasp/Idles/HU_YM_CONV_HndsClasp_Idle_anm.HU_YM_CONV_HndsClasp_Idle_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'idle_hands_fold',
        label: 'Parado · Braços Cruzados',
        category: 'Idles Gerais',
        clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsFold/Idles/HU_CONV_HndsFold_Idle_anm.HU_CONV_HndsFold_Idle_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'idle_hands_hips',
        label: 'Parado · Mãos na Cintura',
        category: 'Idles Gerais',
        clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsHips/Idles/HU_CONV_HndsHips_Idle_anm.HU_CONV_HndsHips_Idle_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'idle_hands_down',
        label: 'Parado · Postura Relaxada',
        category: 'Idles Gerais',
        clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsDown/Idles/HU_CONV_HndsDown02_Idle_anm.HU_CONV_HndsDown02_Idle_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'idle_prof_look',
        label: 'Professor · Observar ao Redor',
        category: 'Professores',
        clip: '/Game/Animation/Human/Adult/Adult_M/Professors/Fig/Fig_BM_Idle_Loop_LookAround_anm.Fig_BM_Idle_Loop_LookAround_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'idle_prof_f_look',
        label: 'Professora · Postura Atenta',
        category: 'Professores',
        clip: '/Game/Animation/Human/Adult/Adult_F/Professor_F/AdF_BM_Idle_Loop_LookAhead_anm.AdF_BM_Idle_Loop_LookAhead_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'idle_prof_brush',
        label: 'Professor(a) · Ajeitar Vestes',
        category: 'Professores',
        clip: '/Game/Animation/Human/Adult/Adult_F/Professor_F/AdF_BM_Idle_Loop_BrushShoulder_anm.AdF_BM_Idle_Loop_BrushShoulder_anm',
        loop: false,
        durationMs: 3600,
    },
    {
        id: 'idle_ruth_anxious',
        label: 'Autoridade · Postura Alerta',
        category: 'Autoridades',
        clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/RuthSinger/ActiveAnxious/Idle/Hu_AF_CONV_RuthSinger_Idle_anm.Hu_AF_CONV_RuthSinger_Idle_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'idle_sit_bench',
        label: 'Sentado em Banco/Mesa',
        category: 'Sentado',
        clip: '/Game/Animation/Human/Hu_Cart_Bench_Idle_Cntr_anm.Hu_Cart_Bench_Idle_Cntr_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'gesture_think',
        label: 'Gesto · Pensativo',
        category: 'Gestos & Diálogo',
        clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsDown/Layered_Animation/Think/HU_YM_HndsDown_Think_HighInt_V01_anm.HU_YM_HndsDown_Think_HighInt_V01_anm',
        loop: false,
        durationMs: 3200,
    },
    {
        id: 'gesture_greet_wave',
        label: 'Saudação · Acenar Boas-Vindas',
        category: 'Gestos & Diálogo',
        clip: '/Game/Animation/Human/Hu_BM_AncMag_Wave_anm.Hu_BM_AncMag_Wave_anm',
        loop: false,
        durationMs: 2800,
    },
    {
        id: 'gesture_greet_ronen',
        label: 'Saudação · Aceno Cortês',
        category: 'Gestos & Diálogo',
        clip: '/Game/Animation/Human/Hu_Gesture_Walk_HandWave_LftHnd_anm.Hu_Gesture_Walk_HandWave_LftHnd_anm',
        loop: false,
        durationMs: 2800,
    },
    {
        id: 'gesture_speak_casual',
        label: 'Diálogo · Falar / Gesticular',
        category: 'Gestos & Diálogo',
        clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsDown/Idles/HU_CONV_STND_HndsDown_Speak_Idle_anm.HU_CONV_STND_HndsDown_Speak_Idle_anm',
        loop: true,
        durationMs: 3600,
    },
    {
        id: 'gesture_talk_fig',
        label: 'Diálogo · Conversa Expressiva',
        category: 'Gestos & Diálogo',
        clip: '/Game/Animation/Human/Adult/Adult_M/Professors/Fig/Fig_STN_STND_Conv_Talk_anm.Fig_STN_STND_Conv_Talk_anm',
        loop: true,
        durationMs: 3600,
    },
    {
        id: 'gesture_cheer',
        label: 'Reação · Agradecer / Comemorar',
        category: 'Gestos & Diálogo',
        clip: '/Game/Animation/Human/Adult/Adult_F/AdF_BM_Idle_Positive_Cheer_v02_anm.AdF_BM_Idle_Positive_Cheer_v02_anm',
        loop: false,
        durationMs: 3200,
    },
    {
        id: 'gesture_wave_magic',
        label: 'Varinha · Gesto Arcano',
        category: 'Magia & Varinha',
        clip: '/Game/Animation/Human/Hu_BM_AncMag_Wave_anm.Hu_BM_AncMag_Wave_anm',
        loop: false,
        durationMs: 2800,
    },
    {
        id: 'gesture_conjure_loop',
        label: 'Varinha · Conjuração Contínua',
        category: 'Magia & Varinha',
        clip: '/Game/Animation/Human/Hu_BM_Conjure_Loop_anm.Hu_BM_Conjure_Loop_anm',
        loop: true,
        durationMs: 0,
    },
    {
        id: 'gesture_pet_owl',
        label: 'Interação · Carinho / Coruja',
        category: 'Gestos & Diálogo',
        clip: '/Game/Animation/Human/Hu_BM_IdleBreak_Casual_Pet_Owl_anm.Hu_BM_IdleBreak_Casual_Pet_Owl_anm',
        loop: false,
        durationMs: 4200,
    },
]);

const DEFAULT_AUDIO_CUES = Object.freeze([
    'UI_Notification_General',
    'UI_Menu_Open',
    'UI_Menu_Select',
    'UI_Menu_Close',
    'UI_OwlMail_Envelope_Open',
    'fgb_magic_item_pickup_Play',
    'COM_38_Chest_Appearing_Stinger',
    'UI_Location_Discover_Safe',
    'UI_Location_Discover_Danger',
    'UI_Region_Discover_Dark',
    'UI_Vendor_Not_Enough_Money',
    'Dueling_Round_Start_Play',
    'accio_cast',
    'finite_cast2',
    'cabbage_explosion',
    'ceramic_vase_impact_Play',
    'bone_explosion_large',
    'CrucioCin_Braam',
    'Amb3D_Storm_ThunderClaps_Play',
]);

const CURATED_SFX_CUES = Object.freeze([
    { id: 'UI_Notification_General', label: 'Sino de Saudação / Chamado de NPC', category: 'Saudações & Diálogo HL' },
    { id: 'UI_OwlMail_Envelope_Open', label: 'Correio Coruja / Entrega de Carta', category: 'Saudações & Diálogo HL' },
    { id: 'UI_Location_Discover_Safe', label: 'Tom Acolhedor / Missão Aceita', category: 'Saudações & Diálogo HL' },
    { id: 'UI_Location_Discover_Danger', label: 'Tom de Alerta / Aviso Urgente', category: 'Saudações & Diálogo HL' },
    { id: 'UI_Region_Discover_Dark', label: 'Tom Misterioso / Sussurro Sombrio', category: 'Saudações & Diálogo HL' },
    { id: 'Dueling_Round_Start_Play', label: 'Desafio / Toque de Duelo HL', category: 'Saudações & Diálogo HL' },

    { id: 'fgb_magic_item_pickup_Play', label: 'Compra Concluída / Item Adquirido', category: 'Comércio & Gringotts HL' },
    { id: 'COM_38_Chest_Appearing_Stinger', label: 'Venda / Baú / Recompensa Concluída', category: 'Comércio & Gringotts HL' },
    { id: 'UI_Vendor_Not_Enough_Money', label: 'Recusa / Galeões Insuficientes', category: 'Comércio & Gringotts HL' },

    { id: 'UI_Menu_Open', label: 'Abertura Arcana (Pergaminho / Loja)', category: 'Interface Arcana HL' },
    { id: 'UI_Menu_Select', label: 'Confirmação / Seleção Mágica', category: 'Interface Arcana HL' },
    { id: 'UI_Menu_Close', label: 'Fechar Pergaminho / Despedida', category: 'Interface Arcana HL' },

    { id: 'accio_cast', label: 'Feitiço Accio (Atrair)', category: 'Feitiços & Efeitos HL' },
    { id: 'finite_cast2', label: 'Feitiço Finite (Dissipar Magia)', category: 'Feitiços & Efeitos HL' },
    { id: 'cabbage_explosion', label: 'Impacto Mágico / Repolho Explosivo', category: 'Feitiços & Efeitos HL' },
    { id: 'ceramic_vase_impact_Play', label: 'Estilhaço / Impacto de Cerâmica', category: 'Feitiços & Efeitos HL' },
    { id: 'bone_explosion_large', label: 'Estrondo Sombrio / Magia Pesada', category: 'Feitiços & Efeitos HL' },
    { id: 'CrucioCin_Braam', label: 'Acorde Dramático / Artes das Trevas', category: 'Feitiços & Efeitos HL' },

    { id: 'Amb3D_Storm_ThunderClaps_Play', label: 'Trovão Distante / Atmosfera', category: 'Atmosfera & Ambiente HL' },
]);

const CURATED_VFX_ASSETS = Object.freeze([
    {
        id: 'vfx_none',
        label: 'Nenhum VFX',
        category: 'Nenhum',
        assetPath: '',
        scale: 1.0,
        durationMs: 0,
    },
    {
        id: 'vfx_fireflies',
        label: 'Vagalumes Dourados (Acolhedor / Loja)',
        category: 'Ambiente & Comércio',
        assetPath: '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
        scale: 1.0,
        durationMs: 3200,
    },
    {
        id: 'vfx_accio_aoe',
        label: 'Aura Accio (Compra / Entrega de Item)',
        category: 'Troca & Recompensa',
        assetPath: '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE',
        scale: 0.72,
        durationMs: 1800,
    },
    {
        id: 'vfx_lumos_flash',
        label: 'Clarão Lumos (Revelação / Destaque)',
        category: 'Magia & Saudação',
        assetPath: '/Game/VFX/Particles/Magic/Lumos/VFX_NS_Lumos_LensFlare_Muzzle.VFX_NS_Lumos_LensFlare_Muzzle',
        scale: 0.85,
        durationMs: 1400,
    },
    {
        id: 'vfx_dust_motes',
        label: 'Poeira Estelar Dourada (Ambiente)',
        category: 'Ambiente & Comércio',
        assetPath: '/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local',
        scale: 1.0,
        durationMs: 3600,
    },
]);

const NPC_INTERACTION_MODES = Object.freeze([
    { id: 'auto', label: 'Automático (Diálogo > Loja)' },
    { id: 'shop', label: 'Abrir Loja Diretamente' },
    { id: 'dialogue', label: 'Somente Diálogo' },
    { id: 'dialogue_then_shop', label: 'Diálogo com Acesso à Loja' },
]);

const HOUSE_OPTIONS = Object.freeze([
    { id: 'gryffindor', label: 'Grifinória' },
    { id: 'slytherin', label: 'Sonserina' },
    { id: 'ravenclaw', label: 'Corvinal' },
    { id: 'hufflepuff', label: 'Lufa-Lufa' },
]);

const DEFAULT_GROUP_OPTIONS = Object.freeze([
    { id: 'user', label: 'Bruxo(a) / Jogador Comum' },
    { id: 'student', label: 'Estudante' },
    { id: 'prefect', label: 'Monitor(a)' },
    { id: 'professor', label: 'Professor(a)' },
    { id: 'mod', label: 'Moderador(a)' },
    { id: 'admin', label: 'Administrador(a)' },
    { id: 'super_admin', label: 'Super Admin' },
]);

const DEFAULT_FLAG_PRESETS = Object.freeze([
    { id: 'conheceu_npc', label: 'Conheceu o NPC (conheceu_npc)' },
    { id: 'loja_desbloqueada', label: 'Desbloqueou Loja / Desconto (loja_desbloqueada)' },
    { id: 'boas_vindas_concluida', label: 'Concluiu Boas-Vindas (boas_vindas_concluida)' },
    { id: 'missao_aceita', label: 'Missão Aceita (missao_aceita)' },
    { id: 'missao_concluida', label: 'Missão Concluída (missao_concluida)' },
    { id: 'segredo_descoberto', label: 'Segredo Descoberto (segredo_descoberto)' },
    { id: 'cliente_vip', label: 'Cliente Fiel / VIP (cliente_vip)' },
]);

module.exports = {
    RESOURCE_NAME,
    RESOURCE_VERSION,
    GIZMO_MODES,
    GIZMO_SPACES,
    NPC_ENGINE_TYPES,
    NPC_ROLES,
    NPC_INTERACTION_MODES,
    NPC_BEHAVIORS,
    NPC_GAITS,
    NPC_DISPOSITIONS,
    ANIM_MODES,
    REWARD_TYPES,
    CONDITION_TYPES,
    HOUSES,
    HOUSE_OPTIONS,
    DEFAULT_GROUP_OPTIONS,
    DEFAULT_FLAG_PRESETS,
    MAP_OPTIONS,
    HUMAN_CHARACTER_CATALOG,
    ARCHETYPE_NPC_CATALOG,
    BEAST_CATALOG,
    CURATED_NPC_ANIMATIONS,
    DEFAULT_AUDIO_CUES,
    CURATED_SFX_CUES,
    CURATED_VFX_ASSETS,
};

