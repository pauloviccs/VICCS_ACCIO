# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7b`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`614` arquivos de `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências e `0` arquivos secretos incluídos).

## Correções incluídas na `1.17.4.0.0.7b` (além de tudo da `1.17.4.0.0.7a`)

1. **Fim da Sobreposição de Nametags em Qualquer HUD (`viccs-ui`, `viccs-builder`, painéis `viccs-*`):**
   - Removido `opts.label` de `Character.create` e `opts.name` de `Beast.create` em `viccs-builder/server/npcs.js`, eliminando o texto desenhado pelo `Post::CharacterOverlays` (ImGui) por cima das WebViews CEF (Painel Administrativo F4, Guia do Bruxo, Studio, etc.).
   - Adicionada renderização pública de nametags de NPCs na camada inferior do HUD (`viccs-ui/ui/hud/`, `#hud-npc-nametags`) via `Camera.worldToScreen` + cache de oclusão, ocultada automaticamente junto com `Nametags.setVisible(false)` e `Web.hideView(hudView)` sempre que qualquer HUD, painel ou menu nativo estiver aberto (`viccs:ui:menuState`, `Hmp.input.controls.held()`, `Game.areControlsLocked()`, Book, Parchment, HUD Editor).
2. **Colisão Física Real para NPCs e Props/Assets (`viccs-builder/server/colliders.js`):**
   - Criado `createColliderSyncManager` usando `Collider.create` (`blocks: ['characters', 'spells']`):
     - Cilindros físicos (`vb_npc:<npcId>`) proporcionais à espécie e escala de todos os NPCs, impedindo que jogadores atravessem `Timothy Teasdale` ou outros NPCs/Feras.
     - Caixas orientadas (`vb_prop:<propId>`) para props/assets sólidos colocados ou modificados (`placeProp`, `claimLevelObject`, `commitProp` + debounce), garantindo bloqueio físico mesmo em StaticMeshes do HL sem Simple Collision e ignorando vãos atravessáveis (`arch`/`bridge`/`stairs`) e miniaturas `< 16 cm`.
     - Jogadores em Voo Livre (`flyMode` / `viccs:core:noclipChanged`) recebem `setCollisionFor(player, false)` para voar livremente através das entidades enquanto editam.
3. **Câmera 3D Fluida com Botão Direito (`RMB`) no Voo Livre e Gizmo (`viccs-builder`):**
   - Corrigido o cancelamento instantâneo de `cameraHold` no evento `blur` do Chromium em `ui/overlay.js` quando `Web.focusView(overlayView, false)` devolvia o mouse ao jogo.
   - Adicionada `FreeCam` em `client/main.js` usando `Camera.activate` + `Camera.getLookInput` + `Camera.setPose` + `Game.setKeySwallowed('mouse2', ...)`, permitindo segurar `RMB` para girar a câmera em 360° e vertical enquanto voa livremente com `WASD/E/Q/Space/C`, congelando exatamente no ângulo desejado ao soltar o botão para manipular os eixos do Gizmo.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Parar o servidor `ArcaneMPServer` na VPS.
2. Enviar `server.zip` (`15.604.649` bytes) para a raiz acima da pasta `server/` na VPS e extrair sobrescrevendo os arquivos sob `server/`.
3. Reiniciar o servidor na VPS e confirmar no log a inicialização limpa de `viccs-ui`, `viccs-builder` e demais resources.

## Roteiro Rápido de Validação In-Game

1. Aproximar-se de `Timothy Teasdale` e tentar caminhar através dele -> o jogador é bloqueado fisicamente.
2. Colocar ou mover um banco/mesa/parede pelo `/builder` e sair do Voo Livre (`N`) -> o jogador não atravessa o prop colocado ou modificado.
3. Abrir Livro (`ESC`), Painel ADM (`F4`), Baú ou Ficha na frente do NPC -> tanto nametags de jogadores quanto de NPCs desaparecem completamente sem overlap.
4. No `/builder`, selecionar um prop/NPC (`TAB` -> Modo Gizmo), ativar Voo Livre (`N`), segurar **Botão Direito (`RMB`)** e mover o mouse + `WASD/E/Q` -> a câmera gira fluidamente em 360° e voa sem travar ao perder foco do overlay.

