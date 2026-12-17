# Campeonato das casas — quadribol, próximas partidas, resultados e tabela

> Sistema futuro do Accio Roleplay (Hogwarts Legacy RP sobre ArcaneMP).
> Referência de observação: vídeo do servidor Chronix (frames e sheets em
> `~/workspace/accio-video/`), descrito aqui com palavras próprias, sem cópia
> de textos, nomes ou valores daquele servidor.
> Contexto Accio: Season 1, dezembro de 2000 a fevereiro de 2001, Hogwarts
> pós-guerra, cânone preservado. Identidade visual nova: bordô/obsidiana e
> ouro, Cinzel nos títulos, Plus Jakarta Sans na interface, EB Garamond apenas
> onde o elemento é diegético (tabela afixada em pergaminho, súmula).
> Sem emoji. Contenção: a tabela é um quadro da escola, não um placar de
> transmissão esportiva.

## 1. O que o vídeo mostra (leitura própria)

No Livro do Aluno do Chronix, o capítulo Quadribol abre uma tela intitulada
como o campeonato das casas, com a temporada identificada no subtítulo. À
esquerda, duas listas curtas: próximas partidas e últimos resultados, ambas
com estado vazio honesto quando nada está marcado ou nada foi jogado. À
direita, numa folha de pergaminho ornamentada, a tabela da temporada: as
quatro casas em linhas, com brasão e nome, e colunas numéricas de campanha
(jogos, vitórias, empates, derrotas, pontos e saldo, a julgar pelo desenho das
colunas), todas zeradas no momento do vídeo, com a casa do aluno destacada na
lista. Uma nota curta sob a tabela explica, em uma frase, como a classificação
é formada.

Do índice do livro, o capítulo é descrito como o lugar da tabela, das próximas
partidas e dos resultados. Não aparecem nos frames escalação, súmula detalhada
nem a partida em si: o que o vídeo documenta é a camada de registro e leitura
do campeonato, que é exatamente a camada que este documento especifica. Como a
partida é jogada dentro do mundo é decisão separada, tratada aqui apenas nas
bordas que o registro precisa conhecer.

A ideia central: o campeonato existe como instituição da escola, com temporada,
tabela pública e memória de resultados, mesmo entre uma partida e outra. O
aluno que não joga também acompanha, torce e sabe quando é o próximo jogo da
sua casa.

## 2. Estado atual do Accio (verificado no repositório)

Verificação feita em `~/workspace/repos/VICCS_ACCIO` nesta data:

- **Não há campeonato, times nem partidas.** Nenhum resource em
  `server/resources/` trata de quadribol; não há tabelas de partidas, súmulas
  ou tabela nas migrations existentes. A palavra quadribol aparece apenas como
  categoria de blip de mapa e de voo no `viccs-admin` e em referências de
  assets de vassouras no `viccs-ui`.
- **Casas e pontos existem, e são outra coisa.** `hmp-houses` guarda
  filiação, salas comunais e o ledger de pontos da Taça das Casas, já lido
  pelo snapshot do `viccs-core` (`housePoints`, `houseStandings`) e exibido no
  livro do Esc. Pontos de quadribol na tabela do campeonato e pontos da casa
  na taça são grandezas diferentes; o desenho abaixo as mantém separadas e
  define onde elas se tocam.
- **Cargos escolares não existem** (capitão e posições em campo incluídos). O
  `roleBridge` do `viccs-core` é cargo de staff fora de personagem. O modelo
  de cargos escolares é proposto no documento do Livro do Aluno e é
  pré-requisito deste sistema para capitão e escalação.
- **Voo e vassouras têm base parcial:** assets de vassouras do jogo base já
  catalogados no `viccs-ui`, zonas de voo no `viccs-zones`, e a matéria de Voo
  prevista no programa do primeiro ano. Não há campo de quadribol montado,
  balizas, bolas nem regras de partida implementadas.
