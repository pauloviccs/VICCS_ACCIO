# Pontos da casa e progressão acadêmica — dados, recebidos, ano em curso e avanço

> Sistema futuro do Accio Roleplay (Hogwarts Legacy RP sobre ArcaneMP).
> Referência de observação: vídeo do servidor Chronix (frames e sheets em
> `~/workspace/accio-video/`), descrito aqui com palavras próprias, sem cópia
> de textos, nomes ou valores daquele servidor.
> Contexto Accio: Season 1, dezembro de 2000 a fevereiro de 2001, Hogwarts
> pós-guerra, cânone preservado. Identidade visual nova: bordô/obsidiana e
> ouro, Cinzel nos títulos, Plus Jakarta Sans na interface, EB Garamond apenas
> onde o elemento é diegético (registro em pergaminho, ampulhetas, taça).
> Sem emoji. Contenção: ponto de casa é conduta e mérito registrados, não
> moeda de recompensa.

## 1. O que o vídeo mostra (leitura própria)

Os frames mostram pontos e progressão em quatro lugares que se completam:

- **Meu Registro.** Na folha de pergaminho do aluno: o ano em curso com dois
  números grandes lado a lado — quanto o aluno rendeu em pontos para a casa e
  quantas aulas concluiu —, uma área de pontos dados nominalmente a ele, com
  histórico ou estado vazio, e os cargos que ocupa. O desenho separa, com
  rótulos claros, o que o aluno fez pela casa do que a escola registrou no
  nome dele.
- **Minha Casa, Sala Comunal.** A posição da casa na Taça das Casas e o total
  de pontos dela em destaque, ao lado do brasão, com os cargos da casa
  listados (monitor-chefe e monitores, com nomes) e o mural de avisos em
  pergaminho. Uma nota curta explica a economia do mural: avisos vencem,
  cada aluno tem um limite de afixações e a direção da casa e os monitores
  podem retirar avisos.
- **Minhas Aulas, Livro de Estudos.** O resumo de progressão: aulas concluídas
  sobre o total já dado no ano, percentagem, quebra em assistidas, repostas,
  perdidas e ainda não dadas, e a regra de avanço escrita em texto curto — um
  mínimo de matérias com lições concluídas para iniciar o ano seguinte, com
  dependências entre lições e a observação de que lição concluída não volta
  para inscrição.
- **Estudos, Quizzes e Provas.** Resultados de quiz de fim de aula com
  pontuação e colocação, quizzes abertos com o aviso de que cada um abre
  quando a aula termina, e provas escritas com respostas salvas conforme o
  aluno escreve e entrega automática ao fim do tempo. Uma tela de exames do
  ano mostra turma em andamento, sala, professor, vagas e a regra de
  frequência e de matérias para a aprovação, com o resultado corrigido por
  matéria. Notas de rodapé insistem que a correção é da escola, nunca do
  próprio aluno, e que fechar o livro não para o relógio da prova.

A ideia central: pontos e progressão são um registro público e auditável da
vida escolar. O aluno sabe quanto rendeu, quem lhe deu ou tirou pontos e por
quê, onde a casa está na taça e o que falta para avançar de ano — e nada disso
depende da palavra dele.

## 2. Estado atual do Accio (verificado no repositório)

Este é o sistema com mais peças já no lugar, e mesmo assim o gap é grande.
Verificação feita em `~/workspace/repos/VICCS_ACCIO` nesta data:

**O que já existe:**

- **Ledger de pontos da casa no `hmp-houses`:** filiação, salas comunais,
  classificação e transações de pontos (`hmp_house_standings`,
  `hmp_house_point_transactions`), com comandos de casa e de pontos e
  sincronização das ampulhetas do saguão. A skill de loops de gameplay já
  manda não duplicar esse banco e usar `points.award`, `deduct`, `adjust`,
  `standings` e `history`, com referência idempotente.
