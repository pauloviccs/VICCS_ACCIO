# Talentos (árvore radial, pontos e detalhe lateral)

> Seção **Sistemas Futuros** do dashboard Accio (Hogwarts Legacy RP, ArcaneMP).
> Fontes: vídeo Chronix (frames em `~/workspace/accio-video/frames/`, sheets 01–02),
> repo `~/workspace/repos/VICCS_ACCIO` no commit `57288e2`, skills
> `.agent/skills/academic-progression.md`, `spell-system.md` e `hl-native-assets-extraction.md`,
> contexto `.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md` e docs oficiais
> ArcaneMP (Progression/Talents, Brooms and mounts). Verificado em 2026-12-17.
> IDV nova obrigatória em toda UI citada: bordô `#0A0808`/`#2B080A`, ouro `#D89B35`/`#F5D276`,
> Cinzel (títulos) + Plus Jakarta Sans (texto/números), sem emoji (só ícones), contenção visual.

## 1. O que o vídeo Chronix mostra (em palavras próprias)

A tela de Talentos é uma **constelação radial** sobre fundo escuro: no centro, um círculo grande
com o número de pontos disponíveis para gastar (6 no frame); ao redor, nós circulares e
losangulares ligados por linhas finas, agrupados em ramos que saem do centro em várias direções,
cada ramo com uma cor própria (dourado, azul, verde, vermelho, roxo ao fundo). Nós já comprados
brilham cheios; os próximos alcançáveis têm anel colorido; os distantes ficam apagados, quase
sumindo no fundo — a árvore inteira é visível de uma vez, mas só o entorno do progresso chama
atenção. Há rótulos de ramo nas bordas (categorias de talento) e uma legenda discreta no canto
inferior esquerdo explicando os estados dos nós. Na base, dicas de navegação (voltar, zoom,
aprender com a tecla indicada).

À direita, um **painel de detalhe** do nó selecionado: ícone em losango dentro de círculo
ornamental, nome em destaque — no frame, **Cavaleiro de Vassoura** —, uma linha de efeito
("nível de vassoura +1 por grau", na leitura possível), uma tabelinha de atributos (grau atual
0 de 3, estado não aprendido, requisito ligado a vassoura, nível mínimo, custo de 2 pontos por
grau) e um botão de aprender com o custo. Ou seja: talento tem **graus** (compra repetida),
**custo variável em pontos**, **requisito** e efeito numérico claro antes de gastar.

Leitura de design: diferente da grade de feitiços (coleção) e dos ofícios (placar), talento é
**escolha com escassez** — poucos pontos, ramos que competem, decisão legível no detalhe lateral
antes do clique. A forma radial vende a fantasia de "mapa de constelação do bruxo" sem esconder
o custo.

## 2. Estado atual do Accio (verificado no repo)

**Não existe sistema de talentos no Accio.** Nenhum resource, tabela, tela ou evento de talentos;
grep por talento no código só encontra referências laterais. O `viccs-core` detecta o módulo
`hmp-progression` na ponte de ecossistema e o snapshot do Livro lê nível/XP de progressão
(`buildPlayerBookSnapshot` expõe `level` e `experiencePoints`), mas nada concede, gasta ou exibe
pontos de talento. A progressão acadêmica das skills é desenho futuro, não código.

**O que a plataforma já oferece (docs oficiais ArcaneMP, guia Progression):**

- Talentos nativos do jogo acessíveis no cliente via `Talents`: `list(type)` com estado ao vivo
  (`unavailable`/`available`/`purchased`/`upgradeUnavailable`), nível, nível máximo, requisito de
  nível, locks e pré-requisito, posição linha/coluna; `purchase(id)` compra do jeito do menu
  (gasta ponto e honra requisitos), `grant(id)` concede grátis ignorando requisitos,
  `upgrade`, `setLevel`, `refund`, `reset(type)`, `getPoints`/`addPoints`.
- Cinco árvores nativas (Core, Spells, Dark Arts/DarkWizard, Infiltrator/Stealth,
  Room of Requirement/SancWheel, além de General/ChallengeReward), com ids próprios que nem
  sempre combinam com o nome exibido (ex.: `Talent_Core_DodgeFast` é o Swift).
- XP/nível nativos via `Progression` (nível 1–40 a partir de pontos; `addExperience` dispara
  banner e concede pontos de talento; `setPoints` posiciona; `setLevel` é inerte no build atual).
