# Guia de design: criação de personagem

> **Objetivo:** orientar um agente de design ou implementação a criar uma experiência de criação de personagem para qualquer sistema, usando a imagem de referência como inspiração de composição, hierarquia, atmosfera e interação. Este documento distingue observações visuais da referência de recomendações autorais; não presume que os textos, rótulos ou regras dos jogos mostrados sejam requisitos.

## 1. Como interpretar a referência

A imagem é uma prancha de referências composta por capturas de diferentes criadores de personagem. Ela não representa uma única interface coerente nem especifica um produto, fluxo ou conjunto de funcionalidades. Os elementos abaixo descrevem o que se vê e as inferências de design que podem ser aproveitadas.

### 1.1 Observações visuais diretas

- **O personagem domina a tela.** Rostos grandes em enquadramento próximo aparecem nas duas capturas superiores; outras telas mostram busto ou corpo quase inteiro. A prévia ocupa a maior área visual e recebe a maior parte da atenção.
- **A interface se organiza em torno da prévia.** Controles e catálogos ficam em faixas laterais ou painéis sobrepostos; evitam cobrir a parte mais expressiva do personagem. Há exemplos de menu na lateral direita e de uma coluna de categorias à esquerda.
- **As opções visuais são comparáveis.** Cabelos, rostos, maquiagem ou roupas aparecem em grades de miniaturas. A opção atual pode ser distinguida por contorno, brilho ou moldura colorida.
- **Ajustes detalhados usam controles familiares.** A prancha mostra paletas em grade, seletores de cor, barras deslizantes com valor e botões de mais/menos, além de controles ou ícones para alternar categorias.
- **Há mais de um nível de navegação.** Ícones agrupam áreas amplas (por exemplo, cabeça ou aparência); listas, subtítulos e miniaturas refinam a escolha dentro da área. Em uma captura, um marcador de progresso situa a pessoa dentro do fluxo.
- **A atmosfera varia entre exemplos.** Algumas telas usam fundo quase preto, molduras ornamentais e detalhes claros/dourados; outras usam painéis azul-acinzentados, cinza neutro ou uma paisagem renderizada. A iluminação e o cenário ajudam a caracterizar o jogo, mas não substituem o contraste da interface.
- **Ações recorrentes ficam próximas às bordas.** A imagem mostra ações como avançar, voltar, redefinir, desfazer/refazer, salvar/carregar ou concluir. Nem todas aparecem em todos os exemplos.
- **O personagem é tridimensional e personalizável em contexto.** Diferentes cortes e vistas indicam que a pessoa pode avaliar detalhes faciais, cabelo e vestuário, e que a apresentação pode mudar conforme a categoria.

### 1.2 Interpretações úteis, não fatos garantidos

- A predominância da prévia sugere que a criação deve ser visual e iterativa: a pessoa altera uma escolha, percebe o efeito e decide o próximo passo.
- Catálogos de miniaturas favorecem a exploração rápida de opções visuais; controles graduais são mais adequados a atributos que precisam de ajuste fino.
- A moldura da opção selecionada sugere seleção persistente e visível. Um brilho ou cor deve complementar, nunca substituir, um estado acessível e legível.
- O fundo escuro faz o modelo se destacar, mas não é uma regra obrigatória. O cenário, a luminosidade e a paleta devem servir ao sistema de destino.
- Os exemplos mostram estilos diferentes. Não se deve copiar cada elemento da prancha nem combinar ornamentação, cores e padrões de jogos distintos sem uma direção visual definida.

## 2. Princípios que devem guiar a adaptação

1. **A identidade criada é o foco.** A prévia do personagem ou avatar deve ter a maior prioridade visual e continuar visível durante as decisões importantes.
2. **Toda escolha deve produzir retorno claro.** Ao selecionar ou ajustar algo, atualizar a prévia de modo imediato ou mostrar um estado de carregamento curto e compreensível.
3. **Organize por intenção.** Agrupe opções em categorias que façam sentido para o sistema, e ordene o fluxo do geral para o específico. Não force categorias que o produto não possui.
4. **Dê liberdade sem perder orientação.** Permita explorar e voltar, mas mostre a seção atual, a seleção, o progresso e o próximo passo.
5. **Ajuste o detalhe ao tipo de decisão.** Use grade para escolhas discretas, paleta para cores, controles graduais para valores contínuos e prévias comparativas quando duas escolhas forem difíceis de avaliar isoladamente.
6. **Respeite a identidade do produto.** Reaproveite a linguagem visual, os componentes e os comportamentos existentes. A referência inspira uma estrutura, não determina uma marca ou uma tecnologia.
7. **Torne reversível o que puder ser reversível.** Mudanças devem poder ser desfeitas, refeitas ou redefinidas com escopo explícito.
8. **Seja inclusivo e acessível.** Ofereça opções que representem o público e o contexto do sistema, sem presumir gênero, aparência, capacidade ou uma única forma de jogar.

