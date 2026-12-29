# Histórico Completo de Bugs & Análise de Logs (`server/.agent/logs/0..67`)

> Registro consolidado a partir da análise delta dos grupos `0.log`..`12.log` e pastas `13`..`56` em [`server/.agent/logs/`](../../server/.agent/logs) (pastas `57`..`67` até `2026-12-29` presentes no disco e resumidas em `changelog.md` / `1.20.1.0.0.11i/README-DEPLOY.md`), cruzado com [`launcher/.agent/logs/user-logs/2026-12-08_13-55-19_log_068.log`](../../launcher/.agent/logs/user-logs/2026-12-08_13-55-19_log_068.log) e pacotes de deploy em [`.agent/vps/updates/`](../vps/updates).

---

## 1. Linha do Tempo de Versões do Runtime Observada nos Logs

| Período | Grupos de Logs | Cliente / Runtime ArcaneMP | Framework | Marcos & Pacotes VPS Associados |
| --- | --- | --- | --- | --- |
| `2026-11-25` a `2026-12-02` | `0.log`..`13` | `1.15.1` (`b8ce055`) → `1.16.0` (`3560457`) → `1.16.1` (`bbb81c5`) | `FW 44.1.1` → `44.1.6` | Fundação HMP `v0.12.0`, MariaDB/migrations, `viccs-core`/`ui`/`characters`/`sorting`, primeiros modais CEF |
| `2026-12-02` a `2026-12-04` | `14`..`21` | `1.16.2` (`c0ac650`) | `FW 44.2.0` | Jornada Inicial (`viccs-quests`), Grimório (`viccs-spells`), Vestes `viccs-characters`, Olho Mágico / Sentar 3D |
| `2026-12-04` a `2026-12-07` | `22`..`29` | `1.16.2` → `1.16.4` (`5eaede7`) | `FW 44.2.0` → `44.3.0` | `viccs-zones` (`1.64.1.0.0.6i..6n`), `viccs-builder` (`1.64.1.0.0.6o..6r`) e NoClip invisível |
| `2026-12-08` | `30`..`32` + `log_068` | `1.16.2` → `1.17.2` (`71f4f8f`) | `FW 44.3.0` | Pacotes `1.64.1.0.0.6s`, `1.72.2.0.0.7a..7c` (Mira Universal, Voo Livre no Builder, NPCs no Gizmo) + atualização de manifesto do Launcher |
| `2026-12-09` | `33`..`35` | `1.17.2` → `1.17.4` (`58b7f79`) | `FW 44.3.0` | Pacote `1.17.4.0.0.7a` (alinhamento OBB/Gizmo, `Quaternion.fromEuler`) e `1.17.4.0.0.7b` (nametags sem overlap, `Collider.create` em NPCs/props, `RMB` FreeCam 3D) |
| `2026-12-10` a `2026-12-12` | `36`..`49` | `1.17.4` (`58b7f79`) | `FW 44.3.0` | Pacotes `1.17.4.0.0.7c..7o_specs_update` (RLS/Masterlist, Create a Shop, Gringotes, Escudo Mágico, Inventário Grid Tarkov/DayZ, Atlas 4K/Radar, `AvatarPreview` 1:1, `interactAnim` e Tuning VPS) |
| `2026-12-14` a `2026-12-16` | `50`..`52` | `1.18.2` | `FW 44.4.0` | Pacotes `1.82.2.0.0.8a..8c` (`viccs-worldmaps.json`, fix radar 404/emblemas, NPCs no mapa/bússola, desespelhamento `det > 0`, bússola real e atalho `F5`) |
| `2026-12-20` | `53` | `1.19.3` (`db56011`) | `FW 45.2.0` | Pacote `1.19.3.0.0.9a` / Launcher `0.0.8.a` (voice chat `300/700/1500 cm` confirmado ao vivo; **crash crítico em `viccs-ui/server/main.js:1168`** corrigido em `c959534`) |
| `2026-12-21` | `54`–`56` | `1.19.3` (`db56011`) | `FW 45.2.0` | `54`: `hmp-loot v0.13.0` + `nativeAdoption` confirmados (`9c`, `9d`). `56`: `/voice` (`window.mafiahub`), `avatar:diag` cross-resource, `Pvp.getVitals` em `needs`/`ui`/`spells`, `Wiggenweld` e patch local `hmp-inventory` (`9e`) |
| `2026-12-28` a `2026-12-29` | `62`–`67` | `1.20.1` | `FW 46.0.0` | `62`: grimório/overflow/radial/safe-grid/equipamento 3D (`e5ecc53`); `63`: `Exports.import is not a function` em `viccs-classes` (`0a8027c`); `64`: brasão `Sem Casa` + cargos/profissões F4 (no working tree); `65`: `admin.school.manage` + scroll Blips (`34dcfaf`); `66`: Painel do Professor sem abrir via `Events.onClient` (`490e15f`); `67`: crosshair `mouse2` + `18` aulas do programa no Painel do Professor (`7330e55`) + âncora `#xh-anchor` (`e3adf04`) |