- **Concessão de pontos funcionando em um caminho:** recompensas de diálogo do
  `viccs-builder` concedem pontos de casa com limite por opção em config,
  referência única, rollback em falha e motivo registrado. É o modelo de
  concessão auditada a generalizar.
- **Leitura no livro:** o snapshot do `viccs-core` expõe `housePoints` e
  `houseStandings`, o livro do Esc mostra pontos da casa na página de
  personagem e reage a `hmp:houses:points` e `hmp:houses:changed`; o
  `ecosystemBridge` republica o fato como `viccs:ecosystem:housePoints`.
- **Ano acadêmico do personagem:** `viccs_character_profiles.academic_year`
  (1 a 7) em `viccs-characters`, exibido no snapshot e no livro.
- **Progressão de jogo do `hmp-progression`:** nível, XP, pontos de talento e
  chamas de Flu, exibidos na página Aulas e Evolução. É progressão de poder do
  personagem no mundo, não progressão acadêmica.
- **Feitiços aprendidos** em `viccs_character_spells`, com origem e data.
- **Auditoria** em `viccs_audit` e EraGate com ano letivo vigente no
  `viccs-core`.

**O que não existe, e é o gap:**

1. **Ponto nominal do aluno.** O ledger é da casa; não há registro de quanto
   cada aluno rendeu ou custou à casa, nem histórico de pontos dados a ele,
   com quem deu, motivo e quando. Meu Registro não tem fonte para os dois
   números que o desenho pede.
2. **Quem pode dar e tirar pontos, e quanto.** Fora o diálogo do builder, não
   há regra de concessão por professor, monitor ou direção, limites por ato e
   por dia, nem proibição de dar pontos a si mesmo ou à própria casa sem
   fundamento registrado.
3. **Taça das Casas como instituição.** Há classificação, mas não há temporada
   da taça ligada ao ano letivo, fechamento, entrega, histórico de vencedores
   nem leitura no capítulo Minha Casa com posição, total e cargos.
4. **Progressão acadêmica de verdade.** Não há matérias, lições, conclusões,
   quizzes, provas, notas nem regra de avanço de ano. O ano do personagem é um
   número gravado na ficha, que nada faz avançar ou reter. A página Aulas e
   Evolução mistura nível de jogo com formação acadêmica porque é só o que há.
5. **Separação entre poder e escola.** Nível e XP do `hmp-progression` podem
   crescer sem o aluno pisar numa aula. Sem uma progressão acadêmica própria,
   feitiço novo, matéria eletiva e ano seguinte não têm portão escolar, e o
   roleplay de aluno vira enfeite sobre um personagem que progride sozinho.

A skill `.agent/skills/academic-progression.md` desenha um modelo anterior
(XP por presença, exames por tipo, desbloqueios por nível, notas de O a T).
Este documento aproveita dela as matérias e a escala de notas canônica, e
substitui o mecanismo: a unidade de progressão é a lição concluída do programa
do ano, como no documento do Livro do Aluno, não XP acumulado.

## 3. Desenho para o Accio

### 3.1 Três grandezas, três nomes, nenhuma soma escondida

1. **Pontos da casa:** o total da casa na Taça das Casas do ano letivo, no
   ledger do `hmp-houses`. É coletivo e público.
2. **Contribuição do aluno:** quanto aquele aluno rendeu e custou à casa no
   ano, somado a partir dos lançamentos nominais. É individual, visível para o
   aluno e para a equipe, e não é ranking público entre alunos.
3. **Progressão acadêmica:** lições concluídas, matérias cumpridas, notas e
   situação de avanço de ano. Não se compra com pontos nem se converte em XP.

Nível e talentos do `hmp-progression` continuam existindo como poder do
personagem, com nome próprio na tela, fora do registro acadêmico. A página
Aulas e Evolução do livro é reorganizada para não misturar as coisas: Estudos
mostra a escola; talentos mostram o poder.

### 3.2 Lançamento nominal de pontos

