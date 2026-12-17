# Ofícios e Profissões (nível, XP e barras de progresso)

> Seção **Sistemas Futuros** do dashboard Accio (Hogwarts Legacy RP, ArcaneMP).
> Fontes: vídeo Chronix (frames em `~/workspace/accio-video/frames/`, sheets 01–02),
> repo `~/workspace/repos/VICCS_ACCIO` no commit `57288e2`, skills
> `.agent/skills/crafting-system.md`, `academic-progression.md` e `hl-native-assets-extraction.md`,
> contexto `.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md` e docs oficiais
> ArcaneMP (Inventory, Brooms and mounts). Verificado em 2026-12-17.
> IDV nova obrigatória em toda UI citada: bordô `#0A0808`/`#2B080A`, ouro `#D89B35`/`#F5D276`,
> Cinzel (títulos) + Plus Jakarta Sans (texto/números), sem emoji (só ícones), contenção visual.

## 1. O que o vídeo Chronix mostra (em palavras próprias)

A tela é uma página de **Progresso** com abas no topo (ofícios em destaque, ao lado de outras
frentes de progressão como feitiços e escola) e, dentro dela, uma lista vertical de ofícios.
Cada linha tem: um pequeno ícone à esquerda, o nome do ofício, uma descrição curta do que se faz
nele, uma **barra horizontal fina dourada** mostrando o avanço dentro do nível atual e, à
direita, o nível alcançado e quanto XP falta para o próximo (no frame, valores na casa de
centenas/milhares, ex.: algo como "914 / 1.200 XP para o nível seguinte").

Os seis ofícios visíveis são: **fabricação de vassouras**, **comestíveis** (preparo de comida),
**corte de lenha**, **mineração**, **ferraria** e **adivinhação**. O personagem do vídeo já tem
progresso real em corte de lenha e mineração (barras bem cheias, níveis mais altos), um começo em
ferraria e o restante no início — ou seja, são trilhas independentes, que sobem pelo uso, sem
precisar escolher uma profissão única nem abandonar as outras.

Leitura de design: ofício aqui é **identidade de RP com memória** — o servidor lembra o que o
personagem sabe fazer, mostra isso numa página sóbria de progresso e deixa cada trilha contar uma
história (o lenhador experiente que mal começou na ferraria). Não é uma tela de crafting com
receitas; é o placar de maestria que fica por trás das ações no mundo.

## 2. Estado atual do Accio (verificado no repo)

**Não existe sistema de ofícios.** Não há resource `viccs-crafting`/`viccs-professions` (a
arquitetura lista `viccs-crafting` como Fase 4 futura), nenhuma tabela de XP por ofício, nenhuma
tela de progresso desse tipo e nenhum grep por ofício/profissão/crafting retorna código de
gameplay — só planos nas skills. A skill `crafting-system.md` desenha poções/herbologia/
encantamentos config-driven, mas é desenho, não implementação.

**Peças existentes que o sistema deve reaproveitar (verificadas):**

- **Coleta no mundo já funciona:** `viccs-zones` tem nodes procedurais de recurso
  (`proceduralResources`, ex.: veios de pedra-da-lua) com método de coleta por feitiço ou
  interação, golpes necessários/restantes, entrega do item ao inventário e evento
  `viccs:zones:resourceHarvested` com `itemId` e quantidade. Mineração e corte de lenha nascem
  daqui: basta classificar cada pool de node com um ofício e creditar XP no evento.
- **Inventário server-authoritative:** `hmp-inventory` + `player.inventory` (give/count/has,
  patch atômico); `viccs-builder` já opera lojas de NPC (compra/venda) e catálogos de itens, e
  `viccs-economy` centraliza preços e a moeda (galeões) com sincronização loja↔Gringotts.
- **Consumíveis e necessidades:** `viccs-needs` registra itens comestíveis que restauram
  fome/sede/mana — a saída natural do ofício de comestíveis já tem onde desaguar.
- **Vassouras:** posse é item de inventário (ids nativos como `BroomHouse`, `BroomSilverArrow`
  etc., segundo a doc de Brooms and mounts); o servidor controla tier de upgrade e multiplicador
  de velocidade por jogador. Fabricar vassoura = produzir esse item, não um sistema paralelo.
