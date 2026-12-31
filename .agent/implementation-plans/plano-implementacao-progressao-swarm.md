# Plano de implementação — Progressão em swarm

## Estado confirmado no código
Fontes ativas de XP em viccs-core: feitiço aprendido 50, aula concluída 40, marco escolar 100, quest 80 configurável. Criatura derrotada 25 e item coletado 10 no contrato, inativas. Curva até nível 60, ledger com idempotência.

## Direção fechada
Exploração e colecionáveis no modelo 0 a 100% do jogo, skill tree grande estilo Diablo e Path of Exile, painel de balanceamento da equipe em web_accio_adminDashboard com sincronização automática por manifesto declarado em cada script.

## Fase 0 — Validação por frente (sem código)
1. Frente A mapeia todos os valores balanceáveis existentes e propõe o formato do manifesto.
2. Frente B valida pasta, runtime web na VPS Windows e login da equipe sem segredo no código.
3. Frente C mapeia colecionáveis e baús existentes no mundo e nos dados.
4. Frente D valida o protótipo da árvore do dashboard contra efeitos reais implementáveis.
5. Divergências com decisão fechada por frente, parar para aprovação.

## Fase 1 — Frentes em paralelo
- A: manifesto e carregador, valores atuais declarados sem mudar comportamento.
- B: painel gerado das declarações, histórico, desfazer, limites.
- C: fontes ativadas, desafios por categoria, porcentagem, baús idempotentes.
- D: nós, pontos, validação de caminho e tela.

## Fase 2 — Integração e evidência
- Integrador junta A, B, C, D nesta ordem. QA somente leitura.
- Teste de sincronia script e painel na suíte, suíte completa verde, boot limpo.
- Screenshots 1360x768 e 1920x1080, checklist de reteste.

## Riscos
- Painel dessincronizado: mitigado pelo manifesto como fonte única e teste de sincronia.
- Balanceamento quebrando o servidor: mitigado por limites, histórico e desfazer.
- Skill tree virando poder bruto: mitigado por nós de personalidade e teto de pontos.
- Farm de colecionável: mitigado por concessão única por personagem.
