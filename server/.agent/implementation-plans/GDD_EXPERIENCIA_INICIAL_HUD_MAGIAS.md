# GDD — Experiência Inicial, HUD e Magias

**Projeto:** VICCS Accio — Hogwarts Legacy Roleplay / ArcaneMP  
**Tipo:** Game Design Document (proposta de gameplay e interface)  
**Data:** 2026-12-02  
**Estado:** Especificação inicial para orientar implementação; valores de balanceamento e contratos finais de API ainda precisam ser definidos durante a Fase 3.

> Este documento descreve requisitos de produto para a experiência inicial. O arquivo de contexto do projeto é a referência do estado técnico já verificado. Os requisitos deste GDD são propostas novas e não afirmam que esses sistemas já estejam implementados.

## 1. Visão e objetivo

Criar uma introdução jogável e diegética que conduza o estudante recém-chegado por Londres, o Caldeirão Furado, o Beco Diagonal e Gringotts, encerrando com o retorno às Terras Médias e a chegada à estação de Hogsmeade. O jogador deve entender os controles e os próximos objetivos sem sair da ficção do mundo.

A experiência combina:

- onboarding narrativo e aceite dos termos de uso;
- cadeia inicial de quests com etapas e recompensas;
- HUD própria do servidor, minimapa quadrado, bússola e rastreamento de objetivos;
- necessidades de fome e sede, além de saúde e mana;
- gestão de até cinco magias equipadas, começando somente com Lumos.

## 2. Princípios de design

1. **Imersão contínua:** textos e apresentações são escritos como comunicações do mundo, instruções de um guia ou anotações do Livro do Jogador. Evitar linguagem de sistema, mensagens genéricas e instruções que pareçam externas à ficção.
2. **Clareza antes de ornamentação:** cada tela deve deixar evidente o que aconteceu e qual é a próxima ação. Efeitos mágicos são suaves, curtos e não bloqueiam o controle por tempo excessivo.
3. **Identidade VICCS:** reutilizar o design system CEF de `viccs-ui` (tokens, fontes Cinzel/Spectral, ornamentos, áudio e tema) e respeitar a linguagem visual já presente no servidor.
4. **Autoridade do servidor:** recompensas, progresso, inventário, saldo, necessidades e magias aprendidas/equipadas são validados e persistidos pelo servidor. O cliente apresenta estado e envia intenções.
5. **Fidelidade aos itens canônicos:** para itens já existentes no Hogwarts Legacy e mapeados pelo ArcaneMP, a interface usa o nome e a imagem padrão/canônica do jogo. Não criar nomes ou ícones substitutos para esses itens. Itens personalizados podem ter nome e imagem próprios, claramente definidos no catálogo do servidor.
6. **Acessibilidade e legibilidade:** oferecer texto legível, ícones com rótulos/descrições, opção de reduzir animação e não depender exclusivamente de cor ou som.

## 3. Jornada inicial do jogador

### 3.1 Chegada a Londres e boas-vindas

**Gatilho:** primeiro spawn elegível do personagem em Londres.

Uma apresentação curta e diegética dá as boas-vindas ao estudante e mostra orientações essenciais: movimentação, interação, abrir o Livro do Jogador, consultar tarefas e usar Lumos. A orientação deve apontar o caminho ao Caldeirão Furado e ao Beco Diagonal usando ícones, imagem/ilustração ou mapa, sem transformar o momento em uma tela de tutorial fora do universo.

A apresentação também exibe os termos de uso do servidor em uma etapa legível. O jogador precisa aceitar explicitamente para prosseguir. Registrar no servidor a versão dos termos aceita, data/hora e personagem/conta associada, conforme a política de dados do projeto. Até a confirmação, não conceder a primeira quest nem avançar a jornada. Se o jogador fechar a tela antes de aceitar, reapresentá-la no próximo acesso elegível.

**Critério de conclusão:** aceite persistido no servidor e confirmação visual diegética; inicia-se automaticamente a Quest 1.

### 3.2 Quest 1 — A carta de instruções

Ao concluir o aceite, o servidor concede a primeira quest. Um modal/pergaminho com animação mágica revela o objetivo: ler a carta que já está no inventário do personagem junto aos materiais/lista.

A quest só é concluída após uma interação de leitura válida com a carta. O servidor confirma que o item correto foi lido e grava o objetivo como concluído. A interface oferece acesso à carta pelo inventário e pelo cartão da quest; não deve marcar como lida apenas por abrir o inventário.

**Recompensa:** concessão de Galeões configurável. A quantia deve ser definida no balanceamento e registrada na configuração de quest/recompensa, nunca embutida somente no cliente.

### 3.3 Quest 2 — Reunir os materiais