- **Persistência e padrão de módulo:** MariaDB via `mysql.migrate('<resource>', …)` com versões
  incrementais em todos os resources; `viccs-core` expõe ponte de ecossistema
  (`ecosystemBridge.js`) e snapshot do Livro, onde a página de Ofícios pode aparecer.
- **Progressão acadêmica desenhada** (`academic-progression.md`: matérias, XP, desbloqueios) —
  ofício deve ser trilha separada da escola, sem competir com o ano letivo.

**Gap resumido:** falta tudo que é "ofício" (catálogo, XP/nível, receitas/ações creditadas,
desbloqueios por nível, tela), mas sobra infraestrutura (coleta, inventário, lojas, economia,
necessidades) para não reinventar nada.

## 3. Desenho do sistema para o Accio

### 3.1 Catálogo de ofícios (config-driven)

Seis trilhas iniciais, espelhando o vídeo e o cânone, cada uma com ações que já têm lastro no
mundo Accio:

| Ofício (`id`) | Como ganha XP | O que o nível libera (exemplos) |
|---|---|---|
| `broomcraft` — Fabricação de vassouras | montar/reparar vassoura em bancada, aplicar upgrade | modelos melhores, tier de upgrade, reparo mais barato |
| `cooking` — Comestíveis | preparar comida/bebida em fogão/fogueira | receitas com mais fome/sede/mana, porções maiores |
| `woodcutting` — Corte de lenha | coletar nodes de madeira (`viccs-zones`) | machados/ferramentas, madeiras raras, rendimento maior |
| `mining` — Mineração | coletar veios de minério/pedra-da-lua | minérios melhores, chance de gema, rendimento maior |
| `smithing` — Ferraria | fundir lingotes, forjar ferramentas/peças | ferramentas de coleta superiores, itens vendáveis |
| `divination` — Adivinhação | leitura diária (folhas/cartas), atender outro jogador | leituras mais precisas, buff temporário leve, reputação |

Regras de desenho:

- **Todas as trilhas abertas**, sem escolha excludente (como no vídeo). Especialização emerge do
  tempo investido, não de trava.
- Curva de XP por nível em config (ex.: base × crescimento), nível máximo configurável (ex.: 20),
  XP creditado **só pelo servidor** a partir de ações validadas (coleta, craft concluído, leitura).
- Rendimento e qualidade escalam de forma contida: nível alto rende mais/mais rápido, nunca
  quebra a economia — teto de bônus e preços continuam mandando em `viccs-economy`.
- Receitas/ações também em config: ingredientes, estação, tempo, XP, nível mínimo, resultado.
  Reaproveitar o formato desenhado em `crafting-system.md` (receita conhecida, estação correta,
  ingredientes consumidos antes do resultado, falha configurável) sem criar o resource inteiro
  de poções agora — poções/herbologia entram depois como ofícios irmãos, se o Paulo quiser.

### 3.2 Loop de cada ofício

- **Coleta (lenha/mineração):** node do `viccs-zones` ganha `professionId` e `xpPerHarvest` no
  pool; ao colher, `viccs:zones:resourceHarvested` credita XP e pode rolar rendimento bônus por
  nível (servidor rola, servidor entrega). Ferramenta exigida por tier de node (machado/picaretas
  forjados na ferraria fecham o ciclo entre ofícios).
- **Produção (vassouras/comestíveis/ferraria):** bancada/estação no mundo (prop do
  `viccs-builder` com interação), UI de receitas filtrada por nível, craft com tempo e animação;
  servidor valida receita conhecida, nível, estação, ingredientes (consumo atômico via
  `player.inventory.patch`) e só então entrega o item e o XP. Falha/crítico opcionais por config,
  desligados por padrão em RP escolar (frustração baixa).
- **Adivinhação:** ação social com trava diária por personagem (a descrição no vídeo sugere
  leitura uma vez por dia): interagir com mesa de adivinhação ou com outro jogador, sorteio de
  presságio no servidor a partir de tabela de textos de lore, XP para quem lê e um efeito leve e
  temporário para quem recebe (ex.: pequena regeneração de mana), com registro para não farmar
  no mesmo alvo.
