# Livro do Aluno — hub acadêmico

> Sistema futuro do Accio Roleplay (Hogwarts Legacy RP sobre ArcaneMP).
> Referência de observação: vídeo do servidor Chronix (frames e sheets em
> `~/workspace/accio-video/`), descrito aqui com palavras próprias, sem cópia
> de textos, nomes ou valores daquele servidor.
> Contexto Accio: Season 1, dezembro de 2000 a fevereiro de 2001, Hogwarts
> pós-guerra, cânone preservado. Identidade visual nova: bordô/obsidiana e
> ouro, Cinzel nos títulos, Plus Jakarta Sans na interface, EB Garamond apenas
> onde o elemento é diegético (pergaminho, carta, registro manuscrito).
> Sem emoji. Contenção: o livro é um registro escolar, não um painel de jogo.

## 1. O que o vídeo mostra (leitura própria)

No Chronix, o Livro do Aluno é uma tela cheia própria, aberta a partir do
menu de pausa, com um índice de seis capítulos em losangos dourados: Meu
Registro, Aulas, Estudos, Minha Casa, Escola e Quadribol. No canto superior,
nome do aluno, casa e ano. Cada capítulo tem sub-abas e uma barra inferior de
atalhos de teclado (capítulo anterior/seguinte, aba, atualizar, voltar ao
índice). A linguagem visual mistura painéis escuros de leitura rápida com
folhas de pergaminho ornamentadas para o conteúdo que, no mundo, seria papel:
registro do aluno, mural da casa, semana do calendário, tabela do campeonato.

As telas que interessam a este documento:

- **Meu Registro.** À esquerda, brasão da casa, nome, situação (aluno) e ano.
  À direita, numa folha de pergaminho: ano em curso com dois números grandes
  (pontos que o aluno rendeu à casa e aulas concluídas), uma área de pontos
  recebidos nominalmente, com o histórico recente ou o estado vazio, e uma
  área de cargos ocupados, também com estado vazio honesto.
- **Aulas Marcadas.** Duas colunas: minhas inscrições (vazia, com ilustração
  discreta de um caderno e texto curto) e aulas abertas das próximas duas
  semanas para o ano do aluno. Cada aula aberta mostra dia e mês em bloco,
  matéria, lição numerada com título, data, horário, duração, sala,
  professor, casas admitidas, barra de vagas ocupadas/total e um selo de
  estado (por exemplo, encerrada). Algumas trazem a anotação do que a aula
  ensina (um feitiço).
- **Horário.** Grade semanal por dia, com a aula em andamento destacada num
  cartão lateral, alternância entre esta semana e a próxima, e um detalhe da
  aula selecionada (dia, horário, sala, professor, casas, semanas em que se
  repete, tempo até começar). O texto explica em qual fuso o horário é lido e
  que as semanas alternam.
- **Minhas Aulas / Livro de Estudos.** Resumo à esquerda: total de aulas
  concluídas sobre o total já dado no ano, com percentagem, e a quebra em
  assistidas, repostas, perdidas e ainda não dadas; uma nota sobre o mínimo
  de matérias para avançar e sobre dependências entre lições. À direita, uma
  grade de cartões por matéria, cada um com progresso (por exemplo, 2 de 3) e
  a lista das lições do programa com estado individual: concluída (com data e
  professor), perdida (com data) ou pendente. Ao selecionar uma lição, um
  detalhe mostra estado, quantas vezes foi dada no ano, última oferta,
  professores que a deram, próxima oferta, o que ela ensina e, se perdida, o
  caminho de recuperação: repor no caderno ou assistir de novo.
