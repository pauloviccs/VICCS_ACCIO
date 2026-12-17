# Pacote Cumulativo VPS — `1.82.2.0.0.8b` (`ArcaneMP v1.18.2` · `FW 44.4.0`)

Atualização cumulativa de scripts, UI e configurações para servidor **ArcaneMP `v1.18.2` (`Framework 44.4.0`)** sobre a base `1.82.2.0.0.8a`, empacotada em `server/` e `server.zip` (`696` arquivos de `server/data/`, `server/resources/` e `server/server.json`, validados com `badSlash=0`, `leaked=0`).

- **Arquivo ZIP:** [`server.zip`](server.zip) (`60.894.040` bytes)
- **SHA-256 (`server.zip`):** `2f7fc98b9dd653e0b8d9b976a45e95dc3efc4e1d8351531e8254f1d8c893b3e5`
- **Suíte de testes executada:** `216 / 216` aprovados em `11` arquivos `.test.js` (`0` falhas, `0` ignorados) + `node --check` em todos os arquivos JS editados + validação JSON (`61` arquivos em `server/data/`) + `start-server.ps1 -CheckOnly` & `server-manager.ps1 -CheckOnly`.

---

## 1. Correções e Recursos Entregues na `1.82.2.0.0.8b`

1. **Mapa Global (`M`), Beco Diagonal sem `"Dungeon"` & Arquivo de Configuração ([`server/data/viccs-worldmaps.json`](../../../../server/data/viccs-worldmaps.json), [`worldmaps.default.json`](../../../../server/resources/viccs-ui/config/worldmaps.default.json), [`projection.js`](../../../../server/resources/viccs-ui/ui/worldmap/projection.js), [`viccs-ui/client/main.js`](../../../../server/resources/viccs-ui/client/main.js), [`viccs-ui/server/worldmap-bridge.js`](../../../../server/resources/viccs-ui/server/worldmap-bridge.js)):**
   - Criada a configuração central **`server/data/viccs-worldmaps.json`** (+ `.example.json` e `viccs-ui/config/worldmaps.default.json`) que vincula `mapPaths`, `areaIds`, `aliases`, `matchBounds`, `bounds`, imagens 4K/radar e regras de fallback do Atlas (`M`), Radar e Bússola.
   - Removida a exposição da aba/mapa vazio `Mapa Local` / `tactical_grid` (`"Dungeon"`) para o cliente (`hideTacticalGrid: true`, sem `#wm-tactical-btn` em `worldmap/index.html`).
   - Corrigida a resolução no First Spawn em `/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap` (e demais casos em que o jogo reporta categoria genérica `"Dungeon"`): `resolveEffectiveAreaId` e `resolveMapId` desambiguam via `mapPath`, `matchBounds` por coordenadas e `dungeonFallbackMapId` (`diagon_alley`), garantindo o mapa do **Beco Diagonal** (`diagon-medieval.jpg`) no `M`, no Radar e na HUD — e **Castelo de Hogwarts / Terras Altas** quando as coordenadas estiverem em Overland.
   - Corrigido também o caminho quebrado `ui/assets/houses/*.png` → `ui/assets/emblemas/*.png` em `worldmap/index.html` e `worldmap/app.js` (eliminando o aviso `missing` nos logs CEF).

2. **Projeção Real do Minimapa/Radar na HUD ([`projection.js`](../../../../server/resources/viccs-ui/ui/worldmap/projection.js), [`hud/app.js`](../../../../server/resources/viccs-ui/ui/hud/app.js), [`hud/styles.css`](../../../../server/resources/viccs-ui/ui/hud/styles.css)):**
   - Corrigidos todos os `9` caminhos de tiles leves de radar em `projection.js` (usavam sufixo `-radar.jpg` inexistente, causando 404 nos logs em `ui/assets/maps/radar/` — agora apontam para `*-medieval.jpg`, `hogwarts-floor-*.jpg` e `dungeon-parchment.jpg`).
   - Adicionado fallback automático para a textura 4K caso o tile leve ainda esteja carregando, remoção do marcador DOM duplicado `#hud-minimap-target` no modo 2D e ajuste de empilhamento `z-index` entre `#hud-minimap-radar`, seta do jogador, `N` e rótulo de região.