- **Venda:** produto de ofício entra nas lojas existentes (`viccs-builder` shops) com preço de
  `viccs-economy`; nada de mercado paralelo. Encomenda entre jogadores é RP puro, sem sistema.

### 3.3 Tela de progresso

- Página "Ofícios" dentro do Livro (`viccs-ui/ui/book/`) ou aba de Progresso equivalente,
  listando as seis trilhas como no vídeo: ícone, nome em Cinzel, descrição curta, barra fina
  ouro do nível atual, "Nível N" e "XP atual / XP do próximo nível" à direita.
- Expandir uma linha mostra: próximo desbloqueio, receitas/ações disponíveis naquele nível e
  histórico recente de XP (últimas ações), sem virar planilha.
- Toast discreto ao subir de nível ("Mineração — nível 7") com ícone do ofício; sem confete,
  sem emoji, som nativo curto opcional.

## 4. Implementação (server-authoritative)

Onde mora: módulo novo dentro de `viccs-core` (`server/professions/`: catálogo, serviço, banco)
com UI no `viccs-ui`, seguindo a orientação de concentrar em core/UI e os eventos no padrão
`viccs:{resource}:{ação}`. Se crescer (poções, herbologia, estações), extrair para
`viccs-professions` depois, mantendo os mesmos eventos e tabelas. `viccs-zones`, `viccs-builder`
(lojas/estações) e `viccs-needs` (consumíveis) são fornecedores de ação; quem credita XP é só o
módulo de ofícios.

**Eventos:**

| Direção | Evento | Payload / regra |
|---|---|---|
| interno (servidor) | `viccs:zones:resourceHarvested` | já existe; passa a incluir `professionId` do pool |
| cliente → servidor | `viccs:professions:state:request` | pede estado das trilhas do personagem |
| servidor → cliente | `viccs:professions:state` | por ofício: nível, XP, XP do próximo nível, próximo desbloqueio |
| cliente → servidor | `viccs:professions:craft:request` | `{ recipeId, stationId }` — servidor valida tudo |
| servidor → cliente | `viccs:professions:craft:result` | `{ ok, recipeId, itemId, xpGained, levelUp, reason }` |
| cliente → servidor | `viccs:professions:divination:request` | `{ targetPlayerId? }` — trava diária no servidor |
| servidor → cliente | `viccs:professions:xp` | delta para barra/toast sem recarregar a página |
| interno (servidor) | `viccs:professions:levelUp` | outros módulos ouvem (quests, pontos de casa, conquistas) |

API interna exportada pelo core para outros resources creditarem XP com origem auditável:
`professions.awardXp(characterId, professionId, amount, source)` — idempotência por
`source`+referência quando a ação tiver id (ex.: node colhido), para não creditar duas vezes em
retry de evento.

**Migrations incrementais** (novas versões em `mysql.migrate('viccs-core', …)`, hoje na v1;
não alterar versões existentes):

- **v2** `create viccs_character_professions`: `character_id`, `profession_id` VARCHAR(32),
  `level` INT DEFAULT 1, `xp` BIGINT DEFAULT 0, `updated_at`, PK composta. Linha criada sob
  demanda no primeiro XP (personagem novo não precisa de seed).
- **v3** `create viccs_profession_xp_log`: `id` PK, `character_id`, `profession_id`, `amount`,
  `source` VARCHAR(64), `ref` VARCHAR(96) NULL, `created_at`, índice por personagem/data e
  único opcional `(character_id, source, ref)` para idempotência. Serve de auditoria anti-farm
  e do histórico na tela.
- **v4** `create viccs_character_divination`: `character_id` PK, `last_reading_date` DATE,
  `last_target_id` NULL — trava diária da adivinhação.
- Config nova `server/data/viccs-professions.example.json` + `config/default.json` do módulo:
  catálogo de ofícios, curva de XP, receitas, estações, bônus por nível. Pools de node do
  `viccs-zones` ganham `professionId`/`xpPerHarvest` opcionais (sem campo = coleta sem XP, como hoje).