- **Calendário e avisos não existem ainda** (documento próprio). Partida
  marcada precisa aparecer no calendário escolar e poder ser anunciada no
  quadro; este sistema publica pela mesma via, sem criar agenda paralela.
- **A casca de apresentação existe:** capítulo novo no livro do Esc do
  `viccs-ui`, alimentado pelo snapshot do `viccs-core`, com brasões das casas
  já presentes em `ui/assets/emblemas/`.

Conclusão do gap: falta o domínio inteiro do campeonato (temporada, partidas,
resultados, tabela, escalações) e falta a decisão de como a partida é jogada.
Este documento especifica o registro completo e deixa a jogabilidade como
frente separada, com os pontos de contato definidos para o registro não
precisar ser refeito quando ela chegar.

## 3. Desenho para o Accio

### 3.1 Temporada dentro da Season 1

A Season 1 cobre dezembro de 2000 a fevereiro de 2001, o miolo do ano letivo.
No cânone, a temporada de quadribol se espalha pelo ano, com jogos no outono,
no inverno e na primavera. Para o Accio, a leitura honesta é:

- A temporada do ano letivo 2000/2001 existe por inteiro no registro, com as
  partidas de setembro a novembro marcadas como anteriores à abertura do
  servidor. Elas não são inventadas retroativamente com placares fingidos:
  constam como rodada não disputada em cena, ou a equipe decide, antes da
  abertura, um estado inicial declarado da tabela e o publica como ponto de
  partida da Season, com a nota de que é o estado herdado do início do ano.
  Inventar resultados passados sem declarar é o que não se faz.
- As partidas da Season são as do inverno: um turno simples entre as quatro
  casas cabe em três meses sem atropelar aulas e eventos, com final ou rodada
  decisiva no fechamento de fevereiro, conforme o arco da Season decidir.
- A tabela exibida é a da temporada, com a nota de leitura sob ela dizendo, em
  uma frase, como a classificação se forma e desde quando ela conta.

### 3.2 Próximas partidas e resultados

- **Próximas partidas:** data canônica e data e hora reais rotuladas (a mesma
  regra dos dois tempos do calendário escolar), casas envolvidas, campo, e
  estado (marcada, confirmada, adiada, cancelada). Partida da casa do aluno
  ganha destaque discreto no filete e no brasão, sem cor gritante.
- **Últimos resultados:** placar, casas, data e, ao abrir, a súmula: quem
  marcou, quem capturou o pomo quando houver, duração e observações do
  árbitro. Súmula é documento diegético e pode ser lida em pergaminho.
- **Estados vazios honestos:** nenhuma partida marcada e nenhum resultado
  ainda são textos curtos e dignos, não telas quebradas.
- Partida marcada entra no calendário escolar e pode gerar aviso no quadro da
  escola; adiada ou cancelada, o calendário e o aviso acompanham pela mesma
  fonte.

### 3.3 Tabela da temporada

Colunas, na ordem de leitura de um quadro escolar: posição, casa, jogos,
vitórias, empates, derrotas, pontos marcados, pontos sofridos, saldo e pontos
na tabela. A casa do aluno é destacada. Os critérios de desempate são
declarados em config e resumidos na nota sob a tabela, nesta ordem sugerida:
pontos na tabela, confronto direto, saldo, pontos marcados. Empate em
quadribol é raro no cânone e possível numa partida interrompida; o registro o
representa sem forçar vencedor.

A pontuação da tabela é decisão de desenho declarada, não fato canônico: os
livros não fixam uma tabela de pontos por vitória para o campeonato escolar, e
a classificação histórica mistura resultado e saldo de formas variadas. O
Accio adota uma regra simples, escrita na nota da tabela e em config, para
ninguém precisar adivinhar: vitória vale mais que empate, e o saldo desempata.
Os valores exatos ficam em config para a equipe calibrar sem migration.

### 3.4 Relação com a Taça das Casas