## 3. Roteiro do agente antes de desenhar ou implementar

Antes de propor a interface, investigue o sistema de destino e registre:

- **Tipo de sistema:** jogo, ferramenta de avatar, cadastro, simulador, aplicativo social, editor ou outro.
- **O que está sendo criado:** personagem jogável, perfil visual, equipe, criatura, mascote, personagem narrativo ou combinação.
- **Quem usa e em que contexto:** plataforma, dispositivos, distância de visualização, duração da sessão, frequência de uso e requisitos de acessibilidade conhecidos.
- **O que pode ser personalizado:** aparência, corpo, vestuário, atributos, história, habilidades, nome, voz, equipamento ou campos específicos do domínio.
- **Regras e dependências:** escolhas incompatíveis, itens bloqueados, limites, consequências, conteúdo desbloqueado e validação necessária.
- **Ativos disponíveis:** modelo ou imagem de prévia, animações, miniaturas, fontes, ícones, paleta, componentes e conteúdo já existente.
- **Limitações técnicas:** desempenho, tempo de carregamento, entrada disponível, suporte a toque/teclado/controle, persistência e orientação de tela.
- **Critério de conclusão:** o que torna a criação válida e como a pessoa confirma, salva, publica ou usa o resultado.

Quando a informação estiver ausente, explicite uma hipótese no projeto em vez de inventar uma regra de produto. Pergunte apenas se essa decisão mudar materialmente o fluxo ou puder causar perda de dados.

## 4. Arquitetura da experiência

### 4.1 Estrutura principal

Use a seguinte composição como ponto de partida, adaptando-a ao dispositivo e ao conteúdo:

- **Área de prévia:** região central ou dominante com o personagem, avatar ou objeto em criação. Deve ter espaço para observar a silhueta e os detalhes relevantes.
- **Navegação de categorias:** lista ou coluna de áreas de personalização, com rótulos e ícones acompanhados de texto quando houver espaço. Indique categoria atual e categorias concluídas ou pendentes quando isso for útil.
- **Painel de opções:** catálogo, paleta ou controles da categoria ativa. Mantenha alinhamento, tamanho de alvo e hierarquia consistentes entre categorias.
- **Ações persistentes:** voltar, avançar, concluir ou salvar em posições previsíveis. Ações destrutivas ou globais, como redefinir tudo, não devem parecer uma opção de navegação comum.
- **Estado e feedback:** seleção, disponibilidade, carregamento, erro, aviso de incompatibilidade e confirmação de salvamento devem ser visíveis e compreensíveis.

A imagem sugere uma prévia grande com controles ao redor, mas não exige uma distribuição específica. Em uma tela estreita, transforme as laterais em abas, etapas ou painéis deslizantes; mantenha a prévia acessível e evite reduzir cada controle a um alvo minúsculo.

### 4.2 Fluxo recomendado

Construa o fluxo conforme as regras reais do domínio. Quando houver dependências, uma ordem inicial possível é:

1. iniciar ou escolher uma base;
2. definir características gerais;
3. personalizar aparência ou componentes;
4. selecionar itens ou atributos adicionais;
5. revisar o resultado e resolver campos obrigatórios;
6. dar nome, salvar ou confirmar;
7. mostrar o resultado e explicar o próximo passo.

Isto é um modelo, não uma sequência universal. Para um editor livre, permitir navegação não linear pode ser melhor. Para um sistema com escolhas irreversíveis, inserir uma revisão antes da confirmação. Não obrigue a pessoa a preencher etapas irrelevantes.

Em cada etapa, informe o que pode ser alterado, o que está selecionado, o que ainda falta e se uma escolha terá consequência. Se houver etapas, mostre o progresso sem criar uma falsa precisão (por exemplo, “2 de 5” só quando as cinco etapas forem reais).

## 5. Sistema visual

### 5.1 Hierarquia, espaço e composição

