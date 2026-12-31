# Análise profunda — nós, árvores e relógio, 2026-12-31

Regra permanente: arquivo enviado exige frames, logs completos, correlação por timestamp.

## Método
Três vídeos, 25s, 32,7s e 65,1s, frames por segundo lidos. Logs ArcaneMP 80.678 linhas e servidor 54.615 linhas, 135.293 no total.

## Achados provados
Scanner agora vivo: 52 linhas procedural-diag no cliente. nearCount travado em 64, teto, sample só volumes e splines, accepted entre 0 e 4, rejected entre 52 e 63. Árvore de foliage não entra, prop estático entra pouco. Gather funcionou no servidor: mining completado, woodcutting completado duas vezes e cancelado por movimento. Rocha de Pedra Bruta coleta, 6x e 18 XP, ritual com foco. Prompt aparece a 2 a 10 metros, interação falha perto por raio curto e centro do nó longe do personagem. Nó de árvore no topo, centro do prop, não na base. Mapa mostra Ofícios, sem nós descobertos como camada. Relógio DIA 1 09:00 em todos os frames dos três vídeos, calendário iniciado 2000-12-01 winter, sem avanço de hora no log. Hipótese: timeScale zero, tick não aplicado ou HUD lendo snapshot inicial sem evento.

## Decisões de Paulo
Raio de interação Alt+F maior, funcionar a 10, 5 e 3 metros e mesmo com nó dentro de parede. Nó na base da árvore. Investigar relógio travado, front ou sistema.

## Rota
Fase 0 provar classificação por nome de prop, teto 64, centro e altura do nó, raio atual e cadeia do relógio. Depois swarm, aceite em vídeo e log.
