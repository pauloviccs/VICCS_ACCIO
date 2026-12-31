# Plano de implementação — Correções do reteste 12d

Base: origin/main b8cea12, pacote 1.20.3.0.0.12d testado em jogo, checklist 3 de 8.

## Evidência
Oito vídeos frame a frame e logs server e client correlacionados com conversão Pacific mais 5h. Desmaio preso após zerar, conjunto sem persistir, glifo ausente em combate real, minigame duplicado e não gerenciável.

## Frentes swarm
- Frente A, desmaio: desistir, zerar e desconectar resolvem sempre, espaços seguros preservados, reanimação intacta.
- Frente B, conjuntos: troca real nos slots nativos, persistência após relog e restart, voz fora dos slots preservada.
- Frente C, glifo: todo mob atacável, transições com histerese, pool fixo, FPS medido.
- Frente D, minigame: cancelar, deletar, expirar e reiniciar sessão, lista sem duplicação, entrega honesta.
- Integrador único, QA somente leitura, compile e deploy sequenciais.

## Fases
Fase 0 somente leitura com causa raiz provada por arquivo e linha, parar para aprovação. Fase 1 implementação paralela por frente. Fase 2 integração, suítes, boot, screenshots. Fase 3 commit, push sem force, rollback snapshot, pacote auditado, deploy VPS, virada só na janela, verificação ao vivo.

## Riscos
- Desmaio virando exploit: mitigado pela perda fora dos espaços seguros em todos os caminhos.
- Glifo pesando FPS: mitigado por pool fixo, teto de ativos e medição reportada.
- Deploy anunciando versão não servida: mitigado por virada só após servidor rodando e hash baixável conferido.