Após a Quest 1, liberar a quest de aquisição dos itens da lista de materiais. Exibir a lista como etapas individuais: cada material é um objetivo com estado claro (pendente, em andamento ou concluído), quantidade necessária e indicação de onde obtê-lo quando essa informação estiver disponível.

A conclusão de cada etapa é baseada no inventário confirmado pelo servidor. A compra precisa ocorrer por uma fonte válida do jogo, sem permitir concluir a etapa por uma simples interação visual. Atualizar o painel da quest e o rastreador de HUD imediatamente quando o estado mudar.

A quest completa quando todas as etapas estiverem satisfeitas. Quantidades, itens aceitos e recompensas devem ser dados configuráveis para permitir ajustes sem reescrever a interface.

### 3.4 Quest 3 — A bolsa de estudante em Gringotts

Após os materiais, direcionar o jogador ao banco de Gringotts. Ao entrar no banco, apresentar o objetivo de seguir até a bancada/guichê indicado. A entrada no banco, por si só, não conclui a quest: o servidor valida proximidade/interação com o ponto de atendimento configurado.

Na bancada, abrir uma apresentação diegética explicando a concessão da bolsa de estudante. Ao confirmar a entrega, o servidor credita uma quantia adicional de Galeões, configurável, e conclui a etapa. A interface deve informar o novo saldo e a razão da concessão.

Em seguida, liberar o acesso à chave de portal e à viagem de retorno às Terras Médias. A sequência deve levar o jogador à estação de trem em Hogsmeade, como destino final desta introdução. A posse/uso da chave e a viagem devem ser validados no servidor; mostrar feedback de carregamento/transição coerente com o sistema de Fade existente.

### 3.5 Estados e retomada

- A progressão é persistente por personagem e retoma no último objetivo validado após desconexão ou reinício.
- Eventos repetidos (leitura, compra, entrada no banco, interação no guichê) não podem duplicar recompensa nem regredir progresso.
- Se um item necessário for removido, vendido ou consumido antes da conclusão, a interface informa o requisito restante e a quest oferece uma forma válida de obtê-lo novamente, conforme regras do inventário/economia.
- Staff autorizado poderá inspecionar ou reparar o estado por ferramenta administrativa auditada; a especificação dessa ferramenta fica fora do escopo da primeira entrega.

## 4. HUD do jogador

### 4.1 Necessidades e recursos

**Regra de nomes e imagens de itens:** quando um item do catálogo já existe no Hogwarts Legacy e o ArcaneMP o mapeia, HUD, inventário, quests, lojas e recompensas devem apresentar seu nome e sua imagem canônicos do próprio jogo. A implementação deve usar os identificadores e recursos visuais existentes no runtime/pacotes do jogo; não desenhar ou atribuir ícones e nomes alternativos nesses casos. Para itens sem equivalente canônico (itens personalizados), usar os nomes e assets definidos pelo VICCS. Manter o vínculo entre identificador do ArcaneMP, nome localizado exibido e imagem do item para que todas as interfaces mostrem a mesma referência.

A HUD própria deve apresentar quatro barras/indicadores com valores e estados compreensíveis:

- **Saúde:** valor de vida do personagem, sincronizado com o dado padrão do jogador no ArcaneMP. Não criar uma segunda fonte independente de vida.
- **Mana:** recurso mágico atual e máximo, sincronizado com o sistema nativo/framework de magia quando aplicável.
- **Fome:** necessidade que diminui gradualmente durante o jogo.
- **Sede:** necessidade que diminui gradualmente durante o jogo.

Fome e sede precisam ter limites configuráveis, taxa de redução e limiares visuais. Em estados críticos, usar sinais discretos (ícone/contorno e aviso contextual) sem cobrir o jogo. Regras de penalidade mecânica por fome/sede crítica devem ser definidas no balanceamento; esta proposta não fixa dano ou perda de atributos.

**Consumo e equilíbrio:** itens alimentares recuperam fome e reduzem um pouco a sede; bebidas recuperam sede e reduzem um pouco a fome. Cada item define seus efeitos em dados/configuração. O servidor aplica e valida mudanças, impedindo valores fora do mínimo/máximo. Evitar efeitos cruzados tão fortes que transformem comida e bebida em punição.

A atualização deve ser econômica e sincronizada: o servidor mantém os valores e aplica a deterioração em intervalos configuráveis; o cliente interpola a exibição, sem ser autoridade. Persistir valores em desconexão e definir regras para tempo offline antes da implementação.

### 4.2 Ocultação da HUD nativa

A HUD original do Hogwarts Legacy deve ser ocultada de forma controlada para evitar sobreposição com a HUD VICCS. A implementação precisa:

- identificar quais elementos nativos serão ocultados e preservar elementos necessários a menus, transições, combate ou acessibilidade;
- disponibilizar uma política central no resource de UI, em vez de toggles espalhados;
- testar alternância de menus nativos (`F10`), Livro do Jogador (`Esc`), inventário, cutscenes, teleporte e reconexão;
- permitir recuperação segura da HUD nativa em caso de falha da UI customizada ou modo de diagnóstico.

O contexto técnico já registra `viccs-ui` como responsável pela HUD minimalista e pelo toggle `F10` do menu nativo. Reutilizar essa integração e verificar as APIs disponíveis nesta build antes de assumir que todos os elementos do jogo podem ser ocultados individualmente.

## 5. Magias e painel de equipagem

### 5.1 Estado inicial

Nenhum jogador começa conhecendo magias além de **Lumos**. Lumos é a única magia inicial aprendida e deve estar disponível para uso sem conceder outras magias por padrão. Aprendizagem futura ocorrerá por aulas; o sistema deve permitir conteúdo novo sem exigir mudanças no contrato da HUD.

### 5.2 Slots e painel

A HUD inclui uma faixa de até cinco slots de magia. O jogador abre um painel de magias pelo Livro do Jogador ou atalho configurável, vê as magias aprendidas e atribui uma magia conhecida a cada slot.

- Slots vazios permanecem visualmente claros e não acionam magia.
- Não permitir equipar magias não aprendidas.
- Atribuição duplicada deve seguir uma regra consistente (proposta: permitir duplicatas apenas se houver razão de gameplay; por padrão, impedir duplicação e explicar no painel).
- O servidor valida aprendizado, equipagem, conjuração e requisitos; o cliente apenas solicita a ação e apresenta feedback.
- Persistir aprendizado e configuração de slots por personagem.
- Começar com Lumos em um slot definido pela configuração inicial (proposta: slot 1); todos os outros vazios.

### 5.3 Lumos

A HUD mostra estado disponível/ativo e custo/consumo de mana quando aplicável ao sistema nativo. O comportamento visual e duração de Lumos deve aproveitar o sistema existente do Hogwarts Legacy/ArcaneMP quando suportado, sem simular no cliente uma magia que o servidor não reconheça.

## 6. Mapa, minimapa e bússola

### 6.1 Minimap quadrado

Adicionar minimapa quadrado integrado à HUD, com moldura e ornamentos discretos coerentes com VICCS. Usar a tecnologia padrão de mapa do Hogwarts Legacy e as APIs de localização do ArcaneMP para reconstruir a apresentação na identidade do servidor, sem deformar os elementos do wireframe existente.

Mostrar posição e orientação do jogador, escala configurável, regiões/limites e marcadores relevantes. O quadro deve continuar legível em diferentes resoluções e não encobrir mensagens, inventário rápido ou a faixa de magias. O documento técnico disponível não confirma API pronta de captura/renderização do minimapa: validar a abordagem no runtime antes de selecionar implementação ou prometer fidelidade visual completa.

### 6.2 Bússola superior

Exibir no topo uma bússola horizontal, leve e pouco dominante, que acompanha a direção da câmera/visão do jogador. Mostrar cardinal/intercardinal e marcadores próximos relacionados a quests, pontos de interesse, chaves de portal e outros alvos interativos registrados.

- Marcadores dependem de provedores de objetivos/mapa e respeitam alcance, visibilidade e estado da quest.
- Evitar saturação: priorizar objetivo rastreado e itens interativos próximos; agrupar ou ocultar excedentes.
- Marcadores devem ter legenda acessível e distinção por forma/ícone, não apenas cor.
- O estado da bússola e minimapa deve refletir mudanças do servidor e do rastreador de quests.

## 7. Quests e rastreamento

O painel de quests do Livro do Jogador é a fonte completa; a HUD mostra uma lista compacta de quests ativas. O jogador pode ativar/desativar o rastreamento no painel. Sincronizar seleção e estado entre painel, lista da HUD, minimapa e bússola.

Cada quest/etapa deve suportar: identificador estável, título e texto diegético, estado, progresso/quantidade, localização/alvo opcional, recompensa, pré-requisitos e metadados para marcadores. O conteúdo deve ser configurável e localizado. A HUD prioriza uma quest principal rastreada e limita o número de linhas visíveis; não ocultar tarefas ativas no painel completo.

## 8. Direção visual, movimento e áudio