Todo ponto que entra ou sai da casa por ato de alguém gera um lançamento com:
casa, quantidade com sinal, aluno beneficiado ou penalizado quando houver,
quem concedeu (personagem e função: professor, monitor, direção, sistema),
motivo curto obrigatório, origem (aula, conduta, quadribol, evento, ajuste da
equipe), referência idempotente e data. Lançamento coletivo sem aluno nominal
existe (por exemplo, prêmio de campeonato) e é marcado como coletivo.

Quem pode lançar, com limites em config:

- **Professor** em aula ou por trabalho: faixa modesta por ato, para a casa do
  aluno, com a lição ou o trabalho nomeado no motivo.
- **Monitor e monitor-chefe:** faixa menor, apenas dedução e concessão por
  conduta dentro da própria casa e de corredores, sempre com motivo; monitor
  não concede ponto a si mesmo.
- **Direção e diretor de casa:** faixa maior, incluindo ajustes, sempre
  auditados.
- **Sistema:** apenas os prêmios declarados em config (partida e campeonato de
  quadribol, fechamento de evento), com referência idempotente por origem.
- **Equipe fora de personagem:** ajuste administrativo existe, é raro, exige
  motivo e aparece na auditoria como ajuste, nunca disfarçado de mérito em
  cena.

Limites por ato e por dia por concedente, e teto de contribuição nominal por
aluno por semana, impedem farm de pontos entre amigos e inflação da taça.
Dedução que levaria a casa abaixo de zero segue a regra já configurável do
`hmp-houses` quanto a pontos negativos, declarada na tela da taça quando
relevante. Correção de lançamento gera lançamento compensatório com motivo,
nunca edição silenciosa do original.

### 3.3 Leitura pelo aluno e pela casa

- **Meu Registro:** contribuição do aluno no ano e aulas concluídas, lado a
  lado e rotuladas; histórico nominal recente (quem, quanto, motivo, quando),
  com estado vazio honesto; cargos vigentes.
- **Minha Casa, Taça das Casas:** posição e total da casa, classificação das
  quatro casas, cargos da casa com nomes, e os lançamentos coletivos recentes
  da casa. Contribuição individual de outros alunos não é exibida: a taça é
  coletiva e o registro nominal é de cada um.
- **Ampulhetas do saguão:** continuam sincronizadas pelo `hmp-houses`; o livro
  e o mundo mostram o mesmo número porque leem a mesma fonte.

### 3.4 Ano em curso e avanço

- O ano em curso do aluno é o `academic_year` da ficha, lido contra o ano
  letivo vigente do EraGate. Season 1 é o miolo do ano letivo 2000/2001:
  ninguém avança de ano dentro da Season, e a tela de progressão mostra o
  caminho até o fim do ano, não uma promessa de avanço em fevereiro.
- **Regra de avanço**, declarada em config e escrita em texto curto no Livro
  de Estudos: concluir um mínimo de matérias do programa do ano, com um mínimo
  de lições por matéria, incluindo as obrigatórias; dependências entre lições
  da mesma matéria respeitadas; exames do ano, quando existirem, com nota
  mínima nas matérias obrigatórias. Os números exatos são calibragem da
  equipe sobre o tamanho real do programa ofertado, não cópia dos valores de
  outro servidor.
- **Retenção e avanço** são decisão registrada da direção ao fechar o ano
  letivo, a partir do relatório que o sistema monta por aluno (matérias,
  lições, notas, frequência). O sistema recomenda; a direção decide e o
  registro guarda quem decidiu e por quê. Aluno retido repete o programa do
  ano com o histórico preservado; aluno avançado entra no programa do ano
  seguinte e destrava eletivas quando o ano as prevê, a partir do terceiro
  ano, como no cânone.
