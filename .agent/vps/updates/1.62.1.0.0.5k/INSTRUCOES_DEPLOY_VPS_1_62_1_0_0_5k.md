# Deploy Cumulativo — Versão `1.62.1.0.0.5k`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5k`), corrigindo em definitivo os três bloqueios reportados após a rodada de testes nos `logs/17`:

## Correções desta versão (`1.62.1.0.0.5k`)

1. **PRIORIDADE 1 — Cutscene da Primeira Varinha no Olivaras (Câmera Fixa Interna + Liberação 100%)** ([resources/viccs-quests/client/main.js](../../../../server/resources/viccs-quests/client/main.js)):
   - **Causa raiz nos logs (`logs/17`) + análise da DLL (`ArcaneMPClient.dll`):**
     - `Camera.restore(...)` e `Camera.activate(view, transition)` exigem um objeto `CameraTransition` (`{ duration: 0.28, curve: 'easeInOut' }`) ou `Camera.restore()` sem argumentos — passar número solto (`0.35` / `0`) gerava `TypeError` silencioso no `try/catch`, liberando os controles de movimento enquanto a câmera continuava presa na loja.
     - `Camera.orbit` aceita apenas `{ radius, height, speed }` (não `yaw`/`distance`), e a versão em execução nos logs ainda usava a projeção que atravessava a parede frontal do Olivaras.
   - **Correção aplicada:**
     - Substituída por câmera **fixa** (`Camera.activate`) com `pickCollisionSafeFixedPose`: testa múltiplos ângulos internos com `World.lineTrace(..., { channel: 'camera', ignoreSelf: true })`, posicionando a câmera em diagonal confortável **dentro** do Olivaras (sem atravessar balcões ou paredes) enquanto o personagem executa `LocalPlayer.wand.equip()`, `ABL_WandEquip`, `Hu_BM_Inv_DH_Wand_Acquire_RF_anm` e `Hu_BM_RF_Idle2Cmbt_RF_Wand_Equip_Flourish_anm` com os VFX/SFX oficiais.
     - No encerramento (`cleanupWandCutscene`), `restoreCameraSafely` chama `Camera.clearLookAt()`, `Camera.stop()` e `Camera.restore({ duration: 0.28, curve: 'easeInOut' })` com fallback garantido `Camera.restore()` sem argumentos (além de re-checagem em `360 ms` e failsafe em `5200 ms`).
     - Também corrigido o aviso `[viccs-quests] Erro ao capturar controles de modal: Input is not defined` protegendo `Input?.showCursor` (`Input` não existe como global no client ArcaneMP).

2. **PRIORIDADE 2a — Destravamento de Câmera e Controles ao Salvar em `ESC > Sistema > HUD`** ([resources/viccs-ui/client/main.js](../../../../server/resources/viccs-ui/client/main.js), [resources/viccs-ui/ui/hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js)):
   - **Causa raiz:** `openHudEditor()` chamava `Web.focusView(hudView, true)`, mas `closeHudEditor()` nunca chamava `Web.focusView(hudView, false)` (como a HUD permanece visível, o CEF continuava capturando teclado/mouse indefinidamente), e o botão **Salvar** (`#hud-ed-save`) apenas enviava `hud:layout:save` sem encerrar o editor.
   - **Correção aplicada:** ao clicar em **Salvar**, envia `hud:layout:save` e fecha o editor (`closeHudEditor()`), chamando `Web.focusView(hudView, false)`, liberando `hudEditorLease`, chamando `LocalPlayer.restorePlayerInput()` e registrando `Escape` em prioridade `68` enquanto aberto.

3. **PRIORIDADE 2b — Botão "Continuar" Clicável na Tela de Recompensa da Quest** ([resources/viccs-quests/client/main.js](../../../../server/resources/viccs-quests/client/main.js), [resources/viccs-quests/ui/reward/app.js](../../../../server/resources/viccs-quests/ui/reward/app.js), [resources/viccs-quests/ui/reward/styles.css](../../../../server/resources/viccs-quests/ui/reward/styles.css)):
   - **Causa raiz:** `rewardView` era criada com `{ focus: false }` e exibida apenas com `Web.showView(rewardView)` sem `Web.focusView(rewardView, true)` nem captura de cursor, impedindo cliques no botão `#reward-dismiss-btn` (**Continuar**).
   - **Correção aplicada:** `showRewardNotification` agora eleva `rewardView` para `zIndex: 220`, adquire lease temporário (`reward-overlay`) quando livre e ativa `Web.focusView(rewardView, true)` (além de suportar `Escape` / `Enter` / `Space` e failsafe automático), devolvendo foco e movimentação imediatamente (`viccs:quests:reward:release` + `Web.focusView(rewardView, false)` + `rewardLease.release()`).

## Verificação de Integridade do Pacote

- **Testes automatizados (`node --test`):** `114/114` aprovados (`0` falhas, `0` pulados)
- **Sintaxe JS (`node --check`):** `6` scripts editados na `5k` validados sem erros
- **Arquivos empacotados:** `322` arquivos em `server/` e `server.zip` (`12.621.323` bytes) com `0` divergências de SHA-256 em relação ao `server/` local

## Passos de Deploy na VPS

1. Pare completamente o servidor (`ArcaneMPServer.exe`).
2. Extraia o `server.zip` da pasta `1.62.1.0.0.5k` sobre a raiz do servidor na VPS, **sobrescrevendo** todos os arquivos (importante: nos `logs/17`, o servidor ainda rodava código anterior à `5j`).
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Comprar a varinha no Olivaras: câmera fixa enquadrando o interior da loja sem paredes na frente e controle/câmera 100% livres após terminar;
   - `ESC` > `Sistema` > `Configurar Posição da HUD` > **Salvar**: editor fecha e movimentação/câmera respondem na hora;
   - Concluir a parte inicial e conferir que o botão **Continuar** no card de recompensa está clicável.