3. **Blips de NPCs no Mapa Mundial (`M`), Bússola e Minimapa/Radar ([`viccs-builder/server/npcs.js`](../../../../server/resources/viccs-builder/server/npcs.js), [`viccs-builder/server/events.js`](../../../../server/resources/viccs-builder/server/events.js), [`worldmap-bridge.js`](../../../../server/resources/viccs-ui/server/worldmap-bridge.js), [`viccs-ui/client/main.js`](../../../../server/resources/viccs-ui/client/main.js), [`worldmap/index.html`](../../../../server/resources/viccs-ui/ui/worldmap/index.html), [`worldmap/app.js`](../../../../server/resources/viccs-ui/ui/worldmap/app.js), [`hud/index.html`](../../../../server/resources/viccs-ui/ui/hud/index.html), [`hud/styles.css`](../../../../server/resources/viccs-ui/ui/hud/styles.css), [`hud/app.js`](../../../../server/resources/viccs-ui/ui/hud/app.js)):**
   - Os NPCs ativos persistidos do servidor (`viccs-builder.listNpcs()`, além de sincronização ao vivo por `viccs:map:npcsUpdated` e `viccs:npcs:nametags:sync`) passam a ser sincronizados nas exatas coordenadas `(x, y, z)`, `virtualWorld` e `mapId`.
   - **Mapa Mundial (`M`):** nova aba de filtro **`NPCs`** (`data-cat="npc"` + contador `#wm-cnt-npc`), pinos no mapa com cor/função diferenciada (Comerciante / Diálogo & Missão / Personagem), inspeção detalhada e suporte a `Marcar Rota (Waypoint)` / `Staff: Teleportar`.
   - **Minimapa/Radar da HUD:** projeção automática dos NPCs do mesmo mundo espacial sobre `#hud-minimap-radar`.
   - **Bússola da HUD:** novo container `#hud-compass-markers` alinhado grau a grau à fita da bússola (`compassNpcRangeCm: 30000`, `compassMaxMarkers: 12`), exibindo marcadores direcionais para NPCs próximos no mesmo mapa (com nome e distância ao mirar próximo do centro).

---

## 2. Arquivos Preservados na VPS (NÃO incluídos no `server.zip`)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Binários (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll` — já entregues na `1.82.2.0.0.8a`)
- Pastas `test/`, `tests/`, `node_modules/`, `.agent/`, `.packages/`, `*.test.js`, `hl-world-atlas.json` e `logs/`

---

## 3. Passos de Deploy na VPS (`45.146.81.41`)

1. Pare o `ArcaneMPServer.exe` na VPS (garanta que não há processo preso).
2. Faça backup se desejar e extraia **`server.zip`** (`60.894.040` bytes) na pasta pai de `server/`, sobrescrevendo os arquivos em `server/data/`, `server/resources/` e `server/server.json`.
   - Confira em `server/data/` que o novo arquivo **`viccs-worldmaps.json`** foi copiado e seus arquivos privados (`hmp-mysql.json`, `viccs-core.json`, etc.) permaneceram intactos.
3. **Obrigatório:** apague a pasta **`server/.packages/`** antes de ligar o servidor para forçar a geração dos novos `.fwpak` de `viccs-ui` e `viccs-builder` para os clientes.
4. Suba o servidor em produção (`Start_Server_VPS_Turbo.bat`) e valide em jogo no First Spawn (Beco Diagonal):
   - Pressionar **`M`** deve abrir diretamente em **Beco Diagonal (Londres)** sem nenhuma opção `"Dungeon"` / `Mapa Local`.
   - O **Minimapa/Radar** no canto inferior esquerdo deve projetar o mapa topográfico do Beco Diagonal centrado no jogador.
   - Os **NPCs** (`Garnuff`, `ClaireBeaumont`, etc.) devem aparecer em suas coordenadas exatas no **Mapa `M`**, no **Minimapa/Radar** e como marcadores na **Bússola** no topo da tela.