> [!NOTE]
> Os arquivos `ArcaneMP.log` e `hogwarts-mp.log` nas pastas `13`..`35` são **cumulativos** (append entre sessões). Por isso, a auditoria abaixo isola os **deltas novos de cada pasta** separando avisos constantes do host/HMP dos bugs reais de cada sessão.

---

## 2. Análise Detalhada por Grupo de Logs (`0` → `35`)

### Fase Inicial — `0.log` a `13` (`2026-11-25` → `2026-12-02`)
- **`0.log`..`4.log`, `6.log`, `7.log`, `9.log`, `10.log` (Sessões iniciais HMP `v0.12.0`):**
  - `[Server] Dropping client event 'hmp-progression:field-guide-save' from 4011: malformed JSON payload` e `[Lootable] Could not adopt Back_002_Common x1 ... NATIVE_DELTA_NOT_ALLOWED Gear requires a stable variation and one item per inventory row` (rejeição nativa de inventário/save do HL quando há variação instável ou payload inválido).
  - Avisos de manifesto nos primeiros boots (`viccs-ui` importando de `hmp-interact`, `hmp-inventory`, `hmp-emotes`, `hmp-characters`; `viccs-admin` importando de `hmp-pvp` sem declarar dependência no `package.json`), além de picos iniciais de tick em `hmp-ui:notify` (`2515 ms`) e `hmp-spawn` (`505 ms`).
- **`5.log` (MariaDB Offline / Cascata de Dependências):**
  - `[hmp-mysql] Error: could not connect to 127.0.0.1:3306/hogwartsmp` derrubou `27 de 34` resources em efeito dominó (`hmp-core` → `hmp-characters` → `viccs-*`).
  - **Lição:** Sem MySQL/MariaDB saudável no boot, quase toda a árvore de resources falha; `start-server.ps1` / `Accio_Server_Manager.bat` precisam garantir MariaDB ativo antes de subir o servidor.
- **`8.log` (Checksum de Migration Violado):**
  - `Error: migration viccs-sorting:1 was modified after it was applied` → `1 of 34 resources failed to start: viccs-sorting`.
  - **Lição:** `hmp-mysql` (`MySQL.migrate`) valida SHA/conteúdo das migrations já aplicadas; **nunca alterar uma migration existente já aplicada** — sempre criar nova migration incremental (`v2`, `v3`, ...).
- **`11.log` e `12.log` (Acúmulo `2026-11-25`..`2026-12-02`):**
  - Registraram `5.log`, `8.log` e em `2026-12-02 07:39:03` o erro `[Scripting] Failed to start resource viccs-spells: TypeError: Hmp.rateLimit.player is not a function` (`1 of 38 resources failed to start: viccs-spells`) por uso de assinatura incorreta da API `Hmp.rateLimit`.
- **`13` (`13/ArcaneMP.log` + `13/hogwarts-mp.log` — Saltos de Versão & Web/Creator Bugs):**
  - Falhas de download HTTP/túnel de `.fwpak` (`http://127.0.0.1:27015/files failed`, Cloudflare 404, `147.185.221.213:9051` timeout, `104.234.224.228:27115` HTTP 403), conflito de porta padrão `27015` resolvido migrando para `27016`.
  - `[Web/JS] Uncaught TypeError: window.ViccsOrnaments.attachCorners is not a function` (`viccs-ui/ui/book/app.js:27`).
  - `[viccs-admin] Event 'viccs:admin:feedback' handler error: TypeError: Cannot read properties of undefined (reading 'notify')`.
  - `[Client] Failed to parse event payload JSON: SyntaxError: Unterminated string in JSON at position 1924..1926` (truncamento/limite de payload JSON longo na ponte de eventos).
  - `[Launcher] This game build is not supported` / `[Networking] Build mismatch with server, disconnecting` (`1.15.1` → `1.16.0` → `1.16.1`).
  - `[Web] View 5..8: cannot derive origin from 'ui/index.html'` (`terms`, `letter`, `gringotts`) após mudança do ArcaneMP exigindo URLs `fw://resources/...`.
  - `[hmp-characters]` 3 `ReferenceError` seguidos ao confirmar criação (`DEFAULT_CREATOR_WARDROBE`, `applyCreatorWardrobe`, `sanitizeWardrobeSelection is not defined`) e `[viccs-quests] Cannot assign to read only property 'virtualWorld' of object`.

---

