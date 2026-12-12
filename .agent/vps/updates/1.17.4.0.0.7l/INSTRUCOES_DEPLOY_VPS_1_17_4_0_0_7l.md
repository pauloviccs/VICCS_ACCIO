# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7l`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`669` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências, `0` entradas com barra invertida `\` e `0` arquivos secretos ou arquivos `*.test.js` incluídos).

- **Arquivo ZIP:** `server.zip` (`27.621.015` bytes)
- **SHA-256 (`server.zip`):** `a447b37dbec1a7816567c1e86ea5673de61f43acc175be47488c9bc4faad60c8`
- **Suíte de testes automatizados validada após todas as edições:** `211 / 211` aprovados em `11` arquivos `.test.js` (`0` falhas, `0` ignorados) + `node --check` em todos os `19` arquivos JS editados/criados + validação JSON em `server/data/viccs-ui.json`, `server/data/viccs-ui.example.json` e `server/resources/viccs-ui/config/default.json`.

## Novidades e Correções da `1.17.4.0.0.7l` (cumulativa com `1.17.4.0.0.7k`)

1. **Remoção da vassoura gratuita ao concluir a jornada inicial em Hogsmeade — [`viccs-quests`](../../../server/resources/viccs-quests/server/main.js):**
   - Removida a entrega automática da vassoura mais barata (`grantedBroom` / `starterBroom`) em `handlePortkeyUse` e `finalizeHogsmeadeArrival` na chegada via Chave de Portal à Estação de Hogsmeade. Mantidas as demais recompensas das missões (Galeões e Chave de Portal).

2. **`interactions` de `server/data/viccs-locations.json` no NPC Creator e nas Opções de Diálogo — [`viccs-quests`](../../../server/resources/viccs-quests/server/service.js), [`viccs-builder`](../../../server/resources/viccs-builder/server/dialogues.js):**
   - `applyCentralLocationsToQuestConfig` e `buildLocationInteractionsCatalog` (e fallback em `viccs-builder/server/catalogs.js`) passam a expor todas as chaves de `interactions` e `spawns` de `viccs-locations.json` (incluindo entradas personalizadas `interaction:<chave>` e `spawn:<chave>`, além de `ollivanders_stage`, `gringotts_counter`, `portkey_hogsmeade` e `shop:<id>`).
   - `normalizeDialogueInput`, `createDialogueService` (`onTriggerLocationBehavior`), `ui/studio/app.js` e `ui/dialogue/app.js` passam a permitir vincular e disparar qualquer comportamento de `viccs-locations.json` diretamente por uma **opção de diálogo** (`locationBehaviorId`).

3. **Rework do Mapa Mundial `M` (2D Medieval estilo GTA V) + Radar 2D na HUD + Blips automáticos de Missões — [`viccs-ui`](../../../server/resources/viccs-ui/client/main.js):**
   - **Substituição do Mapa 3D pelo Atlas 2D Cartográfico (`M`):** bloqueada a página nativa `'map'` em `DISABLED_NATIVE_MENU_PAGES` e interceptada a tecla `'m'` com `Game.setKeySwallowed('m', ...)` (liberada apenas no modo Staff `F10`), abrindo a interface interativa `viccs-ui/ui/worldmap/` com pan/zoom, busca, filtros por categoria, legenda estilo GTA V, rota/waypoint (clique direito) com cálculo de distância/azimute e teleporte restrito à Staff.
   - **Topografia fiel aos mapas originais:** ilustrações ortogonais 2D sem inventar locais em `ui/assets/maps/highlands-medieval.jpg` (Overland) e `ui/assets/maps/diagon-medieval.jpg` (Beco Diagonal), calibradas em `ui/worldmap/projection.js`, além de grade tática para masmorras, combinando marcos reais de `MapIcons.list()`, `viccs-locations.json`, `viccs-zones.json`, missões ativas e blips do F4.
   - **Blips automáticos de quests:** `buildQuestMapData` e `syncPlayerQuestBlip` em `viccs-quests` marcam automaticamente o alvo ativo da missão no mapa 2D, no radar e no `hmp-blips` (`UI_T_MiniMap_Waypoint`).
   - **Radar 2D Medieval na HUD:** `ui/hud/app.js` renderiza recorte ortogonal 2D do mapa medieval com blips, círculos de área, rota do waypoint e seta direcional em tempo real no canto inferior esquerdo.

4. **Nova aba "Blips do Mapa" no Painel F4 (Admin) — [`viccs-admin`](../../../server/resources/viccs-admin/server/blips-store.js):**
   - Criada a aba `Blips do Mapa` em `ui/panel/index.html`, `styles.css` e `app.js` com criação/edição/exclusão por coordenadas manuais, botão **"Usar Minha Posição Atual"** ou **"Usar Ponto da Mira"**, escolha de ícone, cor, raio de área em metros e visibilidade (`all`, `staff`, `house:*`).
   - Persistência em tabela MariaDB `viccs_map_blips` (`hmp-mysql` migration `viccs-admin-blips` v1) com fallback JSON atômico (`data/viccs-admin-blips.json`), sincronizando imediatamente com `viccs-ui` (`viccs:map:customBlipsUpdated`) e `hmp-blips` usando ícone seguro `UI_T_MiniMap_Waypoint`.

5. **Correção de glitches visuais em tela inteira (com Lumos, outros feitiços e parado) — [`logs/45`](../../../server/.agent/logs/45/ArcaneMP.log):**
   - Causas raiz identificadas nos logs e UI: (a) chamadas contínuas de `MapCapture.capture` a cada `1.8s` mesmo com o jogador parado (levando até `1042 ms`) e durante feitiços toggle mantidos acesos (`Lumos`, `Disillusionment`), interferindo na exposição/pós-processamento do Unreal; (b) uso de `backdrop-filter: blur(...)` em painéis CEF OSR sobre D3D12 com alterações frequentes de backbuffer.
   - `useMapCapture` agora vem desativado por padrão (`false` em `config/default.json`, `data/viccs-ui.json`, `data/viccs-ui.example.json` e `service.js`), e caso seja reativado manualmente só captura em movimento (`>= 450 cm`) e bloqueia enquanto `activeToggleSpells` / `hudSpells.activeSpell` estiver ativo. Todas as regras ativas de `backdrop-filter` nos overlays de `viccs-ui` e `viccs-admin` foram removidas.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Pastas `test/`, `tests/`, `node_modules/`, `.agent/`, `.packages/`, arquivos `*.test.js`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Pare o processo `ArcaneMPServer` na VPS e confirme que não há outra instância rodando na porta `27016`.
2. Envie `server.zip` (`27.621.015` bytes, SHA-256 `a447b37dbec1a7816567c1e86ea5673de61f43acc175be47488c9bc4faad60c8`) para a pasta pai de `server/` na VPS e extraia sobrescrevendo (`unzip -o server.zip`, preservando os arquivos secretos em `server/data/`).
3. Apague `server/.packages/` antes de iniciar o servidor para forçar a regeneração do `.fwpak` dos resources atualizados (`viccs-ui`, `viccs-admin`, `viccs-builder`, `viccs-quests`).
4. Inicie o servidor (o `viccs-admin` criará automaticamente a tabela `viccs_map_blips` no MariaDB caso o `hmp-mysql` esteja ativo) e valide em jogo: jornada em Hogsmeade sem entrega de vassoura, opções de diálogo disparando interações de `viccs-locations.json`, mapa 2D medieval na tecla `M` + radar na HUD, aba `Blips do Mapa` no `F4` e ausência de flashes/glitches com `Lumos` e parado.