- Placar de partida não vira ponto de casa automaticamente. No cânone, o
  quadribol alimenta o orgulho e, em alguns anos, a disputa da taça de forma
  indireta; transformar cada gol em ponto da taça inundaria o ledger e
  esvaziaria aulas e conduta.
- O toque definido é pontual e auditado: vencer uma partida rende à casa uma
  quantidade modesta e fixa de pontos da taça, registrada no ledger do
  `hmp-houses` com motivo nomeando a partida; vencer o campeonato rende um
  prêmio único no fechamento. Quantidades em config, sempre modestas diante
  do que aulas e conduta rendem ao longo da Season.
- A tabela do campeonato e a classificação da taça são telas irmãs e
  distintas: Quadribol mostra a campanha; Minha Casa, Taça das Casas, mostra
  os pontos. Nenhuma das duas soma a outra em silêncio.

### 3.5 Times, capitão e escalação

- Cada casa tem um time por temporada, com capitão e posições canônicas
  (goleiro, artilheiros, batedores, apanhador), titulares e reservas.
  Capitão e posição são cargos escolares no modelo do Livro do Aluno, com
  nomeação e revogação auditadas; aparecem no Meu Registro do aluno.
- Escalação da partida é publicada pelo capitão dentro do prazo e travada no
  apito inicial pelo servidor. Quem não está escalado não entra em campo como
  jogador, seja qual for a jogabilidade adotada.
- Elegibilidade: aluno da casa, ano mínimo conforme a regra da escola definida
  em config (o cânone mostra primeiranistas fora do time, com exceções
  raras e narrativas; a Season decide e declara a regra), sem detenção
  impeditiva vigente quando o sistema de disciplina existir. A verificação é
  do servidor ao escalar e ao travar a escalação.
- Seletiva de time é cena de roleplay organizada pelo capitão e registrada
  como evento no calendário; o sistema registra o resultado (quem entrou para
  o time), não julga a cena.

### 3.6 A partida jogada: bordas do registro

Como a partida acontece no mundo é frente separada, com opções que vão da cena
narrada e arbitrada por mestre de jogo ao minijogo de voo com bolas físicas. O
registro exige apenas quatro fatos, venham de onde vierem:

1. Partida começou, com escalações travadas.
2. Gol marcado, com autor e casa, no momento em que acontece ou na súmula
   final validada pelo árbitro.
3. Pomo capturado, com autor, quando a regra da partida o incluir.
4. Partida encerrada, com placar final confirmado por quem arbitra.

Enquanto a jogabilidade não existir, a partida pode ser disputada como cena
arbitrada e a súmula lançada pela equipe no painel, com o mesmo registro e a
mesma tabela. Isso permite a Season ter campeonato de verdade antes de ter
física de bola, sem fingir que o sistema jogou a partida sozinho. Todo
lançamento manual carrega autor e motivo na auditoria.

## 4. Implementação

### 4.1 Onde mora cada parte

- **Novo resource `viccs-quidditch`:** domínio do campeonato — temporadas,
  times, escalações, partidas, súmulas e cálculo da tabela. Service puro e
  testável para a tabela e os desempates, database com migrations, main com
  handlers e exports, config com regra de pontuação, elegibilidade e prêmio
  de taça.
- **`viccs-classes`:** cargos escolares de capitão e posição, no modelo do
  Livro do Aluno; o campeonato lê e pede concessão, não duplica cargo.
- **`viccs-calendar`:** partidas publicadas como compromissos e avisos de
  jogo, adiamento e resultado, pela via do calendário escolar.
- **`viccs-core`:** leitura consolidada do campeonato no snapshot do livro,
  com `safeImport` e degradação graciosa; auditoria de lançamentos manuais.
- **`viccs-ui`:** capítulo Quadribol no livro do Esc, tabela em pergaminho,
  súmula em pergaminho, listas em painel escuro de leitura rápida.
