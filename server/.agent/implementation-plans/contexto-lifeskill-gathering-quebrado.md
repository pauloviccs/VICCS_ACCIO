# Contexto — Life Skill gathering quebrado, reteste 2026-12-30 23:15

Life Skill é pilar do gameplay loop. Falha aqui quebra imersão. Base 12l f7bd3a6.

## Experiência provada por Paulo em jogo
1. SFX antigo irritante ainda toca, por exemplo ao entrar na área dos nós. A troca da 12l não cobriu todos os callers.
2. Nenhuma árvore coletável, mesmo com ferramenta no inventário.
3. Começar gathering não é explícito nem intuitivo. Jogador não entende como começar.
4. Detecção de recursos no mapa aberto não funciona. Árvores, pedras, minérios e spots ao redor precisam virar nós farmáveis, não só coletáveis nativos como pedra da lua.
5. Alt+F perto de árvore não coleta nada.
6. Coletável nativo exige Alt+F várias vezes.
7. Sem animação nem barra de progresso prendendo o jogador na ação.

## Evidência de log
Logs cliente e servidor de 2026-12-30 sem nenhuma linha procedural-diag, gatherStarted ou gatherCancelled no servidor. Ausência é evidência: scanner e ritual não disparam em jogo, ou telemetria não chega. Fase 0 prova onde a cadeia quebra, cliente, evento, servidor ou nó.

## Contrato de experiência alvo
Perto de recurso coletável, prompt diegético claro com ícone, nome, tier e Alt+F. Um Alt+F inicia, animação de conjurar, foco orbitando, barra de progresso premium, jogador preso à ação com cancelamento limpo por movimento ou dano, item voa para mochila, toast, XP, SFX suave novo. Recusa sempre explicada, ferramenta, tier, distância ou respawn. Zero som antigo em qualquer recurso.