- **Caderno de Reposições.** À esquerda: páginas restantes em número grande,
  páginas do ano e páginas usadas, uma fileira de marcadores de página, aviso
  de presença ou ausência de um tutor de reposições na escola, e o limite da
  semana por matéria, com a data em que a semana recomeça. À direita: aulas
  perdidas (matéria, lição, quando foi dada, o que ensina, quantas reposições
  daquela matéria ainda cabem na semana, e a ação de repor com o tutor) e o
  registro de reposições já feitas no ano. Um texto curto explica a regra:
  cada aluno recebe páginas proporcionais a uma fração das aulas do programa;
  uma página repõe uma aula; as anotações do professor vão para o livro de
  estudos; repor não rende pontos; o limite semanal por matéria acompanha o
  ritmo em que as aulas daquela matéria são dadas.

O desenho que se extrai disso não é a tela em si, e sim três ideias: o aluno
tem um registro único e legível da própria vida escolar; a oferta de aulas é
pública, datada e com vagas; e perder uma aula não é um beco sem saída, porque
existe um mecanismo limitado, transparente e diegético de reposição.

## 2. Estado atual do Accio (verificado no repositório)

Verificação feita em `~/workspace/repos/VICCS_ACCIO` nesta data:

- **Não existe resource de aulas.** `server/resources/` tem `viccs-admin`,
  `viccs-builder`, `viccs-characters`, `viccs-core`, `viccs-economy`,
  `viccs-needs`, `viccs-quests`, `viccs-sorting`, `viccs-spells`, `viccs-ui` e
  `viccs-zones`. A arquitetura (`.agent/context/architecture.md`) já reserva
  `viccs-classes` como fase futura: "Aulas e progressão acadêmica".
- **Existe um Livro do Jogador, não um Livro do Aluno.** O `viccs-ui` abre no
  Esc um hub pessoal (`ui/book/`, `buildPlayerBookPayload` em
  `server/service.js`) com páginas de personagem e casa, varinha, aulas e
  evolução, magias, grimório e outras, alimentadas pelo snapshot consolidado
  do `viccs-core` (`ecosystem.getPlayerBookSnapshot` em
  `server/ecosystemBridge.js`, montado por `buildPlayerBookSnapshot` em
  `server/service.js`). É a fundação certa para hospedar os capítulos
  acadêmicos, mas hoje a página "Aulas & Evolução" só exibe nível, XP, pontos
  de talento e chamas de Flu do `hmp-progression`, mais uma contagem de aulas
  vinda do catálogo de lições do `hmp-spells` (`lessonsCount`). Não há
  inscrição, presença, lição concluída nem reposição.
- **Ano e casa já existem.** `viccs_character_profiles.academic_year` (1 a 7)
  em `viccs-characters`, casa via `hmp-houses` (`membership`, `points`,
  `commonRooms`), cerimônia em `viccs-sorting` com evento
  `viccs:sorting:completed`. O snapshot já expõe `academicYear`,
  `houseLabel`, `housePoints` e `houseStandings`.
- **Cargos escolares não existem.** O `roleBridge` do `viccs-core` sincroniza
  cargos de staff (Supabase `user_roles` para grupos do `hmp-core`), que são
  função fora de personagem. Monitor, monitor-chefe, capitão de quadribol e
  afins são cargos dentro do mundo e precisam de modelo próprio, separado do
  cargo de staff.
- **Feitiços aprendidos já persistem** em `viccs_character_spells`
  (`character_id`, `spell_id`, `source`, `learned_at`), com
  `viccs:spells:learned`. É o destino natural do "esta aula ensina X".
- **Quests atuais são o onboarding** (Beco Diagonal, Olivaras, Gringotes) em
  `viccs-quests`, com `viccs_character_quests` e `viccs_character_terms`. Não
  há quest de aula.
- **Zonas espaciais existem** em `viccs-zones` (PolyZone), úteis para presença
  em sala, mas sem vínculo com aulas.
- **A skill de progressão acadêmica** (`.agent/skills/academic-progression.md`)
  descreve um desenho anterior (matérias com grade fixa semanal, XP por
  presença, exames, desbloqueios por nível) que não foi implementado e que
  conflita em parte com o modelo observado no vídeo: lá, a unidade é a lição
  numerada de um programa por ano, dada por um professor em data marcada, com
  inscrição e vagas. Este documento adota o modelo de lições e trata a skill
  como referência de matérias e notas, não como especificação vigente.
