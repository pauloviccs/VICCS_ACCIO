# Learn more words — vocabulário de precisão para o Accio

Pesquisa de 2026-12-21 a pedido do Paulo: Lauren Tan (@poteto), Matt Palmer (@mattyp), a palestra "All Code Is Slop (Except Mine)" e a adaptação ao pipeline swarm do Accio Roleplay no ArcaneMP.

## Quem são

**Lauren Tan (@poteto)** — engenheira principal no time do Grok Bot na SpaceXSI (xAI), antes Cursor e time do React Compiler na Meta. Criadora do pstack, toolkit aberto de skills para agentes de código. Em 02/12/2026 postou a frase que viralizou: "learn new words. you can only ask for what you can imagine", com 12 termos (coyote time, hitstop, impact frame, perceived latency, optimistic UI, graceful degradation, progressive disclosure, information scent, liveness, deadlock freedom, linearizability, vacuously true). Em 12/12/2026 postou o "rageprompt like a super overlord": comandos para swarm de agentes construindo jogo (versões paralelas mantendo a melhor, enxame de bots headless tentando quebrar o mapa, invariantes provadas ou contraexemplo, todo bug virando property test permanente, verificação empírica em vez de "funciona") e uma lista de 28 termos de game design para "gritar para o swarm".

**Matt Palmer (@mattyp)** — também do time do Grok Bot, antes Cursor. Receita pública dele: rodar agentes em loops, verificar formalmente as saídas, definir objetivos concretos e usar as ferramentas certas. Criador do bot "loops", uma camada de orquestração acima dos agentes de código: reúne contexto do repositório, escreve prompts de objetivo testáveis, lança o trabalho, revisa a evidência e guia o merge. Junto com Lauren e Roshan Sadanani, fez o Grok Bot Galaxy em setembro de 2026: três pessoas construindo uma empresa em 72 horas com agentes como força de trabalho principal.

Os dois convergem: Lauren dá o vocabulário e as garantias, Matt dá o loop e a verificação. Palavra precisa sem verificação vira desejo; loop sem palavra precisa vira enxame gastando token no alvo errado.

## A palestra: "All Code Is Slop (Except Mine)"

Lauren Tan, AI Engineer CODE 2026. Time dela: 11.000 PRs em um mês, taxa de revert em torno de 0,5%. Tese: o trabalho do engenheiro agora é manter ou melhorar a qualidade multiplicando a produção, e isso vem de confiança construída no ambiente do agente, não de prompt melhor.

- **Pirâmide invertida da confiança:** base determinística primeiro (desenho de API, arquitetura, lint rules, tipos, testes), depois verificação em runtime e formal, e só no topo fino a prosa (regras, skills, AGENTS.md), reservada ao que exige julgamento.
- **Codebase como jardim:** o código existente é um dos maiores inputs do agente; ele copia o padrão que encontra. Dívida técnica e workaround se espalham como erva daninha.
- **Toda correção vira check determinístico:** em vez de mais um parágrafo no AGENTS.md, transformar a correção em lint rule, tipo, API que torna o erro impossível, ou teste. Mensagens de erro de lint nomeiam a causa raiz e mandam corrigir a origem.
- **Banir o que exige nuance:** API que precisa de nuance para ser bem usada gera slop; remover em vez de revisar. Exemplo deles: useEffect banido em código de produto.
- **Fronteiras por estrutura:** pastas de topo separadas e imports cruzados proibidos por analisador de grafo de dependências. É a versão deles da nossa regra de escopo de arquivos por frente do swarm.
- **Verificação como artefato de revisão:** vídeos, screenshots, diagramas, feature map com o vocabulário do usuário, CLIs próprias reutilizáveis e verificação formal (TLA+, Lean) onde bug é caro.
- **Fundação antes de fábrica:** consertar o loop interno com lint e verificação forte antes de automatizar; automatizar loop que produz slop só produz mais slop.