- **`viccs-admin`:** operação da equipe — criar temporada, marcar e adiar
  partida, lançar ou corrigir súmula com motivo, fechar a temporada e
  entregar o prêmio de taça. Correção de súmula nunca apaga o lançamento
  anterior: gera lançamento novo que o substitui, com os dois na auditoria.
- **`hmp-houses`:** recebe apenas os pontos de taça definidos em 3.4, pelo
  ledger existente, com referência idempotente por partida.

### 4.2 Eventos

Padrão `viccs:{resource}:{ação}`, servidor autoritativo:

- Cliente para servidor (intenções validadas): `viccs:quidditch:openSeason`,
  `viccs:quidditch:openMatch`, `viccs:quidditch:submitLineup` (capitão),
  `viccs:quidditch:recordGoal` e `viccs:quidditch:recordSnitch` (árbitro ou
  sistema de partida, quando existir).
- Servidor para o ecossistema (fatos): `viccs:quidditch:seasonOpened`,
  `viccs:quidditch:matchScheduled`, `viccs:quidditch:matchPostponed`,
  `viccs:quidditch:matchStarted`, `viccs:quidditch:goalScored`,
  `viccs:quidditch:snitchCaught`, `viccs:quidditch:matchFinished`,
  `viccs:quidditch:tableUpdated`, `viccs:quidditch:seasonClosed`.
- Consumo: mudança de casa ou de cargo invalida escalação e leitura aberta;
  avanço da data canônica (`viccs:clock:canonDateChanged`) move a janela de
  próximas partidas; resultado final dispara o lançamento de pontos de taça
  uma única vez, por referência idempotente.

Placar, tabela e prêmio são calculados e gravados no servidor. O cliente
nunca declara gol, vitória ou posição na tabela.

### 4.3 Dados e migrations incrementais

Migrations novas apenas, via `MySQL.migrate`, sem tocar tabelas do HMP:

1. `viccs-quidditch` v1 — `viccs_quidditch_seasons` (ano letivo, estado,
   regra de pontuação vigente, estado inicial herdado quando declarado),
   `viccs_quidditch_teams` (temporada, casa, capitão), 
   `viccs_quidditch_team_members` (time, personagem, posição, titular ou
   reserva, desde, até).
2. v2 — `viccs_quidditch_matches` (temporada, casa mandante e visitante, data
   canônica, início real, campo, estado, placar, pomo e autor, árbitro,
   súmula) e `viccs_quidditch_match_events` (partida, tipo: gol, pomo,
   falta, substituição, personagem, casa, minuto ou ordem, lançado por).
3. v3 — `viccs_quidditch_lineups` (partida, time, personagem, posição,
   travada em), com unicidade por partida e personagem.

A tabela da temporada é calculada a partir das partidas encerradas, não
gravada como verdade paralela; se um dia houver cache, ele é derivado e
reconstruível. Correção de súmula recalcula a tabela e, se o prêmio de taça já
tiver sido lançado, gera ajuste auditado em vez de reescrever o ledger.

### 4.4 Assets de Hogwarts Legacy

Conforme o guia do repositório
(`.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md`):
interface usa PNG extraído; mundo usa caminho `/Game/...` referenciado.

- Brasões das casas na tabela e nas partidas: já existem em
  `viccs-ui/ui/assets/emblemas/`.
- Vassouras dos jogadores e do capítulo: assets já catalogados em
  `viccs-ui/ui/assets/hl/brooms/`, reutilizados na escalação quando fizer
  sentido mostrar o modelo de cada um.
- Ícones de posição e de pomo, goles e balaços: extrair de
  `Phoenix/Content/UI/Icons/` o que existir de quadribol e registrar no
  catálogo central com identificador semântico (`quidditch.snitch`,
  `quidditch.position.seeker`...). Onde não houver ícone nativo, monograma ou
  losango em Cinzel, sem ícone genérico de biblioteca externa.