- **Era e calendário:** `viccs-core` já tem EraGate (`canonEra` em
  `config/default.json`: era pós-guerra, ano acadêmico 2000, diretor Aurelian
  Vale Diggory) e `viccs_era_state`. Não há relógio escolar implementado; a
  skill `.agent/skills/canon-era-and-calendar.md` desenha o `viccs-clock` com
  eventos `viccs:clock:*`, ainda não construído.

Conclusão do gap: falta o domínio inteiro (programa, oferta, inscrição,
presença, conclusão, reposição, cargos escolares) e falta a apresentação como
capítulos do livro. Existem as âncoras: personagem, ano, casa, pontos, feitiços,
zonas, snapshot e a casca do livro no Esc.

## 3. Desenho para o Accio

### 3.1 Princípios

1. **Um livro só.** O Livro do Aluno não é uma segunda tela concorrente: é o
   conjunto de capítulos acadêmicos dentro do Livro do Jogador (Esc). O índice
   do Esc ganha os capítulos Meu Registro, Aulas, Estudos, Minha Casa, Escola
   e Quadribol ao lado das páginas que já existem (varinha, magias, grimório),
   sem duplicar navegação nem atalhos.
2. **A unidade é a lição.** Cada matéria tem, por ano, um programa ordenado de
   lições. Uma lição pode ser dada várias vezes no ano por professores
   diferentes; o aluno a conclui uma vez. Presença sem conclusão e conclusão
   sem presença são estados distintos e precisam ser representáveis.
3. **Servidor autoritativo.** Inscrição, vaga, presença, conclusão, página de
   reposição e cargo são decididos e gravados no servidor. O cliente pede e
   exibe; nunca declara.
4. **Season 1 é um recorte, não o ano inteiro.** Dezembro de 2000 a fevereiro
   de 2001 é o miolo do ano letivo 2000/2001: o programa do ano existe por
   inteiro no catálogo, mas só as lições cuja janela cai na Season são
   ofertadas. Lições de setembro a novembro constam como já dadas antes da
   abertura do servidor e entram no livro de estudos como histórico a repor ou
   a assistir em oferta de recuperação, nunca como concluídas de graça. Isso
   resolve, dentro da ficção, o fato de o servidor abrir no meio do ano.
5. **Cânone preservado.** Matérias e estrutura seguem os livros (Feitiços,
   Transfiguração, Poções, Herbologia, Defesa Contra as Artes das Trevas,
   História da Magia, Astronomia, Voo no primeiro ano; eletivas a partir do
   terceiro ano). Professores são personagens da equipe ou NPCs criados para a
   era pós-guerra, declarados em config com janela de era (EraGate), sem
   reaproveitar nomes de professores de outra década como se estivessem em
   Hogwarts em 2000. Nenhum texto literal dos livros na interface.
6. **Contenção visual.** Bordô e ouro, Cinzel e Plus Jakarta Sans; pergaminho
   e EB Garamond só no que seria papel no mundo (registro, mural, tabela).
   Sem emoji, sem selos de jogo, sem barras chamativas. A casa tinge detalhes
   via `[data-house-theme]`, como já faz o `viccs-ui`.

### 3.2 Capítulos e sub-abas

- **Meu Registro** (Meu Registro, Meu Perfil, Detenções — detenções ficam para
  o sistema de disciplina; aqui, apenas o lugar reservado e o estado vazio
  honesto enquanto ele não existir).
- **Aulas** (Horário, Aulas Marcadas, Minhas Aulas, Caderno de Reposições).
- **Estudos** (Quizzes, Provas, Classificação — desenhados no documento de
  pontos e progressão; aqui entram como destino dos resultados de aula).
