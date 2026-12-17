# Calendário escolar — mês, semana, eventos, avisos e professores

> Sistema futuro do Accio Roleplay (Hogwarts Legacy RP sobre ArcaneMP).
> Referência de observação: vídeo do servidor Chronix (frames e sheets em
> `~/workspace/accio-video/`), descrito aqui com palavras próprias, sem cópia
> de textos, nomes ou valores daquele servidor.
> Contexto Accio: Season 1, dezembro de 2000 a fevereiro de 2001, Hogwarts
> pós-guerra, cânone preservado. Identidade visual nova: bordô/obsidiana e
> ouro, Cinzel nos títulos, Plus Jakarta Sans na interface, EB Garamond apenas
> onde o elemento é diegético (pergaminho, carta, aviso afixado).
> Sem emoji. Contenção: o calendário é um quadro da escola, não uma agenda de
> aplicativo.

## 1. O que o vídeo mostra (leitura própria)

Dentro do Livro do Aluno, o capítulo Escola reúne quatro sub-abas: Calendário,
Avisos, Professores e Ver Alunos. O que aparece nos frames:

- **Calendário.** À esquerda, um mês em grade compacta, com navegação para o
  mês anterior e o seguinte, o dia atual destacado e pequenos marcadores sob
  os dias que têm algo marcado; uma legenda curta distingue, pela cor do
  marcador, eventos da casa do aluno e eventos de alta prioridade. À direita,
  numa folha de pergaminho ornamentada, a semana corrente dia a dia, cada dia
  com seus compromissos ou com a indicação de nada marcado. O subtítulo avisa
  que um lembrete chega um pouco antes do compromisso, e a barra inferior
  oferece abrir o evento selecionado.
- **Professores.** Lista rolável à esquerda com retrato ou inicial, nome e as
  matérias que cada um leciona, com contagem total no topo. À direita, numa
  folha de pergaminho, o professor selecionado: retrato ou monograma, nome,
  função e matérias, e uma descrição — ou o estado vazio honesto de quem ainda
  não tem descrição escrita. A barra inferior oferece ler a descrição.
- **Avisos e Ver Alunos** aparecem como sub-abas do capítulo; o conteúdo de
  avisos também se vê, em outro capítulo, no mural da sala comunal: folhas
  afixadas com título, texto, autor, data e validade, incluindo avisos de
  conduta e a senha da porta com prazo. O desenho que se extrai é o de avisos
  com autor, vigência e destino (escola inteira ou uma casa), que expiram
  sozinhos.

A ideia central: a vida da escola tem um tempo público e legível. O aluno sabe
o que acontece esta semana, quem ensina o quê e o que a direção ou a sua casa
afixou no quadro — sem precisar perguntar fora do personagem.

## 2. Estado atual do Accio (verificado no repositório)

Verificação feita em `~/workspace/repos/VICCS_ACCIO` nesta data:

- **Não há calendário, eventos nem avisos implementados.** Nenhum resource em
  `server/resources/` trata de agenda escolar; não há tabelas de eventos ou
  avisos nas migrations existentes (`.agent/context/database_schema.md` lista
  as tabelas ativas e nenhuma é de calendário).
- **Há EraGate e estado de era, sem relógio.** `viccs-core` guarda
  `canonEra` em `config/default.json` (era pós-guerra, ano acadêmico 2000,
  diretor Aurelian Vale Diggory, período de outono) e persiste
  `viccs_era_state`. A skill `.agent/skills/canon-era-and-calendar.md` desenha
  um relógio canônico (`viccs-clock`) com marcos do ano letivo e eventos
  `viccs:clock:hourChanged`, `dayChanged`, `termChanged` e `holidayStarted`,
  ainda não construído. O período gravado como outono já está defasado para a
  Season 1, que começa em dezembro: é um sinal de que a era precisa de uma
  data canônica corrente, não só de um rótulo de período.
- **Professores não existem como entidade.** Não há catálogo de docentes; NPCs
  são criados pelo `viccs-builder` (NPC Studio, diálogos, lojas) sem vínculo
  com matérias. A skill de progressão acadêmica cita professores do jogo base
  como exemplo de config, o que não serve para a era de 2000.
- **Avisos têm parentes próximos, não equivalentes.** Existem notificações
  (`viccs-ui` `notify`), pergaminhos (`parchment`), cartas de quest em
  `viccs-quests` e blips de mapa no `viccs-admin`. Nada disso é um quadro de
  avisos com autor, vigência e audiência.
- **A casca de apresentação existe:** o livro do Esc no `viccs-ui`, com
  capítulos e payload montado no servidor a partir do snapshot do `viccs-core`.
  O capítulo Escola entra nessa casca sem tela nova.