### Fase Quests, Magias & Onboarding — `14` a `21` (`2026-12-02` → `2026-12-04`, ArcaneMP `1.16.2` / `FW 44.2.0`)
- **`14` (`1.16.2` inicial):**
  - `[viccs-quests] Erro ao capturar controles de modal: Input is not defined` (API global no sandbox V8 é `Key`, não `Input`).
  - `[viccs-quests] Falha ao viajar para Beco Diagonal (Londres): Cannot assign to read only property 'virtualWorld'`.
  - `[MenuGate] ESC refused: PauseMenu=true blockers=[]` (ESC bloqueado quando menu nativo/estado assíncrono interferia com `PauseMenu`).
- **`15`:**
  - Introduzido carregamento/desmontagem do mapa customizado `/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap` (Beco Diagonal).
  - `[Gear] Gear request for player 4 failed: GEAR_SLOT_EMPTY` por tentativa de ler/equipar slot vazio.
- **`16` e `17`:**
  - `[Blips] icon 'shop' is not in the game's icon table` e `icon 'bank' is not in the game's icon table` → marcadores não desenhavam beacon até trocar para ícones nativos válidos do HL.
  - `[viccs-spells] Erro ao abrir painel de magias: Input is not defined`.
  - `[viccs-characters] gear.apply falhou para #4/#5: Nothing is equipped in that slot` (`GEAR_SLOT_EMPTY`).
- **`18`:**
  - `[Web/JS] [fw://resources/hmp-inventory/dist/index.html:495] Uncaught ReferenceError: ender is not defined` (typo `ender` em vez de `render`).
  - `[MapCapture] LoadMap mid-capture: dropping the camera` / `viccs_minimap failed: the level changed mid-capture` ao teletransportar/mudar de nível durante captura do minimapa.
  - `[UE4Reflection] Asset load failed: /Game/VFX/Niagara/AmbientFX/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local`.
  - `[viccs-quests] Erro na chegada a Hogsmeade: isFirstHogsmeadeArrival is not defined`.
- **`19` (`19/0`, `19/1`, inclusive `cef.log`):**
  - `19/0/cef.log`: `ERROR:cef\libcef\browser\native\menu_runner_views_aura.cc:34 Window handle is required for default OSR context menu` (botão direito em WebView CEF OSR tenta abrir menu de contexto nativo sem HWND — reforça necessidade de `e.preventDefault()` em `contextmenu` nos overlays).
  - `[DestinationTeleport] request 3 found no floor within 2000 cm after 20003 ms; letting the player go` (streaming de chão demorado no spawn).
  - `[viccs-quests] Failsafe do Olivaras acionado para player #4` e `[viccs-characters] Código ACCIO-5D8E97FD não pôde ser consumido: Identity accio-supabase:... already belongs to another account`.
- **`20` (`20/0`, `20/1`):**
  - Validação do fluxo completo do `viccs-quests` + `viccs-ui`: ritual de logout funcionando (`Reason: Você descansou e deixou Hogwarts com segurança`), além de recorrência de `MapCapture` mid-capture durante transições.
- **`21` (`21/client`, `21/server`):**
  - `[viccs-characters] Falha no onboarding pós-spawn #23: GEAR_SLOTS is not defined` (constante não importada no handler pós-spawn).
  - `[Inventory] Native additions keep coming back for player=5 (3 drops in 10 s): Moonstone@ResourceInventory` (jogo tentando readicionar itens nativos que o inventário server-side removia).

---

### Fase PolyZone Studio (`viccs-zones`) & Build Mode (`viccs-builder`) — `22` a `29` (`2026-12-04` → `2026-12-07`, `1.16.2` → `1.16.4` / `FW 44.3.0`)
- **`22` (`22/0`, `22/1` — transição `1.16.2` → `1.16.4`):**
  - `[Networking] Build mismatch with server, disconnecting` (`1.16.2` tentando conectar no servidor `1.16.4`).
  - `[viccs-characters] Falha na ponte Supabase: This operation was aborted` (timeout de rede na bridge).
  - `[Web/JS] Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true` em `viccs-ui/ui/hud/app.js`.
  - `[Web] Resource fw://resources/viccs-ui/ui/assets/hl/spells/*.png is missing` (ícones faltantes antes do catálogo de 41 PNGs consolidado) e `[UE4Reflection] Asset load failed: ABL_WandCastFail` / `VFX_P_BasicCast_Fizzle`.
- **`23` (`23/0`, `23/1`):**
  - `[UE4Reflection] Asset load failed` para variantes de `ABL_WandCast_*` (Revelio, LightCombo1/2, HeavyCombo1, AccioPage) quando o pacote Unreal não estava pré-carregado.
  - `[Anchor] release: no room at the exit ... stood up where the player was before the anchor` ao levantar de móveis no sistema de Sentar/Deitar 3D; introduzido `viccs-zones` no server/client (`23/1`).
