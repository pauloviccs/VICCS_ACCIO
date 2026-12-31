# Plano de implementação — Leva de bugs críticos e sistemas novos

Base: origin/main 7325431, ArcaneMP v1.20.3, progressão e painel commitados.

## Frentes swarm
- Frente A, integridade: quest sem pular passos, varinha exige inventário, vassoura extra eliminada, talentos na tecla T, inscrição em aula. Causa raiz evidenciada na Fase 0.
- Frente B, escola: aulas do programa editáveis, criáveis com ícones e deletáveis, painel do aluno profundo e clicável.
- Frente C, painel e operação: leva curta do painel, botão de restart com countdown imersivo, toggles e balanceamento de PvP no manifesto.
- Frente D, combate e corpo: PvP global e na vassoura, desmaio de 90 segundos com sistema médico bruxo, indicador de mob morrendo elaborado antes de implementar.
- Frente E, controle e feitiços: câmera primeira e terceira pessoa, remapeamento de atalhos, conjuntos de 4 slots com troca rápida, Nox por gesto e voz, fim do teleporte para a comunal.
- Integrador único, QA somente leitura.

## Fase 0 — Validação por frente (sem código)
1. Reproduzir cada bug crítico e apontar causa raiz no disco.
2. Mapear hooks reais de PvP, câmera, conjuntos e desmaio no ArcaneMP 1.20.3.
3. Elaborar o indicador de mob morrendo com custo de FPS estimado, para aprovação.
4. Divergências com decisão fechada, parar para aprovação.

## Fase 1 — Implementação paralela
Bugs críticos primeiro dentro de cada frente, sistemas depois, contratos fechados entre frentes.

## Fase 2 — Integração e evidência
Integrador junta na ordem A, B, C, D, E. Suíte completa verde, boot limpo, screenshots 1360x768 e 1920x1080, checklist de reteste.

## Riscos
- Desmaio virando exploit de desconexão: mitigado pela perda de inventário fora dos slots de segurança.
- PvP quebrando roleplay em área segura: mitigado por toggles e zonas no manifesto.
- Restart derrubando sem salvar: mitigado por salvamento e countdown com broadcast.
- Animação pesando FPS: mitigado pela elaboração prévia com orçamento de performance.
