// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Catálogo Radial de Talentos (5 Setores HL, 50 Nós)
// Arquivo: server/catalog.js
//
// Invariante: ZERO nó placebo. 100% dos efeitos pertencem à allowlist
// de hooks reais do servidor (viccs-spells, viccs-needs, viccs-core.xp,
// broom e viccs-economy).
// ═══════════════════════════════════════════════════════════════

'use strict';

const ALLOWED_EFFECT_HOOKS = Object.freeze([
    'spells.damageMult',
    'spells.pvpDamageMult',
    'spells.healMult',
    'spells.manaCostMult',
    'spells.cooldownMult',
    'spells.drainMult',
    'needs.manaMaxBonus',
    'needs.manaRegenMult',
    'needs.shieldMaxBonus',
    'needs.hungerDecayMult',
    'needs.thirstDecayMult',
    'xp.sourceMult.spell_learned',
    'xp.sourceMult.lesson_completed',
    'xp.sourceMult.quest_completed',
    'xp.sourceMult.mob_defeated',
    'xp.sourceMult.item_collected',
    'broom.speedMult',
    'broom.upgradeTierBonus',
    'economy.questBonusPct',
]);

const ALLOWED_EFFECT_HOOK_SET = new Set(ALLOWED_EFFECT_HOOKS);

const HOOK_LABELS_PT = Object.freeze({
    'spells.damageMult': { label: 'Dano de Feitiços', kind: 'pct', positiveGood: true },
    'spells.pvpDamageMult': { label: 'Dano em Duelo (PvP)', kind: 'pct', positiveGood: true },
    'spells.healMult': { label: 'Eficiência de Cura', kind: 'pct', positiveGood: true },
    'spells.manaCostMult': { label: 'Custo de Mana', kind: 'pct', positiveGood: false },
    'spells.cooldownMult': { label: 'Tempo de Recarga', kind: 'pct', positiveGood: false },
    'spells.drainMult': { label: 'Dreno Arcano', kind: 'pct', positiveGood: true },
    'needs.manaMaxBonus': { label: 'Mana Máxima', kind: 'flat', unit: '', positiveGood: true },
    'needs.manaRegenMult': { label: 'Regeneração de Mana', kind: 'pct', positiveGood: true },
    'needs.shieldMaxBonus': { label: 'Escudo Máximo', kind: 'flat', unit: '', positiveGood: true },
    'needs.hungerDecayMult': { label: 'Desgaste de Fome', kind: 'pct', positiveGood: false },
    'needs.thirstDecayMult': { label: 'Desgaste de Sede', kind: 'pct', positiveGood: false },
    'xp.sourceMult.spell_learned': { label: 'XP por Feitiço Aprendido', kind: 'pct', positiveGood: true },
    'xp.sourceMult.lesson_completed': { label: 'XP por Aula Concluída', kind: 'pct', positiveGood: true },
    'xp.sourceMult.quest_completed': { label: 'XP por Missão Concluída', kind: 'pct', positiveGood: true },
    'xp.sourceMult.mob_defeated': { label: 'XP por Criatura Derrotada', kind: 'pct', positiveGood: true },
    'xp.sourceMult.item_collected': { label: 'XP por Coleta', kind: 'pct', positiveGood: true },
    'broom.speedMult': { label: 'Velocidade na Vassoura', kind: 'pct', positiveGood: true },
    'broom.upgradeTierBonus': { label: 'Tier de Upgrade da Vassoura', kind: 'flat', unit: ' tier', positiveGood: true },
    'economy.questBonusPct': { label: 'Galeões em Missões', kind: 'pctRaw', positiveGood: true },
});

const SECTORS = Object.freeze([
    {
        id: 'core',
        label: 'Essencial',
        shortLabel: 'Essencial',
        angleDeg: -90,
        color: '#D89B35',
        colorBright: '#F5D276',
        description: 'Fundamentos arcanos, proteção, reserva de mana e resistência física.',
        archetype: {
            id: 'aegis_keeper',
            label: 'Guardião da Égide',
            description: 'Sustenta duelos longos combinando reserva arcana, escudo sólido e disciplina de sobrevivência.',
        },
    },
    {
        id: 'spells',
        label: 'Feitiços',
        shortLabel: 'Feitiços',
        angleDeg: -18,
        color: '#7CC4FF',
        colorBright: '#B8E0FF',
        description: 'Poder bruto de conjuração, cadência, controle e domínio acadêmico das artes clássicas.',
        archetype: {
            id: 'arcane_duelist',
            label: 'Arquimago de Cadência',
            description: 'Domina o ritmo do combate com feitiços amplificados, recargas curtas e domínio teórico.',
        },
    },
    {
        id: 'curses',
        label: 'Arte das Trevas',
        shortLabel: 'Trevas',
        angleDeg: 54,
        color: '#C84E57',
        colorBright: '#F08F86',
        description: 'Pressão letal em duelo, dreno arcano e pactos perigosos com preço real.',
        archetype: {
            id: 'dark_weaver',
            label: 'Tecelão das Sombras',
            description: 'Sacrifica segurança e cura por pressão devastadora em duelos e extração arcana.',
        },
    },
    {
        id: 'infiltration',
        label: 'Furtividade',
        shortLabel: 'Furtividade',
        angleDeg: 126,
        color: '#6FC28B',
        colorBright: '#A6E6BA',
        description: 'Mobilidade extrema em vassoura, recarga ágil, economia de campo e instinto furtivo.',
        archetype: {
            id: 'night_runner',
            label: 'Andarilho dos Ventos',
            description: 'Privilegia velocidade, astúcia de deslocamento e aproveitamento rápido de oportunidades.',
        },
    },
    {
        id: 'sanctuary',
        label: 'Sala Precisa',
        shortLabel: 'Sala Precisa',
        angleDeg: 198,
        color: '#C19BE3',
        colorBright: '#E4CEF7',
        description: 'Estudo, alquimia, coleta, sustentação de vitalidade e prosperidade acadêmica.',
        archetype: {
            id: 'sanctuary_scholar',
            label: 'Erudito da Sala Precisa',
            description: 'Transforma conhecimento, poções e coleta em crescimento acelerado e fortuna legítima.',
        },
    },
]);