- **Minha Casa** (Sala Comunal, Eleições, Taça das Casas — a taça é detalhada
  no documento de pontos; eleições, fora deste escopo).
- **Escola** (Calendário, Avisos, Professores, Ver Alunos — documento próprio).
- **Quadribol** (documento próprio do campeonato).

Este documento especifica Meu Registro e o capítulo Aulas inteiro.

### 3.3 Meu Registro

Conteúdo, sempre vindo do servidor num único snapshot:

- Identidade: nome do personagem, brasão e nome da casa, situação (aluno,
  aluno em detenção, suspenso — quando houver disciplina), ano em curso.
- Ano em curso: pontos que o aluno rendeu à casa neste ano letivo e aulas
  concluídas no ano. São dois números de naturezas diferentes e a tela deve
  dizer isso com rótulos claros, sem somá-los numa pontuação única.
- Pontos dados a mim: histórico nominal recente (quem deu ou tirou, quanto,
  motivo curto, quando), ou estado vazio. A fonte é o ledger de pontos
  detalhado no documento de pontos e progressão; o registro só lê.
- Cargos: cargos escolares vigentes do personagem (monitor da casa,
  monitor-chefe, capitão, apanhador e demais posições quando o campeonato
  existir, presidente de clube), com desde quando e quem nomeou. Estado vazio
  quando não ocupa nenhum.

### 3.4 Aulas Marcadas e Horário

- **Aulas abertas:** ofertas futuras dentro de uma janela configurável (padrão:
  próximas duas semanas do calendário real de jogo), filtradas pelo ano do
  aluno, com opção de ver outros anos apenas como leitura. Cada oferta:
  matéria, lição (número e título), data e hora reais de início, duração,
  sala, professor, casas admitidas, vagas ocupadas e totais, estado
  (aberta, lotada, encerrada, cancelada, em andamento) e, quando houver, o que
  a lição ensina.
- **Minhas inscrições:** ofertas em que o aluno está inscrito, com ação de
  cancelar dentro do prazo. Estado vazio com texto curto e ilustração discreta
  de caderno.
- **Inscrever-se** é uma transação: valida ano, pré-requisitos da lição
  (lições anteriores da mesma matéria, quando o programa exigir), conflito de
  horário com outra inscrição, vaga restante e prazo de inscrição. Vaga é
  contada no servidor com trava de linha; dois alunos disputando a última vaga
  resultam em um inscrito e um aviso de lotação, nunca em vaga negativa.
- **Horário:** grade da semana (esta e a próxima), com a aula em andamento em
  destaque e o detalhe da aula selecionada. As semanas alternam entre semana A
  e semana B quando a grade da escola assim o definir; o livro mostra em qual
  semana o aluno está. O horário exibido é o horário real de Brasília, dito
  explicitamente na tela, porque a aula acontece quando o professor e os
  alunos estão online. A data canônica (dezembro de 2000 em diante) aparece
  como referência do ano letivo, não como relógio da aula. Misturar os dois
  relógios sem rótulo é o erro a evitar.

### 3.5 Minhas Aulas e Livro de Estudos

- Resumo: concluídas sobre o total de lições já ofertadas no ano para o ano do
  aluno, percentagem, e a quebra assistidas, repostas, perdidas e ainda não
  dadas. A regra de avanço de ano (mínimo de matérias e de lições) é exibida
  aqui em texto curto, mas a decisão de avanço pertence ao documento de
  progressão.
- Grade por matéria: progresso da matéria e lições do programa com estado.
  Lição concluída mostra data e professor; perdida, a data em que foi dada;
  pendente, a próxima oferta se houver.
- Detalhe da lição: estado, vezes ofertada no ano, última e próxima oferta,
  professores, o que ensina e, se perdida, os dois caminhos de recuperação
  (repor pelo caderno ou assistir a uma nova oferta). Lição já concluída não
  aparece em aulas abertas para inscrição, apenas como leitura.