- **Auditoria existe** (`viccs_audit` no `viccs-core`), pronta para registrar
  quem publicou, editou ou retirou um evento ou aviso.

Conclusão do gap: falta o domínio inteiro (eventos, avisos, catálogo de
professores, lembretes) e falta a decisão de tempo que o sustenta — como a
data canônica de 2000/2001 avança em relação ao tempo real em que aulas e
eventos acontecem com jogadores online.

## 3. Desenho para o Accio

### 3.1 Os dois tempos, ditos com clareza

O calendário lida com dois tempos que não podem ser confundidos:

1. **Tempo real de jogo:** quando as pessoas estão online. Aula, partida,
   reunião de casa e evento de cena acontecem em data e hora reais, exibidas
   em horário de Brasília e rotuladas como tal.
2. **Tempo canônico:** onde a Season está dentro do ano letivo 2000/2001.
   Dezembro de 2000 abre a Season; o Natal, a volta às aulas em janeiro e o
   fechamento em fevereiro são marcos canônicos que organizam o conteúdo,
   mesmo que o servidor avance esses marcos em ritmo próprio.

A regra de apresentação: o mês exibido é o mês canônico corrente da Season
(dezembro de 2000, janeiro e fevereiro de 2001), e cada compromisso mostra,
ao lado, o dia e a hora reais em que acontece. Um evento marcado para a noite
canônica de 24 de dezembro pode acontecer num sábado real qualquer; a tela diz
as duas coisas, sem fingir que são a mesma. Lembretes seguem o tempo real,
porque servem para a pessoa não perder a cena.

O avanço da data canônica é uma decisão da equipe, registrada e auditada, não
um relógio automático amarrado ao relógio real. A Season tem três meses
canônicos e um arco próprio; amarrar o cânone ao calendário real faria o Natal
de 2000 cair onde o acaso mandasse. O `viccs-core` guarda a data canônica
corrente e emite a mudança; todo o resto lê dela.

### 3.2 Calendário mensal e semana

- **Mês canônico** em grade, com navegação entre os meses da Season e,
  depois, do ano letivo. Dias com compromissos ganham marcador discreto;
  marcador na cor da casa indica compromisso da casa do aluno, marcador em
  ouro indica compromisso de toda a escola ou de alta prioridade. Legenda
  curta sob a grade.
- **Semana** em folha de pergaminho à direita: os sete dias a partir do dia
  canônico corrente, cada um com seus compromissos (título, hora real,
  lugar, audiência) ou nada marcado. Selecionar um dia no mês move a semana;
  selecionar um compromisso abre o detalhe.
- **Detalhe do evento:** título, descrição curta escrita pela equipe ou pelo
  organizador, lugar, quem convoca, audiência (escola, casa, ano, cargo),
  data canônica e data e hora reais, e se exige inscrição. Evento com
  inscrição reaproveita a mecânica de vagas das aulas quando fizer sentido
  (por exemplo, um clube com lugares limitados), sem duplicar o sistema.
- **Fontes de compromisso:** aulas ofertadas (do `viccs-classes`), partidas do
  campeonato (documento próprio), marcos canônicos da Season (banquete de
  Natal, volta às aulas, fins de semana em Hogsmeade para terceiro ano em
  diante), eventos de cena publicados pela equipe e compromissos de casa
  publicados por quem tem cargo para isso. O calendário é uma leitura
  consolidada; cada fonte continua dona do seu dado.

### 3.3 Avisos

- Aviso tem título, texto, autor (personagem ou direção), audiência (escola,
  casa, ano), data de afixação e validade. Vencido, sai do quadro sozinho e
  fica no histórico para auditoria.
- Quem pode afixar: direção e professores para a escola; diretor de casa,
  monitores e monitor-chefe para a casa, dentro de limites de quantidade e de
  vigência definidos em config. Aluno comum não afixa no quadro oficial; o
  mural livre, se existir um dia, é outro sistema.
- O aviso da casa aparece também no capítulo Minha Casa, como mural da sala
  comunal, lendo da mesma fonte. Senha da porta, quando o sistema de salas
  comunais a tiver, é um aviso com validade e audiência restrita à casa,
  nunca visível para outras casas nem em payload de quem não pertence a ela.
- Aviso novo relevante gera notificação discreta ao entrar no jogo, não uma
  interrupção no meio da cena. Alta prioridade é exceção reservada à direção.

### 3.4 Professores