- **`24` (`viccs-zones`):**
  - `[viccs-zones] Falha ao registrar nó 'viccs_zone_node_forbidden_forest_spider_hollow_moonstone_veins_forest_1..6' em hmp-interact: interaction id is invalid` → IDs ultrapassavam o limite de `64` caracteres do `hmp-interact` (corrigido encurtando para prefixo `vz_` `<= 64` chars).
  - `[viccs-zones] Erro em ação dashboard /poly (save-zone): Polígono 'hogsmead_trem_1' precisa de pelo menos 3 vértices.`
- **`25` (`viccs-zones`):**
  - `[WorldObject] rejected mesh path '/Game/Environment/Props/Moonstone_Cluster_Small'` → `WorldObject.create: model must be a '/Root/Dir/Name.Name' mesh path` (Blueprints/caminhos sem sufixo `.Name` rejeitados por `WorldObject`; corrigido no catálogo procedural `viccs-zones`).
  - Queda de sessão (`Connection to the server lost`) durante testes de spawn de aranhas + nós procedurais.
- **`26` e `27`:**
  - `26`: `[Client] Voice: microphone ... is not connected`, `[DownedProbe] ragdoll timeout: 2 exit(s) to ABL_ForcedOutOfRagdoll now need not-dead` (personagem entrando em ragdoll/morte após quedas).
  - `27`: Recorrência pontual de `DestinationTeleport request 3 found no floor within 2000 cm`. Testes do PolyZone Studio estabilizados em `1.64.1.0.0.6n`.
- **`28` (Deploy inicial `viccs-builder` — `1.64.1.0.0.6o/p` → corrigido em `6q`):**
  - **Bloqueio crítico de login (`20:10:23`):** `Failed to start resource viccs-builder: TypeError: Events.onServer is not a function` (`1 of 34 resources failed to start`) → cliente recusava conexão por API inexistente no client `viccs-builder` (`Events.onServer` + contrato antigo de `Web.on` / `Input.isKeyDown`).
  - **Cache/MIME CEF (`20:17:42`):** rajada de `Refused to apply style ... because its MIME type ('text/plain')` e `Resource fw://... is missing` durante estado inconsistente de cache local do cliente `MafiaHubIntegration/servers/4018502901`.
- **`29` (Teste `viccs-builder` + NoClip invisível → corrigido em `1.64.1.0.0.6r`):**
  - `[Web] Resource fw://resources/shared/gizmo-math.js is missing` (caminho relativo errado em página CEF, resolvido usando caminho explícito do resource no `package.json`).
  - `[DownedProbe] ragdoll timeout: 2 exit(s) to ABL_ForcedOutOfRagdoll`: jogador morrendo/caindo em ragdoll durante Voo Noclip do `viccs-builder` ao alternar para Gizmo/Painel porque `player.stateInfo` não existia no servidor (corrigido para `player.setInvulnerable` + `ViccsCore.noclip` + `LocalPlayer.stateInfo.setGodMode`).
  - Também observado no `6r`: ocultação do personagem em qualquer modo noclip com preservação de roupas, além de duplo spawn no `WorldObject` resolvido por `handleSignatures`.

---

### Fase Catálogo Visual, Mira Universal, Gizmo 3D & Upgrade `1.17.2` → `1.17.4` — `30` a `35` (`2026-12-08` → `2026-12-09`)
- **`30` (`1.16.2` → `1.17.2` + `1.64.1.0.0.6s`):**
  - Client `1.16.2` falhou conexão antes da atualização (`Could not connect to the server`), depois conectou em `1.17.2` (`71f4f8f`).
  - **`hogwarts-mp.log` (`09:23:31`):** `[viccs-core] Falha ao restaurar aparência pós-noclip (#4): extractGhostGearSlotsFromLook is not defined` ao sair do noclip sem roupa `Back` (`viccs-characters/server/handlers.js` usava a função sem importá-la de `./service`).
  - Feedback visual + captura anexada: jogador travado sem NoClip dentro do Gizmo, atalhos HUD (`1,2,3...`) inativos, mira incapaz de selecionar props nativos do mundo e pedido de catálogo estilo HL + lista oficial de NPCs (**entregues em `1.64.1.0.0.6s`**, incluindo `vc_world_level_overrides`).
- **Launcher (`launcher/.agent/logs/user-logs/2026-12-08_13-55-19_log_068.log`):**
  - Erro `[SYNC] SHA-256 divergente do pacote do cliente ArcaneMP` (`arcanemp-client-1.72.2.zip`: esperado `b006f474...`, obtido `51f4f54b...`) porque o ZIP na VPS foi substituído sem regenerar `launcher/manifest.json`. Posteriormente o manifesto foi atualizado até a versão atual **`1.17.4` (`f7cc170f...`)**.
- **`31` (Base `1.72.2.0.0.7a` → corrigida em `1.72.2.0.0.7b`):**
  - Voo Noclip do `/builder` prendia o personagem no mesmo ponto (`LocalPlayer.setPosition(flyPos)` a cada `16ms`) porque `Chat.isUIVisible()` retorna `true` permanentemente no ArcaneMP `1.17.2` mesmo com chat fechado, zerando as teclas `WASD`. Além disso, `Prop` ainda mostrava Gizmo residual em Modo Mira e alguns ícones do catálogo (`Horn A`, `Shrunken Head`) caíam em `hogwarts-crest.png` em vez do SVG da categoria.