- Dê à prévia a maior área disponível compatível com a tarefa; o rosto ou o elemento que está sendo editado deve ficar desobstruído.
- Separe visualmente modelo, controles e navegação. Sobreposições podem funcionar, mas não devem esconder pontos de interesse ou tornar o texto ilegível.
- Use margens, espaçamento e alinhamentos repetidos. Agrupe controles relacionados e deixe espaço suficiente entre grupos para reduzir erros.
- Crie hierarquia tipográfica curta e consistente: título da área, rótulo do controle, estado ou valor e texto de ajuda. Evite texto decorativo que concorra com a tarefa.
- Reserve realces fortes para seleção, foco, ação primária e alertas. Não faça todos os painéis competir pelo mesmo nível de contraste.
- Em cenas claras ou movimentadas, aplique fundo, gradiente ou painel sob o conteúdo para manter legibilidade. Verifique a interface sobre todas as vistas e cenários previstos.

### 5.2 Cor, materialidade e identidade

A referência reúne tanto interfaces escuras e ornamentais quanto painéis modernos mais neutros. Escolha uma única linguagem compatível com o produto:

- **Fantasia ou ficção com interface imersiva:** superfícies escuras, bordas finas, textura ou ornamento discreto e acentos metálicos podem funcionar; preserve texto e controles legíveis.
- **Produto contemporâneo ou ferramenta:** superfícies neutras, divisórias claras, seleção evidente e controles convencionais tendem a ser mais adequados.
- **Sistema com identidade já definida:** use primeiro seus tokens de cor, tipografia, cantos, ícones, botões e estados existentes.

Defina cores semânticas para texto principal e secundário, superfície, borda, foco, seleção, ação principal, aviso e erro. A cor sozinha não deve comunicar seleção, bloqueio ou erro: combine-a com forma, ícone, rótulo ou estado textual.

### 5.3 Ícones e rótulos

Ícones ajudam a percorrer categorias quando são reconhecíveis; não presumir que um símbolo desconhecido seja autoexplicativo. Associe rótulo visível ou nome acessível. Use o mesmo estilo de traço, escala e alinhamento. Evite reutilizar um ícone para significados diferentes.

## 6. Padrões de seleção e controle

### 6.1 Grade de opções

Use miniaturas quando a escolha for visual e discreta, como penteados, rostos, roupas ou acessórios.

- Mostre miniaturas suficientemente grandes para comparar a característica que realmente muda.
- Mantenha recorte, iluminação, escala e fundo das miniaturas consistentes.
- Destaque a opção ativa com contorno ou fundo, e inclua estado acessível de selecionado.
- Distinga opções disponíveis, indisponíveis, bloqueadas e ainda carregando. Explique bloqueios quando forem relevantes.
- Se a coleção for extensa, ofereça grupos, busca, filtros ou rolagem com posição perceptível; não esconda opções essenciais sem indicação.
- Ao ativar uma miniatura, atualize a prévia e mantenha a pessoa na posição do catálogo, salvo se a mudança de categoria for intencional.

### 6.2 Paleta de cores

Use amostras para escolhas de cor e mostre a cor atual de forma clara. Se necessário, permita nome, valor ou seletor avançado como alternativa. Verifique contraste e diferenças que possam ser difíceis de distinguir; inclua rótulos ou organização por tonalidade quando a tarefa exigir precisão.

### 6.3 Ajustes graduais

Use barra deslizante, passos discretos, controle numérico ou combinações destes para valores contínuos, como intensidade ou escala.

- Identifique o atributo, o intervalo, a unidade quando aplicável e o valor atual.
- Inclua alternativa ao gesto de arrastar: setas, botões de incremento, entrada numérica ou teclado, conforme a plataforma.
- Defina passos e limites adequados ao domínio e evite mudanças involuntárias ao mover o foco.
- Para recursos importantes, permita comparar com o valor inicial ou restaurar apenas aquele atributo.

### 6.4 Edição contextual

Quando o ajuste fizer mais sentido diretamente no personagem, ofereça seleção da região, zoom ou enquadramento adequado; mantenha sempre uma indicação de como voltar ao painel. Não exija precisão de ponteiro se o produto também precisa funcionar por toque, teclado ou controle.

## 7. Prévia do personagem

- Escolha o enquadramento conforme a decisão: rosto para detalhes faciais, busto para cabelo e acessórios, corpo inteiro para proporções e vestuário.
- Preserve a continuidade visual entre alterações para facilitar a comparação. Se a iluminação ou pose mudar, deixe claro que a mudança não é parte da opção selecionada.
- Permita girar, ampliar ou trocar a vista quando isso ajudar a inspecionar o resultado; forneça controles visíveis e uma forma de restaurar a vista padrão.
- Planeje estados de carregamento para modelos, texturas ou itens. Evite que a tela pareça congelada quando a prévia demora a atualizar.
- Se não houver renderização em tempo real, explique o tempo de atualização e apresente uma prévia ou miniatura útil.
- Verifique o resultado em diferentes tons, estilos, corpos e combinações suportados, não apenas em um exemplo ideal.