- Conclusão de lição exige presença registrada e o critério da aula cumprido
  (participação validada pelo professor ou pela atividade da aula). Presença
  sozinha marca "assistida"; o professor, ao encerrar a aula, confirma a lista
  de concluíntes. Quem assistiu e não concluiu pode assistir de novo sem
  gastar página de reposição.

### 3.6 Caderno de Reposições

- **Páginas do ano:** quantidade proporcional ao programa do ano do aluno
  (fração configurável; o vídeo sugere algo em torno de três quartos das
  lições, o que para a Season 1 deve ser recalculado sobre as lições da
  janela da Season, não sobre o ano inteiro, para não inflar o recurso).
  Páginas usadas e restantes, com marcadores visuais discretos.
- **Limite semanal por matéria:** quantas reposições de cada matéria cabem na
  semana corrente, acompanhando o ritmo de oferta da matéria, com a data e
  hora em que a semana recomeça. O limite impede transformar o caderno em
  atalho para concluir o ano num fim de semana.
- **Aulas perdidas:** lições já ofertadas que o aluno não concluiu, com a ação
  de repor quando houver tutor disponível e limite semanal restante.
- **Tutor de reposições:** personagem ou NPC designado, com presença real na
  escola em horários publicados. Sem tutor presente, o caderno diz isso com
  clareza e não oferece a ação. A reposição é uma cena curta de estudo
  orientado: o aluno entrega a página, recebe as anotações da lição no livro
  de estudos e a lição passa a concluída por reposição, sem pontos de casa e
  sem o feitiço, quando a lição ensina um feitiço que exige prática — nesse
  caso, a reposição conclui a teoria e a prática continua dependendo de
  assistir à aula ou de uma sessão prática com o professor. Esta distinção
  precisa estar escrita na tela antes de gastar a página.
- **Registro de reposições:** histórico do ano (data, lição, tutor), para o
  aluno e para auditoria da equipe.

## 4. Implementação

### 4.1 Onde mora cada parte

- **Novo resource `viccs-classes`** (já reservado na arquitetura): domínio
  acadêmico inteiro — catálogo de matérias e lições, ofertas, inscrições,
  presença, conclusões, reposições, cargos escolares. `server/service.js`
  puro e testável (regras de vaga, pré-requisito, limite semanal, páginas),
  `server/database.js` com migrations, `server/main.js` com handlers e
  exports, `config/default.json` com programa e parâmetros.
- **`viccs-core`:** EraGate e ano letivo vigente (já existem), auditoria de
  mutações relevantes (`viccs_audit`), e a extensão do snapshot do livro com a
  seção acadêmica, seguindo o padrão de `getPlayerBookSnapshot` com
  `safeImport` e degradação graciosa quando `viccs-classes` não estiver no ar.
- **`viccs-ui`:** capítulos e sub-abas dentro do livro do Esc (`ui/book/`),
  tokens da nova IDV, pergaminho diegético, notificações de aula próxima e de
  inscrição confirmada via `notify` existente. Nenhuma regra de negócio no
  cliente; a UI renderiza o payload e emite intenções.
- **`viccs-quests`:** apenas o gancho narrativo — a primeira aula do aluno pode
  ser uma quest de orientação ("compareça à sua primeira aula"), consumindo o
  evento de conclusão. O domínio da aula não mora em quests.
- **`viccs-zones`:** zonas de sala de aula para presença, referenciadas por
  identificador no catálogo de salas.
- **`viccs-spells`:** recebe o ensino do feitiço quando a lição concluída o
  concede, pela API existente de aprendizado, com `source` indicando a lição.
- **`hmp-houses`:** pontos de casa continuam lá; o livro lê o ledger pelo
  caminho detalhado no documento de pontos.

### 4.2 Eventos

Padrão `viccs:{resource}:{ação}`, servidor autoritativo, payloads mínimos com
identificadores, nunca com regras embutidas:

- Cliente para servidor (intenções, sempre validadas): 
  `viccs:classes:enroll`, `viccs:classes:unenroll`,
  `viccs:classes:requestMakeup`, `viccs:classes:openBook` (pede snapshot da
  seção acadêmica).
- Servidor para o ecossistema (fatos consumados):
  `viccs:classes:offerPublished`, `viccs:classes:offerCancelled`,
  `viccs:classes:classStarted`, `viccs:classes:classEnded`,
  `viccs:classes:enrolled`, `viccs:classes:attendanceRecorded`,
  `viccs:classes:lessonCompleted`, `viccs:classes:lessonMissed`,
  `viccs:classes:makeupCompleted`, `viccs:classes:roleGranted`,
  `viccs:classes:roleRevoked`.
- Consumo: `viccs:sorting:completed` cria o registro acadêmico do aluno no ano
  vigente; `viccs:characters:deleted` arquiva o histórico sem apagar o ledger;
  `hmp:houses:points` atualiza o registro aberto, como o `viccs-ui` já faz com
  outros eventos.

Toda mutação carrega `reference` idempotente (por exemplo,
`class:{offerId}:{characterId}:enroll`) para que clique duplo, reconexão ou
reemissão de evento não dupliquem inscrição, conclusão ou gasto de página.

### 4.3 Dados e migrations incrementais

Migrations novas apenas, via `MySQL.migrate` do `hmp-mysql`, no padrão dos
resources existentes, sem tocar tabelas do HMP:

1. `viccs-classes` v1 — catálogo e ofertas:
   `viccs_class_subjects` (matéria, anos em que existe, eletiva ou obrigatória),
   `viccs_class_lessons` (lição do programa: matéria, ano, ordem, título,
   pré-requisitos, `teaches_spell_id` opcional, janela de era),
   `viccs_class_offers` (oferta: lição, professor, sala, início, duração,
   vagas, casas admitidas, estado).
2. v2 — aluno: `viccs_class_enrollments` (oferta, personagem, estado,
   referência idempotente única), `viccs_class_attendance` (oferta,
   personagem, entrada, saída, origem da marcação),
   `viccs_class_completions` (lição, personagem, ano letivo, via:
   aula ou reposição, oferta ou reposição de origem, professor ou tutor).
3. v3 — reposições: `viccs_class_makeup_pages` (personagem, ano letivo,
   páginas concedidas, usadas), `viccs_class_makeups` (lição, personagem,
   tutor, semana de referência, criada em), com unicidade por
   personagem, lição e ano letivo.
4. v4 — cargos escolares: `viccs_school_roles` (personagem, cargo, casa quando
   aplicável, nomeado por, desde, até, motivo da revogação).

O programa de lições da Season 1 entra como seed versionado em config, não
como migration de dados solta, para a equipe ajustar títulos e ordem sem
migration nova. Professores e salas também são config com janela de era.

### 4.4 Assets de Hogwarts Legacy

Conforme o guia do repositório
(`.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md`):
ícones de interface são extraídos como PNG para a pasta da UI; assets de mundo
são referenciados por caminho `/Game/...` e nunca embutidos.

- Brasões das casas: já existem em `viccs-ui/ui/assets/emblemas/`. Reutilizar,
  sem extrair de novo.
- Ícones de matéria: extrair de `Phoenix/Content/UI/Icons/` os símbolos que
  existirem para as matérias e registrar no catálogo central de assets com
  identificador semântico (`subject.charms`, `subject.potions`...). Onde não
  houver ícone nativo, usar monograma em Cinzel dentro de losango, na mesma
  linguagem do índice de capítulos, em vez de ícone genérico de biblioteca
  externa.
- Textura de pergaminho e ornamentos de canto: de `UI/Textures/` e `UI/HUD/`,
  exportados como PNG, aplicados só nas folhas diegéticas. O papel clássico
  claro continua válido; a fonte sobre ele é EB Garamond.