**Fases sugeridas:** (1) catálogo + tabelas + crédito de XP pela coleta existente + página de
progresso (mineração/lenha já sobem); (2) receitas de produção (comestíveis e ferraria simples)
com bancadas; (3) fabricação de vassouras ligada a item/tier nativos; (4) adivinhação social com
trava diária; (5) desbloqueios finos e balanceamento com dados do log.

## 5. Assets HL nativos (conforme o guia)

- Ícones de ofício e de produto: exportar PNG com alfa de `Phoenix/Content/UI/Icons/` —
  `Brooms/` para vassouras, `Potions/` e ingredientes para comestíveis/ferraria quando houver
  equivalente, `Gear/` para ferramentas; salvar em `viccs-ui/ui/assets/hl/professions/` e servir
  via `fw://resources/…`, declarando em `files` do `package.json`. Faltante vira
  `// TODO [FModel]: Phoenix/Content/UI/Icons/…` com fallback de ícone genérico da IDV, nunca emoji.
- Estações no mundo (bancada, forja, fogão, mesa de adivinhação): props nativos por path
  `/Game/...` catalogados na config do `viccs-builder` (Environment/Props/Gameplay), instanciados
  via `WorldObject.create`; VFX de forja/fumaça e SFX Wwise também por path no config, nunca
  hardcoded na lógica.
- Moldura/divisor da página: `UI/Textures/` e `UI/HUD/` como referência de forma, redesenhados
  na IDV nova. Proibido `backdrop-filter` no CEF OSR.

## 6. UI na IDV nova

- Página bordô `#0A0808`/`#2B080A`, barras finas em ouro `#D89B35` com preenchimento até
  `#F5D276`, trilho da barra em bordô claro translúcido; nível e XP em Plus Jakarta Sans,
  nome do ofício em Cinzel.
- Uma linha por ofício, respiro generoso, ícone monocromático ouro — contenção: a tela do vídeo
  já é sóbria; traduzir a estrutura, não o verde-ardósia.
- Barra animada só no ganho de XP (transição curta), respeitando redução de movimento do cliente
  se houver essa preferência no Livro.

## 7. Riscos e bugs prováveis

- **Farm de XP/economia:** node com respawn rápido + bônus de rendimento pode inflar itens
  vendáveis. Mitigar com XP decrescente por repetição no mesmo pool, teto de bônus, preços de
  compra baixos em `viccs-economy` e leitura do `viccs_profession_xp_log` antes de balancear.
- **Crédito duplicado:** evento de coleta repetido ou retry de craft creditando duas vezes —
  idempotência por `source`+`ref` e consumo de ingredientes atômico antes da entrega.
- **Craft interrompido** (morte, viagem, desconexão no meio do tempo de produção): decidir por
  config — cancelar devolvendo ingredientes ou concluir no servidor; nunca perder ingrediente
  sem resultado nem entregar sem consumir.
- **Vassoura fabricada × posse nativa:** entregar item de vassoura que o jogador já tem vai para
  o armazenamento; tier de upgrade é por jogador, não por vassoura — não prometer "vassoura
  nível 3" se o tier vale para todas. Validar com a doc de Brooms and mounts em jogo.
- **Adivinhação virar buff obrigatório:** efeito leve, trava diária e sem empilhar; é RP, não meta.
- **Ofício × escola:** XP de ofício não pode virar atalho para ano letivo nem o contrário;
  trilhas separadas, desbloqueios separados.

## 8. Critérios de aceite

1. Página de Ofícios lista as seis trilhas com ícone, descrição, barra, nível e XP atual/próximo,
   refletindo o banco; personagem novo vê tudo no nível 1 com barra vazia.
2. Colher node de mineração/lenha credita XP uma única vez, atualiza a barra sem reabrir a
   página e sobe de nível na curva configurada, com toast discreto.
3. Craft de comestível e de item de ferraria valida nível, estação e ingredientes no servidor;
   sem ingrediente ou longe da estação, nada é consumido nem entregue; com tudo certo, consome,
   entrega, credita XP e registra no log.