- Aviso explícito da doc: nível, feitiços e talentos vivem no jogo do jogador; cliente modificado
  pode se conceder talento — **o servidor guarda a verdade** e reaplica a cada `worldReady`.
  O Foundations traz `hmp-progression` (XP, pontos e talentos em MySQL) para isso.
- Efeitos que o Chronix mostra têm lastro nativo: velocidade de vassoura é controlada pelo
  servidor com `player.setBroomUpgradeTier(0–3)` e `player.setBroomSpeedMultiplier(0.25–3)`;
  conjuntos extras de feitiços vêm dos talentos nativos Spell Knowledge I–III, que a política de
  feitiços (`Spells.setPolicy` com `bonusLoadouts`) também governa — os dois precisam concordar.

**Gap resumido:** falta o desenho Accio (quais nós, custos, ramos, fonte de pontos), a
persistência autoritativa, a aplicação no cliente e a tela radial. A mecânica de efeito, em boa
parte, já existe no jogo e na API.

## 3. Desenho do sistema para o Accio

### 3.1 Modelo híbrido: nós Accio, efeitos nativos quando existirem

Duas camadas, uma só carteira de pontos:

1. **Nós customizados Accio** (o desenho do Chronix): catálogo config-driven com ramos próprios
   de RP — por exemplo Vassoura/Voo, Duelo, Furtividade, Criaturas, Ofícios, Escola — cada nó com
   graus, custo por grau, requisitos (nível, nó anterior, feitiço aprendido, ofício, ano escolar)
   e efeito declarado. O servidor guarda pontos e compras; o efeito é aplicado onde ele mora
   (vassoura no servidor, mana no `viccs-needs`, desconto em loja no `viccs-builder`/`viccs-economy`,
   bônus de XP de ofício no módulo de ofícios).
2. **Talentos nativos do HL** como nós espelhados: quando o efeito desejado já é um talento do
   jogo (maestria de feitiço, Protego, furtividade), o nó Accio aponta para o id nativo e a compra
   aprovada pelo servidor manda o cliente aplicar com `Talents.grant(id)` (ou `purchase`, ver §4).
   Assim o efeito real é o do jogo, sem reimplementar combate.

Exemplo âncora, direto do vídeo: **Cavaleiro de Vassoura**, 3 graus, 2 pontos por grau, requisito
de nível e de possuir vassoura; cada grau sobe o tier de upgrade da vassoura
(`setBroomUpgradeTier`) — grau 3 = tier 3. Se um dia o tier for vendido por loja (como no jogo
base), decidir uma fonte só: ou talento, ou compra, nunca as duas somando sem teto.

Outros nós de partida (curtos, para não inflar): Conhecimento de Feitiços I–III (conjuntos
extras, espelhando os nativos e o `bonusLoadouts`), Fôlego de Duelo (mana máxima/regen via
`viccs-needs`), Passo Leve (furtividade nativa), Mão de Ofício (+XP de ofício), Língua de
Criaturas (interação com feras quando houver), Memória de Aula (+XP acadêmico quando houver
escola). Cada nó nasce com efeito mensurável ou não nasce.

### 3.2 Pontos: fonte, escassez e reembolso

- Fonte principal: nível do personagem (XP de progressão) — ex.: 1 ponto por nível a partir de
  certo nível, com teto total desenhado para não comprar a árvore inteira. Fontes secundárias
  eventuais (marco de quest, ano escolar) sempre via servidor e registradas.
- Custo por grau variável (1–3 pontos), como o Cavaleiro de Vassoura a 2 por grau.
- Reembolso (respec): permitido com custo de lore/economia (ex.: item ou galeões, ou grátis uma
  vez por ano escolar), devolvendo pontos e removendo efeitos — inclusive `Talents.refund/remove`
  nos espelhados e tier de vassoura recalculado. Sem respec, erro de clique vira punição eterna
  em RP; com respec grátis infinito, a escolha perde peso. Meio-termo configurável.
- Pré-requisitos em cadeia dentro do ramo (linha da constelação) e, no máximo, um requisito
  externo por nó (feitiço/ofício/ano), sempre escrito no detalhe.

### 3.3 Tela radial + detalhe lateral

- Canvas/SVG na WebView do `viccs-ui`: centro com pontos disponíveis, ramos em ângulos fixos por
  categoria, nós posicionados por anel (distância do centro = profundidade/requisito) e ângulo
  (ramo), linhas de ligação só entre pré-requisito e nó. Pan/zoom contidos (roda do mouse e
  arrastar), botão de recentrar; em 1360×768 a árvore inicial cabe sem zoom.
