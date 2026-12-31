# Plano — Correções pós-deploy fb07b9b

Base: origin/main 7325431, leva fb07b9b local e na VPS via pacote, sem push. ArcaneMP v1.20.3.

## Diagnóstico
- GitHub não tem fb07b9b: sem ui/keybinds, ui/downed, ui/restart e sem bind T em viccs-talents no clone atualizado.
- Logs da VPS provam arquivos da leva em produção: mobHealthState, restartControl e downed presentes.
- Erros concretos: mobHealthState.stop is not a function, exports de talentos não declarados, loot procedural para jogador undefined.
- Screenshots: minigame notificado sem abrir, alunos duplicados no painel do professor, Sistema sem atalhos, painel com 8 conflitos. Câmera 1ª/3ª pessoa foi o único item confirmado.

## Frentes swarm
- Frente A, escola: minigame abre para todos os selecionados, sessões e lista sem duplicação.
- Frente B, interface e controle: talentos T e índice, tela de atalhos, conjuntos I–IV.
- Frente C, combate: indicador de mob, PvP global e vassoura, gate em feitiço custom, manifesto e conflitos do painel.
- Frente D, integridade: loot procedural com autor válido, resourceStop limpo.
- Integrador único, QA somente leitura, compile e deploy sequenciais.

## Sequência de publicação
Testes e boot, commit isolado, push sem force de fb07b9b e correções, snapshot de rollback, pacote cumulativo auditado com gitignored, deploy VPS, virada de manifest e Supabase só na janela, verificação ao vivo dos seis itens.

## Aceite
Seis itens funcionando em jogo, suítes verdes, boot limpo, screenshots, hashes registrados, estado ao vivo verificado, checklist de reteste devolvido.