- **`32` (Mira & Gizmo com NPCs → corrigido em `1.72.2.0.0.7c`):**
  - Na Mira 3D apontando para `Lojista de Usados` (`npc_45052`), `World.lineTrace` atravessava a cápsula do NPC e selecionava o piso atrás (`HW TrainStation Platform A`), impedindo abrir o Gizmo 3D no NPC. Corrigido com interseção raio × cápsula (`raySegmentClosestDistance`) + `hit.entity` + `transformNpc`/`commitNpc`.
- **`33` (`1.17.2` offline → upgrade `1.17.4`):**
  - Sessão em `2026-12-09 13:06` com `ArcaneMP_Join.log`: `[MainMenu] session with 45.146.81.41:27016 ended (Couldn't join): Could not connect to the server. [client 1.17.2 71f4f8f fw 44.3.0, server unknown]` durante a virada do servidor para `1.17.4` (manifesto do launcher atualizado na sequência).
- **`34 - Builder, Gizmo` (`1.17.4` → corrigido em `1.17.4.0.0.7a`):**
  - Client `1.17.4` (`58b7f79`) conectado; teste de `WorldObject` (`SM_Int_BCProps_Bucket_Water_001_W`) e **vídeos/imagens reportando:**
    - Bounding box e Gizmo 3D **soltos/deslocados** longe do asset/NPC selecionado;
    - Eixos invertidos/imprecisos e falha ao **rotacionar** NPCs e props (API `1.17.4` exige `Quaternion.fromEuler`, rejeitando `{ pitch, yaw, roll }`, e NPCs humanos precisavam respawn sincronizado ao concluir `commitNpc`).
- **`35 - Builder, Gizmo, Npcs, Assets, Props` (`1.17.4` + `TimothyTeasdale` → corrigido em `1.17.4.0.0.7b`):**
  - Sessão testando NPC `npc_49559` (`TimothyTeasdale` em `(399252, -489573, -85050)`), com **3 bugs visuais/funcionais comprovados em capturas:**
    1. **Overlap de nametags sobre qualquer HUD:** labels nativos ImGui (`Post::CharacterOverlays` via `opts.label`/`opts.name`) desenhavam nomes de NPCs por cima de todas as WebViews CEF (Painel F4, Ficha, Livro). Corrigido movendo nametags para `#hud-npc-nametags` em `viccs-ui/ui/hud/` + barramento global `viccs:ui:menuState`.
    2. **Sem colisão física em NPCs e props modificados/colocados:** jogadores atravessavam `Timothy Teasdale` e móveis. Corrigido via `viccs-builder/server/colliders.js` (`Collider.create` com bypass `setCollisionFor(player, false)` durante NoClip).
    3. **Voo Livre travado só em WASD ao selecionar prop/NPC:** evento `blur` no Chromium cancelava `cameraHold` quando `Web.focusView(..., false)` devolvia o foco ao jogo, impedindo girar a câmera segurando o Botão Direito (`RMB`). Corrigido removendo o cancelamento no `blur` e adicionando controle direto via `Camera.activate` + `Camera.getLookInput` + `Camera.setPose` + `Game.setKeySwallowed('mouse2', ...)`.

---

### Fase Lojas, Grid Inventory, Atlas 4K, `AvatarPreview` 1:1 & VPS Tuning — `36` a `49` (`2026-12-10` → `2026-12-12`, `1.17.4` / `FW 44.3.0`)
- **`36`..`41` (`1.17.4.0.0.7c` → `1.17.4.0.0.7h` — Shops, Grid Inventory, Needs, Tecla `I` & `consumeFx`):**
  - **`41` (`viccs-ui` / `viccs-needs` / `viccs-builder`):**
    - `ReferenceError: safeParse is not defined` em `viccs-ui/client/main.js` ao processar `consumeFx` (corrigido com `parseJsonSafe(raw, {})` + pré-load/retry em `playClientSfx`); `actionError` deixava slot fantasma em consumo pendente (`clearPendingConsumeState()`).
    - Pressionar **`I`** abria a `Mochila Arcanum` e simultaneamente o Field Guide nativo `Equipamento` (corrigido via `setInventoryKeySwallowed` / `Game.setKeySwallowed('i', next)`).
    - `viccs-builder` sem dependência explícita de `hmp-audio` perdia SFX nas lojas e diálogos (corrigido com `preferServerAudio: true` e fallback `ViccsUi.audioCue`).
  - **`38`..`40`:** loop contínuo de áudio `Nurturing_Brewing_CompleteBrewing_Play` e clipes inválidos em NPCs; ajuste de `hmp-inventory` (`DEFAULT_VIEW_URL`) para abrir diretamente a Grid UI Tarkov/DayZ (`viccs_inventory_layouts` v2).