- Estados do nó: comprado (cheio, ouro), comprável (anel ouro pulsante discreto), bloqueado por
  requisito (apagado + cadeado pequeno), sem pontos (anel apagado, custo em vermelho contido no
  detalhe), grau parcial (arco proporcional ao redor do nó, ex.: 1/3).
- Detalhe lateral fixo à direita, como no vídeo: ícone em losango, nome em Cinzel, ramo, efeito
  por grau e efeito total no grau máximo, tabela (grau atual/máximo, custo do próximo grau,
  requisito, estado) e botão "Aprender — N pontos" desabilitado com o motivo quando não der.
  Confirmação em dois cliques para custo ≥ 2 (o primeiro arma, o segundo compra), sem modal.
- Legenda curta de estados no canto, dicas de tecla no rodapé, busca por nome opcional na fase 2.

## 4. Implementação (server-authoritative)

Onde mora: módulo em `viccs-core` (`server/talents/`: catálogo, serviço, banco) + tela no
`viccs-ui`; cliente aplica efeitos nativos sob ordem do servidor. Avaliar antes se o
`hmp-progression` já instalado guarda XP/pontos/talentos nativos de forma aproveitável — se sim,
ele vira o espelho dos nós nativos e o módulo Accio guarda só pontos customizados e compras,
sem duplicar a mesma verdade em dois bancos. Essa decisão é a primeira tarefa da fase 1 e deve
ser registrada no código.

**Fluxo de compra:** UI pede → servidor valida pontos, grau, pré-requisitos e requisitos
externos (feitiço em `viccs-spells`, ofício, nível) → debita pontos e grava compra em transação
→ responde estado novo → cliente aplica efeito nativo se o nó for espelhado
(`Talents.grant(id)`) e confirma → servidor registra confirmação (sem confirmação, reaplica no
próximo `worldReady`). Nunca usar `Talents.purchase` como autoridade: ele gasta o ponto **no
cliente**, que pode estar modificado; a carteira é a do servidor, o cliente só executa o efeito.
Pelo mesmo motivo, pontos exibidos vêm do servidor, não de `Talents.getPoints()`.

**Eventos** (padrão `viccs:{resource}:{ação}`, payload JSON):

| Direção | Evento | Payload / regra |
|---|---|---|
| cliente → servidor | `viccs:talents:state:request` | pede pontos, compras e catálogo saneado |
| servidor → cliente | `viccs:talents:state` | pontos, nós com grau/estado/custo, ramos |
| cliente → servidor | `viccs:talents:purchase:request` | `{ nodeId }` — servidor valida e debita |
| servidor → cliente | `viccs:talents:purchase:result` | `{ ok, nodeId, rank, pointsLeft, reason, applyNativeId? }` |
| cliente → servidor | `viccs:talents:applied` | `{ nodeId, ok }` confirmação do efeito nativo |
| cliente → servidor | `viccs:talents:respec:request` | servidor cobra custo, devolve pontos, manda remover efeitos |
| servidor → cliente | `viccs:talents:points` | delta de pontos (level up, marco) para centro da tela/HUD |
| interno (servidor) | `viccs:talents:changed` | outros módulos recalculam efeitos (vassoura, mana, ofícios) |

**Migrations incrementais** (novas versões em `mysql.migrate('viccs-core', …)`; coordenar numeração
com o módulo de ofícios para não colidir — quem entrar segundo usa as versões seguintes):

- `create viccs_character_talent_points`: `character_id` PK, `points_total` INT, `points_spent`
  INT, `updated_at`. Disponível = total − gasto, sempre derivado, nunca editado direto.
- `create viccs_character_talents`: `character_id`, `node_id` VARCHAR(64), `rank` INT,
  `points_spent` INT, `purchased_at`, `updated_at`, PK composta.
- `create viccs_talent_point_log`: `id` PK, `character_id`, `delta` INT, `source` VARCHAR(64),
  `ref` VARCHAR(96) NULL, `created_at`, único opcional `(character_id, source, ref)` — auditoria
  de onde cada ponto nasceu (nível, quest, respec, admin).
- Catálogo em config (`server/data/viccs-talents.example.json` + default do módulo): ramos, nós,
  posição radial (anel/ângulo ou x/y normalizado), graus, custos, requisitos, efeito
  (`{ type: 'broomTier'|'nativeTalent'|'needs'|'professionXp'|…, … }`), ícone.