const SECTOR_MAP = Object.freeze(Object.fromEntries(SECTORS.map((s) => [s.id, s])));

const HYBRID_ARCHETYPES = Object.freeze({
    'core+spells': {
        id: 'citadel_magus',
        label: 'Mago da Cidadela',
        description: 'Combina defesa impenetrável com conjuração disciplinada de longo alcance.',
    },
    'core+curses': {
        id: 'iron_hexer',
        label: 'Inquisidor de Ferro',
        description: 'Absorve castigos enquanto devolve maldições calculadas e dreno constante.',
    },
    'core+infiltration': {
        id: 'ward_courier',
        label: 'Sentinela Alado',
        description: 'Guarda rotas e protege territórios com voo rápido e vigor incansável.',
    },
    'core+sanctuary': {
        id: 'grand_tutor',
        label: 'Preceptor de Hogwarts',
        description: 'Sustenta a si e aos aliados com estudo profundo, escudo firme e cura amplificada.',
    },
    'curses+spells': {
        id: 'tempest_warlock',
        label: 'Feiticeiro da Tempestade',
        description: 'Empilha poder ofensivo puro e maldições, correndo alto risco de exaustão de mana.',
    },
    'infiltration+spells': {
        id: 'skirmish_virtuoso',
        label: 'Duelista Relâmpago',
        description: 'Alterna feitiços rápidos e deslocamento aéreo para nunca oferecer alvo parado.',
    },
    'sanctuary+spells': {
        id: 'astral_lexicon',
        label: 'Grimório Vivo',
        description: 'Estudioso brilhante que converte cada aula e feitiço aprendido em maestria real.',
    },
    'curses+infiltration': {
        id: 'shadow_raider',
        label: 'Espectro Errante',
        description: 'Ataca rápido pelas sombras, drena o alvo e desaparece pelos céus.',
    },
    'curses+sanctuary': {
        id: 'blood_alchemist',
        label: 'Alquimista Proibido',
        description: 'Une pesquisa obsessiva com arte das trevas, pagando cada avanço com sacrifício.',
    },
    'infiltration+sanctuary': {
        id: 'field_curator',
        label: 'Curador de Campo',
        description: 'Coletor veloz e explorador nato, prosperando em missões e descobertas.',
    },
});

const TIER_COSTS = Object.freeze({
    minor: 1,
    notable: 2,
    keystone: 3,
});

function polarToXY(radius, angleDeg) {
    const rad = (angleDeg * Math.PI) / 180;
    return {
        x: Math.round(Math.cos(rad) * radius),
        y: Math.round(Math.sin(rad) * radius),
    };
}

function makeNode(sectorId, spec) {
    const sector = SECTOR_MAP[sectorId];
    if (!sector) throw new Error(`Setor desconhecido: ${sectorId}`);
    const pos = polarToXY(spec.r, sector.angleDeg + spec.dAngle);
    const tier = spec.tier || 'minor';
    const cost = spec.cost ?? TIER_COSTS[tier] ?? 1;
    return Object.freeze({
        id: spec.id,
        sector: sectorId,
        tier,
        cost,
        isRoot: Boolean(spec.isRoot),
        name: spec.name,
        description: spec.description,
        icon: spec.icon,
        x: pos.x,
        y: pos.y,
        requires: Object.freeze(Array.isArray(spec.requires) ? [...spec.requires] : []),
        effects: Object.freeze({ ...spec.effects }),
        tradeOff: spec.tradeOff || null,
        personalityTags: Object.freeze(Array.isArray(spec.personalityTags) ? [...spec.personalityTags] : []),
    });
}