- **`42`..`47` (`1.17.4.0.0.7i` → `1.17.4.0.0.7n` — Tecla `T`, TDZ Studio, `Lumos`, Beco Diagonal, `MapPawn`, Blips & `AvatarPreview`):**
  - **TDZ no Studio Builder (`logs/43` / `7j`):** leitura de `state` antes da declaração travava botões e abas do Studio; corrigido ordenando declarações no topo de `ui/studio/app.js`.
  - **Tecla `T` nativa & Interação NPC (`logs/44` / `7k`):** `T` abria o menu nativo de magias por cima das UIs (bloqueado); `interaction.interactAnim` e retorno limpo via `HL_NEUTRAL_TRANSITION_CLIP` eliminaram loop infinito pós-interação `F`/`ALT`.
  - **Glitches de `Lumos` & CEF (`logs/45` / `7l`):** `useMapCapture: true` e `backdrop-filter` causavam artefatos visuais durante `Lumos`; desativado `useMapCapture: false` e removido `backdrop-filter` em todas as UIs.
  - **Atlas 2D (`M`), `theme.css` MIME, Beco Diagonal, `MapPawn` & `viccs-admin-blips` (`logs/47` + `logs/49` / `7n`):**
    - `[Web/JS] ... Refused to apply style from 'fw://resources/viccs-ui/ui/theme.css' because its MIME type ('text/plain')...` → `worldmap` alinhado a `tokens.css` + `ornaments.js`.
    - Beco Diagonal (`Sil_LondonDungeon_DungeonMap`) abria `dungeon-parchment.jpg` e Estação de Hogsmeade caía em Hogwarts → corrigido priorizando `LocalPlayer.location().areaId` (`resolveEffectiveAreaId`) + geofence calibrado.
    - `[Human] local transform HELD, stand-in possessed ('MapPawn')` ao fechar o mapa → bloqueado retorno ao `MapPawn` nativo via `isCustomWorldMapActive` / `worldMapCloseGraceUntil`.
    - `[viccs-admin] Fallback JSON ativo para blips do mapa (migration 1 needs a name of at most 128 characters / contains an invalid statement)` → `blips-store.js` corrigido para `statements: [...]` com `name <= 128` chars.
    - **`AvatarPreview` Chaos Cloth:** `world.scale: 0.6` explodia vestes/cabelos no `ESC`; corrigido com `world: { scale: 1.0, depth: 120, margin: 16, isolate: true }`.
- **`48 - VPS SPECS` & `49 - Pré Otimização` (`1.17.4.0.0.7o_specs_update`):**
  - Inventário físico da VPS (`WIN-TVJFV24LUKT`: `3 vCPUs AMD Ryzen 9 7900X @ 4.69 GHz`, `4.424 MB` RAM, disco `VirtIO SCSI`) + diagnóstico de `hogwarts-mp.log` (`ReferenceError: Core is not defined` anterior já resolvido, aviso constante inofensivo `[hmp-loot] This server build has no Lootables builtin`, e `viccs-ui.json` com `showNativeMapIcons: true` ativo na VPS).
  - Resolvido via `runtime-tuning.ps1`, `Start_Server_VPS_Turbo.bat`, `[T]` MariaDB `my.ini` (`384M` InnoDB) e correção `showNativeMapIcons: false` em `server/data/viccs-ui.json`.

---

### Fase `ArcaneMP 1.18.2` (`FW 44.4.0`) — Atlas 1:1, Desespelhamento, Bússola & Varinha `F5` — `50` a `52` (`2026-12-14` → `2026-12-16`)
- **`50 - Mapa, Minimap, Radar, Bussola` (corrigido em `1.82.2.0.0.8b`):**
  - `[Web] Resource fw://resources/viccs-ui/ui/assets/maps/radar/*-radar.jpg is missing`: sufixo `-radar.jpg` inexistente em `projection.js` gerava 404 no minimapa/radar; corrigido apontando para os nomes reais em `ui/assets/maps/radar/*.jpg` + fallback 4K automático.
  - `[Web] Resource fw://resources/viccs-ui/ui/assets/houses/gryffindor.png is missing`: caminho corrigido para `ui/assets/emblemas/*.png`.
  - First Spawn no Beco Diagonal (`/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap`) ainda caía na categoria genérica `"Dungeon"`/`tactical_grid`; resolvido com `server/data/viccs-worldmaps.json`, `hideTacticalGrid: true` e desambiguação por `mapPath` → `matchBounds` → `dungeonFallbackMapId` (`diagon_alley`).
