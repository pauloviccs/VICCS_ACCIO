# Plano de implementação — Life Skill v1

Base origin/main ed39525, pacote 12h testado. Inspiração New World Trade Skills, adaptação Accio com decisões fechadas na página Life Skill do dashboard.

## Escopo v1
Três cadeias completas: Herbologia para Poções, Mineração para Forja, Woodcutting para Marcenaria. Motor único de ofícios com XP, tiers por ano escolar, especialização de topo, durabilidade e reparo, estações com tier e taxa em Hogsmeade, troca direta e venda a NPC, Cristais fora da cadeia.

## Frentes
Motor, Herbologia e Poções, Mineração e Forja, Woodcutting e Marcenaria, interface e mapa. Integrador único, QA somente leitura.

## Fases
Fase 0 somente leitura com contratos e parada para aprovação. Fase 1 swarm. Fase 2 integração, suítes, boot, screenshots. Fase 3 commit, push, rollback, pacote, deploy, virada na janela, verificação ao vivo.

## Riscos
Estado duplicado com cargos, mitigado por fonte única de nível. Farm global no mapa, mitigado por nó descoberto. Inflação de Galeões, mitigada por taxa e reparo como dreno e manifesto de balanceamento.
