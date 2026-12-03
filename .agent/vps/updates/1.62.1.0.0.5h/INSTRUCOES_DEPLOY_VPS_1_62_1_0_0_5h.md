# Deploy Cumulativo — Versão `1.62.1.0.0.5h`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5h`), adicionando a cutscene cinemática da primeira varinha no Olivaras, corrigindo o travamento do Mapa Mundial (`M`) ao fechar com `ESC` e ampliando os ícones pintados no estilo original de Hogwarts Legacy para os itens personalizados.

## Novidades desta versão (`1.62.1.0.0.5h`)

1. **Cutscene Cinemática da Primeira Varinha no Olivaras (`viccs-quests`)**:
   - **Disparo corrigido no servidor (`resources/viccs-quests/server/main.js`)**: unificado o tratamento em `onQuestShopEvent` conectado aos eventos `hmp:shops:transaction`, `hmp:shop:purchased` e `hmp:shop:sold`, disparando `viccs:quests:wandCutscene` (após `350 ms`, controlado por `playedWandCutsceneChars`) na primeira compra da `diagon_apprentice_wand` em `ollivanders_diagon`.
   - **Sequência no cliente (`resources/viccs-quests/client/main.js`)**: adicionados `playOllivandersWandCutscene` e `cleanupWandCutscene`, utilizando `controls` lease, `setCutsceneHudHidden`, `Camera.fade` / `Camera.stopFade` (fade-out e fade-in suaves), `LocalPlayer.wand.equip()` + `ABL_WandEquip.ABL_WandEquip_C`, enquadramento dinâmico (`Camera.activate`, `Camera.lookAt`, `Camera.animateTo`, `Camera.clearLookAt`, `Camera.restore`) e reprodução das animações nativas `/Game/Animation/Human/Hu_BM_Inv_DH_Wand_Acquire_RF_anm` → `Hu_BM_RF_Idle2Cmbt_RF_Wand_Equip_Flourish_anm` / `Hu_Spell_Learning_Wand_Wave_anm`, devolvendo o controle, a câmera e a HUD ao jogador ao término ou em `resourceStop`.
2. **Correção do Mapa Mundial (`M`) e Fechamento com `ESC` (`viccs-ui/client/main.js`)**:
   - **Inspeção real do Field Guide / Mapa**: corrigido `isNativeMapOpen()` para ler `Game._mapState()` e `Game._menuPagesState()` (considerando `uiShown`, `inMenuTransition`, `fieldGuideTransition`, `possessedIsMapPawn` e `activeMenu !== 'none'`), eliminando a falha silenciosa causada pela chamada sem argumento em `Game.menuPageState()`, e atualizado `ensureNativeMapUnlocked()` para consultar `Game._menuPagesState()`.
   - **Prevenção de duplo disparo e trava de `ESC`**: adicionados `startNativeMenuWatcher` / `stopNativeMenuWatcher` (`50 ms`), liberação imediata do `ESC` (`setEscapeSwallowed(false)`) e ocultação da HUD ao abrir com `M`, fallback seguro via `Game._openMap?.()` após `140 ms` apenas se a transição/menu nativo ainda não estiver ativo, fechamento limpo via `Game._closeMap?.()`, bloqueio do atalho de abertura do Livro (`player-book-open`) com `ESC` enquanto `isNativeMapOpen()` ou `nativeMenuPendingUntil` estiverem ativos, além de suporte a `viccs:quests:hudSync:refresh`.
3. **Ícones Consistentes com Hogwarts Legacy para Itens Customizados (`viccs-ui`, `viccs-quests`, `viccs-needs`)**:
   - Gerados e convertidos para PNG `256x256` RGBA em `resources/viccs-ui/ui/assets/hl/items/`:
     - `spellbook-y1.png` (*Livro Padrão de Feitiços (1º Ano)*)
     - `portkey-hogsmeade.png` (*Chave de Portal: Hogsmeade*)
     - `pumpkin-juice.png` (*Suco de Abóbora*)
     - `cornish-pasty.png` (*Pastel da Cornualha*)
     - `cauldron-cake.png` (*Bolo de Caldeirão*)
     - `spring-water-flask.png` (*Cantil de Água Pura*)
   - Conectados diretamente em `resources/viccs-quests/config/default.json` e `resources/viccs-needs/config/default.json`.
4. **Testes Automatizados**:
   - Adicionados testes de regressão em `resources/viccs-ui/test/service.test.js` e `resources/viccs-quests/test/service.test.js` cobrindo os novos ícones PNG, o ciclo `M` / `_menuPagesState` / `_mapState` / `ESC` e a cutscene do Olivaras (`109/109` testes aprovados).

## Verificação de Integridade do Pacote

- `297` arquivos empacotados em `server/` e `server.zip` (`12.133.335` bytes)
- `0` divergências de SHA-256 em relação ao `server/` local

## Passos de Deploy na VPS

1. Pare o servidor (`ArcaneMPServer.exe`).
2. Extraia o `server.zip` sobre a raiz do servidor na VPS, substituindo os arquivos existentes em `resources/` e `data/` (atenção para `resources/viccs-ui/ui/assets/hl/items/`, `resources/viccs-quests/` e `resources/viccs-needs/config/default.json`).
3. Caso ainda não tenha aplicado em deploys anteriores, execute `scripts/migration_accio_rp.sql` no MariaDB e atualize o manifesto do launcher com `launcher/manifest.json`.
4. Inicie o `ArcaneMPServer.exe` e valide:
   - Comprar a `diagon_apprentice_wand` no Olivaras e confirmar a cutscene com fade-in/out, equipar da varinha e retorno limpo do controle;
   - Abrir o mapa com `M` (HUD escondida) e fechar com `ESC` sem abrir o Livro por cima nem travar a interface;
   - Conferir os novos ícones pintados dos livros, Chave de Portal, comidas e bebidas nas lojas e no inventário.

