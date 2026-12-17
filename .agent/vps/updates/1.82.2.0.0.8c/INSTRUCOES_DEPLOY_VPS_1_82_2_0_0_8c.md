# Pacote Cumulativo VPS — `1.82.2.0.0.8c` (`ArcaneMP v1.18.2` · `FW 44.4.0`)

Atualização cumulativa de scripts, UI e configurações para servidor **ArcaneMP `v1.18.2` (`Framework 44.4.0`)** sobre a base `1.82.2.0.0.8a`/`1.82.2.0.0.8b`, empacotada em `server/` e `server.zip` (`696` arquivos de `server/data/`, `server/resources/` e `server/server.json`, validados com `badSlash=0`, `leaked=0`).

- **Arquivo ZIP:** [`server.zip`](server.zip) (`60.895.987` bytes)
- **SHA-256 (`server.zip`):** `496d2c9b9942bc8c195ce890b4cc6d31aea39aa4b96ae51dd4a6f1a3f9fd93ff`
- **Suíte de testes executada:** `217 / 217` aprovados em `11` arquivos `.test.js` (`0` falhas, `0` ignorados) + `node --check` em todos os arquivos JS editados + validação JSON (`63` arquivos em `data/` e `config/`) + `start-server.ps1 -CheckOnly` & `server-manager.ps1 -CheckOnly`.

---

## 1. Correções e Recursos Entregues na `1.82.2.0.0.8c`

1. **Correção de Espelhamento, Projeção 1:1 de Hogsmeade e Bússola Real (`projection.js`, `viccs-worldmaps.json`, `worldmaps.default.json`, `hud/app.js`):**
   - **Hogsmeade (`hogsmeade-medieval.jpg`):** substituída a caixa linear anterior (`bounds` com deslocamento leste na Estação e no leste da vila) por matriz afim calibrada 1:1 (`det > 0`, `worldWidthCm: 46309`, `worldHeightCm: 59261`), posicionando `TimothyTeasdale` (`u ≈ 0.782, v ≈ 0.760`) e o spawn da Estação de Hogsmeade (`u ≈ 0.796, v ≈ 0.774`) na borda oeste da plataforma junto aos trilhos — alinhado à visão 3D.
   - **Beco Diagonal (`diagon_alley`):** substituída a projeção antiga com `invertY: true` (`det < 0`, que invertia esquerda/direita das lojas e girava a seta no sentido contrário) por similaridade rígida conformal com `det > 0` (`worldWidthCm: 18069`, `worldHeightCm: 18069`), preservando rotação horária (`+90°` no jogo = `+90°` no mapa/radar) e o alinhamento de Gringotts (`u ≈ 0.726, v ≈ 0.273`), Olivaras e demais lojas.
   - **Bússola Superior da HUD (`hud/app.js` + `yawToCompassDeg`):** corrigido o offset de `-90°` que tratava `yaw = 0°` da UE4 (`+X`, Leste) como `N 0°`. Agora `N = -Y (0°)`, `L = +X (90°)`, `S = +Y (180°)` e `O = -X (270°)`, alinhando o texto e a fita da bússola ao Mapa Mundial e ao Minimapa (`cameraYaw = 27°` passa a exibir `SE 117°` em vez de `NE 27°`).

2. **Interface Coesa do Mapa Mundial (`M`) ao Selecionar Pontos e Marcar Rotas (`ui/worldmap/index.html`, `ui/worldmap/styles.css`, `ui/worldmap/app.js`):**
   - Movido `#wm-waypoint-pill` para o canto superior esquerdo do canvas (`.wm-viewport`), em formato de pílula compacta com `white-space: nowrap`, evitando a quebra vertical que comprimía a barra superior (`.wm-topbar`) em resoluções `1360x768`.
   - Movida a barra de dicas `.wm-footer-hints` para um rodapé próprio fora de `.wm-viewport`, eliminando sobreposições com `.wm-controls-bar` e `.wm-inspector`.
   - Redesenhado `#wm-inspector` em estilo compacto e sutil (`width: 286px`), com ações lado a lado (`Marcar Rota` e `Teleportar` para Staff) integradas à identidade visual escura/dourada sem expandir ou quebrar a HUD.

3. **Atalho `F5` para Empunhar / Guardar a Varinha + Badge na HUD (`viccs-ui` configs, `server/service.js`, `server/main.js`, `client/main.js`, `ui/hud/index.html`, `ui/hud/styles.css`, `ui/hud/app.js`):**
   - Escolhida a tecla **`F5`** (`100%` livre no Hogwarts Legacy padrão e nos scripts do servidor, evitando colisão com `X` = Magia Ancestral / Próximo Mapa) configurável via `hud.wandToggleKey` em `viccs-ui.json`, `viccs-ui.example.json` e `viccs-ui/config/default.json`.
   - O cliente registra o atalho `wand-equip-toggle` (`F5`) com debounce de `280ms`, alterna `LocalPlayer.wand.equip()` / `unequip()` e sincroniza de forma autoritativa via `Events.emitServer('viccs:ui:wand:toggle')` com `player.wand.equip()` / `unequip()` no servidor.
   - Adicionado `#hud-wand-key-hint` à `.hud-keys-line` seguindo o mesmo padrão visual (ícone `action-wand.svg`, `<kbd class="keycap" id="hud-wand-toggle-key">F5</kbd> Varinha`, tipografia `Cinzel`/`Spectral` e estado `.is-active` quando em mãos).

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

1. Pare o `ArcaneMPServer.exe` na VPS e certifique-se de que não há processo preso.
2. Extraia **`server.zip`** (`60.895.987` bytes) na pasta pai de `server/`, sobrescrevendo os arquivos em `server/data/`, `server/resources/` e `server/server.json`.
   - Confira que `server/data/viccs-worldmaps.json` e `server/data/viccs-ui.json` foram atualizados e seus arquivos privados (`hmp-mysql.json`, `viccs-core.json`, etc.) permaneceram preservados.
3. **Obrigatório:** apague a pasta **`server/.packages/`** antes de ligar o servidor para forçar a geração dos novos `.fwpak` de `viccs-ui`.
4. Suba o servidor (`Start_Server_VPS_Turbo.bat`) e valide em jogo:
   - Na **Estação de Hogsmeade**, o jogador aparece na borda correta da plataforma e a bússola superior corresponde exatamente à direção da câmera em mapa e minimapa (`L`/`SE` olhando para a estação, `N` olhando para o norte).
   - No **Mapa Mundial (`M`)**, selecionar um marco e marcar rota mantém cabeçalho, inspetor e rodapé sem quebras ou sobreposições em `1360x768`.
   - Pressionar **`F5`** empunha/guarda a varinha na mão do personagem e atualiza o estado e o atalho na HUD.