## 8. Ações, reversão e segurança da edição

- **Desfazer/refazer:** disponibilize quando as edições forem frequentes ou detalhadas. Mostre quando não houver mais ações disponíveis.
- **Redefinir:** esclareça o escopo antes de apagar escolhas. Diferencie redefinir um controle, uma categoria e toda a criação; se a perda for relevante, peça confirmação e permita cancelar.
- **Aleatório:** se existir, descreva o que será aleatorizado, respeite restrições e preserve o trabalho salvo quando apropriado. Permita iterar e desfazer.
- **Salvar e carregar:** informe se a gravação é automática ou manual, se está completa e qual criação está sendo carregada. Não sobrescreva uma versão sem feedback claro.
- **Avançar e concluir:** mantenha uma ação primária evidente. Desative-a apenas quando houver uma razão compreensível e identifique o que falta. Evite apresentar ações de sistema e ações de edição como se fossem equivalentes.

## 9. Acessibilidade, dispositivos e adaptação

- Garanta contraste legível para texto, controles e estados, inclusive sobre a prévia.
- Forneça navegação por teclado ou controle com foco visível, ordem previsível e descrição acessível para miniaturas e ícones.
- Não dependa somente de cor, som, animação ou posição para comunicar estado.
- Respeite redução de movimento, zoom e tamanhos de texto quando suportados pela plataforma.
- Em telas pequenas, priorize a tarefa atual, permita reabrir a prévia e mantenha ações críticas fáceis de encontrar. Reflua os painéis em vez de comprimir rótulos e alvos.
- Em interfaces de controle, mapeie foco, confirmação, cancelamento, alternância e ajuste incremental de modo consistente.
- Projete estados para conexão lenta, carregamento, falha de conteúdo, indisponibilidade de item, falta de espaço ou validação rejeitada.
- Não use formas, corpos, cores, roupas ou rótulos que imponham categorias pessoais desnecessárias. Ofereça escolhas coerentes com o público e com o propósito do produto.

## 10. Estados que precisam ser desenhados

Para cada etapa, especifique pelo menos os estados que façam sentido:

| Estado | Comportamento esperado |
|---|---|
| Inicial | Explica o que fazer primeiro e apresenta uma seleção ou ação inicial válida. |
| Selecionado | Identifica claramente a escolha atual na lista e na prévia. |
| Em foco | Mostra qual controle receberá a próxima ação de teclado ou controle. |
| Carregando | Indica atividade e mantém contexto; evita sugerir que a ação foi perdida. |
| Indisponível ou bloqueado | Explica a condição e, quando apropriado, como tornar a opção disponível. |
| Inválido | Identifica o campo ou incompatibilidade e sugere uma correção concreta. |
| Salvo | Confirma que a versão atual foi registrada e informa se ainda há mudanças pendentes. |
| Falha | Explica o que não funcionou e oferece recuperação sem apagar escolhas. |
| Confirmação | Resume a criação e deixa a ação final explícita antes de finalizar. |

## 11. Como personalizar para qualquer sistema

Mapeie os conceitos da referência para o domínio real:

| Conceito observado | Pergunta de adaptação | Exemplos fora de um jogo |
|---|---|---|
| Modelo grande | Qual resultado precisa continuar visível enquanto se edita? | Avatar, uniforme, robô, perfil, layout, mascote. |
| Categorias laterais | Quais dimensões de escolha são independentes e reconhecíveis? | Componentes, estilo, comportamento, atributos, identidade visual. |
| Grade de miniaturas | Quais opções são melhor entendidas por comparação visual? | Temas, modelos, poses, itens, ilustrações. |
| Paleta | A cor é uma propriedade importante ou regulada? | Cores de marca, material, tema, sinalização. |
| Controle gradual | Há um valor contínuo que precisa de precisão? | Escala, intensidade, proporção, nível, velocidade. |
| Navegação anterior/próximo | O processo é sequencial ou livre? | Configurador passo a passo, editor com categorias abertas. |
| Salvar/concluir | Que resultado persistente o sistema precisa gerar? | Perfil, personagem, configuração, rascunho ou publicação. |