- **Exames** seguem o cânone em espírito e nome: avaliações do ano para todos,
  NOMs no quinto ano e NIEMs no sétimo quando esses anos existirem em cena,
  com a escala de notas dos livros (O, E, A, P, D, T) e os nomes em português
  já desenhados na skill de progressão. Na Season 1, com alunos majoritariamente
  nos primeiros anos, exame é avaliação de fim de período das matérias, sem
  fingir NOMs para quem não está no quinto ano.
- **Quiz de fim de aula** é verificação leve de atenção, com pontuação e
  colocação entre os presentes, correção da escola e janela que abre ao fim
  da aula. Quiz não substitui lição concluída nem rende ponto de casa por si
  só; o professor pode premiar desempenho pelo lançamento nominal comum.
- **Prova escrita** salva respostas conforme o aluno escreve, entrega sozinha
  ao fim do tempo e é corrigida pela escola, nunca pelo próprio aluno. Fechar
  o livro não para o relógio. Resposta salva é dado do servidor, com o mesmo
  cuidado de qualquer registro acadêmico.

### 3.5 Portões que a progressão abre

- Feitiço ensinado por lição só entra no repertório pela conclusão da lição
  (ou por outra origem declarada, como quest ou ensino direto registrado),
  gravado em `viccs_character_spells` com a origem nomeando a lição.
- Matéria eletiva e lição avançada exigem o ano e os pré-requisitos do
  programa, verificados no servidor ao inscrever.
- Cargo escolar pode exigir ano mínimo e situação acadêmica regular, conforme
  config do cargo.
- Nada disso bloqueia o roleplay de quem está atrasado: aluno retido ou com
  lições perdidas continua aluno, com reposição e novas ofertas como caminho,
  não com punição de acesso ao mundo.

## 4. Implementação

### 4.1 Onde mora cada parte

- **`hmp-houses`:** continua dono do total da casa e do ledger coletivo. Não
  se cria um segundo banco de pontos da casa.
- **`viccs-classes`** (resource acadêmico dos documentos anteriores):
  lançamentos nominais e contribuição do aluno, regras e limites de concessão,
  progressão por lição e matéria, quizzes, provas, notas, relatório de avanço
  e a leitura da taça por ano letivo. É o mesmo domínio das aulas; ponto por
  aula e conclusão de lição nascem juntos e devem ser transacionais quando
  forem o mesmo ato.
- **`viccs-core`:** ano letivo vigente e fechamento de ano auditado no
  EraGate, leitura consolidada no snapshot do livro com `safeImport` e
  degradação graciosa, auditoria de ajustes e de decisões de avanço.
- **`viccs-ui`:** Meu Registro e Taça das Casas no livro do Esc, capítulo
  Estudos (Quizzes, Provas, Classificação), reorganização da página Aulas e
  Evolução para separar escola de poder, notificações discretas de ponto
  recebido ou deduzido.
- **`viccs-admin`:** ajuste de pontos com motivo, correção compensatória,
  fechamento da taça e do ano letivo, decisão de avanço ou retenção a partir
  do relatório, histórico de vencedores da taça.
- **`viccs-builder`:** recompensas de diálogo passam a lançar também o registro
  nominal quando houver aluno beneficiado, mantendo limite, referência e
  rollback que já funcionam.
- **`viccs-quidditch`:** prêmio de partida e de campeonato pelo lançamento
  coletivo declarado, conforme o documento do campeonato.

### 4.2 Eventos

Padrão `viccs:{resource}:{ação}`, servidor autoritativo:

- Cliente para servidor (intenções validadas): `viccs:classes:awardPoints`,
  `viccs:classes:deductPoints`, `viccs:classes:openRecord`,
  `viccs:classes:openHouseCup`, `viccs:classes:submitQuizAnswer`,
  `viccs:classes:saveExamAnswer`, `viccs:classes:submitExam`.
- Servidor para o ecossistema (fatos): `viccs:classes:pointsAwarded`,
  `viccs:classes:pointsDeducted`, `viccs:classes:contributionUpdated`,
  `viccs:classes:quizOpened`, `viccs:classes:quizGraded`,
  `viccs:classes:examGraded`, `viccs:classes:yearAdvanced`,
  `viccs:classes:yearRetained`, `viccs:classes:houseCupClosed`.