- **`51, HUD, Mapa espelhado` (corrigido em `1.82.2.0.0.8c`):**
  - Beco Diagonal usando `invertY: true` (`det < 0`) espelhava esquerda/direita das lojas e invertia o giro da seta; Hogsmeade sofria deslocamento na Estação; bússola exibia offset de `-90°` porque `yaw = 0°` da UE4 aponta para `+X` (Leste); e `#wm-waypoint-pill`/`.wm-footer-hints` quebravam a topbar em `1360x768`.
  - Resolvido com matriz afim 1:1 em Hogsmeade (`det > 0`, `worldWidthCm: 46309`, `worldHeightCm: 59261`), similaridade conformal no Beco Diagonal (`det > 0`, `worldWidthCm: 18069`), `yawToCompassDeg` (`N = -Y (0°)`, `L = +X (90°)`, `S = +Y (180°)`, `O = -X (270°)`), layout compacto do WorldMap e atalho configurável `F5` (`hud.wandToggleKey`) para empunhar/guardar a varinha.
- **`52` (Sessão live `1.18.2` pós-deploy):**
  - Confirmado boot estável de `viccs-builder` (`410 props no catálogo, 7 NPCs, 2 diálogos, 6 lojas persistidas`) com spawn no Beco Diagonal (`Sil_LondonDungeon_DungeonMap`) e Hogsmeade (`TimothyTeasdale`), e carregamentos limpos em `ui/logout/`.
  - Avisos menores observados (não-bloqueantes, monitorar em próximas iterações): `[Wand] Wand request for player 6 failed: WAND_REVERTED`, `[hmp-lib] [viccs-ui] Falha em notify: a connected player is required` em desconexão/transição, `[Inventory] Wolf_Byproduct@ResourceInventory` re-adicionado pelo jogo e `[Blips] tint: no icon render widget — falling back to the game's own icons`.

---

### Fase `ArcaneMP 1.19.3` (`FW 45.2.0`) — `53` (`2026-12-20`)
- **`53` (Sessão live VPS `45.146.81.41:27016` em `1.19.3 db56011 fw 45.2.0`):**
  - **Validado ao vivo:** boot de todos os resources (`HogwartsMP Server successfully started`), voice chat nos novos alcances (**`Sussurro 300cm, Normal 700cm, Grito 1500cm`**) e conexão `[client 1.19.3 db56011 fw 45.2.0, server 1.19.3 db56011 fw 45.2.0]`.
  - **BUG CRÍTICO ABERTO (`2026-12-20 17:53:30`):**
    - `[viccs-ui] Runtime error: [uncaughtException] ReferenceError: Core is not defined at persistAppliedGear (C:\server\resources\viccs-ui\server\main.js:1168:26)`.
    - **Causa confirmada no código:** `persistAppliedGear` em `server/resources/viccs-ui/server/main.js:1168` referencia `Core?.characters?.active?.(player)` sem `Core` definido/importado no escopo, disparando `errorBehavior: "stop"` e derrubando `viccs-ui` **e mais 9 resources dependentes** (`viccs-admin`, `viccs-builder`, `viccs-sorting`, `viccs-characters`, `viccs-quests`, `viccs-spells`, `viccs-needs`, `viccs-economy`, `viccs-zones`).
    - **Status:** resolvido em `c959534` (Leva 2, Frente H — `getOptApi('hmp-core')?.characters?.active?.(player)` + callbacks protegidos) e validado em `nameplate-audio-core.test.js` (`280/280` testes verdes).
  - **Avisos não-bloqueantes observados:** `Asset load failed` em cliente (`ABL_WandCastFail`, `VFX_P_BasicCast_Fizzle`, `ABL_WandCast_HeavyCombo1`, `ABL_WandFlourish_Expelliarmus`, `ABL_WandCast_Stealth`) e drops nativos (`BroomDarkWizard1@BroomStorage`, `Wolf_Byproduct@ResourceInventory`, `Moonstone@ResourceInventory`).
- **`54` (Reteste solo `2026-12-21`, cliente `14:04–14:29` Bahia / servidor `09:03–09:29` VPS):**
  - **Confirmado ao vivo:** `hmp-loot v0.13.0` subiu limpo (`Loot ready: 0 lootable(s)...`, zero `"no Lootables builtin"`); `nativeAdoptionBridge` adotou `BroomDarkWizard1@BroomStorage` (`10210`) e `Moonstone@ResourceInventory` (`10256`, `10259`) sem `Dropping unadopted native addition(s)`.
  - **Bugs identificados e corrigidos na Leva 4/5 (`449f97c..4205852`, pacote `1.19.3.0.0.9c`):**
    1. `creator exit ... errors=1` (`10201`): `player.setVisible(null)` → `player.setVisible(true)` com log por etapa (`23661c6`).
    2. `ABL_WandCast_Casual_AccioPage` (`ArcaneMP.log:47498`): trocado para `ABL_WandCast` (`efff554`).
    3. `wand unequip was undone by the game within 60 ticks` (`ArcaneMP.log:47499-47503, 48631-48638`) + `WAND_REVERTED` (`10229-10230`): duplo `unequip()` eliminado com `clientApplied: true`, single-flight/buffer/backoff `1800ms` (`efff554`, `8d60d45`).
    4. `ESC refused: PauseMenu=true` (7x: `47497, 47714, 47720, 48546, 48585, 48593, 48642`): `Game.setPauseMenuEnabled(false)` com Mapa 2D ativo + guarda em `ensureNativeMapUnlocked()` (`8d60d45`).
    5. Venda NPC (`shops.js` `entry.amount`/`tx.totalPrice`, `449f97c`), swap `ActiveBroom`/`BroomStorage` (`249c7f4`), `ActiveBroom` adoption (`70b8196`), trava seletor varinha pós-Olivaras (`4205852`), `AvatarPreview` (`8d60d45`) e picker `ui/height/*` (`23661c6`).

