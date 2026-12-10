# Deploy Cumulativo — Versão `1.64.1.0.0.6s`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6r`) e aplica as correções de [`logs/30`](../../../server/.agent/logs/30) + o rework completo do **`viccs-builder`** (`/builder`):

1. **Correção do Crash/Falha de Restauração Pós-NoClip (`logs/30` · `viccs-characters`):**
   - Corrigida a importação ausente de `extractGhostGearSlotsFromLook` em [`viccs-characters/server/handlers.js`](../../../server/resources/viccs-characters/server/handlers.js#L8-L21), eliminando o erro `[viccs-core] Falha ao restaurar aparência pós-noclip (#4): extractGhostGearSlotsFromLook is not defined` quando o slot `Back` do personagem é `null`.
   - Adicionado teste de regressão em [`viccs-characters/test/service.test.js`](../../../server/resources/viccs-characters/test/service.test.js) cobrindo restauração completa com `Back: null`.

2. **Seleção Universal de Props no Mundo & Sincronização Otimizada Server/Client (`viccs-builder`):**
   - **Mira Universal (`World.lineTrace` + `LevelObjects.describe` + `entityId`):** O modo **Mira** em [`viccs-builder/client/gizmo-renderer.js`](../../../server/resources/viccs-builder/client/gizmo-renderer.js) passa a detectar tanto props do `viccs-builder` quanto **qualquer prop nativo do mapa de Hogwarts Legacy** (`hit.levelObject` + `bounds`), desenhando a caixa 3D real ao redor do objeto apontado.
   - **Edição e Exclusão de Qualquer Prop do Mapa em Tempo Real:**
     - Ao selecionar um prop nativo com malha (`E` / `ENTER` / Clique no modo Mira), o servidor oculta o objeto original (`LevelObjects.hide`) para todos os jogadores e cria um `WorldObject` sincronizado idêntico (`claimLevelObject`) abrindo o Gizmo 3D imediatamente para mover, rotacionar e escalar em tempo real.
     - Ao pressionar `Delete` em um prop nativo na Mira, o servidor oculta para todo o servidor (`hideLevelObject`). Todas as alterações são persistidas na nova tabela **`viccs_world_level_overrides`** e coluna **`viccs_world_props.source_level_key`** (Migration v2 em [`viccs-builder/server/database.js`](../../../server/resources/viccs-builder/server/database.js)), suportando **Undo/Redo** e botão **Restaurar Original** (`LevelObjects.show`).
     - Múltiplos admins abertos no `/builder` recebem deltas em tempo real (`viccs:builder:world:syncProp`, `levelObject:hidden`, `levelObject:restored`), enquanto todos os jogadores recebem streaming espacial nativo via `WorldObject` + `LevelObjects`.

3. **Voo Livre (NoClip) + Câmera Orbit + Atalhos da HUD Funcionais no Modo Gizmo (`viccs-builder`):**
   - Removida a trava que paralisava o jogador no modo **Gizmo 3D**: adicionada ponte de teclado e movimento no DOM do overlay ([`viccs-builder/ui/overlay.js`](../../../server/resources/viccs-builder/ui/overlay.js)) + suporte de voo no `flyTimer` em ambos os modos `aim` e `gizmo` ([`viccs-builder/client/main.js`](../../../server/resources/viccs-builder/client/main.js)).
   - **Câmera Livre no Gizmo (`RMB`):** Segurar o **Botão Direito do Mouse (`mouse2`)** devolve temporariamente câmera/vôo ao jogador mantendo o Gizmo 3D desenhado na tela; soltar o botão devolve o cursor aos eixos X/Y/Z (com failsafe automático contra travamento de foco).
   - Atalhos **`1` / `2` / `3` / `O` / `G` / `N` / `DEL` / `ENTER` / `TAB` / `ESC` / `Ctrl+Z` / `Ctrl+Y`** funcionam tanto via CEF focado (`overlay.js`) quanto no jogo (`Hmp.input.shortcuts`), além de limpar marcadores fantasma quando nenhum prop está selecionado.

4. **Rework Visual do Catálogo de Assets & Placeholders por Categoria + Lista Oficial HL de NPCs/Feras (`viccs-builder/ui/studio/`):**
   - **Catálogo Visual de Props:** Interface em cards com grade responsiva, barra rápida de categorias, miniaturas originais de *Hogwarts Legacy* (`fw://resources/viccs-ui/ui/assets/...`) e **18 ilustrações SVG placeholder exclusivas** para todas as 13 categorias de props e engines de NPCs em [`ui/assets/categories/`](../../../server/resources/viccs-builder/ui/assets/categories/) via [`catalog-art.js`](../../../server/resources/viccs-builder/ui/studio/catalog-art.js).
   - **NPCs, Inimigos e Feras Oficiais de Hogwarts Legacy:** Suporte completo aos **3 engines oficiais** (`human` via `Character.create` filtrado por `Character.isAllowed`, `archetype` completo via `hmp-npcs` com **39+ entidades**, e `beast` via **`Beast.create` com todas as 25 espécies e variações de pelagem**), galeria visual pesquisável por grupo que preenche automaticamente Nome, Título, Papel e Idle sugerido ao clicar.

## Verificação de Integridade do Pacote

- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`186/186` aprovados** (`0` falhas, `0` cancelados, `0` pulados)
- **Sintaxe JS (`node --check`):** **`111/111`** arquivos `.js` válidos (`JS_ERRORS=0`)
- **JSONs (`JSON.parse` estrito):** **`81/81`** arquivos `.json` válidos (`BAD=0`)
- **Arquivos empacotados:** **`613`** arquivos (`MISMATCHES=0` vs. `server/` local; testes `*.test.js`, `*.bak`, `.log`, `server.json` e credenciais excluídos)
- **`server.zip`:** `15.585.174` bytes · `613` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `1B692E88DA597E91C1A0EF1E3D03BC91433EA656E49ADB53BCC7D21024B24254`

## Passos de Deploy na VPS (`ArcaneMP 1.17.2` / `FW 44.3.0`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6s` sobre a pasta raiz do servidor na VPS, preservando `server/server.json` e credenciais em `server/data/` (`hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`).
3. Atualize o texto da versão exibida se necessário no painel da **MafiaHub** e inicie o servidor (`viccs-builder` aplicará automaticamente a Migration v2 criando `viccs_world_level_overrides` no MariaDB).
4. Valide em jogo:
   - Entrar/sair de NoClip com personagem usando capa vazia (`Back: null`): zero erros em log e aparência preservada 100%;
   - Abrir `/builder` → **1. Props & Catálogo Visual** (cards + ícones + categorias) e **3. NPCs & Animações** (galeria oficial HL + Feras Mágicas);
   - Ir em **Mira no Mundo**: mirar em qualquer banco/luminária/prop nativo de Hogwarts ou Hogsmeade, pressionar `E` / `ENTER` ou Clique para editar no **Gizmo 3D** ou `DEL` para ocultar;
   - Durante o **Gizmo 3D**, testar voo livre (`WASD` + `Space`/`Ctrl` + `N` + segurar `RMB` para girar câmera) e teclas `1`, `2`, `3`, `O`, `G`, `DEL`, `TAB`.