**Reaplicação:** em `worldReady`/login, servidor envia estado e ordens de efeito (tier de
vassoura direto no servidor; talentos nativos via evento para o cliente conceder com `grant`,
que é idempotente). Se o cliente não confirmar, o efeito nativo pode faltar naquela sessão, mas
a compra continua valendo no servidor — nunca cobrar de novo.

**Fases sugeridas:** (1) decisão `hmp-progression` + catálogo mínimo (Cavaleiro de Vassoura,
Conhecimento de Feitiços, Fôlego de Duelo) + tabelas + compra/respec + tela radial;
(2) nós espelhados nativos de combate/furtividade; (3) fontes de ponto por quest/ano e
balanceamento com o log; (4) busca, presets de build salvos (só visual, compra continua manual).

## 5. Assets HL nativos (conforme o guia)

- Ícones de nó: exportar PNG com alfa de `Phoenix/Content/UI/Icons/` (inclui talentos do jogo
  base quando o nó for espelhado; `Brooms/` para o ramo de voo, `Spells/` para maestrias) para
  `viccs-ui/ui/assets/hl/talents/`, servidos via `fw://resources/…` e declarados em `files`.
  Faltante: `// TODO [FModel]: Phoenix/Content/UI/Icons/…` com losango vazio da IDV de fallback.
- Fundo da constelação: textura sutil de `UI/Textures/` como referência, redesenhada em bordô;
  linhas e anéis são SVG/CSS, sem imagem pesada. Proibido `backdrop-filter` no CEF OSR.
- Som de compra/level up: evento Wwise nativo por path no config, curto e contido.

## 6. UI na IDV nova

- Fundo bordô quase preto `#0A0808`, vinheta `#2B080A` atrás da constelação, nós comprados em
  ouro `#D89B35` com núcleo `#F5D276`, ramos diferenciados por matiz dessaturada e fina — cor de
  ramo é acento, não neon. O vídeo usa fundo azul-escuro e cores vivas; traduzir estrutura e
  hierarquia, não a paleta.
- Cinzel no título, nome do nó e número central de pontos; Plus Jakarta Sans em efeito, tabela e
  botões. Sem emoji; cadeado e estados são ícones/formas.
- Contenção: brilho só no nó selecionado/comprável, animação apenas na compra (anel que fecha) e
  no ganho de ponto; respeitar redução de movimento.

## 7. Riscos e bugs prováveis

- **Duas carteiras de pontos** (servidor × `Talents.getPoints()` do cliente × `hmp-progression`):
  a tela mostra a do servidor; divergência do cliente é ignorada e corrigida na reaplicação.
  Documentar qual é a fonte da verdade no código.
- **Spell Knowledge × `bonusLoadouts`:** a política de feitiços sobrescreve os conjuntos extras;
  nó de conjunto extra precisa alimentar o `setPolicy` do `viccs-spells`, não só conceder o
  talento nativo, ou o conjunto some na próxima sincronização.
- **Talento nativo sem efeito** (tag de habilidade faltando, talento que só funciona fora do
  castelo, id enganoso): validar cada nó espelhado em jogo, conferir `Talents.abilityTags()` e
  reparar com `Talents.addAbility` quando a doc indicar; nó que não funciona não entra no catálogo.
- **Tier de vassoura com duas fontes** (talento × loja/upgrade comprado): uma fonte só ou teto
  explícito com recálculo em `viccs:talents:changed`; multiplicador de velocidade acima do
  desenho quebra carregamento de mundo (doc limita a 3 por isso).
- **Respec removendo pré-requisito de outro sistema** (conjunto de feitiços com feitiço equipado,
  receita de ofício liberada por talento): ao reembolsar, limpar espaços/receitas afetados ou
  bloquear o respec com explicação.
- **Layout radial ilegível** com muitos nós em 1360×768: catálogo inicial pequeno, anéis com
  espaçamento mínimo, zoom/pan e detalhe lateral sempre visível; testar com o catálogo cheio,
  não com três nós.

## 8. Critérios de aceite

1. Tela radial abre com pontos do servidor no centro, ramos e nós nos estados corretos
   (comprado/comprável/bloqueado/sem pontos) e detalhe lateral completo ao selecionar.