Conserve a lógica de foco, comparação, retorno e progressão; substitua as categorias, os termos, as regras e os recursos visuais pelos equivalentes verdadeiros do produto. Não inclua aparência humana se o objeto criado não for uma pessoa. Não invente opções de gênero, anatomia, vestuário, história ou monetização porque aparecem ou parecem implícitas em outra referência.

## 12. Processo de trabalho recomendado para o agente

1. **Inspecione o produto existente.** Identifique componentes, padrões, conteúdo, regras e limitações antes de propor uma interface.
2. **Separe observação de requisito.** Registre o que a referência mostra, o que se infere e o que o usuário ou o sistema realmente pediu.
3. **Faça o inventário de escolhas.** Liste categorias, tipos de controle, dependências, estados, conteúdo necessário e validações.
4. **Defina o fluxo e a arquitetura.** Decida entre sequência guiada e edição livre; estabeleça a posição da prévia, navegação, controles e ações.
5. **Aplique a identidade do sistema.** Use os padrões visuais e de interação existentes antes de inventar novos. Aplique a atmosfera da referência com medida.
6. **Desenhe o fluxo completo.** Inclua primeiro uso, mudança de escolha, retorno, erro, recuperação, gravação e confirmação.
7. **Revise com conteúdo representativo.** Use opções longas, ausentes, bloqueadas e contrastantes; verifique textos, miniaturas e nomes reais.
8. **Confira acessibilidade e adaptação.** Percorra os principais caminhos sem mouse e em telas estreitas, se a plataforma oferecer esses modos.
9. **Apresente decisões e lacunas.** Explique as escolhas de design, as hipóteses ainda abertas e quaisquer dados que o responsável pelo produto precisa fornecer.

## 13. Lista de verificação de qualidade

### Hierarquia e composição
- [ ] O resultado em criação continua sendo o foco da tela.
- [ ] Os painéis não encobrem detalhes que a pessoa precisa inspecionar.
- [ ] Categorias, controles e ações são fáceis de distinguir.
- [ ] A interface usa uma linguagem visual consistente com o produto.

### Escolha e feedback
- [ ] A seleção atual é identificável sem depender apenas da cor.
- [ ] A prévia reflete as alterações ou comunica a atualização pendente.
- [ ] Catálogos extensos têm navegação e contexto suficientes.
- [ ] Valores ajustáveis exibem faixa, valor e alternativa ao arraste.

### Fluxo e recuperação
- [ ] É fácil saber onde se está e qual é o próximo passo.
- [ ] Voltar não apaga silenciosamente escolhas.
- [ ] Desfazer, refazer, aleatório e redefinir têm escopo claro quando existirem.
- [ ] Erros e bloqueios indicam uma saída prática.
- [ ] Salvar e concluir dão confirmação clara.

### Inclusão e adaptação
- [ ] Os termos e opções servem ao sistema de destino e ao público previsto.
- [ ] Há foco visível e rótulos acessíveis para controles visuais.
- [ ] Texto e controles continuam legíveis sobre diferentes prévias.
- [ ] A composição se adapta sem comprimir alvos e rótulos.

## 14. Brief reutilizável para iniciar uma tarefa

O agente pode usar o seguinte brief e preencher os campos antes de produzir o design:

> Projete uma experiência de criação para **[produto/sistema]**, usada por **[público e contexto]** em **[plataformas]**. O resultado criado é **[descrição]**. As opções disponíveis são **[categorias e atributos]**; as regras e dependências são **[regras]**. Use a referência de criação de personagem para orientar a hierarquia — prévia dominante, categorias reconhecíveis, opções comparáveis, controles adequados ao tipo de escolha e ações claras para navegar, revisar e concluir — adaptando tudo à identidade visual e aos padrões existentes de **[produto]**. Especifique o fluxo, a estrutura de tela, os componentes, os estados, a resposta da prévia, os casos de erro, a adaptação por dispositivo e os requisitos de acessibilidade. Separe observações da referência, hipóteses e requisitos confirmados. Não invente regras ou categorias de produto ausentes; registre as lacunas.

## 15. Critério de entrega

A proposta está pronta quando outra pessoa consegue entender: o que está sendo criado; como navegar pelas opções; como a escolha muda o resultado; como identificar, corrigir e reverter uma decisão; como salvar ou concluir; e como a experiência se adapta ao sistema, ao dispositivo e ao público reais. A inspiração deve ser reconhecível na hierarquia e na qualidade da exploração, mesmo que a aparência final seja diferente da prancha de referência.
