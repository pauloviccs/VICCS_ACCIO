# Deploy VPS — Versão `1.72.2.0.0.7b` (Hotfix Noclip, UI Studio/HUD, Logs & WorldObject)

Pacote cumulativo pronto em:
- `.agent/vps/updates/1.72.2.0.0.7b/server.zip` (espelho extraído em `.agent/vps/updates/1.72.2.0.0.7b/server/`)
- Integridade validada: `613` arquivos, `CRC_BAD=None`, `MISMATCHES=0`, `LEAKED=[]`, tamanho `15.585.949` bytes.

---

## O que foi corrigido a partir de `server/.agent/logs/31` + feedback visual

1. **Destravamento completo do Noclip no `viccs-builder` (`server/resources/viccs-builder/client/main.js`)**
   - **Causa raiz identificada:** o loop `flyTimer` bloqueava `allowMoveKeys` via `Chat.isUIVisible()` — porém no ArcaneMP `1.17.2` (confirmado em `logs/31` via `visible=true`), o widget do chat permanece sempre visível na tela mesmo quando fechado, zerando o vetor `WASD`/`Space`/`Ctrl` enquanto `LocalPlayer.setPosition(flyPos)` prendia o jogador na mesma coordenada a cada `16 ms`. Além disso, `applyMode('aim')` chamava `Web.focusView(..., false)` antes de `Web.showView(overlayView)`.
   - **Correção:** substituído o gate por `!isChatTypingActive()` (via `isInputActive`/`isTyping`/`isOpen`) e `!Game.areControlsLocked()` no modo `aim` (mantendo voo livre ativo tanto em `aim` quanto em `gizmo`, com fallback de câmera em `LocalPlayer.getControlRotation/getRotation`), chamada `LocalPlayer.restorePlayerInput?.()` no `releaseControls()`, suporte à tecla `c` para descer e ordem corrigida em `applyMode('aim')` (`hideView`/`showView` antes de `focusView(..., false)`).
   - **Otimização de rede no drag:** `sendThrottledTransform()` agora evita reenviar payload idêntico quando o mouse fica parado durante o arrasto do Gizmo.

2. **Gizmo fantasma removido da Mira + HUD compacta em 1 linha (`client/gizmo-renderer.js`, `ui/overlay.js`, `ui/overlay.html`)**
   - `buildGizmoOverlayPayload()` agora só monta `payload.gizmo` quando `mode === 'gizmo'`, e `overlay.js` só desenha o Gizmo quando `frame.mode === 'gizmo'`, evitando que o Gizmo de um prop editado antes continue flutuando enquanto o usuário está em `MIRA + VOO NOCLIP`.
   - `.hud-bar` e `.hud-keys` ajustados com `flex-wrap: nowrap`, `<kbd>` inline ao lado da ação e `text-overflow: ellipsis` no alvo selecionado (`max-width: 240px`), mantendo a barra em uma única linha no topo sem cobrir a bússola do jogo.

3. **Catálogo Visual & Layout do Studio (`ui/studio/catalog-art.js`, `ui/studio/styles.css`)**
   - `resolvePropArt()` agora extrai apenas o nome final do mesh (ignorando `/Game/Environment/Hogwarts/...`), corrigindo props como `Horn A`, `Jewelry Box A` e `Shrunken Head A..C` que recebiam `hogwarts-crest.png` em vez do SVG de `Artes das Trevas & Curiosidades`.
   - `.catalog-layout`, `.two-col`, `.sidebar-layout`, `.power-card` e `#armed-asset-pill` ajustados com `minmax(0, ...)` / `min-width: 0` e altura de card otimizada para `1360x768`, eliminando o corte à direita (`NENHUM SELECIONA...`) e exibindo corretamente a coluna `Mundo & Props Próximos`.

4. **Movimento in-place de `WorldObject` & Limpeza de spam nos logs (`viccs-builder/server/props.js`, `viccs-characters/server/database.js`)**
   - `spawnRuntimeProp()` agora usa `tryUpdateHandleVec()` com suporte a `setPosition`, `Vector3.set(...)` + reatribuição e fallback de objeto em `position`/`rotation`/`scale`, evitando destruir e recriar o `WorldObject` no arrasto contínuo quando o handle suporta mutação direta.
   - `listUnreconciledDeletedCharacters()` em `viccs-characters` alterada de `LEFT JOIN` para `INNER JOIN viccs_character_profiles`, eliminando o loop a cada `15s` de `[viccs-characters] Exclusão sincronizada para personagem #1 (app=sem-app, origem=jogo, supabase=false)`.

---

## Passos de Deploy na VPS

1. Pare o servidor (`hogwarts-mp-server`) e faça backup das pastas `resources/` e `data/` atuais da VPS.
2. Envie `.agent/vps/updates/1.72.2.0.0.7b/server.zip` para a raiz acima da pasta `server/` na VPS e extraia sobrescrevendo os arquivos:
   - *(O pacote exclui intencionalmente `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` — suas credenciais locais da VPS serão preservadas.)*
3. Confira se `server.cfg` mantém os `resources` na ordem padrão (`hmp-*` → `viccs-core` → `viccs-ui` → `viccs-builder`, etc.).
4. Suba o servidor e teste no `/builder`:
   - Clique em **Voar (Noclip)** ou pressione **`N`** e confirme movimentação livre (`WASD` + `Espaço`/`Ctrl` + `Shift`/`Alt`) nos modos Mira e Gizmo;
   - Confirme barra HUD superior em linha única sem invadir a bússola e sem Gizmo residual ao voltar para Mira;
   - Confirme no catálogo que `Horn A` e `Shrunken Head A..C` exibem o ícone de categoria e que a coluna direita de props próximos aparece completa.