- Catálogo de docentes da era: nome, matérias, casa de origem quando fizer
  sentido, sala ou gabinete, descrição curta escrita pela equipe, e se é
  personagem de jogador, NPC ou cargo vago. Cargo vago é exibido como vago,
  com a matéria aguardando docente, em vez de inventar um nome.
- A lista mostra quem leciona o quê na Season 1; o detalhe, em pergaminho,
  traz a descrição ou o estado vazio honesto.
- O catálogo é a mesma fonte que as ofertas de aula referenciam: professor da
  oferta e professor do calendário são o mesmo registro. Trocar o docente de
  uma matéria atualiza os dois lugares de uma vez.
- Nomes seguem o EraGate: docentes criados para 2000/2001, com janela de era
  declarada. Nenhum professor de outra década apresentado como docente atual,
  e nenhum texto literal dos livros nas descrições.

### 3.5 Ver Alunos

Sub-aba de leitura: alunos por casa e ano, com nome e cargo quando houver.
Serve para a vida social da escola (quem é do meu ano, quem é monitor) e não
expõe dado fora de personagem: nada de conta, Discord ou horário de conexão.
Quem não concluiu a seleção de casa não aparece como aluno de casa nenhuma.
Esta sub-aba é a de menor prioridade do capítulo e pode entrar depois do
calendário e dos avisos.

### 3.6 Lembretes

- Lembrete um pouco antes do compromisso (padrão configurável, na casa dos
  quinze minutos observados no vídeo), apenas para compromissos em que o
  aluno está inscrito ou que são da sua casa ou ano, e apenas se ele estiver
  online. Sem inscrição, sem lembrete: o calendário informa, não persegue.
- O lembrete é uma notificação do `viccs-ui`, com título do compromisso, hora
  e lugar. Um lembrete por compromisso, sem repetição a cada reconexão dentro
  da janela.

## 4. Implementação

### 4.1 Onde mora cada parte

- **`viccs-core`:** data canônica corrente e seu avanço auditado, estendendo o
  EraGate existente; eventos `viccs:clock:canonDateChanged` e
  `viccs:clock:termChanged` no espírito da skill de cânone e calendário, sem
  prometer um relógio automático que a Season não quer. Também a consolidação
  da leitura do calendário no snapshot do livro, com `safeImport` e
  degradação graciosa.
- **Novo domínio no `viccs-classes`** (o resource acadêmico proposto no
  documento do Livro do Aluno): catálogo de professores e leitura de aulas no
  calendário, porque professor e aula são o mesmo domínio.
- **Novo resource `viccs-calendar`** ou módulo do `viccs-core`, a decidir na
  implementação pelo tamanho: eventos de cena e avisos, com audiência,
  vigência e permissões de publicação por cargo escolar. A recomendação é
  resource próprio, no padrão modular do repositório, para não inchar o
  núcleo. O campeonato publica suas partidas como eventos pela mesma via,
  sem o calendário conhecer regra de quadribol.
- **`viccs-ui`:** capítulo Escola no livro do Esc (Calendário, Avisos,
  Professores, Ver Alunos), mural da casa no capítulo Minha Casa lendo a
  mesma fonte de avisos, e lembretes via `notify`.
- **`viccs-admin`:** publicação e moderação de eventos e avisos pela equipe,
  com os mesmos registros de auditoria; o painel F4 já é o lugar de operação
  da staff e não deve ganhar um segundo caminho paralelo sem auditoria.

### 4.2 Eventos

Padrão `viccs:{resource}:{ação}`, servidor autoritativo:

- Cliente para servidor (intenções validadas): `viccs:calendar:openMonth`,
  `viccs:calendar:openEvent`, `viccs:calendar:publishNotice`,
  `viccs:calendar:retireNotice`, `viccs:calendar:publishEvent`,
  `viccs:calendar:cancelEvent`.
- Servidor para o ecossistema (fatos): `viccs:calendar:eventPublished`,
  `viccs:calendar:eventCancelled`, `viccs:calendar:eventStartingSoon`,
  `viccs:calendar:noticePosted`, `viccs:calendar:noticeExpired`,
  `viccs:clock:canonDateChanged`, `viccs:clock:termChanged`.
- Consumo: ofertas de aula e partidas entram na leitura consolidada por
  consulta às fontes, não por cópia; mudança de casa (`hmp:houses:changed`)
  invalida o calendário aberto para a audiência ser recalculada; cargo
  escolar concedido ou revogado (`viccs:classes:roleGranted` e
  `roleRevoked`) muda quem pode afixar aviso na hora.

Permissão de publicação é verificada no servidor a cada intenção, a partir do
cargo escolar vigente e do cargo de staff, nunca a partir do que a tela
mostrou. Audiência é filtro de servidor: aviso de outra casa não viaja no
payload, nem escondido.