- Consumo: `hmp:houses:points` atualiza taça e registro abertos;
  `viccs:classes:lessonCompleted` alimenta progressão e, quando o professor
  premia, o lançamento nominal do mesmo ato; `viccs:sorting:completed` abre o
  registro do aluno no ano vigente; troca de casa arquiva a contribuição na
  casa anterior e abre registro novo, sem transferir mérito entre casas.

Toda concessão carrega referência idempotente e motivo. Sem motivo, o servidor
recusa. Sem permissão de função, recusa. Acima do limite, recusa com o limite
dito a quem tentou, sem lançar parcial em silêncio.

### 4.3 Dados e migrations incrementais

Migrations novas apenas, via `MySQL.migrate`, sem tocar tabelas do HMP:

1. `viccs-classes` — `viccs_house_point_entries` (ano letivo, casa, aluno
   nominal opcional, concedente e função, quantidade com sinal, motivo,
   origem e referência da origem, referência idempotente única, lançamento
   compensado quando for correção, criada em). O total da casa continua no
   `hmp-houses`; esta tabela é o registro nominal e a trilha de quem fez o
   quê, reconciliável com o ledger coletivo.
2. `viccs_academic_progress` (personagem, ano letivo, matéria, lições
   concluídas deriváveis das conclusões, nota final quando houver, situação),
   apenas como leitura materializada reconstruível a partir de
   `viccs_class_completions`; a verdade continua nas conclusões.
3. `viccs_class_quizzes` e `viccs_class_quiz_answers` (oferta de aula, janela,
   perguntas em config ou tabela, respostas, pontuação, colocação);
   `viccs_class_exams` e `viccs_class_exam_answers` (ano, matéria, janela,
   respostas salvas incrementalmente, entrega, nota, corretor).
4. `viccs_house_cup_seasons` (ano letivo, estado, casa vencedora, fechada em e
   por quem) e `viccs_academic_year_decisions` (personagem, ano letivo,
   decisão de avanço ou retenção, relatório de referência, decidido por,
   motivo).

Reconciliação periódica entre lançamentos nominais e ledger coletivo é tarefa
de manutenção da equipe, com relatório de divergência, porque dois registros
do mesmo fato sempre divergem um dia se ninguém conferir.

### 4.4 Assets de Hogwarts Legacy

Conforme o guia do repositório
(`.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md`):
interface usa PNG extraído; mundo usa caminho `/Game/...` referenciado.

- Brasões das casas na taça e no registro: já existem em
  `viccs-ui/ui/assets/emblemas/`.
- Taça, ampulhetas e distintivos de monitor: ícones nativos de
  `Phoenix/Content/UI/Icons/` quando existirem, exportados como PNG e
  registrados no catálogo central com identificador semântico
  (`housecup.trophy`, `role.prefect`...). Sem ícone nativo, losango com
  monograma em Cinzel, sem biblioteca externa de ícones.
- Ampulhetas do saguão no mundo: estado já sincronizado pelo `hmp-houses`;
  qualquer prop adicional é referência `/Game/...` pelo catálogo, sem embutir
  asset.
- Pergaminho do registro e da classificação: textura e ornamentos de
  `UI/Textures/` e `UI/HUD/`, só nas folhas diegéticas, com EB Garamond.
- Som de ponto concedido: discreto, pelo `audioCue` existente e identificador
  semântico no catálogo. Dedução não tem som de punição teatral.

### 4.5 Interface na nova IDV

- Obsidiana `#0A0808`, superfícies `#141010` e `#1D1515`, texto `#f3ede2`,
  secundário `#c2b6aa`, ouro `#D89B35` e `#F5D276`, bordô `#2B080A` nos
  fundos e no tema padrão. Cinzel nos títulos e nos números grandes do
  registro, Plus Jakarta Sans nas listas e históricos, EB Garamond no
  pergaminho do registro e da classificação da taça.