Tradução direta para o Accio: nossos critérios de aceite fechados e a bateria de testes (server 218/218, launcher, news/editor) já são a camada de verificação. O que falta subir na pirâmide é transformar correções repetidas em check determinístico: regra de lint, teste de propriedade, validação de manifest, script de conferência, em vez de repetir a instrução em todo prompt.

## Como aplicar no pipeline do Accio

1. **Toda tarefa entra com 1 a 3 palavras de precisão.** Não despejar o glossário inteiro: cada termo nomeia um padrão que o agente já conhece e muda a implementação. Formato: resultado esperado + termo + como conferir. Exemplo: "a loja de Cristais deve abrir instantânea mesmo com rede lenta: optimistic UI com rollback e aviso em falha; conferir com throttle de rede no launcher".
2. **Glossário vivo no dashboard e nos prompts.** Esta lista fica no dashboard do projeto e é citada nos prompts do Antigravity quando a frente toca aquele domínio (UI, mundo, economia, combate de feitiços).
3. **Swarm com vocabulário por frente.** Cada frente paralela recebe os termos do seu domínio: frente de UI recebe diegetic UI, progressive disclosure, information scent; frente de mundo recebe sightlines, visual weenies, 40 second rule; frente de economia recebe economy sink, loot gradient, pity timer.
4. **QA confere o termo, não a intenção.** A frente de QA verifica se o padrão nomeado foi de fato implementado (ex.: optimistic UI tem rollback? graceful degradation mantém o jogo jogável sem o serviço?) e caça testes vacuously true.
5. **Correção repetida vira check.** Se o mesmo erro voltar duas vezes, a terceira vez ele vira lint rule, teste ou validação automática, seguindo a pirâmide da Lauren.
6. **Loop com objetivo testável (Matt).** Cada rodada swarm termina com evidência: testes verdes, screenshot ou vídeo curto, números. Nada de "funciona" sem prova empírica.

## As 20 palavras para o Accio

### Interface e sensação
1. **Diegetic UI** — interface dentro do mundo ficcional, não janela flutuante. No Accio: Livro do Aluno como objeto, coruja entregando carta em vez de popup, mapa como pergaminho. Frase: "diegetic UI wherever the fiction allows it; no floating panels breaking immersion".
2. **Progressive disclosure** — mostrar só o necessário agora, revelar o resto sob demanda. No Accio: hub do menu de pausa limpo, configurações avançadas atrás de uma camada. Frase: "progressive disclosure: basics first, advanced behind one explicit step".
3. **Information scent** — rótulos e prévias que preveem o que há atrás do clique. No Accio: nomes de abas do launcher e do Livro do Aluno que dizem o conteúdo sem abrir. Frase: "rewrite nav labels for information scent".
4. **Optimistic UI** — mostrar o resultado antes da confirmação do servidor, com rollback e aviso se falhar. No Accio: compra com Cristais, favoritar, equipar cosmético. Frase: "optimistic UI with silent rollback and toast on failure".
5. **Perceived latency** — o quanto a espera parece durar. No Accio: skeleton na loja e nas notícias, feedback imediato ao clicar em jogar, barra de progresso honesta na sincronização de mods. Frase: "cut perceived latency with skeletons and instant acknowledgement".
6. **Graceful degradation** — uma parte quebra, o todo continua jogável, só pior. No Accio: sem Supabase, launcher abre com notícias em cache; sem CDN, cliente usa o que já tem. Frase: "graceful degradation: every external service failure leaves the game playable".