- Campo, balizas e bolas no mundo, quando a jogabilidade chegar: props e
  meshes nativos referenciados por caminho `/Game/...` a partir do catálogo
  central, nunca embutidos nem com caminho espalhado pelo código. O registro
  deste documento não depende deles.
- Pergaminho da tabela e da súmula: textura e ornamentos de `UI/Textures/` e
  `UI/HUD/`, só nas folhas diegéticas, com EB Garamond por cima.

### 4.5 Interface na nova IDV

- Obsidiana `#0A0808`, superfícies `#141010` e `#1D1515`, texto `#f3ede2`,
  secundário `#c2b6aa`, ouro `#D89B35` e `#F5D276`, bordô `#2B080A` nos
  fundos e no tema padrão. Cinzel nos títulos e nos nomes das casas na
  tabela, Plus Jakarta Sans nas listas e nos números, EB Garamond no
  pergaminho da tabela e da súmula.
- A casa do aluno destacada por filete e brasão, as demais em leitura neutra.
  Nada de cores de transmissão, nada de animação de placar.
- Nota de leitura sob a tabela, em uma frase, dizendo como a classificação se
  forma e desde quando conta, incluindo o estado herdado quando ele existir.
- Estados vazios honestos para próximas partidas e resultados. Navegação por
  teclado e mouse, foco visível, contraste mínimo de 4.5:1.

## 5. Riscos e bugs prováveis

- **Tabela divergindo da súmula:** cache gravado à mão ou correção que não
  recalcula. Mitigação: tabela sempre derivada das partidas encerradas, com
  teste de recálculo após correção.
- **Prêmio de taça duplicado:** resultado relançado, evento reemitido ou
  correção de placar lançando pontos de novo. Mitigação: referência
  idempotente por partida no ledger e ajuste auditado em correção.
- **Confundir pontos da tabela com pontos da casa:** aluno e equipe lendo uma
  grandeza pela outra. Mitigação: nomes distintos nas telas, nota de leitura
  e prêmio de taça modesto e nomeado.
- **Escalação inválida na hora do jogo:** aluno trocou de casa, foi revogado
  do time ou entrou em detenção depois de escalado. Mitigação: validação ao
  escalar e ao travar, com aviso ao capitão antes do apito.
- **Partida marcada sem gente:** horário real ruim, capitães ausentes,
  adiamentos em cascata empurrando a temporada para fora da Season.
  Mitigação: confirmação das duas casas antes da partida, adiamento com nova
  data obrigatória e limite de adiamentos em config.
- **Estado inicial herdado virando ficção confusa:** tabela começando não
  zerada sem explicação gera desconfiança. Mitigação: declaração pública do
  ponto de partida na nota da tabela e no quadro de avisos na abertura.
- **Jogabilidade prometida antes da hora:** registro pronto não é partida
  jogável. Mitigação: comunicação clara de que a Season disputa em cena
  arbitrada até a frente de jogabilidade entregar, sem tela que finja o
  contrário.

## 6. Critérios de aceite

1. Aluno abre Quadribol e vê a temporada identificada, próximas partidas,
   últimos resultados e a tabela das quatro casas em pergaminho, com a sua
   casa destacada e a nota de leitura sob a tabela.
2. Equipe marca uma partida; ela aparece em próximas partidas e no calendário
   escolar, com data canônica e hora real rotuladas. Adiada, os dois lugares
   acompanham.
3. Capitão publica a escalação dentro do prazo; aluno inelegível é recusado
   pelo servidor com o motivo. No início da partida, a escalação trava.
4. Súmula lançada pela arbitragem encerra a partida: resultado entra na lista,
   tabela recalcula com desempates declarados e o prêmio de taça, quando
   houver, entra uma única vez no ledger da casa vencedora.
5. Correção de súmula gera lançamento substituto auditado, recalcula a tabela
   e ajusta o prêmio sem duplicar nem apagar histórico.