- Ilustração do estado vazio de inscrições: um caderno ou livro fechado dos
  props nativos renderizado como imagem, ou desenho próprio discreto. Nada de
  ilustração colorida de banco de imagens.
- Sons: virada de página e confirmação discreta pelos eventos de áudio já
  usados pelo `viccs-ui` (`audioCue`), com identificadores semânticos no
  catálogo, sem caminho `/Game/...` espalhado pelo código.

### 4.5 Interface na nova IDV

- Fundo obsidiana `#0A0808`, superfícies `#141010` e `#1D1515`, texto
  `#f3ede2`, secundário `#c2b6aa`, ouro `#D89B35` e ouro claro `#F5D276`,
  bordô profundo `#2B080A` nos fundos radiais e no tema padrão. Títulos em
  Cinzel, corpo e números de interface em Plus Jakarta Sans, pergaminho em EB
  Garamond. A casa tinge acentos via `[data-house-theme]`, sem virar o tema
  inteiro da tela.
- Índice de capítulos em losangos com filete dourado fino, como gesto de
  abertura do livro, mantido contido: sem brilho animado chamativo, sem
  partículas.
- Estados vazios sempre com texto honesto e curto. Nada de tela em branco com
  "carregando" eterno: se a seção acadêmica estiver indisponível, o capítulo
  diz que o registro não pôde ser aberto e oferece atualizar.
- Navegação completa por teclado e mouse, foco visível, contraste mínimo de
  4.5:1 no texto principal. Atalhos exibidos na barra inferior do livro, no
  padrão que o `viccs-ui` já usa.

## 5. Riscos e bugs prováveis

- **Corrida pela última vaga:** sem trava transacional, duas inscrições
  simultâneas estouram a lotação. Mitigação: transação com trava na oferta e
  contagem dentro da transação; teste de concorrência obrigatório.
- **Dois relógios:** data canônica de 2000 e horário real da aula convivendo
  sem rótulo geram aluno no lugar errado na hora errada. Mitigação: horário
  real sempre rotulado como horário de Brasília; data canônica só como
  referência do ano letivo.
- **Presença por zona falível:** aluno na porta da sala, zona mal desenhada ou
  troca de personagem no meio da aula marcam presença errada. Mitigação:
  presença é proposta do sistema e confirmação do professor ao encerrar;
  origem da marcação gravada para auditoria.
- **Reposição virando atalho:** páginas demais ou limite semanal frouxo
  esvaziam as aulas ao vivo. Mitigação: fração e limite em config, recalculados
  para a janela da Season, e reposição sem pontos e sem prática de feitiço.
- **Professor ausente:** oferta publicada sem professor online vira inscrição
  frustrada. Mitigação: estado "aguardando professor", cancelamento com aviso
  aos inscritos e lição devolvida ao rol de perdidas sem custo ao aluno.
- **Snapshot pesado:** o livro inteiro num payload só cresce com o programa de
  sete anos. Mitigação: seção acadêmica paginada por capítulo, pedida ao abrir
  a aba, com cache curto no servidor.
- **Histórico pré-Season:** tratar lições de setembro a novembro como perdidas
  sem explicação pune quem entrou na abertura. Mitigação: marcação explícita
  de "dada antes da sua chegada" e ofertas de recuperação no início da Season.

## 6. Critérios de aceite

1. Aluno recém-selecionado abre o Esc e vê Meu Registro com casa, ano, zeros
   honestos e estados vazios, sem erro e sem tela em branco.
2. Professor publica uma oferta; ela aparece em Aulas Abertas para o ano certo,
   com vagas, sala e horário rotulado; aluno se inscreve, cancela e se
   inscreve de novo, e a contagem de vagas acompanha cada passo.
3. Com uma vaga restante e duas inscrições simultâneas, apenas uma é aceita e
   a outra recebe aviso de lotação.
