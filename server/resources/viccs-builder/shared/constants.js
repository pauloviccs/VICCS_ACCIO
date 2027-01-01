// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Shared Constants & Catalog Presets
// Arquivo: shared/constants.js
// Descrição: Constantes, enums, personagens humanos HL verificados
//            e presets de animações em loop para o viccs-builder.
// ═══════════════════════════════════════════════════════════════

(function (global) {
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
        { id: 'xp', label: 'XP (Missão / Etapa)' },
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
        'Sil_LondonDungeon_DungeonMap',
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
    
        // Named Hogwarts Legacy NPCs adicionais (Vila, Ministério, Guardiões, Goblins, Missões & Feras)
        { id: 'Ragnok', label: 'Ragnok (Goblin Bancário)', group: 'Fantasmas & Especiais' },
        { id: 'Ranrok', label: 'Ranrok (Líder Goblin)', group: 'Fantasmas & Especiais' },
        { id: 'Garnuff', label: 'Garnuff (Goblin)', group: 'Fantasmas & Especiais' },
        { id: 'Bragbor', label: 'Bragbor (Ferreiro Goblin)', group: 'Fantasmas & Especiais' },
        { id: 'VictorRookwood', label: 'Victor Rookwood', group: 'Autoridades' },
        { id: 'TheophilusHarlow', label: 'Theophilus Harlow', group: 'Autoridades' },
        { id: 'PercivalRackham', label: 'Prof. Percival Rackham', group: 'Professores' },
        { id: 'CharlesRookwood', label: 'Prof. Charles Rookwood', group: 'Professores' },
        { id: 'SanBakar', label: 'Prof. San Bakar', group: 'Professores' },
        { id: 'IsidoraMorganach', label: 'Profª. Isidora Morganach', group: 'Professores' },
        { id: 'MiriamFig', label: 'Miriam Fig', group: 'Professores' },
        { id: 'Peeves', label: 'Pirraça (Poltergeist)', group: 'Fantasmas & Especiais' },
        { id: 'EdgarAdley', label: 'Edgar Adley', group: 'Habitantes' },
        { id: 'EunonBlackwood', label: 'Eunon Blackwood', group: 'Habitantes' },
        { id: 'FerdinandOctaviusPratt', label: 'Ferdinand Octavius Pratt', group: 'Habitantes' },
        { id: 'CatrinHaggarty', label: 'Catrin Haggarty', group: 'Habitantes' },
        { id: 'AgnesCoffey', label: 'Agnes Coffey', group: 'Habitantes' },
        { id: 'MarianneMoffett', label: 'Marianne Moffett', group: 'Habitantes' },
        { id: 'EddieThistlewood', label: 'Eddie Thistlewood', group: 'Comerciantes' },
        { id: 'AltheaTwiddle', label: 'Althea Twiddle', group: 'Habitantes' },
        { id: 'SacharissaTugwood', label: 'Sacharissa Tugwood', group: 'Habitantes' },
        { id: 'ErnieLark', label: 'Ernie Lark', group: 'Habitantes' },
        { id: 'BardolphBeaumont', label: 'Bardolph Beaumont', group: 'Habitantes' },
        { id: 'Dorothea', label: 'Dorothea', group: 'Habitantes' },
        { id: 'PadraicHaggarty', label: 'Padraic Haggarty', group: 'Comerciantes' },
        { id: 'Clementina', label: 'Clementina', group: 'Habitantes' },
        { id: 'MiloBlakely', label: 'Milo Blakely', group: 'Habitantes' },
        { id: 'ArchieBickle', label: 'Archie Bickle', group: 'Habitantes' },
        { id: 'JohannaBickle', label: 'Johanna Bickle', group: 'Habitantes' },
        { id: 'BeatriceGreen', label: 'Beatrice Green', group: 'Habitantes' },
        { id: 'GwendolynZhou', label: 'Gwendolyn Zhou', group: 'Alunos' },
        { id: 'HectorJenkins', label: 'Hector Jenkins', group: 'Alunos' },
    
        // Modelos Figurantes & Multidão HL completos (T1-T4 / Genéricos / Casas / Trabalhadores / Autoridades / Vendedores)
        ...[1, 2, 3, 4, 5, 6].flatMap((tierIdx) => {
            const tiers = tierIdx <= 4 ? ['T1', 'T2', 'T3', 'T4'] : [];
            return tiers.flatMap((t) => [
                { id: `${t}StudentMale${tierIdx}`, label: `Estudante ${t} (M${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}StudentFemale${tierIdx}`, label: `Estudante ${t} (F${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}TownspersonMale${tierIdx}`, label: `Cidadão ${t} (M${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}TownspersonFemale${tierIdx}`, label: `Cidadã ${t} (F${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}WorkerMale${tierIdx}`, label: `Trabalhador ${t} (M${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}WorkerFemale${tierIdx}`, label: `Trabalhadora ${t} (F${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}AuthorityMale${tierIdx}`, label: `Autoridade ${t} (M${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}AuthorityFemale${tierIdx}`, label: `Autoridade ${t} (F${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}MerchantMale${tierIdx}`, label: `Comerciante ${t} (M${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}MerchantFemale${tierIdx}`, label: `Comerciante ${t} (F${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}VendorMale${tierIdx}`, label: `Vendedor ${t} (M${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}VendorFemale${tierIdx}`, label: `Vendedora ${t} (F${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}ProfessorMale${tierIdx}`, label: `Docente ${t} (M${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}ProfessorFemale${tierIdx}`, label: `Docente ${t} (F${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}WizardMale${tierIdx}`, label: `Bruxo Figurante ${t} (M${tierIdx})`, group: 'Multidão HL' },
                { id: `${t}WizardFemale${tierIdx}`, label: `Bruxa Figurante ${t} (F${tierIdx})`, group: 'Multidão HL' },
            ]);
        }).filter((entry, idx, arr) => arr.findIndex((x) => x.id === entry.id) === idx && !['T2AuthorityMale1', 'T2AuthorityMale2', 'T2AuthorityFemale1', 'T2AuthorityFemale2', 'T3TownspersonMale1', 'T3TownspersonFemale1', 'T3StudentMale1', 'T3StudentFemale1', 'T3WorkerMale1'].includes(entry.id)),
        { id: 'GenericStudentMale', label: 'Estudante Genérico (M)', group: 'Multidão HL' },
        { id: 'GenericStudentFemale', label: 'Estudante Genérica (F)', group: 'Multidão HL' },
        { id: 'GenericTownspersonMale', label: 'Cidadão Genérico (M)', group: 'Multidão HL' },
        { id: 'GenericTownspersonFemale', label: 'Cidadã Genérica (F)', group: 'Multidão HL' },
        { id: 'GenericGryffindorStudentMale', label: 'Aluno Grifinória (M)', group: 'Multidão HL' },
        { id: 'GenericGryffindorStudentFemale', label: 'Aluna Grifinória (F)', group: 'Multidão HL' },
        { id: 'GenericSlytherinStudentMale', label: 'Aluno Sonserina (M)', group: 'Multidão HL' },
        { id: 'GenericSlytherinStudentFemale', label: 'Aluna Sonserina (F)', group: 'Multidão HL' },
        { id: 'GenericRavenclawStudentMale', label: 'Aluno Corvinal (M)', group: 'Multidão HL' },
        { id: 'GenericRavenclawStudentFemale', label: 'Aluna Corvinal (F)', group: 'Multidão HL' },
        { id: 'GenericHufflepuffStudentMale', label: 'Aluno Lufa-Lufa (M)', group: 'Multidão HL' },
        { id: 'GenericHufflepuffStudentFemale', label: 'Aluna Lufa-Lufa (F)', group: 'Multidão HL' },
        { id: 'GenericAurorMale', label: 'Auror do Ministério (M)', group: 'Multidão HL' },
        { id: 'GenericAurorFemale', label: 'Auror do Ministério (F)', group: 'Multidão HL' },
        { id: 'GenericGoblinMale', label: 'Goblin Figurante', group: 'Multidão HL' },
        { id: 'GenericHouseElf', label: 'Elfo Doméstico Figurante', group: 'Multidão HL' },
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
            label: 'Magia · Aceno Ancestral (Arcano)',
            category: 'Magia & Varinha',
            clip: '/Game/Animation/Human/Hu_BM_AncMag_Wave_anm.Hu_BM_AncMag_Wave_anm',
            loop: false,
            durationMs: 2800,
        },
        {
            id: 'gesture_greet_ronen',
            label: 'Saudação · Aceno em Caminhada (Corpo Inteiro · Opcional)',
            category: 'Gestos & Diálogo',
            clip: '/Game/Animation/Human/Hu_Gesture_Walk_HandWave_LftHnd_anm.Hu_Gesture_Walk_HandWave_LftHnd_anm',
            loop: false,
            durationMs: 2600,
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
    
        { id: 'fgb_magic_item_pickup_Play', label: 'Compra / Venda Concluída / Item Adquirido', category: 'Comércio & Gringotts HL' },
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
        { id: 'auto', label: 'Automático (Experiência > Diálogo > Loja)' },
        { id: 'location_behavior', label: 'Experiência / Interação HL (viccs-locations)' },
        { id: 'shop', label: 'Abrir Loja Diretamente' },
        { id: 'dialogue', label: 'Somente Diálogo' },
        { id: 'dialogue_then_shop', label: 'Diálogo com Acesso à Loja' },
    ]);
    
    const CURATED_NPC_INTERACT_ANIMATIONS = Object.freeze([
        {
            id: 'none',
            label: 'Nenhuma · Manter postura atual (Padrão seguro)',
            category: 'Sem Animação',
            clip: '',
            durationMs: 0,
        },
        ...CURATED_NPC_ANIMATIONS.map((a) => ({
            id: a.id,
            label: a.label,
            category: a.category || 'Gestos & Diálogo',
            clip: a.clip,
            durationMs: Number(a.durationMs) || 2600,
        })),
    ]);
    
    const HL_NEUTRAL_TRANSITION_CLIP = '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsDown/Idles/HU_CONV_HndsDown_Idle_anm.HU_CONV_HndsDown_Idle_anm';
    
    const HL_POSE_TRANSITIONS = Object.freeze({
        'hnds_fold->hnds_down': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsFold/Transitions/HU_CONV_STND_HndsFold_2HndsDown_anm.HU_CONV_STND_HndsFold_2HndsDown_anm', durationMs: 850 },
        'hnds_down->hnds_fold': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsDown/Transitions/HU_CONV_STND_HndsDown_2HndsFold_anm.HU_CONV_STND_HndsDown_2HndsFold_anm', durationMs: 850 },
        'hnds_fold->hnds_hips': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsFold/Transitions/HU_CONV_STND_HndsFold_2HndsHips_anm.HU_CONV_STND_HndsFold_2HndsHips_anm', durationMs: 850 },
        'hnds_hips->hnds_fold': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsHips/Transitions/HU_CONV_STND_HndsHips_2HndsFold_anm.HU_CONV_STND_HndsHips_2HndsFold_anm', durationMs: 850 },
        'hnds_hips->hnds_down': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsHips/Transitions/HU_CONV_STND_HndsHips_2HndsDown_anm.HU_CONV_STND_HndsHips_2HndsDown_anm', durationMs: 850 },
        'hnds_down->hnds_hips': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsDown/Transitions/HU_CONV_STND_HndsDown_2HndsHips_anm.HU_CONV_STND_HndsDown_2HndsHips_anm', durationMs: 850 },
        'hnds_clasp->hnds_down': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsClasp/Transitions/HU_YM_CONV_HndsClasp_2HndsDown_anm.HU_YM_CONV_HndsClasp_2HndsDown_anm', durationMs: 850 },
        'hnds_locked->hnds_down': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsLocked/Transitions/HU_CONV_HndsLocked_2HndsDown_anm.HU_CONV_HndsLocked_2HndsDown_anm', durationMs: 800 },
        'hnds_down->hnds_locked': { clip: '/Game/Animation/Human/AnimForge/Body/PoseGroups/HndsDown/HU_CONV_HndsDown_2HndsLocked_anm.HU_CONV_HndsDown_2HndsLocked_anm', durationMs: 800 },
    });
    
    function resolvePoseFamily(clipPath) {
        const p = String(clipPath || '').toLowerCase();
        if (!p) return 'neutral';
        if (p.includes('sit_') || p.includes('_sit_') || p.includes('bench')) return 'sit';
        if (p.includes('hndsback') || p.includes('behindback')) return 'hnds_back';
        if (p.includes('hndslocked')) return 'hnds_locked';
        if (p.includes('hndsfold')) return 'hnds_fold';
        if (p.includes('hndsclasp')) return 'hnds_clasp';
        if (p.includes('hndships') || p.includes('rhndhip')) return 'hnds_hips';
        if (p.includes('hndsdown')) return 'hnds_down';
        if (p.includes('conjure') || p.includes('wand') || p.includes('wave')) return 'gesture';
        return 'neutral';
    }
    
    function buildSmoothTransitionChain(fromClip, toClip) {
        const a = String(fromClip || '').trim();
        const b = String(toClip || '').trim();
        if (!a || !b || a.toLowerCase() === b.toLowerCase()) return [];
    
        const fromFam = resolvePoseFamily(a);
        const toFam = resolvePoseFamily(b);
        if (fromFam === 'sit' || toFam === 'sit') return [];
        if (fromFam === toFam && fromFam !== 'gesture') return [];
    
        const directKey = `${fromFam}->${toFam}`;
        if (HL_POSE_TRANSITIONS[directKey]) {
            return [{ ...HL_POSE_TRANSITIONS[directKey], loop: false, hold: false }];
        }
    
        const steps = [];
        const distinctUpperBody = new Set(['hnds_back', 'hnds_locked', 'hnds_fold', 'hnds_clasp', 'hnds_hips']);
        const needExitBridge = distinctUpperBody.has(fromFam) || fromFam === 'gesture';
        const needEnterBridge = distinctUpperBody.has(toFam);
    
        if (needExitBridge && toFam !== 'hnds_down') {
            const exitKey = `${fromFam}->hnds_down`;
            if (HL_POSE_TRANSITIONS[exitKey]) {
                steps.push({ ...HL_POSE_TRANSITIONS[exitKey], loop: false, hold: false });
            } else if (fromFam === 'hnds_back') {
                steps.push({ ...HL_POSE_TRANSITIONS['hnds_locked->hnds_down'], loop: false, hold: false });
            } else {
                steps.push({ clip: HL_NEUTRAL_TRANSITION_CLIP, durationMs: 700, loop: false, hold: false });
            }
        } else if (fromFam === 'hnds_back' && toFam === 'hnds_down') {
            steps.push({ ...HL_POSE_TRANSITIONS['hnds_locked->hnds_down'], loop: false, hold: false });
            return steps;
        }
    
        if (needEnterBridge) {
            const enterKey = `hnds_down->${toFam}`;
            if (HL_POSE_TRANSITIONS[enterKey]) {
                steps.push({ ...HL_POSE_TRANSITIONS[enterKey], loop: false, hold: false });
            } else if (toFam === 'hnds_back') {
                steps.push({ ...HL_POSE_TRANSITIONS['hnds_down->hnds_locked'], loop: false, hold: false });
            } else if (steps.length === 0) {
                steps.push({ clip: HL_NEUTRAL_TRANSITION_CLIP, durationMs: 700, loop: false, hold: false });
            }
        } else if (!needExitBridge && fromFam !== toFam) {
            steps.push({ clip: HL_NEUTRAL_TRANSITION_CLIP, durationMs: 650, loop: false, hold: false });
        }
    
        return steps;
    }
    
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

    const PROP_VISUAL_COSTS = Object.freeze({
        leve: Object.freeze({ id: 'leve', label: 'Leve', description: 'Baixo impacto de renderização (props pequenos, livros, itens simples)', maxScore: 35 }),
        medio: Object.freeze({ id: 'medio', label: 'Médio', description: 'Impacto moderado (mobília, tapetes, estantes médias, decoração)', maxScore: 69 }),
        alto: Object.freeze({ id: 'alto', label: 'Alto', description: 'Alto impacto visual (estruturas, iluminação complexa, blueprints ou peças grandes)', maxScore: 100 }),
    });

    const PROP_CATEGORIES = Object.freeze(["Mobília","Cadeiras","Mesas","Camas","Estantes & Livros","Iluminação","Poções & Alquimia","Plantas & Herbologia","Decoração","Tapetes & Brasões","Baús & Recipientes","Artes das Trevas","Quadribol & Troféus","Estruturas / Arquitetura","Natureza / Pedras / Árvores"]);

    function classifyPropCategory(item) {
        const hay = `${item?.id || ''} ${item?.label || ''} ${item?.model || ''}`.toLowerCase();
        const leg = String(item?.legacyCategory || item?.category || '');
        if (/\b(bed|cot)\b|cama|leito/.test(hay) || /_bed_/.test(hay)) return 'Camas';
        if (/chair|bench|stool|sofa|couch|seat|assento|deskchair/.test(hay) && !/toadstool|tablechair/.test(hay)) return 'Cadeiras';
        if (/desk|table|sidetable|tablechair|playersstation/.test(hay) && !/potiontable/.test(hay)) return 'Mesas';
        if (/cabinet|wardrobe|coatrack|shelf_2mwx2mt/.test(hay)) return 'Mobília';
        if (/book|scroll|parchment|letter|quill|blackboard|bulletin|arithmancy|paper_01|wallpieceshelves/.test(hay)) return 'Estantes & Livros';
        if (/lamp|lightfixture|lightfixtures|brazier|candle|lantern/.test(hay)) return 'Iluminação';
        if (/cauldron|potiontable|potion|pitions|distilery|pestlemortar|glasscontainer/.test(hay)) return 'Poções & Alquimia';
        if (/pottedplant|hb_plant|^sm_hw_pot_|topiary|wateringcan|horklump|leapingtoadstool/.test(hay)) return 'Plantas & Herbologia';
        if (/rug|tapestry|crest|plaque_b|curtain/.test(hay) && !/trophyplaque/.test(hay)) return 'Tapetes & Brasões';
        if (/chest|lootdrop|handbox|jewelrybox|ballbox|draped_crates|drapedstack/.test(hay)) return 'Baús & Recipientes';
        if (/quidditch|quaffle|bludger|snitch|beatersbat|heavybat|racering|trophy|gobstones/.test(hay)) return 'Quadribol & Troféus';
        if (/_dao_|skull|skeleton|shrunken|tribalmask|voodoodoll|driedmerman|driedpixie|driedwolfbaby|prostheticarm|wizardysphere|\bbat\b|erumpenthorn/.test(hay) && !/dragonurn/.test(hay)) return 'Artes das Trevas';
        if (/wall_2s|railing|corbel|drain_|highledge|gate_01a|fasttravelseal/.test(hay)) return 'Estruturas / Arquitetura';
        if (/moonstone|dirtfill|ashwinderegg|lacewingfly|leechforagable/.test(hay)) return 'Natureza / Pedras / Árvores';
        if (leg === 'Artes das Trevas & Curiosidades') return 'Artes das Trevas';
        if (leg === 'Quadribol & Troféus') return 'Quadribol & Troféus';
        if (leg === 'Poções & Ingredientes') return 'Poções & Alquimia';
        if (leg === 'Recursos & Colheita') return 'Natureza / Pedras / Árvores';
        if (leg === 'Biblioteca & Estudo') return 'Estantes & Livros';
        if (leg === 'Iluminação & Braseiros') return 'Iluminação';
        if (leg === 'Baús & Recipientes') return 'Baús & Recipientes';
        if (leg === 'Tapetes, Tapeçarias & Brasões') return 'Tapetes & Brasões';
        return 'Decoração';
    }

    function computePropVisualCost(item) {
        const hay = `${item?.id || ''} ${item?.label || ''} ${item?.model || ''}`.toLowerCase();
        const modelLower = String(item?.model || '').toLowerCase();
        const isStaticMesh = /\bsm_/.test(modelLower) || /\bsm_/.test(String(item?.id || '').toLowerCase());
        const isBp = /\bbp_/.test(String(item?.id || '').toLowerCase()) || (!isStaticMesh && /_c$/.test(modelLower));
        const hasCollision = item?.defaults?.collision !== false && item?.collision !== false;
        let score = isBp ? 36 : 16;
        if (item?.renderRisk === 'sublevel') score += 24;
        if (item?.renderRisk === 'blueprint') score += 14;
        if (hasCollision) score += 6;
        if (/skeleton|quidditchpitch|carriage|chandelier|lightfixture_ceiling|brazier|gate_01a|drapedstatue|dragonurn|topiary_[df]|bookrow_large|tablefancy|librarystudy|tapestry_6x|rug_large|rugq_|rugj_|playersstation|roht_redlantern|racering|fasttravelseal|armilarysphere|astroglobe|displaycase_standing|wardrobe|freestandingclock|cauldronplatinum|hoopbaskets/.test(hay)) {
            score += 48;
        } else if (/bookcase|bookrow|bed|couch|sofa|cabinet|desk|table|armchair|bench|lightfixture|lamp|statue|globe|telescope|chest|lootdrop|rug|tapestry|blackboard|bulletin|topiary|urn|kelpie|cauldron|distilery|pottedplant|flower|curtain|wall_2s|railing|highledge|crest|trophy|hourglass|crystalball|crate|stack|corbel|drain|shelf|mask|skull|merman|pixie|wolf|birdstatue|moonstone_l|moonstone_m/.test(hay)) {
            score += 24;
        } else if (/book_|bookstack|new_book|openbook|restrictedareabook|letter|scroll|paper|quill|pot_[a-f]|ingredient|pitions|gobstones|snitch|brush|egg|fly|leech|moonstone_s|ornament|tassle|bracket|\bbat\b|scale|compass|spyglass|pestlemortar|wateringcan|balltoss|toadstool/.test(hay)) {
            score += 6;
        } else {
            score += 18;
        }
        const costScore = Math.max(10, Math.min(100, Math.round(score)));
        const visualCost = costScore >= 70 ? 'alto' : (costScore >= 36 ? 'medio' : 'leve');
        return { visualCost, costScore };
    }

    // Catálogo real completo e verificado (412 StaticMeshes/Blueprints de Hogwarts Legacy).
    // Fontes: server/data/viccs-builder-catalog.json (410) + server/data/viccs-seating.json (2).
    const PROP_CATALOG = Object.freeze([
        {"id":"sm_hw_dao_animalhorns_a","label":"AnimalHorns A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","animalhorns a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_AnimalHorns_A.SM_HW_DAO_AnimalHorns_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_dao_bat","label":"Bat","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","bat","artes das trevas","leve"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_Bat.SM_HW_DAO_Bat","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_dao_birdstatue_a","label":"BirdStatue A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","birdstatue a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_BirdStatue_A.SM_HW_DAO_BirdStatue_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_driedmerman","label":"DriedMerman","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","driedmerman","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_DriedMerman.SM_HW_DAO_DriedMerman","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_driedpixie_a","label":"DriedPixie A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","driedpixie a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_DriedPixie_A.SM_HW_DAO_DriedPixie_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_driedwolfbaby_a","label":"DriedWolfBaby A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","driedwolfbaby a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_DriedWolfBaby_A.SM_HW_DAO_DriedWolfBaby_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_handbox_a","label":"HandBox A","category":"Baús & Recipientes","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","handbox a","baús & recipientes","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_HandBox_A.SM_HW_DAO_HandBox_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_dao_horn_a","label":"Horn A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","horn a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_Horn_A.SM_HW_DAO_Horn_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_dao_jewelrybox_a","label":"JewelryBox A","category":"Baús & Recipientes","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","jewelrybox a","baús & recipientes","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_JewelryBox_A.SM_HW_DAO_JewelryBox_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_dao_prostheticarm_a","label":"ProstheticArm A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","prostheticarm a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_ProstheticArm_A.SM_HW_DAO_ProstheticArm_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_dao_shrunkenheada","label":"ShrunkenHeadA","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","shrunkenheada","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_ShrunkenHeadA.SM_HW_DAO_ShrunkenHeadA","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_dao_shrunkenheadb","label":"ShrunkenHeadB","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","shrunkenheadb","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_ShrunkenHeadB.SM_HW_DAO_ShrunkenHeadB","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_dao_shrunkenheadc","label":"ShrunkenHeadC","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","shrunkenheadc","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_ShrunkenHeadC.SM_HW_DAO_ShrunkenHeadC","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_skeleton_human","label":"Skeleton Human","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","skeleton human","artes das trevas","alto","esqueleto"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Skeleton_Human.SM_HW_Skeleton_Human","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_skeleton_ostrich","label":"Skeleton Ostrich","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","skeleton ostrich","artes das trevas","alto","esqueleto"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Skeleton_Ostrich.SM_HW_Skeleton_Ostrich","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_skeleton_ostrich_extraheads","label":"Skeleton Ostrich extraHeads","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","skeleton ostrich extraheads","artes das trevas","alto","esqueleto"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Skeleton_Ostrich_extraHeads.SM_HW_Skeleton_Ostrich_extraHeads","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_sanc_skull_dwiz_01a","label":"Skull Dwiz 01A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","skull dwiz 01a","artes das trevas","medio","médio","crânio","cranio"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_Skull_Dwiz_01A.SM_Sanc_Skull_Dwiz_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_skullhorns05","label":"SkullHorns05","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","skullhorns05","artes das trevas","medio","médio","crânio","cranio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_SkullHorns05.SM_HW_DAO_SkullHorns05","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_sanc_skulljar_dwiz_01a","label":"SkullJar Dwiz 01A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","skulljar dwiz 01a","artes das trevas","medio","médio","crânio","cranio"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_SkullJar_Dwiz_01A.SM_Sanc_SkullJar_Dwiz_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_tribalmask_c","label":"TribalMask","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","tribalmask","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_TribalMask_C.SM_HW_DAO_TribalMask_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_dao_tribalmask_a","label":"TribalMask A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","tribalmask a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_TribalMask_A.SM_HW_DAO_TribalMask_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_tribalmask_b","label":"TribalMask B","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","tribalmask b","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_TribalMask_B.SM_HW_DAO_TribalMask_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_tribalmask_d","label":"TribalMask D","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","tribalmask d","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_TribalMask_D.SM_HW_DAO_TribalMask_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_tribalmask_e","label":"TribalMask E","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","tribalmask e","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_TribalMask_E.SM_HW_DAO_TribalMask_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_voodoodoll_a","label":"VoodooDoll A","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","voodoodoll a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_VoodooDoll_A.SM_HW_DAO_VoodooDoll_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_dao_wizardysphere_c","label":"WizardySphere","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","wizardysphere","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_WizardySphere_C.SM_HW_DAO_WizardySphere_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":60},
        {"id":"sm_hw_dao_wizardysphere_b","label":"WizardySphere B","category":"Artes das Trevas","legacyCategory":"Artes das Trevas & Curiosidades","tags":["artes das trevas & curiosidades","wizardysphere b","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_WizardySphere_B.SM_HW_DAO_WizardySphere_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"bp_container_hw_chest_a_c","label":"Container HW Chest A","category":"Baús & Recipientes","legacyCategory":"Baús & Recipientes","tags":["baús & recipientes","container hw chest a","alto","baú","bau"],"model":"/Game/Environment/Hogwarts/Meshes/Containers/Hogwarts/BP_Container_HW_Chest_A.BP_Container_HW_Chest_A_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":80,"renderRisk":"blueprint"},
        {"id":"sm_sanc_glasscontainer_dwiz_01a","label":"GlassContainer Dwiz 01A","category":"Poções & Alquimia","legacyCategory":"Baús & Recipientes","tags":["baús & recipientes","glasscontainer dwiz 01a","poções & alquimia","medio","médio"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_GlassContainer_Dwiz_01A.SM_Sanc_GlassContainer_Dwiz_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"bp_lootdrop_container_c","label":"LootDrop Container","category":"Baús & Recipientes","legacyCategory":"Baús & Recipientes","tags":["baús & recipientes","lootdrop container","alto","baú","bau"],"model":"/Game/Gameplay/Blueprints/Universal/BP_LootDrop_Container.BP_LootDrop_Container_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":80,"renderRisk":"blueprint"},
        {"id":"sm_hw_blackboard01","label":"BlackBoard01","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","blackboard01","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_BlackBoard01.SM_HW_BlackBoard01","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_blackboard01_b","label":"BlackBoard01 B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","blackboard01 b","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_BlackBoard01_B.SM_HW_BlackBoard01_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_blackboard03","label":"BlackBoard03","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","blackboard03","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_BlackBoard03.SM_HW_BlackBoard03","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_blackboard04","label":"BlackBoard04","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","blackboard04","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_BlackBoard04.SM_HW_BlackBoard04","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_blackboard06","label":"BlackBoard06","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","blackboard06","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_BlackBoard06.SM_HW_BlackBoard06","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_blackboard07","label":"BlackBoard07","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","blackboard07","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_BlackBoard07.SM_HW_BlackBoard07","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_book","label":"Book","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Book.SM_HW_Book","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_l_book_large_c","label":"Book Large","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book large","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Large_C.SM_HW_L_Book_Large_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_l_book_large_a","label":"Book Large A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book large a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Large_A.SM_HW_L_Book_Large_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_book_large_b","label":"Book Large B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book large b","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Large_B.SM_HW_L_Book_Large_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_book_medium_c","label":"Book Medium","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book medium","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Medium_C.SM_HW_L_Book_Medium_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_l_book_medium_a","label":"Book Medium A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book medium a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Medium_A.SM_HW_L_Book_Medium_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_book_medium_b","label":"Book Medium B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book medium b","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Medium_B.SM_HW_L_Book_Medium_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_book_small_c","label":"Book Small","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book small","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Small_C.SM_HW_L_Book_Small_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_l_book_small_a","label":"Book Small A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book small a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Small_A.SM_HW_L_Book_Small_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_book_small_b","label":"Book Small B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book small b","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Small_B.SM_HW_L_Book_Small_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_book_small_craft","label":"Book Small Craft","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book small craft","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Small_Craft.SM_HW_L_Book_Small_Craft","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_book_small_potion","label":"Book Small Potion","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book small potion","estantes & livros","leve","livro","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Small_Potion.SM_HW_L_Book_Small_Potion","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_book_small_redleather","label":"Book Small RedLeather","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","book small redleather","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Book_Small_RedLeather.SM_HW_L_Book_Small_RedLeather","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_sanc_bookcase_dwiz","label":"Bookcase Dwiz","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookcase dwiz","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_Bookcase_Dwiz.SM_Sanc_Bookcase_Dwiz","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_half_c","label":"BookRow Half","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow half","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Half_C.SM_HW_L_BookRow_Half_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_l_bookrow_half_a","label":"BookRow Half A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow half a","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Half_A.SM_HW_L_BookRow_Half_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_half_b","label":"BookRow Half B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow half b","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Half_B.SM_HW_L_BookRow_Half_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_half_d","label":"BookRow Half D","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow half d","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Half_D.SM_HW_L_BookRow_Half_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_half_low_c","label":"BookRow Half Low","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow half low","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Half_Low_C.SM_HW_L_BookRow_Half_Low_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_l_bookrow_half_low_a","label":"BookRow Half Low A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow half low a","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Half_Low_A.SM_HW_L_BookRow_Half_Low_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_half_low_b","label":"BookRow Half Low B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow half low b","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Half_Low_B.SM_HW_L_BookRow_Half_Low_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_half_low_d","label":"BookRow Half Low D","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow half low d","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Half_Low_D.SM_HW_L_BookRow_Half_Low_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_large_c","label":"BookRow Large","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow large","estantes & livros","alto","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Large_C.SM_HW_L_BookRow_Large_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":90},
        {"id":"sm_hw_l_bookrow_large_a","label":"BookRow Large A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow large a","estantes & livros","alto","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Large_A.SM_HW_L_BookRow_Large_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_l_bookrow_large_b","label":"BookRow Large B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow large b","estantes & livros","alto","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Large_B.SM_HW_L_BookRow_Large_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_l_bookrow_low_c","label":"BookRow Low","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow low","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Low_C.SM_HW_L_BookRow_Low_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_l_bookrow_low_a","label":"BookRow Low A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow low a","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Low_A.SM_HW_L_BookRow_Low_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_low_b","label":"BookRow Low B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow low b","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Low_B.SM_HW_L_BookRow_Low_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_low_d","label":"BookRow Low D","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow low d","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Low_D.SM_HW_L_BookRow_Low_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_low_e","label":"BookRow Low E","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow low e","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Low_E.SM_HW_L_BookRow_Low_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_low_f","label":"BookRow Low F","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow low f","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Low_F.SM_HW_L_BookRow_Low_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_low_g","label":"BookRow Low G","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow low g","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Low_G.SM_HW_L_BookRow_Low_G","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_medium_c","label":"BookRow Medium","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow medium","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Medium_C.SM_HW_L_BookRow_Medium_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_l_bookrow_medium_a","label":"BookRow Medium A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow medium a","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Medium_A.SM_HW_L_BookRow_Medium_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_medium_a_2","label":"BookRow Medium A 2","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow medium a 2","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Medium_A_2.SM_HW_L_BookRow_Medium_A_2","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_medium_b","label":"BookRow Medium B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow medium b","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Medium_B.SM_HW_L_BookRow_Medium_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_small_c","label":"BookRow Small","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow small","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Small_C.SM_HW_L_BookRow_Small_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_l_bookrow_small_a","label":"BookRow Small A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow small a","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Small_A.SM_HW_L_BookRow_Small_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_small_b","label":"BookRow Small B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow small b","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Small_B.SM_HW_L_BookRow_Small_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_small_c_2","label":"BookRow Small C 2","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow small c 2","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Small_C_2.SM_HW_L_BookRow_Small_C_2","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_small_d","label":"BookRow Small D","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow small d","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Small_D.SM_HW_L_BookRow_Small_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookrow_small_e","label":"BookRow Small E","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookrow small e","estantes & livros","medio","médio","estante","livros","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookRow_Small_E.SM_HW_L_BookRow_Small_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookstack_large_c","label":"BookStack Large","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookstack large","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookStack_Large_C.SM_HW_L_BookStack_Large_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_l_bookstack_large_a","label":"BookStack Large A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookstack large a","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookStack_Large_A.SM_HW_L_BookStack_Large_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookstack_medium_a","label":"BookStack Medium A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookstack medium a","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookStack_Medium_A.SM_HW_L_BookStack_Medium_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookstack_small_c","label":"BookStack Small","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookstack small","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookStack_Small_C.SM_HW_L_BookStack_Small_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_l_bookstack_small_a","label":"BookStack Small A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookstack small a","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookStack_Small_A.SM_HW_L_BookStack_Small_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookstack_small_b","label":"BookStack Small B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookstack small b","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookStack_Small_B.SM_HW_L_BookStack_Small_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_bookstack_small_d","label":"BookStack Small D","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bookstack small d","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_BookStack_Small_D.SM_HW_L_BookStack_Small_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_bulletina","label":"BulletinA","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bulletina","estantes & livros","medio","médio"],"model":"/Game/Gameplay/Stations/Interaction/MailInteraction/Props/SM_BulletinA.SM_BulletinA","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_bulletinb","label":"BulletinB","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bulletinb","estantes & livros","medio","médio"],"model":"/Game/Gameplay/Stations/Interaction/MailInteraction/Props/SM_BulletinB.SM_BulletinB","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_bulletinc","label":"BulletinC","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bulletinc","estantes & livros","medio","médio"],"model":"/Game/Gameplay/Stations/Interaction/MailInteraction/Props/SM_BulletinC.SM_BulletinC","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_bulletind","label":"BulletinD","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bulletind","estantes & livros","medio","médio"],"model":"/Game/Gameplay/Stations/Interaction/MailInteraction/Props/SM_BulletinD.SM_BulletinD","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_bulletine","label":"BulletinE","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","bulletine","estantes & livros","medio","médio"],"model":"/Game/Gameplay/Stations/Interaction/MailInteraction/Props/SM_BulletinE.SM_BulletinE","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dao_creepyframe_a","label":"CreepyFrame A","category":"Artes das Trevas","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","creepyframe a","artes das trevas","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_CreepyFrame_A.SM_HW_DAO_CreepyFrame_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_featherquill_pot_b","label":"FeatherQuill pot B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","featherquill pot b","estantes & livros","leve","pena","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_FeatherQuill_pot_B.SM_HW_FeatherQuill_pot_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_framearithmancydiagram_a","label":"FrameArithmancyDiagram A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","framearithmancydiagram a","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_FrameArithmancyDiagram_A.SM_HW_FrameArithmancyDiagram_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_framearithmancydiagram_b","label":"FrameArithmancyDiagram B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","framearithmancydiagram b","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_FrameArithmancyDiagram_B.SM_HW_FrameArithmancyDiagram_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_framearithmancydiagram_e","label":"FrameArithmancyDiagram E","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","framearithmancydiagram e","estantes & livros","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_FrameArithmancyDiagram_E.SM_HW_FrameArithmancyDiagram_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hgw_bulletinbrd","label":"HGW BulletinBrd","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","hgw bulletinbrd","estantes & livros","medio","médio"],"model":"/Game/Gameplay/Stations/Interaction/MailInteraction/Props/SM_HGW_BulletinBrd.SM_HGW_BulletinBrd","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_letter_bundle_prop","label":"Letter Bundle Prop","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","letter bundle prop","estantes & livros","leve","carta"],"model":"/Game/Gameplay/Stations/Custom/Props/SM_Letter_Bundle_Prop.SM_Letter_Bundle_Prop","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_letterbundle_a","label":"LetterBundle A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","letterbundle a","estantes & livros","leve","carta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LetterBundle_A.SM_HW_LetterBundle_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_lettercluster_c","label":"LetterCluster","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","lettercluster","estantes & livros","medio","médio","carta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LetterCluster_C.SM_HW_LetterCluster_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_lettercluster_a","label":"LetterCluster A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","lettercluster a","estantes & livros","leve","carta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LetterCluster_A.SM_HW_LetterCluster_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_lettercluster_b","label":"LetterCluster B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","lettercluster b","estantes & livros","leve","carta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LetterCluster_B.SM_HW_LetterCluster_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_lettercluster_d","label":"LetterCluster D","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","lettercluster d","estantes & livros","leve","carta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LetterCluster_D.SM_HW_LetterCluster_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_lettercluster_e","label":"LetterCluster E","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","lettercluster e","estantes & livros","leve","carta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LetterCluster_E.SM_HW_LetterCluster_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_lettercluster_f","label":"LetterCluster F","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","lettercluster f","estantes & livros","leve","carta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LetterCluster_F.SM_HW_LetterCluster_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_c","label":"New Book","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_C.SM_HW_L_New_Book_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_l_new_book_a","label":"New Book A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_A.SM_HW_L_New_Book_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_b","label":"New Book B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book b","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_B.SM_HW_L_New_Book_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_d","label":"New Book D","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book d","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_D.SM_HW_L_New_Book_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_e","label":"New Book E","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book e","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_E.SM_HW_L_New_Book_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_f","label":"New Book F","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book f","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_F.SM_HW_L_New_Book_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_g","label":"New Book G","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book g","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_G.SM_HW_L_New_Book_G","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_g_2","label":"New Book G 2","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book g 2","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_G_2.SM_HW_L_New_Book_G_2","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_h","label":"New Book H","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book h","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_H.SM_HW_L_New_Book_H","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_large_c","label":"New Book Large","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book large","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Large_C.SM_HW_L_New_Book_Large_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_l_new_book_large_a","label":"New Book Large A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book large a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Large_A.SM_HW_L_New_Book_Large_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_large_b","label":"New Book Large B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book large b","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Large_B.SM_HW_L_New_Book_Large_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_medium_c","label":"New Book Medium","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book medium","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Medium_C.SM_HW_L_New_Book_Medium_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_l_new_book_medium_a","label":"New Book Medium A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book medium a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Medium_A.SM_HW_L_New_Book_Medium_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_medium_b","label":"New Book Medium B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book medium b","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Medium_B.SM_HW_L_New_Book_Medium_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_small_c","label":"New Book Small","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book small","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Small_C.SM_HW_L_New_Book_Small_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_l_new_book_small_a","label":"New Book Small A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book small a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Small_A.SM_HW_L_New_Book_Small_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_new_book_small_b","label":"New Book Small B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","new book small b","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_New_Book_Small_B.SM_HW_L_New_Book_Small_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_openbook_a","label":"OpenBook A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","openbook a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_OpenBook_A.SM_HW_OpenBook_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_parchmentscroll_b","label":"ParchmentScroll B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","parchmentscroll b","estantes & livros","leve","pergaminho"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_ParchmentScroll_B.SM_HW_ParchmentScroll_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_parchmentscroll_e","label":"ParchmentScroll E","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","parchmentscroll e","estantes & livros","leve","pergaminho"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_ParchmentScroll_E.SM_HW_ParchmentScroll_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_sanc_quill_01","label":"Quill 01","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","quill 01","estantes & livros","leve","pena"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_Quill_01.SM_Sanc_Quill_01","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_restrictedareabook_c","label":"RestrictedAreaBook","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","restrictedareabook","estantes & livros","medio","médio","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_RestrictedAreaBook_C.SM_HW_L_RestrictedAreaBook_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_l_restrictedareabook_a","label":"RestrictedAreaBook A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","restrictedareabook a","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_RestrictedAreaBook_A.SM_HW_L_RestrictedAreaBook_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_restrictedareabook_d","label":"RestrictedAreaBook D","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","restrictedareabook d","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_RestrictedAreaBook_D.SM_HW_L_RestrictedAreaBook_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_l_restrictedareabook_e","label":"RestrictedAreaBook E","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","restrictedareabook e","estantes & livros","leve","livro"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_RestrictedAreaBook_E.SM_HW_L_RestrictedAreaBook_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_scroll","label":"Scroll","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","scroll","estantes & livros","leve","pergaminho"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Scroll.SM_HW_Scroll","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_scrolls_c","label":"Scrolls","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","scrolls","estantes & livros","medio","médio","pergaminho"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Scrolls_C.SM_HW_Scrolls_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_scrolls_a","label":"Scrolls A","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","scrolls a","estantes & livros","leve","pergaminho"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Scrolls_A.SM_HW_Scrolls_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_scrolls_a_2","label":"Scrolls A 2","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","scrolls a 2","estantes & livros","leve","pergaminho"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Scrolls_A_2.SM_HW_Scrolls_A_2","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_scrolls_b","label":"Scrolls B","category":"Estantes & Livros","legacyCategory":"Biblioteca & Estudo","tags":["biblioteca & estudo","scrolls b","estantes & livros","leve","pergaminho"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Scrolls_B.SM_HW_Scrolls_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_sanc_armilarysphere","label":"ArmilarySphere","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","armilarysphere","decoração","alto","globo"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_ArmilarySphere.SM_Sanc_ArmilarySphere","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_freesitting_4s","label":"Assento no Chao","category":"Cadeiras","legacyCategory":"Decoração Geral","tags":["decoração geral","ground","freesitting 4s","cadeiras","medio","médio","assento no chao"],"model":"/Game/Gameplay/Stations/Ground/Props/SM_FreeSitting_4s.SM_FreeSitting_4s","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_sanc_astroglobe_01c","label":"AstroGlobe 01C","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","astroglobe 01c","decoração","alto","globo"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_AstroGlobe_01C.SM_Sanc_AstroGlobe_01C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_balltoss_2s","label":"BallToss 2s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","balltoss 2s","decoração","leve"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_BallToss_2s.SM_BallToss_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_sanc_beastbrush_01a","label":"BeastBrush 01A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","beastbrush 01a","decoração","leve"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_BeastBrush_01A.SM_Sanc_BeastBrush_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hm_beatersbat_a","label":"BeatersBat A","category":"Quadribol & Troféus","legacyCategory":"Decoração Geral","tags":["decoração geral","beatersbat a","quadribol & troféus","medio","médio"],"model":"/Game/Environment/Hogsmeade/Common/Meshes/MiscProps/SM_HM_BeatersBat_A.SM_HM_BeatersBat_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_carriage_a","label":"Carriage A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","carriage a","decoração","alto"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Carriage_A.SM_HW_Carriage_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_compass_a","label":"Compass A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","compass a","decoração","leve"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Compass_A.SM_HW_Compass_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_corbelsmall","label":"CorbelSmall","category":"Estruturas / Arquitetura","legacyCategory":"Decoração Geral","tags":["decoração geral","corbelsmall","estruturas / arquitetura","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_CorbelSmall.SM_HW_CorbelSmall","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_crystalball_prof","label":"CrystalBall Prof","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","crystalball prof","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_CrystalBall_Prof.SM_HW_CrystalBall_Prof","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_crystalball_studenta","label":"CrystalBall StudentA","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","crystalball studenta","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_CrystalBall_StudentA.SM_HW_CrystalBall_StudentA","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dirtfill_a","label":"DirtFill A","category":"Natureza / Pedras / Árvores","legacyCategory":"Decoração Geral","tags":["decoração geral","dirtfill a","natureza / pedras / árvores","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DirtFill_A.SM_HW_DirtFill_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_displaycase_standing_a","label":"DisplayCase Standing A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","displaycase standing a","decoração","alto"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DisplayCase_Standing_A.SM_HW_DisplayCase_Standing_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_drain_a","label":"Drain A","category":"Estruturas / Arquitetura","legacyCategory":"Decoração Geral","tags":["decoração geral","drain a","estruturas / arquitetura","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Drain_A.SM_HW_Drain_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_drain_b","label":"Drain B","category":"Estruturas / Arquitetura","legacyCategory":"Decoração Geral","tags":["decoração geral","drain b","estruturas / arquitetura","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Drain_B.SM_HW_Drain_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_fasttravelseal","label":"FastTravelSeal","category":"Estruturas / Arquitetura","legacyCategory":"Decoração Geral","tags":["decoração geral","fasttravelseal","estruturas / arquitetura","alto"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_FastTravelSeal.SM_HW_FastTravelSeal","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_freestanding_1s_2","label":"FreeStanding 1s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding 1s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Custom/Props/SM_FreeStanding_1s.SM_FreeStanding_1s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_1s_2_2_2","label":"FreeStanding 1s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding 1s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Occupation/Props/SM_FreeStanding_1s.SM_FreeStanding_1s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_1s_2_2_2_2","label":"FreeStanding 1s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding 1s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_FreeStanding_1s.SM_FreeStanding_1s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_2s","label":"FreeStanding 2s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding 2s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_FreeStanding_2s.SM_FreeStanding_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_3s","label":"FreeStanding 3s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding 3s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Custom/Props/SM_FreeStanding_3s.SM_FreeStanding_3s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_3s_2","label":"FreeStanding 3s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding 3s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_FreeStanding_3s.SM_FreeStanding_3s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_4s","label":"FreeStanding 4s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding 4s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_FreeStanding_4s.SM_FreeStanding_4s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_angledin_2s","label":"FreeStanding AngledIn 2s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding angledin 2s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Custom/Props/SM_FreeStanding_AngledIn_2s.SM_FreeStanding_AngledIn_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_conversation_2s","label":"FreeStanding Conversation 2s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding conversation 2s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Custom/Props/SM_FreeStanding_Conversation_2s.SM_FreeStanding_Conversation_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_conversation_2s_2","label":"FreeStanding Conversation 2s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding conversation 2s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_FreeStanding_Conversation_2s.SM_FreeStanding_Conversation_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_shady_2s","label":"FreeStanding Shady 2s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding shady 2s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_FreeStanding_Shady_2s.SM_FreeStanding_Shady_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_freestanding_sxs_2s","label":"FreeStanding SxS 2s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","freestanding sxs 2s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_FreeStanding_SxS_2s.SM_FreeStanding_SxS_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_globe_a","label":"Globe A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","globe a","decoração","medio","médio","globo"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Globe_A.SM_HW_Globe_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_globe_b","label":"Globe B","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","globe b","decoração","medio","médio","globo"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Globe_B.SM_HW_Globe_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_globec","label":"GlobeC","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","globec","decoração","medio","médio","globo"],"model":"/Game/Gameplay/Stations/Stand/Globe/Props/SM_HW_GlobeC.SM_HW_GlobeC","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_gobstones_2s","label":"GobStones 2s","category":"Quadribol & Troféus","legacyCategory":"Decoração Geral","tags":["decoração geral","gobstones 2s","quadribol & troféus","leve"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_GobStones_2s.SM_GobStones_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_hangingobjectsa","label":"HangingObjectsA","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hangingobjectsa","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_HangingObjectsA.SM_HW_PC_HangingObjectsA","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_pc_hangingobjectsb","label":"HangingObjectsB","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hangingobjectsb","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_HangingObjectsB.SM_HW_PC_HangingObjectsB","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_pc_hangingobjectsc","label":"HangingObjectsC","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hangingobjectsc","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_HangingObjectsC.SM_HW_PC_HangingObjectsC","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_pc_hangingobjectsd","label":"HangingObjectsD","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hangingobjectsd","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_HangingObjectsD.SM_HW_PC_HangingObjectsD","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_pc_hangingobjectse","label":"HangingObjectsE","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hangingobjectse","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_HangingObjectsE.SM_HW_PC_HangingObjectsE","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_hourglass_c","label":"HourGlass","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hourglass","decoração","medio","médio","relógio","relogio","ampulheta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_HourGlass_C.SM_HW_HourGlass_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_hourglass_a","label":"HourGlass A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hourglass a","decoração","medio","médio","relógio","relogio","ampulheta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_HourGlass_A.SM_HW_HourGlass_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_hourglass_b","label":"HourGlass B","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hourglass b","decoração","medio","médio","relógio","relogio","ampulheta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_HourGlass_B.SM_HW_HourGlass_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_hourglass_d","label":"HourGlass D","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","hourglass d","decoração","medio","médio","relógio","relogio","ampulheta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_HourGlass_D.SM_HW_HourGlass_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_laundry_coatrack_c","label":"Laundry Coatrack","category":"Mobília","legacyCategory":"Decoração Geral","tags":["decoração geral","laundry coatrack","mobília","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Laundry_Coatrack_C.SM_HW_Laundry_Coatrack_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":60},
        {"id":"sm_lookingat_4s","label":"LookingAt 4s","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","lookingat 4s","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_LookingAt_4s.SM_LookingAt_4s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_music_harp","label":"Music Harp","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","music harp","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Music_Harp.SM_HW_Music_Harp","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_sanc_paper_01","label":"Paper 01","category":"Estantes & Livros","legacyCategory":"Decoração Geral","tags":["decoração geral","paper 01","estantes & livros","leve"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_Paper_01.SM_Sanc_Paper_01","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_poster_a","label":"Poster A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","poster a","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Poster_A.SM_HW_Poster_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_poster_b","label":"Poster B","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","poster b","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Poster_B.SM_HW_Poster_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_railing_generic_2s","label":"Railing Generic 2s","category":"Estruturas / Arquitetura","legacyCategory":"Decoração Geral","tags":["decoração geral","railing generic 2s","estruturas / arquitetura","medio","médio","corrimão","corrimao"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_Railing_Generic_2s.SM_Railing_Generic_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_scale_a","label":"Scale A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","scale a","decoração","leve"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Scale_A.SM_HW_Scale_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_smallclock_a","label":"SmallClock A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","smallclock a","decoração","medio","médio","relógio","relogio","ampulheta"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_SmallClock_A.SM_HW_SmallClock_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_couch_rav_a","label":"Sofa da Corvinal","category":"Cadeiras","legacyCategory":"Decoração Geral","tags":["decoração geral","couch","couch rav a","cadeiras","medio","médio","sofa da corvinal","sofa","sofá"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Couch_RAV_A.SM_HW_Couch_RAV_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_couch_grf_a","label":"Sofa da Grifinoria","category":"Cadeiras","legacyCategory":"Decoração Geral","tags":["decoração geral","couch","couch grf a","cadeiras","medio","médio","sofa da grifinoria","sofa","sofá"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Couch_GRF_A.SM_HW_Couch_GRF_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_couch_huf_a","label":"Sofa da Lufa-Lufa","category":"Cadeiras","legacyCategory":"Decoração Geral","tags":["decoração geral","couch","couch huf a","cadeiras","medio","médio","sofa da lufa-lufa","sofa","sofá"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Couch_HUF_A.SM_HW_Couch_HUF_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_couch_sly_a","label":"Sofa da Sonserina","category":"Cadeiras","legacyCategory":"Decoração Geral","tags":["decoração geral","couch","couch sly a","cadeiras","medio","médio","sofa da sonserina","sofa","sofá"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Couch_SLY_A.SM_HW_Couch_SLY_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hm_couch_a","label":"Sofa de Hogsmeade","category":"Cadeiras","legacyCategory":"Decoração Geral","tags":["decoração geral","couch","couch a","cadeiras","medio","médio","sofa de hogsmeade","sofa","sofá"],"model":"/Game/Environment/Hogsmeade/Meshes/Props/SM_HM_Couch_A.SM_HM_Couch_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_spyglass_a","label":"Spyglass A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","spyglass a","decoração","leve","telescópio","telescopio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Spyglass_A.SM_HW_Spyglass_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_storage_draped_crates_a","label":"Storage Draped Crates A","category":"Baús & Recipientes","legacyCategory":"Decoração Geral","tags":["decoração geral","storage draped crates a","baús & recipientes","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Storage_Draped_Crates_A.SM_HW_Storage_Draped_Crates_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_storage_draped_statue_b","label":"Storage Draped Statue B","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","storage draped statue b","decoração","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Storage_Draped_Statue_B.SM_HW_Storage_Draped_Statue_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_storage_drapedstack_med","label":"Storage DrapedStack Med","category":"Baús & Recipientes","legacyCategory":"Decoração Geral","tags":["decoração geral","storage drapedstack med","baús & recipientes","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Storage_DrapedStack_Med.SM_HW_Storage_DrapedStack_Med","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_storage_drapedstack_sm_a","label":"Storage DrapedStack Sm A","category":"Baús & Recipientes","legacyCategory":"Decoração Geral","tags":["decoração geral","storage drapedstack sm a","baús & recipientes","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Storage_DrapedStack_Sm_A.SM_HW_Storage_DrapedStack_Sm_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_storage_drapedstatue_a","label":"Storage DrapedStatue A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","storage drapedstatue a","decoração","alto"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Storage_DrapedStatue_A.SM_HW_Storage_DrapedStatue_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_telescope_c","label":"Telescope","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","telescope","decoração","medio","médio","telescópio","telescopio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Telescope_C.SM_HW_Telescope_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_telescope_a","label":"Telescope A","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","telescope a","decoração","medio","médio","telescópio","telescopio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Telescope_A.SM_HW_Telescope_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_telescope_e","label":"Telescope E","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","telescope e","decoração","medio","médio","telescópio","telescopio"],"model":"/Game/Gameplay/Stations/Custom/Props/SM_HW_Telescope_E.SM_HW_Telescope_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_telescope_g","label":"Telescope G","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","telescope g","decoração","medio","médio","telescópio","telescopio"],"model":"/Game/Gameplay/Stations/Custom/Props/SM_HW_Telescope_G.SM_HW_Telescope_G","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_sanc_universalbestleftgate_01a","label":"UniversalBestLEFTGATE 01A","category":"Estruturas / Arquitetura","legacyCategory":"Decoração Geral","tags":["decoração geral","universalbestleftgate 01a","estruturas / arquitetura","alto","portão","portao"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_UniversalBestLEFTGATE_01A.SM_Sanc_UniversalBestLEFTGATE_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_sanc_universalbestrlghtgate_01a","label":"UniversalBestRLGHTGATE 01A","category":"Estruturas / Arquitetura","legacyCategory":"Decoração Geral","tags":["decoração geral","universalbestrlghtgate 01a","estruturas / arquitetura","alto","portão","portao"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_UniversalBestRLGHTGATE_01A.SM_Sanc_UniversalBestRLGHTGATE_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_wall_2s","label":"Wall 2s","category":"Estruturas / Arquitetura","legacyCategory":"Decoração Geral","tags":["decoração geral","wall 2s","estruturas / arquitetura","medio","médio","parede"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_Wall_2s.SM_Wall_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_sanc_walldisplayerumpenthorn","label":"WallDisplayErumpentHorn","category":"Artes das Trevas","legacyCategory":"Decoração Geral","tags":["decoração geral","walldisplayerumpenthorn","artes das trevas","medio","médio"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_WallDisplayErumpentHorn.SM_Sanc_WallDisplayErumpentHorn","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_sanc_wallpieceshelves_01","label":"WallPieceShelves 01","category":"Estantes & Livros","legacyCategory":"Decoração Geral","tags":["decoração geral","wallpieceshelves 01","estantes & livros","medio","médio"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_WallPieceShelves_01.SM_Sanc_WallPieceShelves_01","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_sanc_wateringcan_01a","label":"WateringCan 01A","category":"Plantas & Herbologia","legacyCategory":"Decoração Geral","tags":["decoração geral","wateringcan 01a","plantas & herbologia","leve"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_WateringCan_01A.SM_Sanc_WateringCan_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_we_verbal_warning_crowd","label":"WE Verbal Warning Crowd","category":"Decoração","legacyCategory":"Decoração Geral","tags":["decoração geral","we verbal warning crowd","decoração","medio","médio"],"model":"/Game/Gameplay/Stations/Custom/Props/SM_WE_Verbal_Warning_Crowd.SM_WE_Verbal_Warning_Crowd","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_brazier_boar","label":"Brazier Boar","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","brazier boar","iluminação","alto","braseiro","fogo","tocha"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Brazier_Boar.SM_HW_Brazier_Boar","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":94,"renderRisk":"sublevel"},
        {"id":"sm_hw_brazier_eaglebronze","label":"Brazier EagleBronze","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","brazier eaglebronze","iluminação","alto","braseiro","fogo","tocha"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Brazier_EagleBronze.SM_HW_Brazier_EagleBronze","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":94,"renderRisk":"sublevel"},
        {"id":"sm_brr_racering_01","label":"Anel de Voo / Quadribol (BRR RaceRing)","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","anel voo vassoura racering","alto","anel de voo / quadribol (brr racering)"],"model":"/Game/Environment/BroomFlight/Meshes/SM_BRR_RaceRing_01.SM_BRR_RaceRing_01","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_campa_brazier_a","label":"CampA Brazier A","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","campa brazier a","iluminação","alto","braseiro","fogo","tocha"],"model":"/Game/Environment/BanditCamps/CampA/Meshes/Props/SM_CampA_Brazier_A.SM_CampA_Brazier_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_sanc_candle_dwiz_01a","label":"Candle Dwiz 01A","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","candle dwiz 01a","iluminação","medio","médio","luz","iluminacao","lampada"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_Candle_Dwiz_01A.SM_Sanc_Candle_Dwiz_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_ct_entrance_lamp","label":"CT Entrance Lamp","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","ct entrance lamp","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_CT_Entrance_Lamp.SM_HW_CT_Entrance_Lamp","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_l_lamp_a","label":"Lamp A","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lamp a","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Lamp_A.SM_HW_L_Lamp_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lamp_floor_c","label":"Lamp Floor","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lamp floor","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Lamp_Floor_C.SM_HW_Lamp_Floor_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":90,"renderRisk":"sublevel"},
        {"id":"sm_hw_lamp_floor_h","label":"Lamp Floor H","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lamp floor h","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Lamp_Floor_H.SM_HW_Lamp_Floor_H","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lamp_floor_j","label":"Lamp Floor J","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lamp floor j","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Lamp_Floor_J.SM_HW_Lamp_Floor_J","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_light_lamp_ext_c","label":"Light Lamp EXT","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","light lamp ext","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Light_Lamp_EXT_C.SM_HW_Light_Lamp_EXT_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":90,"renderRisk":"sublevel"},
        {"id":"sm_hw_light_lamp_ext_a","label":"Light Lamp EXT A","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","light lamp ext a","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Light_Lamp_EXT_A.SM_HW_Light_Lamp_EXT_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_light_lamp_ext_b","label":"Light Lamp EXT B","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","light lamp ext b","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Light_Lamp_EXT_B.SM_HW_Light_Lamp_EXT_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_ceiling_generic","label":"LightFixture Ceiling Generic","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture ceiling generic","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_Ceiling_Generic.SM_HW_LightFixture_Ceiling_Generic","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":94,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_ceilingc","label":"LightFixture CeilingC","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture ceilingc","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_CeilingC.SM_HW_LightFixture_CeilingC","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":94,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_wall_a","label":"LightFixture Wall A","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture wall a","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_Wall_A.SM_HW_LightFixture_Wall_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_wall_b","label":"LightFixture Wall B","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture wall b","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_Wall_B.SM_HW_LightFixture_Wall_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_wall_generic","label":"LightFixture Wall Generic","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture wall generic","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_Wall_Generic.SM_HW_LightFixture_Wall_Generic","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_walla","label":"LightFixture WallA","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture walla","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_WallA.SM_HW_LightFixture_WallA","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_wallc","label":"LightFixture WallC","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture wallc","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_WallC.SM_HW_LightFixture_WallC","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_wallf","label":"LightFixture WallF","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture wallf","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_WallF.SM_HW_LightFixture_WallF","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixture_wallh","label":"LightFixture WallH","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixture wallh","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixture_WallH.SM_HW_LightFixture_WallH","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_hw_lightfixtures_walle","label":"LightFixtures WallE","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","lightfixtures walle","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_LightFixtures_WallE.SM_HW_LightFixtures_WallE","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70,"renderRisk":"sublevel"},
        {"id":"sm_sanc_roht_redlantern_01_floating","label":"RoHT RedLantern 01 Floating","category":"Iluminação","legacyCategory":"Iluminação & Braseiros","tags":["iluminação & braseiros","roht redlantern 01 floating","iluminação","alto","luz","iluminacao","lampada"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_RoHT_RedLantern_01_Floating.SM_Sanc_RoHT_RedLantern_01_Floating","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_bench_noprop","label":"Banco","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","bench noprop","cadeiras","medio","médio","banco"],"model":"/Game/Gameplay/Stations/Bench/Props/SM_Bench_NoProp.SM_Bench_NoProp","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hm_bench_a","label":"Banco de Hogsmeade","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","bench a","cadeiras","medio","médio","banco de hogsmeade","banco"],"model":"/Game/Gameplay/Stations/Bench/Props/SM_HM_Bench_A.SM_HM_Bench_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_bench_a1_2p","label":"Banco de Hogwarts","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","bench a1 2p","cadeiras","medio","médio","banco de hogwarts","banco"],"model":"/Game/Gameplay/Stations/Bench/Props/SM_HW_Bench_A1_2P.SM_HW_Bench_A1_2P","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_woodenbench_ac_2p","label":"Banco de Madeira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","woodenbench ac 2p","cadeiras","medio","médio","banco de madeira","banco"],"model":"/Game/Gameplay/Stations/Bench/Props/SM_HW_WoodenBench_AC_2P.SM_HW_WoodenBench_AC_2P","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_woodenbench_a_2p","label":"Banco de Madeira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","woodenbench a 2p","cadeiras","medio","médio","banco de madeira","banco"],"model":"/Game/Gameplay/Stations/Bench/Props/SM_HW_WoodenBench_A_2P.SM_HW_WoodenBench_A_2P","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_stonebench_a","label":"Banco de Pedra","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","stonebench a","cadeiras","medio","médio","banco de pedra","banco"],"model":"/Game/Gameplay/Stations/Bench/Props/SM_HW_StoneBench_A.SM_HW_StoneBench_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_stonebench_b","label":"Banco de Pedra","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","stonebench b","cadeiras","medio","médio","banco de pedra","banco"],"model":"/Game/Gameplay/Stations/Bench/Props/SM_HW_StoneBench_B.SM_HW_StoneBench_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_stonebench_a_1p","label":"Banco de Pedra","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","stonebench a 1p","cadeiras","medio","médio","banco de pedra","banco"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_StoneBench_A_1P.SM_HW_StoneBench_A_1P","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_courtyard_bench_a","label":"Banco do Patio","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","courtyard bench a","cadeiras","medio","médio","banco do patio","banco"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Courtyard_Bench_A.SM_HW_Courtyard_Bench_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_greathall_bench_a","label":"Banco do Salao Principal","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","greathall bench a","cadeiras","medio","médio","banco do salao principal","banco"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_GreatHall_Bench_A.SM_HW_GreatHall_Bench_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_greathall_bench_b","label":"Banco do Salao Principal","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","greathall bench b","cadeiras","medio","médio","banco do salao principal","banco"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_GreatHall_Bench_B.SM_HW_GreatHall_Bench_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_bench_noprop_4p","label":"Banco Longo","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","bench","bench noprop 4p","cadeiras","medio","médio","banco longo","banco"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_Bench_NoProp_4p.SM_Bench_NoProp_4p","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hm_stool_a","label":"Banqueta de Madeira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","stool","stool a","cadeiras","medio","médio","banqueta de madeira","banqueta","banquinho"],"model":"/Game/Environment/Hogsmeade/Meshes/Props/SM_HM_Stool_A.SM_HM_Stool_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_potion_stool_a","label":"Banqueta de Pocoes","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","stool","potion stool a","cadeiras","medio","médio","banqueta de pocoes","banqueta","banquinho","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Potion_Stool_A.SM_HW_Potion_Stool_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hm_3broom_chair_a_2","label":"Banqueta de Taverna","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","stool","3broom chair a 2","cadeiras","medio","médio","banqueta de taverna","cadeira"],"model":"/Game/Gameplay/Stations/Chair/StoolTall/Props/SM_HM_3Broom_Chair_A_2.SM_HM_3Broom_Chair_A_2","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hm_tavern_stool_a","label":"Banqueta de Taverna","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","stool","tavern stool a","cadeiras","medio","médio","banqueta de taverna","banqueta","banquinho"],"model":"/Game/Environment/Hogsmeade/Meshes/Props/SM_HM_Tavern_Stool_A.SM_HM_Tavern_Stool_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_bcprops_stool_001_d_breakable","label":"Banquinho de Madeira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","stool","bcprops stool 001 d breakable","cadeiras","medio","médio","banquinho de madeira","banqueta","banquinho"],"model":"/Game/Gameplay/Stations/Chair/Breakable/Props/SM_BCProps_Stool_001_D_BREAKABLE.SM_BCProps_Stool_001_D_BREAKABLE","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_chair_noprop_1x1p","label":"Cadeira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","chair noprop 1x1p","cadeiras","medio","médio","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Chair1x1p/Props/SM_Chair_NoProp_1x1P.SM_Chair_NoProp_1x1P","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_chair_noprop","label":"Cadeira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","chair noprop","cadeiras","medio","médio","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_Chair_NoProp.SM_Chair_NoProp","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_storage_draped_chair_a","label":"Cadeira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","storage draped chair a","cadeiras","medio","médio","cadeira"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Storage_Draped_Chair_A.SM_HW_Storage_Draped_Chair_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_l_chair_a","label":"Cadeira da Biblioteca","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","chair a","cadeiras","medio","médio","cadeira da biblioteca","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_L_Chair_A.SM_HW_L_Chair_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_l_chair_b","label":"Cadeira da Biblioteca","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","chair b","cadeiras","medio","médio","cadeira da biblioteca","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_L_Chair_B.SM_HW_L_Chair_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_l_chair_b_noarms","label":"Cadeira de Carteira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","desk","chair b noarms","cadeiras","medio","médio","cadeira de carteira","cadeira"],"model":"/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_L_Chair_B_NoArms.SM_HW_L_Chair_B_NoArms","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_chair_b_noarms_green","label":"Cadeira de Carteira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","desk","chair b noarms green","cadeiras","medio","médio","cadeira de carteira","cadeira"],"model":"/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_L_Chair_B_NoArms_Green.SM_HW_L_Chair_B_NoArms_Green","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_hb_chair_a","label":"Cadeira de Classe","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","hb chair a","cadeiras","medio","médio","cadeira de classe","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_HB_Chair_A.SM_HW_HB_Chair_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_rt_chaira","label":"Cadeira de Classe","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","rt chaira","cadeiras","medio","médio","cadeira de classe","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_RT_ChairA.SM_HW_RT_ChairA","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_chair_leather_a_2","label":"Cadeira de Estudo","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","desk","chair leather a","cadeiras","medio","médio","cadeira de estudo","cadeira"],"model":"/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_Chair_Leather_A.SM_HW_Chair_Leather_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hm_chair_a","label":"Cadeira de Hogsmeade","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","chair a","cadeiras","medio","médio","cadeira de hogsmeade","cadeira"],"model":"/Game/Environment/Hogsmeade/Meshes/Props/SM_HM_Chair_A.SM_HM_Chair_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_l_chair_c","label":"Cadeira de Madeira","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","cadeiras","medio","médio","cadeira de madeira","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_L_Chair_C.SM_HW_L_Chair_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":60},
        {"id":"sm_hw_l_chair_b_green","label":"Cadeira Estofada","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","chair","chair b green","cadeiras","medio","médio","cadeira estofada","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_L_Chair_B_Green.SM_HW_L_Chair_B_Green","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hw_tablechair_c","label":"Carteira de Aula","category":"Mesas","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","desk","tablechair","mesas","medio","médio","carteira de aula","cadeira","mesa"],"model":"/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_TableChair_C.SM_HW_TableChair_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":66},
        {"id":"bp_leapingtoadstool_c","label":"LeapingToadstool","category":"Plantas & Herbologia","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","leapingtoadstool","plantas & herbologia","medio","médio","banqueta","banquinho"],"model":"/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_LeapingToadstool.BP_LeapingToadstool_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":62,"renderRisk":"blueprint"},
        {"id":"sm_highledge_2s","label":"Peitoril de Pedra","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","wall","highledge 2s","cadeiras","medio","médio","peitoril de pedra"],"model":"/Game/Gameplay/Stations/Bench/Props/SM_HighLedge_2s.SM_HighLedge_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_sd_armchair_a","label":"Poltrona Comunal","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","sd armchair a","cadeiras","medio","médio","poltrona comunal","cadeira","poltrona"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_SD_Armchair_A.SM_HW_SD_Armchair_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_armchair_rav_a","label":"Poltrona da Corvinal","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","armchair rav a","cadeiras","medio","médio","poltrona da corvinal","cadeira","poltrona"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Armchair_RAV_A.SM_HW_Armchair_RAV_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_headmaster_chair_a","label":"Poltrona da Diretoria","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","headmaster chair a","cadeiras","medio","médio","poltrona da diretoria","cadeira"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Headmaster_Chair_A.SM_HW_Headmaster_Chair_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_chair_grf_common","label":"Poltrona da Grifinoria","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","chair grf common","cadeiras","medio","médio","poltrona da grifinoria","cadeira"],"model":"/Game/Environment/Hogwarts/SUB_GryffindorTower/Meshes/Props/SM_Chair_GRF_Common.SM_Chair_GRF_Common","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":64,"renderRisk":"sublevel"},
        {"id":"sm_hw_armchair_huf_a","label":"Poltrona da Lufa-Lufa","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","armchair huf a","cadeiras","medio","médio","poltrona da lufa-lufa","cadeira","poltrona"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Armchair_HUF_A.SM_HW_Armchair_HUF_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_sd_armchair_b_green","label":"Poltrona da Sonserina","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","sd armchair b green","cadeiras","medio","médio","poltrona da sonserina","cadeira","poltrona"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_SD_Armchair_B_Green.SM_HW_SD_Armchair_B_Green","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_armchair_leather","label":"Poltrona de Couro","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","armchair leather","cadeiras","medio","médio","poltrona de couro","cadeira","poltrona"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_ArmChair_Leather.SM_ArmChair_Leather","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_chair_leather_a","label":"Poltrona de Couro","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","chair leather a","cadeiras","medio","médio","poltrona de couro","cadeira"],"model":"/Game/Gameplay/Stations/Chair/Props/SM_HW_Chair_Leather_A.SM_HW_Chair_Leather_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":40},
        {"id":"sm_hm_armchair_a","label":"Poltrona de Hogsmeade","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["mobília · cadeiras & bancos","armchair","armchair a","cadeiras","medio","médio","poltrona de hogsmeade","cadeira","poltrona"],"model":"/Game/Environment/Hogsmeade/Meshes/Props/SM_HM_Armchair_A.SM_HM_Armchair_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_freestanding_1s","label":"Cama","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","freestanding 1s","camas","medio","médio","cama"],"model":"/Game/Gameplay/Stations/Bed/Props/SM_FreeStanding_1s.SM_FreeStanding_1s","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_bed_rav_a","label":"Cama da Corvinal","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","bed rav a","camas","medio","médio","cama da corvinal","cama"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Bed_RAV_A.SM_HW_Bed_RAV_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_bed_grf_a","label":"Cama da Grifinoria","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","bed grf a","camas","medio","médio","cama da grifinoria","cama"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Bed_GRF_A.SM_HW_Bed_GRF_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_bed_huf_a","label":"Cama da Lufa-Lufa","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","bed huf a","camas","medio","médio","cama da lufa-lufa","cama"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Bed_HUF_A.SM_HW_Bed_HUF_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_bed_sly_a","label":"Cama da Sonserina","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","bed sly a","camas","medio","médio","cama da sonserina","cama"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Bed_SLY_A.SM_HW_Bed_SLY_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_ol_bed_cot_a","label":"Cama de Campanha","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","bed cot a","camas","medio","médio","cama de campanha","cama"],"model":"/Game/Environment/Overland_Common/Meshes/Props/SM_OL_Bed_Cot_A.SM_OL_Bed_Cot_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_bed_hm_twin_b","label":"Cama de Dormitorio","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","bed hm twin b","camas","medio","médio","cama de dormitorio","cama"],"model":"/Game/Gameplay/Stations/Bed/Props/SM_Bed_HM_Twin_B.SM_Bed_HM_Twin_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dorm_bed_a","label":"Cama de Dormitorio","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","dorm bed a","camas","medio","médio","cama de dormitorio","cama"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Dorm_Bed_A.SM_HW_Dorm_Bed_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_dorm_bed_b","label":"Cama de Dormitorio","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","dorm bed b","camas","medio","médio","cama de dormitorio","cama"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Dorm_Bed_B.SM_HW_Dorm_Bed_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hm_bed_a","label":"Cama de Hogsmeade","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","bed a","camas","medio","médio","cama de hogsmeade","cama"],"model":"/Game/Environment/Hogsmeade/Meshes/Props/SM_HM_Bed_A.SM_HM_Bed_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hm_bed_b","label":"Cama de Hogsmeade","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","bed b","camas","medio","médio","cama de hogsmeade","cama"],"model":"/Game/Environment/Hogsmeade/Meshes/Props/SM_HM_Bed_B.SM_HM_Bed_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_infirmary_bed_a","label":"Leito da Enfermaria","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","infirmary bed a","camas","medio","médio","leito da enfermaria","cama"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Infirmary_Bed_A.SM_HW_Infirmary_Bed_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_hospital_bed_a","label":"Leito Hospitalar","category":"Camas","legacyCategory":"Mobília · Camas","tags":["mobília · camas","bed","hospital bed a","camas","medio","médio","leito hospitalar","cama"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Hospital_Bed_A.SM_HW_Hospital_Bed_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_cabinet","label":"Cabinet","category":"Mobília","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","cabinet","mobília","medio","médio","armario","armário","guarda-roupa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Cabinet.SM_HW_Cabinet","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_sanc_cabinet_potnr","label":"Cabinet Potnr","category":"Mobília","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","cabinet potnr","mobília","medio","médio","armario","armário","guarda-roupa"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_Cabinet_Potnr.SM_Sanc_Cabinet_Potnr","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_desk_transfig_flat_2s","label":"Carteira de Transfiguracao","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","desk","desk transfig flat 2s","mesas","medio","médio","carteira de transfiguracao","escrivaninha","mesa"],"model":"/Game/Gameplay/Stations/Desk/Props/SM_Desk_Transfig_Flat_2s.SM_Desk_Transfig_Flat_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_desk_grf","label":"Escrivaninha Comunal","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","desk","desk grf","mesas","medio","médio","escrivaninha comunal","escrivaninha","mesa"],"model":"/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_Desk_GRF.SM_Desk_GRF","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_freestanding_1s_2_2","label":"FreeStanding 1s","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","freestanding 1s","mesas","medio","médio"],"model":"/Game/Gameplay/Stations/Desk/Props/SM_FreeStanding_1s.SM_FreeStanding_1s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hm_gladrags_wardrobea","label":"Gladrags WardrobeA","category":"Mobília","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","gladrags wardrobea","mobília","alto","armario","armário","guarda-roupa"],"model":"/Game/Environment/Hogsmeade/Common/Meshes/CabinetsAndDrawers/SM_HM_Gladrags_WardrobeA.SM_HM_Gladrags_WardrobeA","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_l_librariandesk_sm_hw_l_librariandesk","label":"Mesa da Biblioteca","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","desk","librariandesk sm hw l librariandesk","mesas","medio","médio","mesa da biblioteca","escrivaninha","mesa"],"model":"/Game/Gameplay/Stations/Desk/OfficeDesk/Props/SM_HW_L_LibrarianDesk_SM_HW_L_LibrarianDesk.SM_HW_L_LibrarianDesk_SM_HW_L_LibrarianDesk","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46},
        {"id":"sm_hw_desk_faculty_c","label":"Mesa de Professor","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","desk","desk faculty","mesas","medio","médio","mesa de professor","escrivaninha","mesa"],"model":"/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_Desk_Faculty_C.SM_HW_Desk_Faculty_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":66},
        {"id":"sm_pctable_playersstation","label":"PCTable PlayersStation","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","pctable playersstation","mesas","alto","mesa"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_PCTable_PlayersStation.SM_PCTable_PlayersStation","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_potiontablebasic1","label":"PotionTableBasic1","category":"Poções & Alquimia","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","potiontablebasic1","poções & alquimia","medio","médio","mesa","poção","pocao","alquimia"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_HW_PotionTableBasic1.SM_HW_PotionTableBasic1","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_sanc_potiontabledecorativebranch_01","label":"PotionTableDecorativeBranch 01","category":"Poções & Alquimia","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","potiontabledecorativebranch 01","poções & alquimia","medio","médio","mesa","poção","pocao","alquimia"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_PotionTableDecorativeBranch_01.SM_Sanc_PotionTableDecorativeBranch_01","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_shelf_2mwx2mt_b","label":"Shelf 2mWx2mT B","category":"Mobília","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","shelf 2mwx2mt b","mobília","medio","médio","estante","livros"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Shelf_2mWx2mT_B.SM_HW_Shelf_2mWx2mT_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_sidetable_c","label":"SideTable","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","sidetable","mesas","medio","médio","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_SideTable_C.SM_HW_SideTable_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_sidetable_a","label":"SideTable A","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","sidetable a","mesas","medio","médio","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_SideTable_A.SM_HW_SideTable_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_sidetable_curved","label":"SideTable Curved","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","sidetable curved","mesas","medio","médio","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_SideTable_Curved.SM_HW_SideTable_Curved","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_sidetable_d","label":"SideTable D","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","sidetable d","mesas","medio","médio","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_SideTable_D.SM_HW_SideTable_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_sidetable_h","label":"SideTable H","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","sidetable h","mesas","medio","médio","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_SideTable_H.SM_HW_SideTable_H","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_sidetable_k","label":"SideTable K","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","sidetable k","mesas","medio","médio","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_SideTable_K.SM_HW_SideTable_K","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_storage_draped_cabinet_a","label":"Storage Draped Cabinet A","category":"Mobília","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","storage draped cabinet a","mobília","medio","médio","armario","armário","guarda-roupa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Storage_Draped_Cabinet_A.SM_HW_Storage_Draped_Cabinet_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_storage_draped_cabinet_b","label":"Storage Draped Cabinet B","category":"Mobília","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","storage draped cabinet b","mobília","medio","médio","armario","armário","guarda-roupa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Storage_Draped_Cabinet_B.SM_HW_Storage_Draped_Cabinet_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_l_table_librarystudy","label":"Table LibraryStudy","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","table librarystudy","mesas","alto","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_L_Table_LibraryStudy.SM_HW_L_Table_LibraryStudy","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_table_round_a","label":"Table Round A","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","table round a","mesas","medio","médio","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Table_Round_A.SM_HW_Table_Round_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_tablediv","label":"TableDiv","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","tablediv","mesas","medio","médio","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_TableDiv.SM_HW_TableDiv","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_tablefancy","label":"TableFancy","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mobília · mesas & armários","tablefancy","mesas","alto","mesa"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_TableFancy.SM_HW_TableFancy","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_dao_dragonurn","label":"DragonUrn","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","dragonurn","decoração","alto","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_DragonUrn.SM_HW_DAO_DragonUrn","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_hb_plant_a","label":"HB Plant A","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","hb plant a","plantas & herbologia","medio","médio","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_HB_Plant_A.SM_HW_HB_Plant_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_plant_topiary_a","label":"Plant Topiary A","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","plant topiary a","plantas & herbologia","medio","médio","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_Plant_Topiary_A.SM_Plant_Topiary_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_plant_topiary_b","label":"Plant Topiary B","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","plant topiary b","plantas & herbologia","medio","médio","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_Plant_Topiary_B.SM_Plant_Topiary_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_plant_topiary_cb","label":"Plant Topiary CB","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","plant topiary cb","plantas & herbologia","medio","médio","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_Plant_Topiary_CB.SM_Plant_Topiary_CB","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_plant_topiary_d","label":"Plant Topiary D","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","plant topiary d","plantas & herbologia","alto","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_Plant_Topiary_D.SM_Plant_Topiary_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_plant_topiary_f","label":"Plant Topiary F","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","plant topiary f","plantas & herbologia","alto","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_Plant_Topiary_F.SM_Plant_Topiary_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_pot_c","label":"Pot","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pot","plantas & herbologia","medio","médio","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Pot_C.SM_HW_Pot_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":48},
        {"id":"sm_hw_pot_a","label":"Pot A","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pot a","plantas & herbologia","leve","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Pot_A.SM_HW_Pot_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pot_b","label":"Pot B","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pot b","plantas & herbologia","leve","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Pot_B.SM_HW_Pot_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pot_d","label":"Pot D","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pot d","plantas & herbologia","leve","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Pot_D.SM_HW_Pot_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pot_e","label":"Pot E","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pot e","plantas & herbologia","leve","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Pot_E.SM_HW_Pot_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pot_f","label":"Pot F","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pot f","plantas & herbologia","leve","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Pot_F.SM_HW_Pot_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pottedplant_palm_c","label":"PottedPlant Palm","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pottedplant palm","plantas & herbologia","medio","médio","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PottedPlant_Palm_C.SM_HW_PottedPlant_Palm_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_pottedplant_palm_a","label":"PottedPlant Palm A","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pottedplant palm a","plantas & herbologia","medio","médio","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PottedPlant_Palm_A.SM_HW_PottedPlant_Palm_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_pottedplant_palm_b","label":"PottedPlant Palm B","category":"Plantas & Herbologia","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","pottedplant palm b","plantas & herbologia","medio","médio","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PottedPlant_Palm_B.SM_HW_PottedPlant_Palm_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_urn_a","label":"Urn A","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","urn a","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Urn_A.SM_HW_Urn_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_urn_b","label":"Urn B","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","urn b","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Urn_B.SM_HW_Urn_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_urn_d","label":"Urn D","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","urn d","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Urn_D.SM_HW_Urn_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_urn_f","label":"Urn F","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","urn f","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Urn_F.SM_HW_Urn_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_vase_a","label":"Vase A","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","vase a","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Vase_A.SM_HW_Vase_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_vase_e","label":"Vase E","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","vase e","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Vase_E.SM_HW_Vase_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_vase_f","label":"Vase F","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","vase f","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Vase_F.SM_HW_Vase_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_vase_kelpie_c","label":"Vase Kelpie","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","vase kelpie","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Vase_Kelpie_C.SM_HW_Vase_Kelpie_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":66},
        {"id":"sm_hw_vase_kelpie_a","label":"Vase Kelpie A","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","vase kelpie a","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Vase_Kelpie_A.SM_HW_Vase_Kelpie_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_vase_kelpie_b","label":"Vase Kelpie B","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","vase kelpie b","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Vase_Kelpie_B.SM_HW_Vase_Kelpie_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_vase_kelpie_d","label":"Vase Kelpie D","category":"Decoração","legacyCategory":"Plantas & Vasos","tags":["plantas & vasos","vase kelpie d","decoração","medio","médio","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Vase_Kelpie_D.SM_HW_Vase_Kelpie_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_cauldron_a","label":"Cauldron A","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","cauldron a","poções & alquimia","medio","médio","caldeirão","caldeirao","poção","pocao"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Cauldron_A.SM_HW_Cauldron_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_sanc_cauldronplatinum_01a","label":"CauldronPlatinum 01A","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","cauldronplatinum 01a","poções & alquimia","alto","caldeirão","caldeirao","poção","pocao"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_CauldronPlatinum_01A.SM_Sanc_CauldronPlatinum_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_sanc_glassdistilery_01a","label":"GlassDistilery 01A","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","glassdistilery 01a","poções & alquimia","medio","médio"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_GlassDistilery_01A.SM_Sanc_GlassDistilery_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_sanc_pestlemortar_01a","label":"PestleMortar 01A","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","pestlemortar 01a","poções & alquimia","leve"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_PestleMortar_01A.SM_Sanc_PestleMortar_01A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_pitionsingredient_aa_batwings","label":"PitionsIngredient AA Batwings","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","pitionsingredient aa batwings","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PitionsIngredient_AA_Batwings.SM_HW_PC_PitionsIngredient_AA_Batwings","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_pitionsingredient_aa_driedherbs","label":"PitionsIngredient AA DriedHerbs","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","pitionsingredient aa driedherbs","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PitionsIngredient_AA_DriedHerbs.SM_HW_PC_PitionsIngredient_AA_DriedHerbs","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_pitionsingredient_aa_plants","label":"PitionsIngredient AA Plants","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","pitionsingredient aa plants","poções & alquimia","leve","poção","pocao","alquimia","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PitionsIngredient_AA_Plants.SM_HW_PC_PitionsIngredient_AA_Plants","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_pitionsingredient_aa_plants3","label":"PitionsIngredient AA Plants3","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","pitionsingredient aa plants3","poções & alquimia","leve","poção","pocao","alquimia","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PitionsIngredient_AA_Plants3.SM_HW_PC_PitionsIngredient_AA_Plants3","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_pitionsingredient_aa_tentacles","label":"PitionsIngredient AA Tentacles","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","pitionsingredient aa tentacles","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PitionsIngredient_AA_Tentacles.SM_HW_PC_PitionsIngredient_AA_Tentacles","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_pitionsingredient_ab_bones","label":"PitionsIngredient AB Bones","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","pitionsingredient ab bones","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PitionsIngredient_AB_Bones.SM_HW_PC_PitionsIngredient_AB_Bones","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_pitionsingredient_ab_plants1","label":"PitionsIngredient AB Plants1","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","pitionsingredient ab plants1","poções & alquimia","leve","poção","pocao","alquimia","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PitionsIngredient_AB_Plants1.SM_HW_PC_PitionsIngredient_AB_Plants1","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_aa","label":"PotionsIngredient AA","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient aa","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_AA.SM_HW_PC_PotionsIngredient_AA","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_ab","label":"PotionsIngredient AB","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient ab","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_AB.SM_HW_PC_PotionsIngredient_AB","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_animalbones","label":"PotionsIngredient AnimalBones","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient animalbones","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_AnimalBones.SM_HW_PC_PotionsIngredient_AnimalBones","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_batwings","label":"PotionsIngredient Batwings","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient batwings","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Batwings.SM_HW_PC_PotionsIngredient_Batwings","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_driedherbs1","label":"PotionsIngredient DriedHerbs1","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient driedherbs1","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_DriedHerbs1.SM_HW_PC_PotionsIngredient_DriedHerbs1","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_driedherbs2","label":"PotionsIngredient DriedHerbs2","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient driedherbs2","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_DriedHerbs2.SM_HW_PC_PotionsIngredient_DriedHerbs2","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_driedherbs3","label":"PotionsIngredient DriedHerbs3","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient driedherbs3","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_DriedHerbs3.SM_HW_PC_PotionsIngredient_DriedHerbs3","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_leaves","label":"PotionsIngredient Leaves","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient leaves","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Leaves.SM_HW_PC_PotionsIngredient_Leaves","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_plants1","label":"PotionsIngredient Plants1","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient plants1","poções & alquimia","leve","poção","pocao","alquimia","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Plants1.SM_HW_PC_PotionsIngredient_Plants1","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_plants2","label":"PotionsIngredient Plants2","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient plants2","poções & alquimia","leve","poção","pocao","alquimia","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Plants2.SM_HW_PC_PotionsIngredient_Plants2","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_plants3","label":"PotionsIngredient Plants3","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient plants3","poções & alquimia","leve","poção","pocao","alquimia","planta","vaso"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Plants3.SM_HW_PC_PotionsIngredient_Plants3","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_snakeskeletiao","label":"PotionsIngredient SnakeSkeletiao","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient snakeskeletiao","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_SnakeSkeletiao.SM_HW_PC_PotionsIngredient_SnakeSkeletiao","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_teeth","label":"PotionsIngredient Teeth","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient teeth","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Teeth.SM_HW_PC_PotionsIngredient_Teeth","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_pc_potionsingredient_tentacles","label":"PotionsIngredient Tentacles","category":"Poções & Alquimia","legacyCategory":"Poções & Ingredientes","tags":["poções & ingredientes","potionsingredient tentacles","poções & alquimia","leve","poção","pocao","alquimia"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_PC_PotionsIngredient_Tentacles.SM_HW_PC_PotionsIngredient_Tentacles","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_sanc_beasttoy_quidditchquaffle","label":"BeastToy QuidditchQuaffle","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","beasttoy quidditchquaffle","medio","médio","quadribol"],"model":"/Game/Gameplay/Nurturing/Creatures/Meshes/Toys/SM_Sanc_BeastToy_QuidditchQuaffle.SM_Sanc_BeastToy_QuidditchQuaffle","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_bludgerpractice_2s","label":"BludgerPractice 2s","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","bludgerpractice 2s","medio","médio","quadribol"],"model":"/Game/Gameplay/Stations/Stand/Props/SM_BludgerPractice_2s.SM_BludgerPractice_2s","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_cage_snitch","label":"Cage Snitch","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","cage snitch","leve","quadribol"],"model":"/Game/Environment/Hogwarts/Blueprints/Meshes/SM_HW_Cage_Snitch.SM_HW_Cage_Snitch","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_cage_snitch_lid","label":"Cage Snitch Lid","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","cage snitch lid","leve","quadribol"],"model":"/Game/Environment/Hogwarts/Blueprints/Meshes/SM_HW_Cage_Snitch_Lid.SM_HW_Cage_Snitch_Lid","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_sanc_goldensnitchornament","label":"GoldenSnitchOrnament","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","goldensnitchornament","leve","quadribol"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_GoldenSnitchOrnament.SM_Sanc_GoldenSnitchOrnament","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hm_quid_ballbox_quaffle_a","label":"Quid BallBox Quaffle A","category":"Baús & Recipientes","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","quid ballbox quaffle a","baús & recipientes","medio","médio","quadribol"],"model":"/Game/Environment/Hogsmeade/Common/Meshes/Containers/SM_HM_Quid_BallBox_Quaffle_A.SM_HM_Quid_BallBox_Quaffle_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hm_quid_ballbox_quaffle_bludger","label":"Quid BallBox Quaffle Bludger","category":"Baús & Recipientes","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","quid ballbox quaffle bludger","baús & recipientes","medio","médio","quadribol"],"model":"/Game/Environment/Hogsmeade/Common/Meshes/Containers/SM_HM_Quid_BallBox_Quaffle_Bludger.SM_HM_Quid_BallBox_Quaffle_Bludger","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hm_quid_heavybat","label":"Quid HeavyBat","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","quid heavybat","medio","médio","quadribol"],"model":"/Game/Gameplay/Stations/ChildProps/Hogwarts/Quidditch/SM_HM_Quid_HeavyBat.SM_HM_Quid_HeavyBat","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hm_quid_snitch","label":"Quid Snitch","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","quid snitch","leve","quadribol"],"model":"/Game/Environment/Hogsmeade/Common/Meshes/MiscDecorations/SM_HM_Quid_Snitch.SM_HM_Quid_Snitch","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hm_quidditch_trophya","label":"Quidditch TrophyA","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","quidditch trophya","medio","médio","quadribol","troféu","trofeu"],"model":"/Game/Environment/Hogsmeade/Common/Meshes/MiscDecorations/SM_HM_Quidditch_TrophyA.SM_HM_Quidditch_TrophyA","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_sanc_quidditchdiagrams","label":"QuidditchDiagrams","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","quidditchdiagrams","medio","médio","quadribol"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_QuidditchDiagrams.SM_Sanc_QuidditchDiagrams","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_hw_quidditchpitch_hoopbaskets_b","label":"QuidditchPitch HoopBaskets B","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","quidditchpitch hoopbaskets b","alto","quadribol"],"model":"/Game/Environment/Hogwarts/SUB_QuidditchPitch/Static_Mesh/KIT_Ext/SM_HW_QuidditchPitch_HoopBaskets_B.SM_HW_QuidditchPitch_HoopBaskets_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":94,"renderRisk":"sublevel"},
        {"id":"sm_hw_trophyplaque_a","label":"TrophyPlaque A","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","trophyplaque a","medio","médio","troféu","trofeu"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_TrophyPlaque_A.SM_HW_TrophyPlaque_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_trophyplaque_d","label":"TrophyPlaque D","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","trophyplaque d","medio","médio","troféu","trofeu"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_TrophyPlaque_D.SM_HW_TrophyPlaque_D","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_trophyplaque_e","label":"TrophyPlaque E","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","trophyplaque e","medio","médio","troféu","trofeu"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_TrophyPlaque_E.SM_HW_TrophyPlaque_E","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_trophyplaque_f","label":"TrophyPlaque F","category":"Quadribol & Troféus","legacyCategory":"Quadribol & Troféus","tags":["quadribol & troféus","trophyplaque f","medio","médio","troféu","trofeu"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_TrophyPlaque_F.SM_HW_TrophyPlaque_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"bp_ashwinderegg_nest_c","label":"AshwinderEgg Nest","category":"Natureza / Pedras / Árvores","legacyCategory":"Recursos & Colheita","tags":["recursos & colheita","ashwinderegg nest","natureza / pedras / árvores","medio","médio"],"model":"/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_AshwinderEgg_Nest.BP_AshwinderEgg_Nest_C","defaults":{"scale":1,"collision":false},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":56,"renderRisk":"blueprint"},
        {"id":"bp_horklump_c","label":"Horklump","category":"Plantas & Herbologia","legacyCategory":"Recursos & Colheita","tags":["recursos & colheita","horklump","plantas & herbologia","medio","médio"],"model":"/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_Horklump.BP_Horklump_C","defaults":{"scale":1,"collision":false},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":68,"renderRisk":"blueprint"},
        {"id":"bp_lacewingfly_c","label":"LacewingFly","category":"Natureza / Pedras / Árvores","legacyCategory":"Recursos & Colheita","tags":["recursos & colheita","lacewingfly","natureza / pedras / árvores","medio","médio"],"model":"/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_LacewingFly.BP_LacewingFly_C","defaults":{"scale":1,"collision":false},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":56,"renderRisk":"blueprint"},
        {"id":"bp_leechforagable_c","label":"LeechForagable","category":"Natureza / Pedras / Árvores","legacyCategory":"Recursos & Colheita","tags":["recursos & colheita","leechforagable","natureza / pedras / árvores","medio","médio"],"model":"/Game/Gameplay/InventoryObjects/Foraging/Blueprints/BP_LeechForagable.BP_LeechForagable_C","defaults":{"scale":1,"collision":false},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":56,"renderRisk":"blueprint"},
        {"id":"bp_moonstone_l_c","label":"Moonstone L","category":"Natureza / Pedras / Árvores","legacyCategory":"Recursos & Colheita","tags":["recursos & colheita","moonstone l","natureza / pedras / árvores","alto","pedra da lua","pedra"],"model":"/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_L.BP_Moonstone_L_C","defaults":{"scale":1,"collision":false},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":74,"renderRisk":"blueprint"},
        {"id":"bp_moonstone_m_c","label":"Moonstone M","category":"Natureza / Pedras / Árvores","legacyCategory":"Recursos & Colheita","tags":["recursos & colheita","moonstone m","natureza / pedras / árvores","alto","pedra da lua","pedra"],"model":"/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_M.BP_Moonstone_M_C","defaults":{"scale":1,"collision":false},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":74,"renderRisk":"blueprint"},
        {"id":"bp_moonstone_s_c","label":"Moonstone S","category":"Natureza / Pedras / Árvores","legacyCategory":"Recursos & Colheita","tags":["recursos & colheita","moonstone s","natureza / pedras / árvores","medio","médio","pedra da lua","pedra"],"model":"/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C","defaults":{"scale":1,"collision":false},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":56,"renderRisk":"blueprint"},
        {"id":"sm_hw_christmas_ornament_a","label":"Christmas Ornament A","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","christmas ornament a","tapetes & brasões","leve"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Christmas_Ornament_A.SM_HW_Christmas_Ornament_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_christmas_ornament_f","label":"Christmas Ornament F","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","christmas ornament f","tapetes & brasões","leve"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Christmas_Ornament_F.SM_HW_Christmas_Ornament_F","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_christmas_ornament_g","label":"Christmas Ornament G","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","christmas ornament g","tapetes & brasões","leve"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Christmas_Ornament_G.SM_HW_Christmas_Ornament_G","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"leve","costScore":28},
        {"id":"sm_hw_crest","label":"Crest","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","crest","tapetes & brasões","medio","médio","brasão","brasao"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Crest.SM_HW_Crest","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_crestplaque_b","label":"CrestPlaque B","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","crestplaque b","tapetes & brasões","medio","médio","brasão","brasao"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_CrestPlaque_B.SM_HW_CrestPlaque_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_curtain_sm_b","label":"Curtain Sm B","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","curtain sm b","tapetes & brasões","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Curtain_Sm_B.SM_HW_Curtain_Sm_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_plaque_b","label":"Plaque B","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","plaque b","tapetes & brasões","medio","médio"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Plaque_B.SM_HW_Plaque_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":40},
        {"id":"sm_sanc_rug_large_mzoo","label":"Rug Large Mzoo","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rug large mzoo","tapetes & brasões","alto","tapete"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_Rug_Large_Mzoo.SM_Sanc_Rug_Large_Mzoo","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_sanc_rug_med_dwiz","label":"Rug Med Dwiz","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rug med dwiz","tapetes & brasões","medio","médio","tapete"],"model":"/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_Rug_Med_Dwiz.SM_Sanc_Rug_Med_Dwiz","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_rug_u_3w","label":"Rug U 3W","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rug u 3w","tapetes & brasões","medio","médio","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Rug_U_3W.SM_HW_Rug_U_3W","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_rug_wrinked_a","label":"Rug Wrinked A","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rug wrinked a","tapetes & brasões","medio","médio","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Rug_Wrinked_A.SM_HW_Rug_Wrinked_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_rugbraided_a","label":"RugBraided A","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugbraided a","tapetes & brasões","medio","médio","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugBraided_A.SM_HW_RugBraided_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_rugbraided_b","label":"RugBraided B","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugbraided b","tapetes & brasões","medio","médio","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugBraided_B.SM_HW_RugBraided_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_rugc_end","label":"RugC End","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugc end","tapetes & brasões","medio","médio","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugC_End.SM_HW_RugC_End","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_rugc_middle","label":"RugC Middle","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugc middle","tapetes & brasões","medio","médio","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugC_Middle.SM_HW_RugC_Middle","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_rugj_end","label":"RugJ End","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugj end","tapetes & brasões","alto","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugJ_End.SM_HW_RugJ_End","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_rugj_middle","label":"RugJ Middle","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugj middle","tapetes & brasões","alto","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugJ_Middle.SM_HW_RugJ_Middle","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_rugq_end","label":"RugQ End","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugq end","tapetes & brasões","alto","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugQ_End.SM_HW_RugQ_End","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_rugq_middle","label":"RugQ Middle","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugq middle","tapetes & brasões","alto","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugQ_Middle.SM_HW_RugQ_Middle","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_rugtasslee","label":"RugTassleE","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","rugtasslee","tapetes & brasões","medio","médio","tapete"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_RugTassleE.SM_HW_RugTassleE","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_tapestry_3x6_green_b","label":"Tapestry 3x6 Green B","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","tapestry 3x6 green b","tapetes & brasões","medio","médio","tapeçaria","tapecaria"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Tapestry_3x6_Green_B.SM_HW_Tapestry_3x6_Green_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_tapestry_3x6_red_b","label":"Tapestry 3x6 Red B","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","tapestry 3x6 red b","tapetes & brasões","medio","médio","tapeçaria","tapecaria"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Tapestry_3x6_Red_B.SM_HW_Tapestry_3x6_Red_B","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_hw_tapestry_6x6_red_a","label":"Tapestry 6x6 Red A","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","tapestry 6x6 red a","tapetes & brasões","alto","tapeçaria","tapecaria"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Tapestry_6x6_Red_A.SM_HW_Tapestry_6x6_Red_A","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":70},
        {"id":"sm_hw_tapestry_6x7_c","label":"Tapestry 6x7","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","tapestry 6x7","tapetes & brasões","alto","tapeçaria","tapecaria"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Tapestry_6x7_C.SM_HW_Tapestry_6x7_C","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"alto","costScore":90},
        {"id":"sm_hw_tapestry_bracket","label":"Tapestry Bracket","category":"Tapetes & Brasões","legacyCategory":"Tapetes, Tapeçarias & Brasões","tags":["tapetes, tapeçarias & brasões","tapestry bracket","tapetes & brasões","medio","médio","tapeçaria","tapecaria"],"model":"/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Tapestry_Bracket.SM_HW_Tapestry_Bracket","defaults":{"scale":1,"collision":true},"validated":true,"source":"arcanemp-binary","visualCost":"medio","costScore":46},
        {"id":"sm_deskchair_propless_1s_convsocket_l","label":"Cadeira de Estudo (Sem Mesa)","category":"Cadeiras","legacyCategory":"Mobília · Cadeiras & Bancos","tags":["cadeira","estudo","assento","seating","deskchair","cadeiras","mobília · cadeiras & bancos","medio","médio","cadeira de estudo (sem mesa)","escrivaninha","mesa"],"model":"/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_DeskChair_Propless_1s_ConvSocket_L.SM_DeskChair_Propless_1s_ConvSocket_L","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46,"iconHint":"sm_hw_l_chair_a"},
        {"id":"sm_hw_tablechair_c_convsocket_l","label":"Conjunto Mesa e Cadeira C (Socket)","category":"Mesas","legacyCategory":"Mobília · Mesas & Armários","tags":["mesa","cadeira","estudo","seating","tablechair","mesas","mobília · mesas & armários","medio","médio","conjunto mesa e cadeira c (socket)"],"model":"/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_TableChair_C_ConvSocket_L.SM_HW_TableChair_C_ConvSocket_L","defaults":{"scale":1,"collision":true},"validated":true,"source":"seating.default.json","visualCost":"medio","costScore":46,"iconHint":"sm_hw_tablechair_c"},
    ].map((item) => Object.freeze(item)));

    const EXPORTS = Object.freeze({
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
        HL_NEUTRAL_TRANSITION_CLIP,
        HL_POSE_TRANSITIONS,
        resolvePoseFamily,
        buildSmoothTransitionChain,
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
        CURATED_NPC_INTERACT_ANIMATIONS,
        DEFAULT_AUDIO_CUES,
        CURATED_SFX_CUES,
        CURATED_VFX_ASSETS,
        PROP_VISUAL_COSTS,
        PROP_CATEGORIES,
        classifyPropCategory,
        computePropVisualCost,
        PROP_CATALOG: PROP_CATALOG.map((item) => Object.freeze({ ...item, ...computePropVisualCost(item) })),
    });

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = EXPORTS;
    }
    if (global) {
        global.ViccsBuilderConstants = EXPORTS;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