6. Sem partida marcada e sem resultado, as listas mostram estados vazios
   honestos e a tabela mostra o estado inicial declarado da Season.
7. Capitão e posição aparecem no Meu Registro do aluno; revogados, saem do
   registro e da escalação futura.
8. Com `viccs-quidditch` desligado, o restante do livro abre e o capítulo
   mostra indisponibilidade honesta.
9. Interface conferida na nova IDV: bordô e ouro, Cinzel e Plus Jakarta Sans,
   EB Garamond só no pergaminho, nenhum emoji, contraste aprovado.

## 7. Prompt para o Antigravity

```text
Contexto: servidor VICCS Accio, Hogwarts Legacy RP sobre ArcaneMP. Consulte
sempre a documentação oficial em https://docs.arcane.mp como fonte principal
da API e o repositório em server/resources/ para os padrões vigentes
(viccs-core, viccs-ui, viccs-admin). Season 1: dezembro de 2000 a fevereiro de
2001, pós-guerra, cânone preservado. Nova IDV: bordô #2B080A, obsidiana
#0A0808, ouro #D89B35/#F5D276, Cinzel nos títulos, Plus Jakarta Sans na
interface, EB Garamond apenas em pergaminho diegético. Sem emoji. Contenção
visual.

Tarefa: implementar o campeonato das casas conforme o documento
sistemas-futuros/campeonato-casas.md, em etapas verificáveis. Escopo é o
registro do campeonato; a jogabilidade da partida é frente separada e a
Season disputa em cena arbitrada com súmula lançada pela equipe.

1. Novo resource viccs-quidditch (package.json, config, service puro,
   database com migrations via MySQL.migrate, main com handlers e exports,
   testes): temporadas, times, membros e posições, partidas, eventos de
   súmula, escalações com trava no início, tabela sempre derivada das
   partidas encerradas com desempates declarados em config. Tudo
   server-authoritative, eventos viccs:quidditch:{ação} conforme o documento.
2. Capitão e posição como cargos escolares do viccs-classes (ver
   sistemas-futuros/livro-do-aluno.md), sem duplicar modelo de cargo.
   Elegibilidade verificada no servidor ao escalar e ao travar.
3. Partidas publicadas no calendário escolar (viccs-calendar, ver
   sistemas-futuros/calendario-escolar.md) e avisos de jogo, adiamento e
   resultado pela mesma via. Data canônica e hora real sempre rotuladas.
4. Prêmio de Taça das Casas pontual e modesto via ledger do hmp-houses, com
   referência idempotente por partida e ajuste auditado em correção de
   súmula. Placar não vira ponto de casa automaticamente além do prêmio
   declarado em config.
5. Leitura consolidada no snapshot do livro (viccs-core com safeImport e
   degradação graciosa) e capítulo Quadribol no livro do Esc (viccs-ui):
   próximas partidas, últimos resultados, tabela em pergaminho com a casa do
   aluno destacada e nota de leitura, súmula em pergaminho. Brasões
   existentes em ui/assets/emblemas/ e vassouras em ui/assets/hl/brooms/;
   ícones de posição e bolas conforme o guia
   .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md,
   com TODO onde a extração não foi feita.
6. viccs-admin: criar temporada com estado inicial herdado declarado, marcar,
   adiar e cancelar partida, lançar e corrigir súmula com motivo, fechar a
   temporada. Correção nunca apaga lançamento anterior.
7. Testes: cálculo de tabela e desempates, recálculo após correção, prêmio
   de taça único mesmo com reemissão, escalação inelegível recusada, trava de
   escalação, degradação sem viccs-quidditch. Rodar a suíte dos resources
   tocados e reportar só o que foi executado.

Não alterar tabelas do HMP, não gravar a tabela como verdade paralela, não
inventar resultados anteriores à abertura sem declaração pública do estado
inicial.
```
