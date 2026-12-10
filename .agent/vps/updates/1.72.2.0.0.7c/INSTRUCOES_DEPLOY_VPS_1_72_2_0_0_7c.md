# Deploy VPS — Versão `1.72.2.0.0.7c` (Mira + Gizmo 3D para NPCs/Entidades & Transform Live)

Pacote cumulativo pronto em:
- `.agent/vps/updates/1.72.2.0.0.7c/server.zip` (espelho extraído em `.agent/vps/updates/1.72.2.0.0.7c/server/`)
- Integridade validada: `613` arquivos, `CRC_BAD=None`, `MISMATCHES=0`, `LEAKED=[]`, tamanho `15.590.524` bytes.

---

## O que foi corrigido a partir de `server/.agent/logs/32` + imagem

1. **Detecção 3D de NPCs & Entidades na Mira (`shared/gizmo-math.js`, `client/gizmo-renderer.js`, `ui/overlay.js`)**
   - **Causa identificada (`logs/32` + captura do Lojista de Usados):** o `World.lineTrace` do Unreal atravessava a cápsula de NPCs/personagens (`npc_45052` / `VENDORSecondHandShop1`) e acertava o chão logo atrás (`HW TrainStation Platform A`), enquanto `sampleAimWorldPoint()` e `matchTargetFromHit()` só verificavam `worldObject` (`props`) e `levelObject`, sem consultar `currentSnapshot.npcs` nem `hit.entity` de personagens/feras.
   - **Correção:** adicionado `GizmoMath.raySegmentClosestDistance()` e detecção prioritária por **interseção raio × cápsula 3D** em `matchBuilderNpcFromRay()` + reconhecimento de `hit.entity` (`character`, `npc`, `beast`, `remotePlayer`). Quando um NPC Builder está diante da linha de visão (sem parede na frente), ele é destacado com caixa 3D dourada/esmeralda e exibido na HUD como **`[NPC Builder] Nome (Título)`**; entidades externas aparecem como **`[Entidade] Nome`** com aviso informativo ao selecionar.

2. **Gizmo 3D completo + Atalhos para NPCs no Mundo & no Painel (`client/main.js`, `ui/overlay.js`, `ui/studio/index.html`, `ui/studio/app.js`)**
   - Seleção unificada (`getActiveSelection()`) no `client/main.js` para manipular tanto **Props** quanto **NPCs** com o **Gizmo 3D** (`1/2/3` Mover/Rotacionar Yaw/Escalar, `O` Espaço Mundo/Local, `G` Grudar no Chão, `N` Voar Noclip com `RMB + WASD`, `DEL` Remover, `TAB`/`ESC` voltar ao Painel/Mira).
   - No modo Gizmo para NPCs, o overlay projeta a caixa fantasma de posição e uma seta `FRENTE` indicando o `yaw` em tempo real durante o arrasto, sincronizando os campos da aba `3. NPCs & Animações` ao vivo e disponibilizando também o botão **`Gizmo 3D`** no editor da Aba 3.

3. **Sincronização Server-Side ao vivo para NPCs (`server/npcs.js`, `server/events.js`, `server/props.js`)**
   - `serializeNpc()` agora expõe `entityId` para matching exato no cliente.
   - Adicionados `transformNpc()`, `commitNpc()` e os eventos `viccs:builder:npc:transform` e `viccs:builder:npc:commit` com tentativa de movimentação in-place no handle e persistência no MySQL + broadcast `viccs:builder:world:syncNpc` para todos os builders conectados (evitando recriar o esqueleto do personagem a cada movimento do mouse durante o drag).
   - Em `server/props.js`, `tryUpdateHandleVec()` isolou as chamadas de rotação e escala em blocos separados para não disparar respawn completo caso o handle rejeite apenas um deles.

---

## Passos de Deploy na VPS

1. Pare o servidor (`hogwarts-mp-server`) e faça backup das pastas `resources/` e `data/` atuais da VPS.
2. Envie `.agent/vps/updates/1.72.2.0.0.7c/server.zip` para a raiz acima da pasta `server/` na VPS e extraia sobrescrevendo os arquivos *(as credenciais locais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` são preservadas automaticamente fora do pacote)*.
3. Inicie o servidor e teste `/builder`:
   - Aponte a **Mira** para qualquer NPC criado pelo Builder (ex.: `Lojista de Usados`): a HUD exibirá `[NPC Builder] ...` com caixa 3D ao redor dele;
   - Pressione **`E`**, **`ENTER`** ou clique esquerdo para abrir o **Gizmo 3D** diretamente no NPC e teste **`1/2/3`** (mover, girar Yaw com seta `FRENTE`, escalar), **`G`** (chão), **`N`** (voo noclip) e **`DEL`** (remover), além do botão **`Gizmo 3D`** na Aba 3.