### Mundo e exploração
7. **Sightlines** — linhas de visão planejadas que guiam o olhar e protegem áreas. No Accio: corredores de Hogwarts revelando o Salão Principal no ângulo certo, Hogsmeade vista da ponte. Frase: "check sightlines from spawn points; the landmark must read in one glance".
8. **Visual weenies** — marcos visuais grandes que orientam a navegação de longe. No Accio: torre do relógio, corujal, a árvore da margem do lago como bússola natural. Frase: "every zone needs a visual weenie visible from its entrances".
9. **The 40 second rule** — em mundo aberto, algo interessante a cada ~40 segundos de travessia. No Accio: encontros, coletáveis e microcenas nos caminhos entre castelo, Hogsmeade e floresta. Frase: "audit traversal with the 40 second rule; no dead stretches".
10. **Invisible tutorial** — ensinar jogando, sem popup. No Accio: Jornada Inicial ensinando voz, inventário e feitiço por desenho de cena, não por caixa de texto. Frase: "invisible tutorial: teach by safe layout and trial, zero popups".
11. **Systemic interactions** — sistemas que reagem entre si e geram histórias não roteirizadas. No Accio: clima afetando herbologia, reputação da casa afetando NPCs, coruja atrasada pela tempestade. Frase: "design for systemic interactions, not scripted one-offs".
12. **AI director** — sistema que dosa tensão e eventos conforme o estado dos jogadores. No Accio: sintomas da alma vagante escalando por zona e horário, sem entregar a verdade. Frase: "an AI director paces umbral symptoms by zone population and time".

### Combate de feitiços e sensação
13. **Input buffering** — guardar o comando apertado um instante antes de poder executar. No Accio: conjurar em sequência sem perder o segundo feitiço. Frase: "input buffering on spell casts, 150ms window".
14. **Coyote time** — janela de graça após sair da beirada ou do alcance. No Accio: interação e mira que perdoam o último instante, pouso de vassoura. Frase: "coyote time on interact prompts so near-misses still count".
15. **Hitstop + impact frame** — pausa de poucos frames e um frame exagerado no impacto. No Accio: feitiço que acerta parece pesado, duelo com leitura clara. Frase: "3 frames of hitstop and an impact frame on spell hits".
16. **Silhouette readability** — reconhecer personagem, casa e ameaça só pela silhueta. No Accio: uniformes e capas por casa legíveis a 25 m, junto do name tag. Frase: "silhouette readability check at name-tag distance".
17. **Sound occlusion + audio ducking** — som abafado por parede e trilha que abaixa para a voz. No Accio: voz 3/7/15 m com oclusão em corredores, música cedendo para conversa. Frase: "sound occlusion through walls; audio ducking under proximity voice".

### Economia e progressão
18. **Economy sink** — dreno planejado que tira moeda de circulação e segura a inflação. No Accio: reparos, taxas de Gringotts, cosméticos sazonais em Cristais sem converter para Galeões. Frase: "every faucet needs a matching economy sink".
19. **Loot gradient + pity timer** — recompensa em camadas de raridade e garantia após azar prolongado. No Accio: cartas de sapo de chocolate, drops de eventos, loja rotativa. Frase: "loot gradient with a pity timer so droughts end".
20. **Variable ratio rewards** — recompensa imprevisível que sustenta o retorno, com ética. No Accio: baús de exploração e tarefas diárias variadas, sem virar cassino. Frase: "variable ratio rewards on exploration, capped and transparent".

## Bônus: 5 palavras de engenharia da lista original dela
- **Invariant** — o que nunca pode quebrar (sem dupe de item, sem Cristal negativo, sem softlock). Pedir prova ou contraexemplo.
- **Property test** — todo bug corrigido vira teste permanente que o próximo swarm não pode reintroduzir.
- **Liveness** — o sistema sempre progride: fila de corujas entrega, sincronização termina, ninguém fica preso para sempre.
- **Linearizability** — leituras e escritas concorrentes parecem acontecer num instante único: compra e saldo nunca divergem entre website, Supabase, launcher e servidor.
- **Vacuously true** — teste que passa porque não verificou nada. A frente de QA caça esses primeiro.

## Fontes
- Post original da Lauren, 02/12/2026: https://x.com/poteto (12 termos, "learn new words")
- "rageprompt like a super overlord", 12/12/2026, via índice: https://xoutlier.com/u/poteto
- Palestra: https://www.youtube.com/watch?v=O_zcc6Xl12g
- Matt Palmer: https://x.com/mattyp e o bot loops
- Resumo dos 12 termos: https://mjshao.fun/blog/poteto-12-precise-words
- Método pstack: https://wayne.is-a.dev/blog/poteto-seven-layers/