4. Fabricar vassoura entrega o item nativo correspondente ao inventário e respeita o tier de
   upgrade do jogador; receita acima do nível aparece bloqueada com o requisito.
5. Adivinhação funciona uma vez por dia por personagem, gera presságio do servidor, credita XP
   e a segunda tentativa no mesmo dia é recusada com mensagem de lore.
6. Cliente forjando evento de XP/craft sem ação válida não ganha XP nem item; log permite auditar
   origem de cada crédito.
7. UI 100% IDV nova (bordô/ouro, Cinzel + Plus Jakarta Sans, sem emoji, sem `backdrop-filter`),
   legível em 1360×768.

## 9. Prompt pronto para o Antigravity

```text
Contexto: servidor Accio (Hogwarts Legacy RP no ArcaneMP), repo VICCS_ACCIO. Leia antes de codar:
.agent/skills/crafting-system.md, .agent/skills/academic-progression.md,
.agent/skills/hl-native-assets-extraction.md,
.agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md e as docs oficiais
https://docs.arcane.mp/guides/players/inventory/ e
https://docs.arcane.mp/guides/mounts-and-races/brooms-and-mounts/.
Estado atual: NÃO existe sistema de ofícios/crafting. Existe coleta procedural em viccs-zones
(nodes com viccs:zones:resourceHarvested), inventário server-authoritative (hmp-inventory /
player.inventory), lojas em viccs-builder, preços/moeda em viccs-economy, consumíveis em
viccs-needs. Reaproveite tudo isso; não crie inventário, loja ou moeda paralelos.

Tarefa em fases, uma por vez, com testes:
1) Módulo de ofícios em viccs-core (server/professions/): catálogo config-driven com seis
   trilhas (broomcraft, cooking, woodcutting, mining, smithing, divination), curva de XP,
   migrations incrementais novas em mysql.migrate('viccs-core') — v2 viccs_character_professions,
   v3 viccs_profession_xp_log (com idempotência source+ref), v4 viccs_character_divination —
   sem alterar a v1. API interna professions.awardXp(characterId, professionId, amount, source, ref).
   Pools de node do viccs-zones ganham professionId/xpPerHarvest opcionais; o evento
   viccs:zones:resourceHarvested passa a creditar XP de mineração/lenha.
2) Página "Ofícios" no Livro (viccs-ui): seis linhas com ícone, nome, descrição, barra fina de
   XP, nível e XP atual/próximo; eventos viccs:professions:state:request/state/xp/levelUp.
   Toast discreto de level up.
3) Receitas de produção (comestíveis, ferraria, depois vassouras): config de receitas
   (ingredientes, estação, tempo, XP, nível mínimo), viccs:professions:craft:request/result,
   validação completa no servidor, consumo atômico via player.inventory.patch antes da entrega,
   estações como props /Game/... catalogados no viccs-builder. Vassoura fabricada é o item
   nativo de inventário; tier continua por jogador (setBroomUpgradeTier).
4) Adivinhação: viccs:professions:divination:request com trava diária no servidor, presságio
   sorteado no servidor de tabela de lore, XP para quem lê, efeito leve sem empilhar.

Regras inegociáveis: server-authoritative (XP, item e nível só nascem no servidor; cliente só
pede e exibe); eventos no padrão viccs:{resource}:{ação} com payload JSON; migrations
incrementais sem reescrever versões; config-driven (catálogo, curva, receitas em JSON com
.example em server/data/); assets HL só via guia FModel (PNG exportado para
viccs-ui/ui/assets/hl/professions/, TODO [FModel] para faltantes, paths /Game/... só no
config); UI na IDV nova — bordô #0A0808/#2B080A, ouro #D89B35/#F5D276, Cinzel nos títulos e
Plus Jakarta Sans no texto/números, sem emoji (só ícones), sem backdrop-filter no CEF, contida
em 1360×768. Ofício é trilha separada da progressão escolar. Ao final de cada fase, liste
arquivos mudados, testes rodados e o que validar em jogo (coleta creditando uma vez, craft
interrompido, vassoura no armazenamento).
```