- Contribuição e aulas concluídas como dois números rotulados, sem barra de
  experiência nem nível disfarçado. Histórico nominal em lista sóbria, com
  sinal e motivo legíveis.
- Classificação da taça com as quatro casas, posição e total, casa do aluno
  destacada por filete e brasão. Nada de pódio animado.
- Estados vazios honestos: nenhum ponto nominal ainda, nenhum quiz aberto,
  nenhuma prova corrigida. Navegação por teclado e mouse, foco visível,
  contraste mínimo de 4.5:1.

## 5. Riscos e bugs prováveis

- **Inflação e farm:** amigos concedendo pontos entre si, professor generoso
  demais, evento rendendo mais que um mês de aula. Mitigação: limites por ato,
  por dia e por aluno em config, motivo obrigatório, relatório de concessão
  por concedente para a direção enxergar o padrão.
- **Divergência entre registro nominal e ledger coletivo:** lançamento gravado
  num lugar e falhado no outro. Mitigação: transação ou compensação imediata
  com referência idempotente, e reconciliação periódica com relatório.
- **Ranking público de alunos:** expor contribuição individual vira competição
  e constrangimento, e distorce o roleplay. Mitigação: contribuição visível só
  para o aluno e para a equipe; a taça pública é coletiva.
- **Progressão virando XP com outro nome:** somar lição, quiz e ponto numa
  barra única apaga a escola. Mitigação: três grandezas separadas na tela e no
  modelo, avanço por matérias e lições cumpridas, não por total acumulado.
- **Avanço de ano injusto por oferta escassa:** aluno não conclui porque a
  lição quase não foi ofertada, não por falta dele. Mitigação: relatório de
  avanço mostra oferta e presença lado a lado, reposição conta, e a decisão
  final é da direção com motivo registrado.
- **Prova perdida por queda de conexão:** respostas só no cliente somem.
  Mitigação: salvamento incremental no servidor a cada resposta, entrega
  automática ao fim do tempo com o que estiver salvo.
- **Troca de casa no meio do ano:** contribuição e pontos migrarem junto e
  reescreverem a taça. Mitigação: contribuição arquivada na casa anterior,
  registro novo na casa nova, total coletivo intacto.
- **Ajuste administrativo disfarçado:** ponto de equipe aparecendo como mérito
  em cena corrói a confiança na taça. Mitigação: origem do lançamento sempre
  nomeada, ajuste visível como ajuste na auditoria e no histórico nominal.

## 6. Critérios de aceite

1. Professor concede pontos a um aluno em aula, com motivo: o total da casa
   sobe no ledger e nas ampulhetas, a contribuição do aluno sobe no Meu
   Registro e o histórico nominal mostra quem, quanto e por quê.
2. Monitor deduz pontos por conduta dentro do limite; acima do limite, sem
   motivo ou para si mesmo, o servidor recusa e nada é lançado.
3. Recompensa de diálogo que concede pontos gera também o registro nominal,
   sem duplicar em reemissão e com rollback íntegro em falha.
4. Taça das Casas mostra posição e total das quatro casas e os cargos da casa
   do aluno; contribuição de outros alunos não aparece em lugar nenhum.
5. Livro de Estudos mostra lições concluídas, matérias cumpridas e a regra de
   avanço em texto curto, separada de nível e XP de jogo.
6. Quiz abre ao fim da aula, aceita respostas na janela, corrige pela escola
   e mostra pontuação e colocação; fora da janela, recusa.
7. Prova salva respostas no servidor conforme o aluno escreve, sobrevive a
   queda de conexão e entrega sozinha ao fim do tempo; a nota entra no
   registro com o corretor nomeado.
8. Fechamento do ano letivo monta o relatório por aluno, a direção decide
   avanço ou retenção com motivo, a taça fecha com vencedora registrada e o
   histórico permanece consultável.
