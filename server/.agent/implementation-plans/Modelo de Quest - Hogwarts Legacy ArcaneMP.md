# Modelo de Quest — Hogwarts Legacy | ArcaneMP

> Documento-base para criação e revisão de quests pela equipe de Lore. Duplique este modelo para cada nova quest. Preencha os campos entre `[colchetes]` e apague as instruções antes de aprovar a versão final.

## Como usar

1. A equipe de Lore preenche as seções narrativas e de continuidade.
2. A equipe de design/implementação revisa objetivos, locais, interações, combate e recompensas.
3. Marque cada informação como **definida**, **proposta** ou **a confirmar** quando houver dúvida.
4. Não prometa que o progresso será compartilhado/salvo automaticamente: confirme o comportamento com a equipe técnica para cada recurso do servidor.

## 1. Identificação

- **ID interno:** `[QUEST-###]`
- **Título de trabalho:** `[nome provisório]`
- **Título exibido ao jogador:** `[nome final ou “a definir”]`
- **Versão / data:** `[v0.1 — AAAA-MM-DD]`
- **Responsável de Lore:** `[nome]`
- **Estado:** `[rascunho / revisão de Lore / revisão técnica / aprovado / implementado]`
- **Tipo:** `[principal / secundária / atividade de servidor / evento / investigação / exploração / combate / social]`
- **Duração estimada:** `[minutos]`
- **Formato:** `[solo em sessão multiplayer / grupo / evento aberto]`

## 2. Resumo para a equipe

- **Premissa em uma frase:** `[Quem precisa de quê, e por que agora?]`
- **Resumo curto (2–4 frases):** `[Apresente o gancho, a ação principal e o desfecho sem entrar em cada etapa.]`
- **Fantasia do jogador:** `[O que o jogador deve sentir que está fazendo? Ex.: investigar um mistério escolar.]`
- **Pergunta dramática:** `[Qual pergunta mantém o interesse até o fim?]`

## 3. Encaixe no mundo e continuidade

- **Período / ano letivo:** `[quando ocorre; considerar a cronologia do servidor]`
- **Local(is):** `[áreas existentes e ponto de início/fim]`
- **Personagens envolvidos:** `[nome, função e relação com o jogador]`
- **Conhecimento prévio necessário:** `[quests, eventos ou fatos que o jogador precisa conhecer]`
- **Referências de cânone:** `[jogo, livros ou decisão aprovada de Lore; indicar capítulo/quest quando possível]`
- **Elementos originais do servidor:** `[o que foi criado para este projeto]`
- **Compatibilidade com outras histórias:** `[o que esta quest não deve contradizer ou revelar]`
- **Spoilers:** `[nenhum / descrição breve]`

## 4. Elenco e motivação

| Personagem | Papel na quest | O que quer | O que sabe | O que esconde | Voz / comportamento |
|---|---|---|---|---|---|
| `[nome]` | `[aliado, testemunha, suspeito...]` | `[objetivo]` | `[informação]` | `[segredo ou “nada”]` | `[tom e traços]` |

**Nota de interpretação:** `[limites de caracterização, pronúncia de nomes ou detalhes para diálogo]`

## 5. Estrutura da quest

> Uma etapa deve ter um objetivo claro, uma pista/ação observável e uma condição de conclusão verificável.

| Etapa | Local | Objetivo mostrado ao jogador | Ação / pista | NPC ou recurso | Condição de conclusão | Falha, retorno ou alternativa |
|---|---|---|---|---|---|---|
| 1. `[título]` | `[local]` | `[verbo + alvo]` | `[o que acontece]` | `[quem/o quê]` | `[como sabemos que concluiu]` | `[se aplicável]` |
| 2. `[título]` | `[local]` | `[verbo + alvo]` | `[o que acontece]` | `[quem/o quê]` | `[como sabemos que concluiu]` | `[se aplicável]` |
| 3. `[título]` | `[local]` | `[verbo + alvo]` | `[o que acontece]` | `[quem/o quê]` | `[como sabemos que concluiu]` | `[se aplicável]` |

**Gancho inicial:** `[Como o jogador descobre a quest?]`  
**Virada ou revelação:** `[O que muda a interpretação dos fatos?]`  
**Clímax:** `[Qual é a decisão, confronto ou descoberta final?]`  
**Fecho:** `[Como os personagens e o mundo reagem?]`

## 6. Escolhas e consequências

| Escolha | Opções apresentadas | Consequência imediata | Consequência futura | É reversível? |
|---|---|---|---|---|
| `[momento]` | `[A / B / não agir]` | `[resultado visível]` | `[mudança em relação, acesso, evento ou diálogo]` | `[sim/não; explicar]` |