- Usar as fontes e tokens de `viccs-ui`; compor cartões, pergaminhos e molduras com recursos locais do resource.
- Preferir CSS 2D/2.5D, transições curtas e partículas leves compatíveis com CEF sem GPU. Não introduzir WebGL/Three.js pesado em painéis in-game.
- Reaproveitar APIs de áudio/SFX do `viccs-ui` e sons disponíveis no jogo apenas após verificar a disponibilidade e o direito de uso no pacote do servidor.
- Animações nunca devem atrasar a confirmação de uma ação; fornecer opção de reduzir movimento e respeitar estado de foco/controle.
- O modal não deve cobrir permanentemente mapa, objetivos ou feedback crítico; permitir fechar quando seguro e reabrir o conteúdo pelo Livro.

## 9. Escopo de implementação sugerido

Esta especificação cobre experiência inicial, HUD e a base de magias. O contexto técnico do projeto planeja `viccs-spells`, `viccs-inventory`, `viccs-economy`, `viccs-combat`, `viccs-classes` e `viccs-quests` na Fase 3. Recomenda-se distribuir responsabilidades assim, sujeito às convenções e contratos existentes:

- `viccs-quests`: cadeia inicial, objetivos, progressão, tracking, recompensas declarativas e retomada;
- `viccs-economy` / integrações de inventário: crédito de Galeões e verificação dos materiais sem duplicidade;
- `viccs-spells`: magias aprendidas/equipadas e validação de conjuração, começando com Lumos;
- `viccs-ui`: HUD, modais, painel de magias, minimapa/bússola e adaptadores visuais para eventos de gameplay;
- resource de necessidades, novo ou integrado após inspeção: fome/sede e regras de consumo, mantendo saúde/mana nos sistemas autoritativos já existentes.

Não criar dependências diretas via `require()` entre resources. Usar `Imports.get()`/`safeImport`, eventos `viccs:{resource}:{ação}` e declarar dependências em `mafiahub.resourceDependencies`. Persistência e migrações MariaDB devem seguir convenções do projeto e ser compatíveis com as versões suportadas; a fonte de verdade por campo precisa ser escolhida explicitamente.

## 10. Critérios de aceite da primeira entrega

1. Em primeiro spawn elegível em Londres, a apresentação de boas-vindas e os termos aparecem dentro da linguagem visual do servidor e o aceite é persistido.
2. Sem aceite, a Quest 1 não é concedida; com aceite, ela é concedida uma única vez.
3. A leitura validada da carta conclui a Quest 1 e credita Galeões uma única vez.
4. A Quest 2 apresenta cada material como etapa e atualiza o progresso por estado real do inventário.
5. Entrada em Gringotts direciona ao guichê; a interação válida concede a bolsa uma única vez e libera a viagem configurada a Hogsmeade.
6. Progresso da cadeia sobrevive à reconexão e não duplica recompensas por eventos repetidos.
7. HUD VICCS mostra saúde e mana provenientes das fontes existentes, além de fome e sede server-side com efeitos de consumo configuráveis.
8. HUD nativa é ocultada conforme política testada e pode ser recuperada pelo modo nativo/diagnóstico.
9. Itens já existentes e mapeados pelo ArcaneMP exibem nomes e imagens canônicos do Hogwarts Legacy em todas as interfaces relevantes; itens personalizados usam assets próprios.
10. Painel de magias permite equipar até cinco slots, mas personagem novo só possui Lumos; tentativa de equipar magia não aprendida é recusada no servidor.
11. Quest rastreada aparece sincronizada na HUD, minimapa e bússola; a bússola acompanha a direção da câmera e indica marcadores elegíveis.
12. A interface mantém legibilidade e desempenho no CEF sem GPU em resoluções alvo do projeto.

## 11. Decisões em aberto antes de balancear/implementar

- Quantias de Galeões das duas recompensas, preços e lista/quantidade de materiais.
- Regras de fome/sede crítica, taxas, duração dos intervalos e efeitos de progresso offline.
- Atalho final para abrir painel de magias e interação no guichê de Gringotts.
- APIs exatas nesta versão do ArcaneMP para ocultar camadas da HUD nativa, obter mapa/minimapa, direção de câmera, marcadores e eventos de Lumos.
- Modelo de termos: versão, política de revisão e tratamento de dados de aceite.
- Fonte oficial e autorização de empacotamento para imagens, sons e demais assets de Hogwarts Legacy.
- Rotas/pontos concretos de Londres, Caldeirão Furado, Beco Diagonal, Gringotts, chave de portal e estação de Hogsmeade, usando os destinos já configurados e validando-os no servidor.

## 12. Referências de projeto

- `CONTEXTO_COMPLETO_DO_PROJETO.md` fornecido pelo usuário: arquitetura, sistemas existentes, regras técnicas verificadas e plano de Fase 3.
- Repositório indicado: [VICCS_ACCIO](https://github.com/pauloviccs/VICCS_ACCIO).

Este GDD é uma especificação de design. A implementação deve consultar as regras e SOPs locais indicados pelo projeto antes de alterar resources ou banco de dados.