---

## 3. Antipadrões Recorrentes (Checklist Anti-Regressão)

1. **Migrations Imutáveis & Formato `hmp-mysql`:** Nunca editar migrations já aplicadas (`logs/8`); usar sempre `statements: [...]` e `name <= 128` chars (`logs/47`/`49`), criando versões incrementais (`v2`, `v3`...).
2. **APIs do Sandbox ArcaneMP (`Client` V8):**
   - Teclado é `Key` (`Key.isDown`, `Key.on`), **não** `Input` (`logs/14`, `logs/16`, `logs/17`, `logs/28`).
   - Eventos de rede usam `Events.on(...)` (`Events.onServer` não existe — `logs/28`).
   - CEF WebViews exigem URL completa `fw://resources/<resource>/...` (`logs/13`, `logs/29`), `tokens.css` + `ornaments.js` (nunca `backdrop-filter` — `logs/45`), `ViccsOrnaments.enhanceSelects()` em `<select>`, e `e.preventDefault()` no `contextmenu` (`logs/19/cef.log`).
   - Na `1.17.2+`, `Chat.isUIVisible()` permanece `true` com chat fechado (`logs/31`); verificar apenas estado real de digitação.
   - Na `1.17.4`, `Entity.rotation` requer `Quaternion.fromEuler(...)` (`logs/34`), `AvatarPreview` requer `world.scale: 1.0` (`logs/47`/`7n`), e teclas nativas conflitantes (`I`, `T`) devem ser bloqueadas com `Game.setKeySwallowed(...)`.
3. **Nomes, IDs, Áreas e Paths do HL:**
   - `hmp-interact` exige IDs `<= 64` caracteres (`logs/24`).
   - `WorldObject.create` exige `/Root/Dir/Asset.Asset` válido (`logs/25`).
   - Blips exigem nomes da tabela nativa do HL (`shop`/`bank` não existem — `logs/16`, `logs/17`, `logs/19`) ou medalhões próprios em `viccs-ui/ui/assets/maps/blips/`.
   - Sempre priorizar `LocalPlayer.location().areaId` antes da geofence em mapas customizados como Beco Diagonal (`logs/47`, `logs/50`) e manter `hideTacticalGrid: true` via `viccs-worldmaps.json`.
   - Projeções 2D (`projection.js`) DEVEM manter determinante positivo (`det > 0`) — nunca usar `invertY: true` que espelha ruas e inverte giro da seta; na bússola (`yawToCompassDeg`), respeitar `yaw = 0° = +X (Leste)` e `N = -Y (0°)` (`logs/51`).
   - Tiles de radar usam `ui/assets/maps/radar/<nome>.jpg` (sem sufixo `-radar`) e emblemas de casas usam `ui/assets/emblemas/*.png` (nunca `ui/assets/houses/`) (`logs/50`).
4. **Concorrência de Render & HUD:**
   - Manter `useMapCapture: false` quando usando Atlas 2D (`logs/45`) ou pausar `MapCapture.capture` durante teleporte/spawn (`logs/18`, `logs/20`, `logs/22`, `logs/27`), e bloquear retorno ao `MapPawn` 3D ao fechar o mapa `M` (`logs/47`).
   - Usar `willReadFrequently: true` em canvases com `getImageData` frequente (`logs/22`..`logs/29`).
   - Nunca passar `opts.label`/`opts.name` em NPCs se o projeto usa modais CEF em tela cheia — `Post::CharacterOverlays` desenha acima do CEF (`logs/35`).
5. **Deploy, Hardware VPS & Manifesto:**
   - Atualizar sempre `launcher/manifest.json` após trocar `.zip` de cliente na VPS (`log_068`), excluir `server/.packages/` após extrair `server.zip`, e rodar `Start_Server_VPS_Turbo.bat` / `[T]` (`runtime-tuning.ps1`) para respeitar o teto de RAM/vCPUs da VPS (`logs/48`).