### 4.3 Dados e migrations incrementais

Migrations novas apenas, via `MySQL.migrate`, sem tocar tabelas do HMP:

1. `viccs-calendar` v1 — `viccs_calendar_events` (título, descrição, lugar,
   audiência e seu parâmetro, data canônica, início e fim reais, organizador,
   origem: equipe, casa, campeonato ou aula, referência da origem, estado) e
   `viccs_calendar_notices` (título, texto, autor, audiência e parâmetro,
   afixado em, válido até, prioridade, retirado em e por quem).
2. v2 — `viccs_calendar_reminders` (compromisso, personagem, enviado em), com
   unicidade para o lembrete não repetir.
3. `viccs-classes` — catálogo de professores na migration do domínio acadêmico
   (`viccs_class_teachers`: nome, matérias, sala, descrição, tipo, janela de
   era), referenciado pelas ofertas.
4. `viccs-core` — extensão de `viccs_era_state` com a data canônica corrente,
   por migration incremental do próprio resource, mantendo o período derivado
   da data em vez de gravado à mão.

Marcos canônicos da Season (Natal, volta às aulas, Hogsmeade, fechamento)
entram como seed versionado em config, com data canônica e janela real
sugerida, para a equipe ajustar sem migration.

### 4.4 Assets de Hogwarts Legacy

Conforme o guia do repositório
(`.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md`):
interface usa PNG extraído; mundo usa caminho `/Game/...` referenciado.

- Brasões das casas para marcadores e audiência: já existem em
  `viccs-ui/ui/assets/emblemas/`.
- Retratos de professores: quando o docente for NPC com modelo do jogo, o
  retrato pode vir de captura do próprio modelo ou de ícone nativo
  correspondente em `Phoenix/Content/UI/Icons/`, exportado como PNG e
  registrado no catálogo central com identificador semântico
  (`teacher.{id}`). Sem retrato, monograma em Cinzel sobre bordô, como o
  estado que o vídeo mostra para quem não tem imagem. Nunca foto de banco de
  imagens nem rosto gerado apresentado como pessoa real da equipe.
- Pergaminho da semana e dos avisos: textura e ornamentos de `UI/Textures/` e
  `UI/HUD/`, só nas folhas diegéticas, com EB Garamond por cima.
- Sino ou página virando para o lembrete: eventos de áudio já usados pelo
  `viccs-ui`, por identificador semântico no catálogo, sem caminho nativo
  espalhado pelo código.

### 4.5 Interface na nova IDV

- Obsidiana `#0A0808`, superfícies `#141010` e `#1D1515`, texto `#f3ede2`,
  secundário `#c2b6aa`, ouro `#D89B35` e `#F5D276`, bordô `#2B080A` nos
  fundos e no tema padrão. Cinzel nos títulos e no mês, Plus Jakarta Sans na
  grade e nas listas, EB Garamond no pergaminho da semana, do aviso e do
  professor.
- Marcadores de dia pequenos e contidos; nada de grade colorida de aplicativo
  de agenda. A casa tinge o marcador dos compromissos da casa e detalhes do
  capítulo, via `[data-house-theme]`.
- Cada compromisso mostra data canônica e hora real com rótulo. Se um dos
  dois tempos faltar (marco canônico ainda sem data real marcada), a tela diz
  "data a anunciar" em vez de inventar um horário.
- Estados vazios honestos: semana sem nada marcado, professor sem descrição,
  quadro sem avisos. Navegação por teclado e mouse, foco visível, contraste
  mínimo de 4.5:1.

## 5. Riscos e bugs prováveis

- **Confundir os dois tempos:** o risco central. Aluno lê a data canônica como
  data real e perde a cena, ou a equipe marca evento só no cânone e ninguém
  sabe quando entrar. Mitigação: os dois tempos sempre rotulados, lembrete
  pelo tempo real, e evento sem hora real exibido como a anunciar.
- **Data canônica parada ou avançada sem aviso:** a Season anda e o calendário
  fica para trás, ou avança no meio de uma semana de aulas. Mitigação: avanço
  é ação auditada da equipe, com evento para o ecossistema e aviso no quadro
  quando mudar o mês.
- **Vazamento de audiência:** aviso de casa, senha da porta ou evento de ano
  específico chegando a quem não devia, por filtro feito no cliente.
  Mitigação: filtro no servidor, payload mínimo, teste com aluno de outra
  casa e de outro ano.
- **Quadro virando mural livre:** avisos demais, vigência longa demais,
  prioridade alta banalizada. Mitigação: limites em config por audiência e
  cargo, validade obrigatória, alta prioridade só para a direção.