- **Escolhas apenas de diálogo:** `[quais opções mudam só a resposta]`
- **Escolhas com impacto de Lore:** `[quais fatos persistem e como a equipe vai registrá-los]`
- **Estado padrão se não houver escolha:** `[resultado]`

## 7. Experiência multiplayer

- **Tamanho recomendado do grupo:** `[1 / 2–4 / aberto]`
- **Papel dos demais jogadores:** `[participam igualmente / acompanham / podem entrar durante a quest]`
- **Como todos contribuem:** `[ações ou papéis para evitar que uma pessoa faça tudo]`
- **Falas e cenas:** `[todos veem/ou escutam? como evitar que alguém perca informação?]`
- **Entrada tardia / saída do grupo:** `[o que acontece com quem chega ou sai no meio]`
- **Conflito entre escolhas dos jogadores:** `[regra para votar, líder, instância individual ou decisão do servidor]`
- **Repetição:** `[pode refazer? o que se repete e o que fica registrado?]`

## 8. Requisitos de implementação — para validação técnica

> Esta seção registra necessidades; não presume que o recurso já esteja disponível no servidor.

| Necessidade narrativa | Recurso possível | Dados a guardar | Escopo | Validado pela equipe técnica? |
|---|---|---|---|---|
| `[ex.: abrir uma passagem após encontrar uma pista]` | `[porta, prop, NPC, marcador, evento, interface...]` | `[estado ou nenhum]` | `[jogador / grupo / servidor]` | `[sim / não / em análise]` |

- **Sinal de início:** `[evento ou condição que inicia]`
- **Estados necessários:** `[não iniciada / ativa / etapa / concluída / falhou; adaptar]`
- **Persistência:** `[o que precisa continuar após desconexão ou reinício]`
- **Pontos de sincronização:** `[o que todos precisam ver no mesmo estado]`
- **Plano alternativo se a automação não estiver disponível:** `[mestre de jogo, interação manual ou versão simplificada]`

## 9. Recompensas e efeitos no mundo

- **Recompensa narrativa:** `[informação, relação, título, acesso ou reconhecimento]`
- **Recompensa de jogo:** `[item, recurso, experiência ou nenhuma; confirmar disponibilidade]`
- **Mudança persistente no mundo:** `[porta, NPC, evento, decoração, reputação etc.]`
- **Quem recebe cada recompensa:** `[cada participante / iniciador / elegíveis; definir regra]`
- **Risco de desequilíbrio ou exploração:** `[repetição, acumulação, acesso indevido]`

## 10. Diálogos e textos

| ID de fala | Personagem | Situação / gatilho | Texto ou intenção | Variação / condição |
|---|---|---|---|---|
| `[D-01]` | `[nome]` | `[quando fala]` | `[texto final ou resumo da intenção]` | `[condição]` |

- **Termos mágicos, nomes e grafia:** `[lista para manter consistência]`
- **Informações que o jogador não pode perder:** `[repetir por diálogo, pista visual ou objetivo]`
- **Avisos de conteúdo, se necessários:** `[descrição breve]`

## 11. Critérios de conclusão e revisão

A quest está pronta para aprovação quando:

- [ ] O gancho, a motivação e o desfecho estão claros.
- [ ] Cada etapa tem objetivo e condição de conclusão verificáveis.
- [ ] Personagens e eventos respeitam o cânone e a continuidade do servidor.
- [ ] Escolhas e consequências estão descritas, inclusive o resultado padrão.
- [ ] A participação multiplayer funciona para o tamanho de grupo definido.
- [ ] Recompensas, repetição e persistência têm regras claras.
- [ ] Requisitos técnicos foram revisados e possuem alternativa quando necessário.
- [ ] Diálogos, locais, pistas e dependências estão identificados.

**Pendências:** `[itens, responsáveis e prazo]`  
**Aprovação de Lore:** `[nome / data]`  
**Aprovação técnica:** `[nome / data]`

## Mini ficha para apresentar uma ideia

Use este resumo antes de preencher o documento completo:

- **Título:** `[ ]`
- **Premissa:** `[ ]`
- **Quem dá o gancho:** `[ ]`
- **O que o grupo faz:** `[ ]`
- **Revelação ou escolha principal:** `[ ]`
- **Como termina:** `[ ]`
- **O que muda no mundo/personagens:** `[ ]`
- **Recurso técnico necessário:** `[ ]`
- **Dúvida de cânone ou implementação:** `[ ]`