4. Aula acontece: presença é registrada, o professor encerra confirmando os
   concluíntes, o livro de estudos mostra a lição concluída com data e
   professor, e o feitiço ensinado, quando houver, entra no repertório com a
   origem registrada.
5. Aluno que perdeu a lição a vê em Aulas Perdidas, repõe com o tutor gastando
   uma página dentro do limite semanal, e a lição consta como concluída por
   reposição, sem pontos de casa.
6. Sem tutor presente, a ação de repor não é oferecida e o caderno explica por
   quê. Estourado o limite semanal da matéria, a ação some até a semana virar.
7. Cargo escolar concedido pela equipe aparece em Meu Registro com data e
   nomeador; revogado, sai da lista e permanece no histórico de auditoria.
8. Com `viccs-classes` desligado, o restante do livro continua abrindo e o
   capítulo acadêmico mostra indisponibilidade honesta.
9. Interface conferida na nova IDV: bordô e ouro, Cinzel e Plus Jakarta Sans,
   EB Garamond só no pergaminho, nenhum emoji, contraste aprovado.

## 7. Prompt para o Antigravity

```text
Contexto: servidor VICCS Accio, Hogwarts Legacy RP sobre ArcaneMP. Consulte
sempre a documentação oficial em https://docs.arcane.mp como fonte principal
da API e o repositório em server/resources/ para os padrões vigentes
(viccs-core, viccs-ui, viccs-quests, viccs-sorting). Season 1: dezembro de
2000 a fevereiro de 2001, pós-guerra, cânone preservado. Nova IDV: bordô
#2B080A, obsidiana #0A0808, ouro #D89B35/#F5D276, Cinzel nos títulos, Plus
Jakarta Sans na interface, EB Garamond apenas em pergaminho diegético. Sem
emoji. Contenção visual.

Tarefa: implementar o Livro do Aluno conforme o documento
sistemas-futuros/livro-do-aluno.md, em etapas verificáveis:

1. Criar o resource viccs-classes (package.json com dependências declaradas,
   config/default.json, server/service.js puro, server/database.js com
   migrations incrementais via MySQL.migrate, server/main.js com handlers e
   exports, test/service.test.js). Domínio: matérias, lições do programa por
   ano, ofertas, inscrições com vaga transacional, presença, conclusões,
   páginas e reposições com limite semanal por matéria, cargos escolares.
   Tudo server-authoritative, com reference idempotente em cada mutação e
   eventos viccs:classes:{ação} conforme o documento.
2. Estender o snapshot do viccs-core (ecosystem.getPlayerBookSnapshot) com a
   seção acadêmica, usando safeImport e degradação graciosa sem o
   viccs-classes no ar. Auditar mutações relevantes em viccs_audit.
3. Adicionar os capítulos Meu Registro e Aulas (Horário, Aulas Marcadas,
   Minhas Aulas/Livro de Estudos, Caderno de Reposições) ao livro do Esc no
   viccs-ui (ui/book/), renderizando apenas o payload do servidor e emitindo
   intenções viccs:classes:*. Reutilizar brasões existentes em
   ui/assets/emblemas/ e o catálogo central de assets; ícones de matéria
   extraídos de Hogwarts Legacy como PNG conforme o guia
   .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md,
   com TODO marcado onde a extração ainda não foi feita.
4. Seed do programa da Season 1 em config (dez/2000 a fev/2001), com lições
   anteriores marcadas como dadas antes da abertura e ofertas de recuperação.
   Professores e salas em config com janela de era (EraGate); nenhum nome de
   professor de outra década, nenhum texto literal dos livros.
5. Testes: vaga concorrente, pré-requisito, conflito de horário, limite
   semanal de reposição, idempotência de inscrição e de gasto de página,
   degradação sem viccs-classes. Rodar a suíte existente dos resources
   tocados e reportar o resultado sem afirmar o que não foi executado.

Não alterar tabelas do HMP, não duplicar pontos de casa fora do hmp-houses,
não criar uma segunda tela concorrente ao livro do Esc.
```