- **Professor duplicado:** catálogo do calendário divergindo do professor da
  oferta de aula. Mitigação: fonte única no domínio acadêmico, calendário só
  lê.
- **Lembrete repetido ou atrasado:** reconexão dentro da janela, servidor
  reiniciado, relógio real mudando. Mitigação: registro de lembrete enviado
  com unicidade, janela de tolerância e nenhum lembrete para compromisso já
  começado.
- **Mês fora da Season:** navegar para meses sem conteúdo e ver grade vazia
  sem explicação. Mitigação: navegação limitada ao ano letivo vigente, com os
  meses anteriores à abertura marcados como anteriores à chegada do aluno.

## 6. Critérios de aceite

1. Aluno abre Escola, Calendário, e vê o mês canônico corrente da Season com
   marcadores, legenda e a semana em pergaminho, cada compromisso com data
   canônica e hora real rotulada.
2. Aula ofertada e partida marcada aparecem no calendário sem cadastro
   duplicado; canceladas na origem, somem do calendário.
3. Aviso afixado para uma casa aparece no quadro e no mural daquela casa, e
   não aparece, nem no payload, para aluno de outra casa. Vencida a validade,
   sai sozinho.
4. Monitor afixa aviso da própria casa dentro do limite; aluno sem cargo não
   consegue, e a tentativa é recusada pelo servidor mesmo com a tela alterada.
5. Professores lista os docentes da Season com matérias; o detalhe mostra
   descrição ou estado vazio; cargo vago aparece como vago.
6. Aluno inscrito numa aula recebe um lembrete antes do início, uma única vez,
   mesmo reconectando dentro da janela; aluno não inscrito não recebe.
7. Equipe avança a data canônica; o calendário, o período do EraGate e os
   marcos da Season acompanham, com registro de auditoria de quem avançou.
8. Com o resource do calendário desligado, o restante do livro abre e o
   capítulo Escola mostra indisponibilidade honesta.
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

Tarefa: implementar o calendário escolar conforme o documento
sistemas-futuros/calendario-escolar.md, em etapas verificáveis:

1. viccs-core: data canônica corrente no EraGate (migration incremental sobre
   viccs_era_state), avanço apenas por ação auditada da equipe, eventos
   viccs:clock:canonDateChanged e viccs:clock:termChanged, período derivado
   da data. Corrigir o período defasado para a abertura da Season em dezembro
   de 2000.
2. Novo resource viccs-calendar (package.json, config, service puro,
   database com migrations via MySQL.migrate, main com handlers e exports,
   testes): eventos de cena e avisos com audiência (escola, casa, ano,
   cargo), vigência obrigatória, limites por cargo em config, filtro de
   audiência sempre no servidor, lembretes únicos por compromisso e
   personagem. Eventos viccs:calendar:{ação} conforme o documento.
3. Catálogo de professores como fonte única no domínio acadêmico
   (viccs-classes, ver sistemas-futuros/livro-do-aluno.md), lido pelo
   calendário e pelas ofertas de aula. Docentes da era 2000/2001 com janela
   de EraGate, cargo vago exibido como vago, nenhum nome de outra década,
   nenhum texto literal dos livros.
4. Leitura consolidada no snapshot do livro (viccs-core com safeImport e
   degradação graciosa): mês canônico, semana, avisos da audiência do aluno,
   professores. Aulas e partidas entram por consulta às fontes, sem cópia.
5. viccs-ui: capítulo Escola no livro do Esc (Calendário, Avisos,
   Professores, Ver Alunos), mural da casa no capítulo Minha Casa lendo a
   mesma fonte, lembretes via notify existente. Data canônica e hora real
   sempre rotuladas; compromisso sem hora real aparece como data a anunciar.
   Brasões existentes em ui/assets/emblemas/; retratos e pergaminho conforme
   o guia .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md,
   com TODO onde a extração não foi feita e monograma em Cinzel como estado
   sem retrato.
6. viccs-admin: publicar, editar e retirar eventos e avisos pela equipe, com
   auditoria em viccs_audit. Seed dos marcos da Season em config (Natal de
   2000, volta às aulas, Hogsmeade, fechamento em fevereiro de 2001).
7. Testes: audiência não vaza entre casas nem anos, permissão de afixar por
   cargo, expiração de aviso, lembrete único com reconexão, avanço de data
   canônica refletido no calendário, degradação sem viccs-calendar. Rodar a
   suíte dos resources tocados e reportar só o que foi executado.

Não alterar tabelas do HMP, não filtrar audiência no cliente, não amarrar a
data canônica ao relógio real.
```