2. Comprar Cavaleiro de Vassoura debita 2 pontos por grau no servidor, sobe o tier da vassoura
   de verdade em jogo, persiste e reaplica após relog; sem pontos ou sem requisito, recusa com
   motivo e nada é debitado.
3. Nó espelhado nativo concede o talento no cliente após a compra aprovada e o efeito é
   perceptível em jogo; cliente forjando compra sem passar pelo servidor não ganha ponto nem nó
   persistente.
4. Ganhar nível credita ponto uma única vez (log auditável) e atualiza o centro da tela sem reabrir.
5. Respec cobra o custo configurado, devolve os pontos, remove efeitos (tier, talento nativo,
   conjuntos extras) e limpa dependências sem quebrar espaços de feitiço.
6. Conhecimento de Feitiços libera conjunto extra que sobrevive à sincronização do `viccs-spells`.
7. UI 100% IDV nova (bordô/ouro, Cinzel + Plus Jakarta Sans, sem emoji, sem `backdrop-filter`),
   legível e navegável em 1360×768.

## 9. Prompt pronto para o Antigravity

```text
Contexto: servidor Accio (Hogwarts Legacy RP no ArcaneMP), repo VICCS_ACCIO. Leia antes de codar:
.agent/skills/academic-progression.md, .agent/skills/spell-system.md,
.agent/skills/hl-native-assets-extraction.md,
.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md e as docs oficiais
https://docs.arcane.mp/guides/players/progression/ (Levels, Spells, Talents — incluindo o
aviso de que o cliente pode se conceder talentos e o servidor guarda a verdade) e
https://docs.arcane.mp/guides/mounts-and-races/brooms-and-mounts/ (setBroomUpgradeTier,
setBroomSpeedMultiplier).
Estado atual: NÃO existe sistema de talentos. viccs-core detecta hmp-progression e o Livro lê
nível/XP, mas ninguém concede/gasta pontos. viccs-spells sincroniza loadout com hmp-spells;
conjuntos extras dependem de bonusLoadouts na política de feitiços.

Tarefa em fases, uma por vez, com testes:
1) Decida e registre em código se hmp-progression guarda XP/pontos/talentos nativos; a carteira
   de pontos Accio é do servidor de qualquer forma. Módulo em viccs-core (server/talents/):
   catálogo config-driven (ramos, nós, posição radial, graus, custo por grau, requisitos, efeito,
   ícone), migrations incrementais novas em mysql.migrate('viccs-core') sem colidir com as do
   módulo de ofícios: viccs_character_talent_points, viccs_character_talents,
   viccs_talent_point_log (idempotência source+ref). Catálogo inicial pequeno: Cavaleiro de
   Vassoura (3 graus, 2 pontos/grau, efeito broomTier), Conhecimento de Feitiços I–III (efeito
   bonusLoadouts via viccs-spells), Fôlego de Duelo (efeito em viccs-needs).
2) Compra/respec server-authoritative: viccs:talents:state:request/state,
   purchase:request/result, applied, respec:request, points, changed (interno). Servidor valida
   pontos/grau/pré-requisitos/requisitos externos, debita em transação e só então manda o
   cliente aplicar talento nativo espelhado com Talents.grant (nunca Talents.purchase como
   autoridade). Reaplicar efeitos em worldReady; grant é idempotente.
3) Tela radial no viccs-ui: centro com pontos do servidor, ramos/nós em SVG ou canvas com
   pan/zoom contidos, estados visuais, detalhe lateral (efeito por grau e total, grau, custo,
   requisito, botão com motivo quando desabilitado, confirmação em dois cliques para custo >= 2),
   legenda e dicas de tecla.

Regras inegociáveis: server-authoritative (ponto, compra e respec só no servidor; cliente
executa efeito e confirma); eventos no padrão viccs:{resource}:{ação} com payload JSON;
migrations incrementais sem reescrever versões; catálogo em JSON com .example em server/data/;
assets HL só via guia FModel (PNG em viccs-ui/ui/assets/hl/talents/, TODO [FModel] para
faltantes, paths /Game/... só no config); UI na IDV nova — bordô #0A0808/#2B080A, ouro
#D89B35/#F5D276, Cinzel nos títulos e Plus Jakarta Sans no texto/números, sem emoji (só
ícones), sem backdrop-filter no CEF, contida em 1360×768. Valide em jogo cada nó espelhado
(abilityTags, talento que só funciona fora do castelo) antes de incluí-lo. Ao final de cada
fase, liste arquivos mudados, testes rodados e validações em jogo pendentes.
```