9. Correção de lançamento gera compensação auditada; reconciliação entre
   registro nominal e ledger coletivo aponta divergência plantada em teste.
10. Interface conferida na nova IDV: bordô e ouro, Cinzel e Plus Jakarta Sans,
    EB Garamond só no pergaminho, nenhum emoji, contraste aprovado.

## 7. Prompt para o Antigravity

```text
Contexto: servidor VICCS Accio, Hogwarts Legacy RP sobre ArcaneMP. Consulte
sempre a documentação oficial em https://docs.arcane.mp como fonte principal
da API e o repositório em server/resources/ para os padrões vigentes
(viccs-core, viccs-ui, viccs-builder, viccs-admin). Season 1: dezembro de 2000
a fevereiro de 2001, pós-guerra, cânone preservado. Nova IDV: bordô #2B080A,
obsidiana #0A0808, ouro #D89B35/#F5D276, Cinzel nos títulos, Plus Jakarta
Sans na interface, EB Garamond apenas em pergaminho diegético. Sem emoji.
Contenção visual.

Tarefa: implementar pontos da casa e progressão acadêmica conforme o
documento sistemas-futuros/pontos-casa-progressao.md, sobre o que já existe:
ledger coletivo no hmp-houses, concessão auditada nas recompensas de diálogo
do viccs-builder, ano acadêmico em viccs-characters, snapshot e livro do Esc
no viccs-core e no viccs-ui. Não duplicar o banco de pontos da casa.

1. viccs-classes (ver sistemas-futuros/livro-do-aluno.md): lançamentos
   nominais com concedente, função, motivo obrigatório, origem e referência
   idempotente; limites por ato, por dia e por aluno em config; proibição de
   autoconcessão; correção por lançamento compensatório; contribuição do
   aluno por ano letivo; reconciliação com o ledger do hmp-houses.
   Generalizar o caminho de concessão do viccs-builder para gravar também o
   registro nominal, mantendo limite, referência e rollback.
2. Progressão acadêmica: matérias e lições concluídas como unidade, regra de
   avanço declarada em config e exibida em texto curto, quizzes de fim de
   aula com janela e correção da escola, provas com salvamento incremental
   no servidor e entrega automática, escala de notas O, E, A, P, D, T,
   relatório de avanço por aluno e decisão registrada da direção. Separar
   escola de poder: nível e XP do hmp-progression fora do registro
   acadêmico, com nome próprio na tela.
3. Taça das Casas por ano letivo: leitura no capítulo Minha Casa com posição,
   total, classificação e cargos da casa; fechamento com vencedora e
   histórico; ampulhetas e livro lendo a mesma fonte. Contribuição
   individual nunca pública.
4. Leitura consolidada no snapshot do livro (viccs-core com safeImport e
   degradação graciosa) e telas no viccs-ui: Meu Registro com contribuição e
   aulas concluídas rotuladas e histórico nominal, Taça das Casas, capítulo
   Estudos (Quizzes, Provas, Classificação), reorganização da página Aulas e
   Evolução. Brasões existentes em ui/assets/emblemas/; taça e distintivos
   conforme o guia
   .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md,
   com TODO onde a extração não foi feita.
5. viccs-admin: ajuste com motivo visível como ajuste, correção
   compensatória, relatório de concessão por concedente, fechamento da taça
   e do ano letivo, decisão de avanço ou retenção.
6. Testes: limite e autoconcessão recusados, idempotência, divergência
   plantada detectada na reconciliação, quiz fora da janela recusado, prova
   sobrevivendo a reconexão e entregando no tempo, troca de casa arquivando
   contribuição, degradação sem viccs-classes. Rodar a suíte dos resources
   tocados e reportar só o que foi executado.

Não alterar tabelas do HMP, não somar pontos, lições e XP numa grandeza só,
não expor contribuição individual de outros alunos.
```