const RAW_NODES = [
    // ─── SETOR 1: ESSENCIAL (core, -90°) ─────────────────────────
    makeNode('core', {
        id: 'core_focus_root',
        tier: 'minor',
        isRoot: true,
        r: 142,
        dAngle: 0,
        name: 'Foco Primordial',
        description: 'Estabiliza o fluxo de magia básica, ampliando a reserva máxima de mana.',
        icon: 'UI_T_Talent_Skill_FocusGain.png',
        requires: [],
        effects: { 'needs.manaMaxBonus': 10 },
        personalityTags: ['disciplina', 'foco'],
    }),
    makeNode('core', {
        id: 'core_revelio_sense',
        tier: 'minor',
        r: 232,
        dAngle: -17,
        name: 'Olhar Vigilante',
        description: 'A leitura atenta do ambiente amplia a experiência obtida em missões.',
        icon: 'UI_T_Talent_Core_RevelioUpgrade.png',
        requires: ['core_focus_root'],
        effects: { 'xp.sourceMult.quest_completed': 0.06 },
        personalityTags: ['atencao', 'disciplina'],
    }),
    makeNode('core', {
        id: 'core_dodge_flow',
        tier: 'minor',
        r: 232,
        dAngle: 17,
        name: 'Respiração Firme',
        description: 'Ritmo constante que acelera levemente a regeneração de mana.',
        icon: 'UI_T_Talent_Core_DodgeFast.png',
        requires: ['core_focus_root'],
        effects: { 'needs.manaRegenMult': 0.08 },
        personalityTags: ['resiliencia', 'equilibrio'],
    }),
    makeNode('core', {
        id: 'core_dodge_am',
        tier: 'minor',
        r: 325,
        dAngle: -23,
        name: 'Esquiva Canalizada',
        description: 'Reduz o desgaste de mana ao sustentar sequências defensivas.',
        icon: 'UI_T_Talent_Core_DodgeAM.png',
        requires: ['core_revelio_sense'],
        effects: { 'spells.manaCostMult': -0.04 },
        personalityTags: ['agilidade', 'foco'],
    }),
    makeNode('core', {
        id: 'core_jinx_am',
        tier: 'minor',
        r: 310,
        dAngle: 0,
        name: 'Postura de Duelo',
        description: 'Fortalece o escudo arcano e prepara o corpo contra impactos diretos.',
        icon: 'UI_T_Talent_Core_JinxAM.png',
        requires: ['core_revelio_sense'],
        effects: { 'needs.shieldMaxBonus': 10 },
        personalityTags: ['guardiao', 'duelo'],
    }),
    makeNode('core', {
        id: 'core_oppugno_weak',
        tier: 'minor',
        r: 325,
        dAngle: 23,
        name: 'Disciplina de Sobrevivência',
        description: 'Raciona a energia vital, reduzindo o ritmo de perda de fome.',
        icon: 'UI_T_Talent_Core_OppugnoWeak.png',
        requires: ['core_dodge_flow'],
        effects: { 'needs.hungerDecayMult': -0.08 },
        personalityTags: ['sobrevivencia', 'resiliencia'],
    }),
    makeNode('core', {
        id: 'core_stupefy_aoe',
        tier: 'minor',
        r: 420,
        dAngle: -24,
        name: 'Experiência de Combate',
        description: 'Aprende mais rápido ao superar criaturas perigosas no mundo aberto.',
        icon: 'UI_T_Talent_Core_StupefyAOE.png',
        requires: ['core_dodge_am'],
        effects: { 'xp.sourceMult.mob_defeated': 0.08 },
        personalityTags: ['coragem', 'combate'],
    }),
    makeNode('core', {
        id: 'core_duel_deflect',
        tier: 'notable',
        r: 418,
        dAngle: -8,
        name: 'Bastião da Defesa',
        description: 'Rebates precisos fortalecem o escudo e aprimoram a eficácia de cura em combate.',
        icon: 'UI_T_Talent_Duel_Deflect1.png',
        requires: ['core_dodge_am', 'core_jinx_am'],
        effects: { 'needs.shieldMaxBonus': 18, 'spells.healMult': 0.08, 'spells.pvpDamageMult': -0.04 },
        tradeOff: 'Postura defensiva reduz dano em duelo em 4%.',
        personalityTags: ['guardiao', 'protecao'],
    }),
    makeNode('core', {
        id: 'core_protego_blast',
        tier: 'notable',
        r: 418,
        dAngle: 14,
        name: 'Reserva Inesgotável',
        description: 'Expande a mana máxima e o ritmo de recuperação em troca de leve peso extra.',
        icon: 'UI_T_Talent_Protegoblast.png',
        requires: ['core_oppugno_weak'],
        effects: { 'needs.manaMaxBonus': 22, 'needs.manaRegenMult': 0.12, 'xp.sourceMult.lesson_completed': 0.06 },
        tradeOff: null,
        personalityTags: ['resiliencia', 'academico'],
    }),
    makeNode('core', {
        id: 'core_aegis_sovereign',
        tier: 'keystone',
        r: 510,
        dAngle: 0,
        name: 'Égide Soberana',
        description: 'Converte você em uma fortaleza arcana viva, com escudo massivo e recuperação superior.',
        icon: 'UI_T_Challenge_TierReward_AncientMagicBar.png',
        requires: ['core_duel_deflect', 'core_protego_blast'],
        effects: {
            'needs.shieldMaxBonus': 35,
            'needs.manaRegenMult': 0.22,
            'needs.manaMaxBonus': 25,
            'broom.speedMult': -0.07,
        },
        tradeOff: 'A densidade da barreira reduz a velocidade na vassoura em 7%.',
        personalityTags: ['guardiao', 'soberano', 'protecao'],
    }),

    // ─── SETOR 2: FEITIÇOS (spells, -18°) ────────────────────────
    makeNode('spells', {
        id: 'spells_accio_root',
        tier: 'minor',
        isRoot: true,
        r: 142,
        dAngle: 0,
        name: 'Centelha de Conjuração',
        description: 'Aprimora o domínio básico da varinha, aumentando o dano de feitiços.',
        icon: 'UI_T_Talent_Accio_Mastery.png',
        requires: [],
        effects: { 'spells.damageMult': 0.05 },
        personalityTags: ['conjurador', 'precisao'],
    }),
    makeNode('spells', {
        id: 'spells_levioso',
        tier: 'minor',
        r: 232,
        dAngle: -17,
        name: 'Levitação Fluida',
        description: 'Execução leve que encurta o tempo de recarga entre feitiços.',
        icon: 'UI_T_Talent_Levioso_Mastery.png',
        requires: ['spells_accio_root'],
        effects: { 'spells.cooldownMult': -0.04 },
        personalityTags: ['cadencia', 'tecnica'],
    }),
    makeNode('spells', {
        id: 'spells_depulso',
        tier: 'minor',
        r: 232,
        dAngle: 17,
        name: 'Pulso de Força',
        description: 'Reforça o impacto cinético de magias ofensivas.',
        icon: 'UI_T_Talent_Depulso_Mastery.png',
        requires: ['spells_accio_root'],
        effects: { 'spells.damageMult': 0.06 },
        personalityTags: ['ofensivo', 'forca'],
    }),
    makeNode('spells', {
        id: 'spells_incendio',
        tier: 'minor',
        r: 325,
        dAngle: -23,
        name: 'Brasa Econômica',
        description: 'Canalização mais limpa que reduz o custo de mana por conjuração.',
        icon: 'UI_T_Talent_Incendio_Mastery.png',
        requires: ['spells_levioso'],
        effects: { 'spells.manaCostMult': -0.05 },
        personalityTags: ['controle', 'eficiencia'],
    }),
    makeNode('spells', {
        id: 'spells_confringo',
        tier: 'minor',
        r: 310,
        dAngle: 0,
        name: 'Estudo de Encantamentos',
        description: 'Retém melhor cada lição prática de feitiçaria concluída no minigame.',
        icon: 'UI_T_Talent_Confringo_Mastery.png',
        requires: ['spells_levioso'],
        effects: { 'xp.sourceMult.spell_learned': 0.1 },
        personalityTags: ['academico', 'tecnica'],
    }),
    makeNode('spells', {
        id: 'spells_diffindo',
        tier: 'minor',
        r: 325,
        dAngle: 23,
        name: 'Corte de Precisão',
        description: 'Ajusta a trajetória do feitiço para ferir com mais eficiência em duelo.',
        icon: 'UI_T_Talent_Diffindo_Mastery.png',
        requires: ['spells_depulso'],
        effects: { 'spells.pvpDamageMult': 0.05 },
        personalityTags: ['duelo', 'precisao'],
    }),
    makeNode('spells', {
        id: 'spells_expelliarmus',
        tier: 'minor',
        r: 420,
        dAngle: -24,
        name: 'Cadência de Desarme',
        description: 'Reduz o intervalo necessário para encadear um novo feitiço.',
        icon: 'UI_T_Talent_Expelliarmus_Mastery.png',
        requires: ['spells_incendio'],
        effects: { 'spells.cooldownMult': -0.05 },
        personalityTags: ['cadencia', 'duelo'],
    }),
    makeNode('spells', {
        id: 'spells_glacius',
        tier: 'notable',
        r: 418,
        dAngle: -8,
        name: 'Maestria Glacial',
        description: 'Estende a reserva de mana e amplia a eficiência das recargas arcanas.',
        icon: 'UI_T_Talent_Glacius_Mastery.png',
        requires: ['spells_incendio', 'spells_confringo'],
        effects: { 'needs.manaMaxBonus': 18, 'spells.cooldownMult': -0.06, 'spells.manaCostMult': -0.04 },
        tradeOff: null,
        personalityTags: ['frio', 'controle', 'cadencia'],
    }),
    makeNode('spells', {
        id: 'spells_bombarda',
        tier: 'notable',
        r: 418,
        dAngle: 14,
        name: 'Detonação Arcana',
        description: 'Sobrecarga violenta que amplifica o dano geral às custas de mais mana.',
        icon: 'UI_T_Talent_Bombarda_Mastery.png',
        requires: ['spells_diffindo'],
        effects: { 'spells.damageMult': 0.14, 'spells.manaCostMult': 0.08 },
        tradeOff: 'A sobrecarga eleva o custo de mana em 8%.',
        personalityTags: ['explosivo', 'ofensivo'],
    }),
    makeNode('spells', {
        id: 'spells_archmage_keystone',
        tier: 'keystone',
        r: 510,
        dAngle: 0,
        name: 'Transmutação Suprema',
        description: 'Atinge o ápice da conjuração pura: dano brutal e recargas mínimas em fluxo contínuo.',
        icon: 'UI_T_Talent_Transformation_Mastery.png',
        requires: ['spells_glacius', 'spells_bombarda'],
        effects: {
            'spells.damageMult': 0.2,
            'spells.cooldownMult': -0.1,
            'spells.manaCostMult': 0.15,
            'needs.shieldMaxBonus': -12,
        },
        tradeOff: 'Exige +15% de custo de mana e reduz o escudo máximo em 12.',
        personalityTags: ['arquimago', 'ofensivo', 'ambicao'],
    }),

    // ─── SETOR 3: ARTE DAS TREVAS (curses, 54°) ──────────────────
    makeNode('curses', {
        id: 'curses_jinx_root',
        tier: 'minor',
        isRoot: true,
        r: 142,
        dAngle: 0,
        name: 'Eco da Maldição',
        description: 'Encurta levemente a recarga de azarações e magias ofensivas.',
        icon: 'UI_T_Talent_JinxCooldown.png',
        requires: [],
        effects: { 'spells.cooldownMult': -0.04 },
        personalityTags: ['sombrio', 'pressao'],
    }),
    makeNode('curses', {
        id: 'curses_long',
        tier: 'minor',
        r: 232,
        dAngle: -17,
        name: 'Marca Persistente',
        description: 'Suas maldições machucam com mais intensidade em duelos contra outros bruxos.',
        icon: 'UI_T_Talent_Curse_Long.png',
        requires: ['curses_jinx_root'],
        effects: { 'spells.pvpDamageMult': 0.05 },
        personalityTags: ['cruel', 'duelo'],
    }),
    makeNode('curses', {
        id: 'curses_health',
        tier: 'minor',
        r: 232,
        dAngle: 17,
        name: 'Colheita Sombria',
        description: 'Aumenta o dreno arcano extraído de feitiços ofensivos.',
        icon: 'UI_T_Talent_Curse_Health.png',
        requires: ['curses_jinx_root'],
        effects: { 'spells.drainMult': 0.06 },
        personalityTags: ['predador', 'sombrio'],
    }),
    makeNode('curses', {
        id: 'curses_stupefy',
        tier: 'minor',
        r: 325,
        dAngle: -23,
        name: 'Caça às Criaturas',
        description: 'Derrotar criaturas perigosas rende experiência adicional.',
        icon: 'UI_T_Talent_CurseStupefy.png',
        requires: ['curses_long'],
        effects: { 'xp.sourceMult.mob_defeated': 0.1 },
        personalityTags: ['cacador', 'audacia'],
    }),
    makeNode('curses', {
        id: 'curses_blood',
        tier: 'minor',
        r: 310,
        dAngle: 0,
        name: 'Vínculo de Sangue',
        description: 'Intensifica o dano contra alvos já expostos à pressão arcana.',
        icon: 'UI_T_Talent_BloodCurse.png',
        requires: ['curses_long'],
        effects: { 'spells.damageMult': 0.06 },
        personalityTags: ['sombrio', 'ofensivo'],
    }),
    makeNode('curses', {
        id: 'curses_oppugno_quick',
        tier: 'minor',
        r: 325,
        dAngle: 23,
        name: 'Sifão Ágil',
        description: 'Aprofunda o dreno arcano sem sacrificar a cadência.',
        icon: 'UI_T_Talent_OppugnoQuick.png',
        requires: ['curses_health'],
        effects: { 'spells.drainMult': 0.07 },
        personalityTags: ['predador', 'calculista'],
    }),
    makeNode('curses', {
        id: 'curses_fiendfyre',
        tier: 'minor',
        r: 420,
        dAngle: -24,
        name: 'Brasa Maldita',
        description: 'Eleva o dano bruto, mas exige um pequeno esforço extra de mana.',
        icon: 'UI_T_Talent_FiendFyre_Mastery.png',
        requires: ['curses_stupefy'],
        effects: { 'spells.damageMult': 0.09, 'spells.manaCostMult': 0.03 },
        tradeOff: 'Aumenta o custo de mana em 3%.',
        personalityTags: ['destrutivo', 'audacia'],
    }),
    makeNode('curses', {
        id: 'curses_crucio',
        tier: 'notable',
        r: 418,
        dAngle: -8,
        name: 'Suplício Arcano',
        description: 'Amplia severamente o dano em duelo em detrimento da sua própria cura.',
        icon: 'UI_T_Talent_Crucio_Mastery.png',
        requires: ['curses_stupefy', 'curses_blood'],
        effects: { 'spells.pvpDamageMult': 0.14, 'spells.healMult': -0.08 },
        tradeOff: 'Reduz sua própria eficiência de cura em 8%.',
        personalityTags: ['implacavel', 'duelo'],
    }),
    makeNode('curses', {
        id: 'curses_imperio',
        tier: 'notable',
        r: 418,
        dAngle: 14,
        name: 'Domínio Parasitário',
        description: 'Extrai energia vital e mana com mais força de cada feitiço conectado.',
        icon: 'UI_T_Talent_Imperio_Mastery.png',
        requires: ['curses_oppugno_quick'],
        effects: { 'spells.drainMult': 0.14, 'needs.manaRegenMult': 0.08, 'spells.manaCostMult': 0.05 },
        tradeOff: 'Aumenta o custo de mana em 5%.',
        personalityTags: ['manipulador', 'predador'],
    }),
    makeNode('curses', {
        id: 'curses_blood_pact_keystone',
        tier: 'keystone',
        r: 510,
        dAngle: 0,
        name: 'Pacto da Maldição',
        description: 'O ápice das trevas: dano em duelo e dreno extraordinários em troca de cura e custo severos.',
        icon: 'UI_T_Talent_Curse_AvadaKedavra.png',
        requires: ['curses_crucio', 'curses_imperio'],
        effects: {
            'spells.pvpDamageMult': 0.24,
            'spells.drainMult': 0.18,
            'spells.healMult': -0.18,
            'spells.manaCostMult': 0.14,
        },
        tradeOff: 'Reduz cura em 18% e eleva o custo de mana em 14%.',
        personalityTags: ['sombrio', 'proibido', 'implacavel'],
    }),

    // ─── SETOR 4: FURTIVIDADE (infiltration, 126°) ──────────────
    makeNode('infiltration', {
        id: 'infil_evasion_root',
        tier: 'minor',
        isRoot: true,
        r: 142,
        dAngle: 0,
        name: 'Passo Silencioso',
        description: 'Economiza esforço durante longas jornadas, reduzindo o desgaste de sede.',
        icon: 'UI_T_Talent_Infil_Evasion1.png',
        requires: [],
        effects: { 'needs.thirstDecayMult': -0.06 },
        personalityTags: ['discreto', 'sobrevivencia'],
    }),
    makeNode('infiltration', {
        id: 'infil_evasion_two',
        tier: 'minor',
        r: 232,
        dAngle: -17,
        name: 'Aerodinâmica Sutil',
        description: 'Melhora o equilíbrio no voo, acelerando a vassoura.',
        icon: 'UI_T_Talent_Infil_Evasion2.png',
        requires: ['infil_evasion_root'],
        effects: { 'broom.speedMult': 0.05 },
        personalityTags: ['veloz', 'liberdade'],
    }),
    makeNode('infiltration', {
        id: 'infil_swift',
        tier: 'minor',
        r: 232,
        dAngle: 17,
        name: 'Reflexo Furtivo',
        description: 'Agiliza a execução de feitiços de apoio e controle.',
        icon: 'UI_T_Talent_INF_Swift.png',
        requires: ['infil_evasion_root'],
        effects: { 'spells.cooldownMult': -0.04 },
        personalityTags: ['agilidade', 'astucia'],
    }),
    makeNode('infiltration', {
        id: 'infil_petrificus',
        tier: 'minor',
        r: 325,
        dAngle: -23,
        name: 'Vento Cortante',
        description: 'Incremento adicional na velocidade máxima de deslocamento aéreo.',
        icon: 'UI_T_Talent_Infil_PetrificusTotalus.png',
        requires: ['infil_evasion_two'],
        effects: { 'broom.speedMult': 0.06 },
        personalityTags: ['veloz', 'ousadia'],
    }),
    makeNode('infiltration', {
        id: 'infil_stupefy_stun',
        tier: 'minor',
        r: 310,
        dAngle: 0,
        name: 'Rota do Explorador',
        description: 'Aprimora a experiência recebida ao coletar materiais e achados pelo mapa.',
        icon: 'UI_T_Talent_StupefyStun.png',
        requires: ['infil_evasion_two'],
        effects: { 'xp.sourceMult.item_collected': 0.1 },
        personalityTags: ['explorador', 'curiosidade'],
    }),
    makeNode('infiltration', {
        id: 'infil_aresto',
        tier: 'minor',
        r: 325,
        dAngle: 23,
        name: 'Pragmatismo de Campo',
        description: 'Aumenta o retorno em Galeões obtidos ao concluir missões.',
        icon: 'UI_T_Talent_Aresto_Mastery.png',
        requires: ['infil_swift'],
        effects: { 'economy.questBonusPct': 5 },
        personalityTags: ['astucia', 'prosperidade'],
    }),
    makeNode('infiltration', {
        id: 'infil_decendo',
        tier: 'minor',
        r: 420,
        dAngle: -24,
        name: 'Vigor da Estrada',
        description: 'Reduz ainda mais o ritmo de perda de sede em expedições longas.',
        icon: 'UI_T_Talent_Decendo_Mastery.png',
        requires: ['infil_petrificus'],
        effects: { 'needs.thirstDecayMult': -0.09 },
        personalityTags: ['resistencia', 'explorador'],
    }),
    makeNode('infiltration', {
        id: 'infil_flipendo',
        tier: 'notable',
        r: 418,
        dAngle: -8,
        name: 'Ajuste de Vassoura',
        description: 'Aprimoramento artesanal que eleva o tier da vassoura e o ritmo de voo.',
        icon: 'UI_T_Talent_Flipendo_Mastery.png',
        requires: ['infil_petrificus', 'infil_stupefy_stun'],
        effects: { 'broom.upgradeTierBonus': 1, 'broom.speedMult': 0.06 },
        tradeOff: null,
        personalityTags: ['piloto', 'engenhosidade'],
    }),
    makeNode('infiltration', {
        id: 'infil_loadout_one',
        tier: 'notable',
        r: 418,
        dAngle: 14,
        name: 'Batedor de Contratos',
        description: 'Rende mais Galeões e XP ao fechar missões, com foco fora do duelo direto.',
        icon: 'UI_T_Gen_SpellLoadouts_1.png',
        requires: ['infil_aresto'],
        effects: { 'economy.questBonusPct': 8, 'xp.sourceMult.quest_completed': 0.1, 'spells.damageMult': -0.04 },
        tradeOff: 'Foco em contratos reduz o dano bruto de feitiços em 4%.',
        personalityTags: ['mercantil', 'astucia'],
    }),
    makeNode('infiltration', {
        id: 'infil_phantom_keystone',
        tier: 'keystone',
        r: 510,
        dAngle: 0,
        name: 'Fantasma dos Céus',
        description: 'Velocidade aérea superior e tier extra de vassoura às custas de menos escudo.',
        icon: 'UI_T_Gen_SpellLoadouts_2.png',
        requires: ['infil_flipendo', 'infil_loadout_one'],
        effects: {
            'broom.speedMult': 0.16,
            'broom.upgradeTierBonus': 1,
            'needs.thirstDecayMult': -0.14,
            'needs.shieldMaxBonus': -18,
        },
        tradeOff: 'Equipamento leve reduz o escudo máximo em 18.',
        personalityTags: ['fantasma', 'piloto', 'liberdade'],
    }),

    // ─── SETOR 5: SALA PRECISA (sanctuary, 198°) ─────────────────
    makeNode('sanctuary', {
        id: 'sanc_av_root',
        tier: 'minor',
        isRoot: true,
        r: 142,
        dAngle: 0,
        name: 'Sopro do Santuário',
        description: 'Aprimora o cuidado consigo mesmo, aumentando a eficácia de cura.',
        icon: 'UI_T_Talent_Sanc_AVPotion.png',
        requires: [],
        effects: { 'spells.healMult': 0.06 },
        personalityTags: ['cuidado', 'erudito'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_edurus',
        tier: 'minor',
        r: 232,
        dAngle: -17,
        name: 'Preparo Edurus',
        description: 'Fortalece o escudo máximo com técnicas defensivas de poções.',
        icon: 'UI_T_Talent_Sanc_EdurusPotion.png',
        requires: ['sanc_av_root'],
        effects: { 'needs.shieldMaxBonus': 12 },
        personalityTags: ['alquimia', 'protecao'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_maxima',
        tier: 'minor',
        r: 232,
        dAngle: 17,
        name: 'Método de Estudo',
        description: 'Acelera o ganho de experiência em aulas e tarefas escolares.',
        icon: 'UI_T_Talent_Sanc_MaximaPotion.png',
        requires: ['sanc_av_root'],
        effects: { 'xp.sourceMult.lesson_completed': 0.1 },
        personalityTags: ['academico', 'dedicacao'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_invis',
        tier: 'minor',
        r: 325,
        dAngle: -23,
        name: 'Sustento Equilibrado',
        description: 'Reduz o desgaste de fome através de bons hábitos de preparo.',
        icon: 'UI_T_Talent_Sanc_InvisibilityPotion.png',
        requires: ['sanc_edurus'],
        effects: { 'needs.hungerDecayMult': -0.09 },
        personalityTags: ['disciplina', 'cuidado'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_autodmg',
        tier: 'minor',
        r: 310,
        dAngle: 0,
        name: 'Mente Serena',
        description: 'Expande a mana máxima e suaviza a concentração durante o estudo.',
        icon: 'UI_T_Talent_Sanc_AutoDamagePotion.png',
        requires: ['sanc_edurus'],
        effects: { 'needs.manaMaxBonus': 14 },
        personalityTags: ['calma', 'erudito'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_cabbage',
        tier: 'minor',
        r: 325,
        dAngle: 23,
        name: 'Mão para Coleta',
        description: 'Aproveita melhor cada recurso coletado em campo ou estufas.',
        icon: 'UI_T_Talent_Sanc_Cabbage.png',
        requires: ['sanc_maxima'],
        effects: { 'xp.sourceMult.item_collected': 0.12 },
        personalityTags: ['herbologia', 'coleta'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_mandrake',
        tier: 'minor',
        r: 420,
        dAngle: -24,
        name: 'Regeneração Tranquila',
        description: 'Aumenta a velocidade natural de recuperação de mana.',
        icon: 'UI_T_Talent_Sanc_Mandrake.png',
        requires: ['sanc_invis'],
        effects: { 'needs.manaRegenMult': 0.09 },
        personalityTags: ['alquimia', 'calma'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_venomous',
        tier: 'notable',
        r: 418,
        dAngle: -8,
        name: 'Boticário Meticuloso',
        description: 'Potencializa curas e reduz o desgaste de fome e sede em jornadas longas.',
        icon: 'UI_T_Talent_Sanc_Venomous.png',
        requires: ['sanc_invis', 'sanc_autodmg'],
        effects: { 'spells.healMult': 0.12, 'needs.hungerDecayMult': -0.07, 'needs.thirstDecayMult': -0.07 },
        tradeOff: null,
        personalityTags: ['alquimia', 'cuidado', 'equilibrio'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_inventory',
        tier: 'notable',
        r: 418,
        dAngle: 14,
        name: 'Curador de Acervo',
        description: 'Gera mais Galeões em missões e acelera o aprendizado de novos feitiços.',
        icon: 'UI_T_Challenge_TierReward_AddInventory.png',
        requires: ['sanc_cabbage'],
        effects: { 'economy.questBonusPct': 10, 'xp.sourceMult.spell_learned': 0.12 },
        tradeOff: null,
        personalityTags: ['prosperidade', 'academico'],
    }),
    makeNode('sanctuary', {
        id: 'sanc_scholar_keystone',
        tier: 'keystone',
        r: 510,
        dAngle: 0,
        name: 'Erudito da Sala Precisa',
        description: 'Multiplica ganhos de estudo, feitiços aprendidos e Galeões em missões, abrindo mão de poder bélico.',
        icon: 'UI_T_LOW_WoundCleaningUpgrade1.png',
        requires: ['sanc_venomous', 'sanc_inventory'],
        effects: {
            'xp.sourceMult.lesson_completed': 0.22,
            'xp.sourceMult.spell_learned': 0.18,
            'economy.questBonusPct': 12,
            'spells.damageMult': -0.09,
            'spells.pvpDamageMult': -0.08,
        },
        tradeOff: 'Vocação acadêmica reduz dano de feitiços em 9% e duelo em 8%.',
        personalityTags: ['erudito', 'sabedoria', 'prosperidade'],
    }),
];

const TALENT_NODES = Object.freeze(RAW_NODES);
const NODE_MAP = Object.freeze(Object.fromEntries(TALENT_NODES.map((n) => [n.id, n])));

function getSectorRoots(sectorId) {
    return TALENT_NODES.filter((n) => n.sector === sectorId && n.isRoot);
}

function getAllEdges() {
    const edges = [];
    for (const node of TALENT_NODES) {
        for (const reqId of node.requires) {
            const parent = NODE_MAP[reqId];
            if (!parent) continue;
            edges.push({
                id: `${reqId}->${node.id}`,
                from: reqId,
                to: node.id,
                sector: node.sector,
                x1: parent.x,
                y1: parent.y,
                x2: node.x,
                y2: node.y,
            });
        }
    }
    return Object.freeze(edges);
}

const TALENT_EDGES = getAllEdges();

function validateCatalogIntegrity() {
    const errors = [];
    const seenIds = new Set();

    for (const node of TALENT_NODES) {
        if (seenIds.has(node.id)) errors.push(`ID duplicado: ${node.id}`);
        seenIds.add(node.id);
        if (!SECTOR_MAP[node.sector]) errors.push(`Setor inválido em ${node.id}: ${node.sector}`);
        if (!['minor', 'notable', 'keystone'].includes(node.tier)) errors.push(`Tier inválido em ${node.id}: ${node.tier}`);
        if (!node.icon || !node.icon.endsWith('.png')) errors.push(`Ícone inválido em ${node.id}: ${node.icon}`);

        const effectKeys = Object.keys(node.effects || {});
        if (effectKeys.length === 0) errors.push(`Nó placebo (sem efeitos): ${node.id}`);
        for (const key of effectKeys) {
            if (!ALLOWED_EFFECT_HOOK_SET.has(key)) {
                errors.push(`Hook fora da allowlist em ${node.id}: ${key}`);
            }
            if (!Number.isFinite(Number(node.effects[key]))) {
                errors.push(`Valor inválido para ${key} em ${node.id}`);
            }
        }

        for (const reqId of node.requires) {
            if (!NODE_MAP[reqId]) errors.push(`Requisito inexistente '${reqId}' em ${node.id}`);
            if (reqId === node.id) errors.push(`Auto-requisito em ${node.id}`);
        }
    }

    // Reachability check via BFS from all roots
    const roots = TALENT_NODES.filter((n) => n.isRoot).map((n) => n.id);
    const reachable = new Set(roots);
    let progressed = true;
    while (progressed) {
        progressed = false;
        for (const node of TALENT_NODES) {
            if (reachable.has(node.id)) continue;
            if (node.requires.length > 0 && node.requires.every((r) => reachable.has(r))) {
                reachable.add(node.id);
                progressed = true;
            }
        }
    }
    for (const node of TALENT_NODES) {
        if (!reachable.has(node.id)) errors.push(`Nó inalcançável a partir das raízes: ${node.id}`);
    }

    return { ok: errors.length === 0, errors };
}

function getCountsBySector() {
    const counts = {};
    for (const s of SECTORS) counts[s.id] = 0;
    for (const n of TALENT_NODES) counts[n.sector] = (counts[n.sector] || 0) + 1;
    return counts;
}

module.exports = {
    ALLOWED_EFFECT_HOOKS,
    ALLOWED_EFFECT_HOOK_SET,
    HOOK_LABELS_PT,
    SECTORS,
    SECTOR_MAP,
    HYBRID_ARCHETYPES,
    TIER_COSTS,
    TALENT_NODES,
    NODE_MAP,
    TALENT_EDGES,
    getSectorRoots,
    validateCatalogIntegrity,
    getCountsBySector,
};
