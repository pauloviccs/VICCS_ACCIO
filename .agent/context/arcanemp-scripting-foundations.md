# ArcaneMP 1.20.1 local / 1.20.0 live (FW 46.0.0) & HMP Foundations v0.12.0 — Mapa de Scripting

> Referência técnica baseada na documentação oficial do **ArcaneMP** (`https://docs.arcane.mp`), nos 30 resources base instalados em `server/resources/hmp-*` (`29` em `0.12.0` incl. patch local `hmp-inventory` + `hmp-loot 0.13.0`) e nos binários locais `ArcaneMP 1.20.1 (FW 46.0.0)` (`1.20.0` live na VPS; sync `2026-12-28`).
> **Princípio VICCS:** Os scripts base `hmp-*` são o ponto de partida e aprendizado; os resources `viccs-*` devem **consumir, estender e expandir** essas APIs sem duplicar tabelas ou competir com o estado nativo.

---

## 1. Primitivas Reais do Runtime ArcaneMP (`1.20.1` local / `1.20.0` live · Framework `46.0.0`)

### Manifesto (`package.json`)

Baseado nos manifests reais em `server/resources/hmp-*/package.json`:

```json
{
  "name": "viccs-exemplo",
  "version": "1.0.0",
  "author": "VICCS Team",
  "description": "Descrição do resource",
  "mafiahub": {
    "serverScripts": ["server/main.js"],
    "clientScripts": ["client/main.js"],
    "files": ["client/main.js", "ui/**/*"],
    "exports": ["apiName"],
    "resourceDependencies": [
      { "name": "hmp-lib", "version": "0.12.0" },
      { "name": "hmp-core", "version": "0.12.0" }
    ],
    "errorBehavior": "stop",
    "priority": 20
  }
}
```

* `serverScripts`: executados no runtime **Node.js** do servidor.
* `clientScripts`: enviados e executados no runtime **V8 sandboxed** do cliente (precisam também estar listados em `files` ou acessíveis ao empacotamento quando aplicável).
* `files`: assets estáticos entregues ao cliente (HTML/CSS/JS de WebViews CEF, fontes, ícones `.png` de magias, etc.).
* `exports` + `Exports.register(name, value)`: publica namespaces/funções para outros resources.
* `Imports.get("<resource>")`: importa os exports registrados de outro resource já carregado.

### Globals e APIs Observadas nos Resources Base

* **Server-side:**
  * `Events.on(event, handler)` / `Events.onClient(event, (player, payload) => ...)` / `Events.emit(...)`: barramento de eventos (`resourceStart`, `resourceStop`, `playerConnecting`, `playerConnect`, `playerDisconnect`, `playerFastTravelComplete`, `playerTeleportComplete`, `chatCommand`, eventos `hmp:*` e eventos customizados `viccs:*`).
  * `Exports.register(name, api)` e `Imports.get(resourceName)`.
  * `PlayerManager.getById(id)` e `PlayerManager.getAll()`: resolução e listagem de jogadores conectados (**nota:** `PlayerManager.byId` não existe no runtime).
  * `ExecutionEnvironment`: versão do mod/host (ex.: `ExecutionEnvironment.modVersion`).
  * APIs nativas do host consumidas pelos módulos base e verificadas nos binários: `player.house`, `player.connected` (booleano no handle `Player`), `player.commonRooms`, `player.setFastTravelUnlocked(id, true)` / `player.fastTravel(destinationId)` (ex.: `FT_HW_GreatHall`), `player.inventory.patch(ops, {}, cb)` (aceita apenas `give`, `remove` e `move` — **nunca `equip`**), `player.gear.equip(itemId, { variation }, cb)`, `player.sendChat(...)`, `player.kick(...)`, `Spells.define(...)` e `Storage` (key/value nativo), entre outras descritas em `server/resources/hmp-*/types.d.ts`.
* **Client-side (V8 + CEF):**
  * `Web`: `createView`, `focusView`, `hideView`, `destroyView`, `emit` (painéis HTML/CSS/JS sobre o jogo).
  * `Events` (`Events.emitServer(...)`, `Events.on(...)`), `Game`, `Imports`, `Exports`, `Creator`, `CreatorPreview`, `Portrait`.
  * Controle de inputs e atalhos seguros via `Imports.get("hmp-lib").input`: `shortcuts.register` invoca `handler(physicalKey, state)` recebendo **duas strings** (ex.: `'alt'`/`'lalt'`, `'down'`/`'up'`), e não um objeto `{ state }`.

---

## 2. Inventário Completo do HMP Foundations `v0.12.0` (`server/resources/`)

| Resource | Priority | Exports Registrados | Papel & Como Expandir com `viccs-*` |
| :--- | :---: | :--- | :--- |
| `hmp-mysql` | `-1000` | `query`, `prepare`, `single`, `scalar`, `insert`, `update`, `transaction`, `migrate`, `ready`, `status` | Pool MySQL/MariaDB + `MySQL.migrate("viccs-...", [...])` com lock e `hmp_schema_migrations`. |
| `hmp-lib` | `-900` | `text`, `number`, `position`, `validation`, `rateLimit`, `locale`, `logger`, `input`, `config`, `player`, `command` | Utilitários padrão: logger `[viccs-*]`, rate limiter, validação, carregamento de config JSON e parsing de comandos/alvos. |
| `hmp-audio` | `-875` | `sounds`, `catalog`, `banks`, `dialogue`, `status` | Playback de áudio via Wwise e catálogo de efeitos sonoros/diálogos. |
| `hmp-ui` | `-850` | `notify`, `alert`, `input`, `context`, `progress`, `close`, `status` | Primitivas UI estilo `ox_lib` (notificações, diálogos, menus de contexto, barras de progresso) + base para painéis CEF customizados em `viccs-ui`. |
| `hmp-core` | `-800` | `status`, `identity`, `accounts`, `sessions`, `characters`, `groups`, `metadata`, `tickets` | Espinha dorsal de contas, sessões, personagens, grupos (`hmp_account_groups`/`hmp_character_groups`), metadata JSON e **Join Tickets** (`hogwartsmp://host:port?ticket=...`) para ponte com o website. |
| `hmp-pvp` | `-790` | `policy`, `mode`, `vitals`, `status` | Política PvP e vitais; ponto de partida para `viccs-combat`. |
| `hmp-houses` | `-750` | `membership`, `points`, `commonRooms`, `status` | Casa do personagem (`player.house`), projeção de grupo `house:*`, acesso a salas comunais (`player.commonRooms`) e ledger auditado da Taça das Casas. |
| `hmp-inventory` | `-725` | `items`, `inventory`, `containers`, `transfers`, `native`, `ui`, `status` | Inventário persistente, containers, transferências atômicas e 1.848 definições nativas (`hmp_inventory_native`). |
| `hmp-characters` | `-700` | `ui`, `appearance` | Seletor/criador headless (`Creator`/`CreatorPreview`/`Portrait`), aparência JSON, dormitório Witch/Wizard e transmog. |
| `hmp-spawn` | `-600` | `locations`, `ui`, `spawn`, `status` | Pontos de spawn e persistência de localização. |
| `hmp-blips` | `-475` | `markers`, `players`, `waypoints`, `status` | Marcadores de mapa/minimapa e waypoints dinâmicos. |
| `hmp-banking` | `-450` | `accounts`, `organizations`, `currencies`, `transactions`, `cash`, `providers`, `ui`, `status` | Contas bancárias, organizações, moedas e transações; base ideal para **Gringotts** (Galeões, Sicles e Knuts) em `viccs-economy`. |
| `hmp-interact` | `-450` | `register`, `unregister`, `get`, `list`, `trigger`, `sync`, `setEnabled`, `status` | Zonas e prompts de interação 3D; base para NPCs, aulas, caldeirões, portas e quests. |
| `hmp-activities` | `-440` | `definitions`, `sessions`, `invitations`, `status` | Sessões de atividades e convites em grupo (base para aulas, clubes e eventos). |
| `hmp-doors` | `-425` | `policy`, `grants`, `status` | Políticas e permissões de acesso em portas do castelo. |
| `hmp-world` | `-420` | `environment`, `policy`, `status` | Controle autoritativo de ambiente, clima e tempo (`viccs-world`). |
| `hmp-express` | `-418` | `train`, `status` | Lógica do Expresso de Hogwarts; conectável com o Bilhete de Embarque da plataforma web. |
| `hmp-worldstate` | `-415` | `state`, `systems`, `breakables`, `status` | Estado persistente do mundo e objetos destrutíveis. |
| `hmp-loot` | `-412` | `lootables`, `status` | Baús/itens coletáveis no mundo com persistência em `hmp_loot_takes`. |
| `hmp-beasts` | `-411` | `bag`, `menu`, `status` | Bolsa e menu base de criaturas mágicas (`viccs-beasts`). |
| `hmp-emotes` | `-410` | `emotes`, `aliases`, `favorites`, `ui`, `activities`, `status` | Animações, aliases e favoritos sociais (`viccs-social`). |
| `hmp-npcs` | `-410` | `catalog`, `spawn`, `destroy`, `clear`, `get`, `list`, `status`, `movement`, `setVirtualWorld` | Spawn, movimento e virtual worlds de NPCs (`viccs-npc`). |
| `hmp-shops` | `-400` | `shops`, `currencies`, `transactions`, `stock`, `status` | Lojas, moedas e estoque persistente. |
| `hmp-progression` | `-395` | `progression`, `talents`, `flooFlames`, `status` | Talentos, Chamas de Flu e progressão nativa (`viccs-classes`). |
| `hmp-spells` | `-390` | `catalog`, `policy`, `rules`, `providers`, `definitions`, `grants`, `lessons`, `loadouts`, `status`, ... | Desbloqueios, regras por grupo, **definições customizadas (`Spells.define`)**, lições de traçado e loadouts (`viccs-spells`). |
| `hmp-duels` | `-380` | `challenge`, `accept`, `decline`, `cancel`, `forfeit`, `status` | Fluxo formal de desafio/duelo (`viccs-combat`). |
| `hmp-jobs` | `-350` | `jobs`, `employment`, `duty`, `permissions`, `payroll`, `ui`, `audit`, `status` | Empregos, serviço (`duty`), folha de pagamento e permissões (ex.: Aurores, Professores, Ministério). |
| `hmp-business` | `-325` | `businesses`, `shops`, `offers`, `stock`, `books`, `ui`, `audit`, `status` | Negócios geridos por jogadores (Hogsmeade / Beco Diagonal). |
| `hmp-admin` | `-300` | `permissions`, `players`, `actions`, `moderation`, `audit`, `noclip`, `ui`, `status` | Moderação, bans, warnings, noclip e auditoria (`viccs-admin`). |
| `hmp-webhooks` | `-250` | `send`, `status` | Envio de webhooks server-side do servidor de jogo para o Discord. |

---

## 3. Eventos de Ciclo de Vida Já Emitidos pelo Foundations

Ao criar novos scripts `viccs-*`, conecte-se diretamente aos eventos existentes em vez de recriar hooks paralelos:

* **`hmp-core`:** `hmp:session:ready`, `hmp:session:ended`, `hmp:character:created`, `hmp:character:loading`, `hmp:character:loaded`, `hmp:character:unloading`, `hmp:character:unloaded`, `hmp:character:deleted`, `hmp:groups:changed`, `hmp:metadata:changed`.
* **`hmp-characters`:** `hmp:character:may-switch` (permite bloquear troca de personagem em combate/custódia via `payload.allow = false`), `hmp:character:selected`.
* **Contratos completos:** sempre consultar `server/resources/hmp-<nome>/types.d.ts` e `README.md` antes de implementar um novo `viccs-<nome>`.

---

## 4. APIs Verificadas de UI 3D, Avatar, Câmera e Substituição (`docs.arcane.mp`)

Referência extraída diretamente de `https://docs.arcane.mp/guides/` e `https://docs.arcane.mp/reference/`:

### 4.1 `AvatarPreview` (Personagem 3D Vivo dentro de WebView CEF)

* **O que faz:** Renderiza uma cópia viva do próprio personagem (`subject: "self"`) em frente a uma placa *camera-locked* dentro de um retângulo transparente da página CEF.
* **Métodos:** `AvatarPreview.create(options): number`, `AvatarPreview.update(id, partialOptions): boolean`, `AvatarPreview.play(id, clipPath, loop?): boolean`, `AvatarPreview.state(id): AvatarPreviewState`, `AvatarPreview.destroy(id): boolean`.
* **Opções principais (`AvatarPreviewOptions`):**
  * `anchor`: `{ view, rect: { x, y, w, h, visible } }` (em CSS pixels relativos à view via `getBoundingClientRect()`) ou `{ screen: { x, y, w, h } }`.
  * `camera`: `{ framing: "full" | "body" | "head", yaw }` (`yaw` default `-15`, gira o personagem em tempo real).
  * `backdrop`: `{ color, gradient, match: true }` ou `"none"`. Com `match: true`, o jogo calibra o fundo do mundo à cor CSS e dispara `amp:hole:cover` (`detail.cover`) enquanto converge.
  * `light`: `{ rig: "studio" | "none", scale }` | `world`: `{ scale, depth, margin, isolate }`.
* **Restrições críticas:**
  1. **1 figura por cliente:** criar um novo `AvatarPreview` (ou ativar `LocalPlayer.emotePreview({ show: true })`) toma o lugar do anterior.
  2. **Sem animação no `#hole`:** o modelo 3D renderiza 1–2 frames atrás do CEF; manter `visible: false` durante animações de abertura/deslizamento do modal e reportar `rect` somente após estabilizar.
  3. **Hardware / WebView sem GPU:** o guia oficial `web-views` alerta que WebViews renderizam **sem GPU** (*"Pages render without the GPU, so leave heavy animation and WebGL out"*). Nunca usar Three.js pesado para itens in-game; usar `AvatarPreview`, `Portrait`, `LocalPlayer.equipProp`/`wand` ou CSS 2.5D com ícones nativos.

### 4.2 `Creator` & `CreatorPreview` (Criador de Personagem Full-Viewport)

* **`Creator`:** `getCapabilities()`, `begin({ preserveCurrent })`, `getSchema()`, `getState()`, `applyPatch(patch)`, `setVoice({ tone, pitch })`, `previewVoice()`, `setName(first, last)`, `importLook(look)`, `exportLook()`, `commit()`, `cancel()`, `isActive()`.
* **`CreatorPreview`:** `setCamera({ dist, height, pitch, fov, shift })` (`shift` desloca o avatar lateralmente para abrir espaço a painéis sem cobrir o personagem), `rotate(deltaYaw)`, `freeze(frozen?)`, `playIdle(abilityClassPath, channel?)`, `restoreCamera()`.

### 4.3 `Portrait`, `LocalPlayer` (Gear, Varinha, Emotes, Props) & `Player` (Server)

* **`Portrait`:** `capture({ subjectId, look, transmog, framing: "face"|"bust"|"waist"|"body", pose, size, matte })`, `busy()`, `result()`, `lastImage(maxBytes?)`, `tune({ fov, rigScale, keyScale, fillScale, rimScale, backdropColor, backdropGradient, isolate, ... })`.
* **`LocalPlayer` (Client):**
  * `gearSlots()`, `equippedGear()`, `availableGear(slot)`, `gearStats(itemId, variation)`, `gameplayStat(name, field?)`, `identifyGear()`, `unidentifiedGearCount()`.
  * `wand`: `isEquipped()`, `equip()`, `unequip()`, `style()`, `styles()` (1.034 estilos `DT_CustomWandStyle`), `setStyle(style)`.
  * `emotePreview({ clip, emote, loop, show, tune })` (cópia local para menu de emotes), `playClip()`, `playAbility()`, `startActivity()`, `finishActivity()`.
  * `equipProp(path, socket?)`, `setPropOffset(...)`, `clearProp()`, `setVisibility(bool)`, `stopPlayerInput()`, `restorePlayerInput()`.
* **`Player` (Server):** `player.gear` (`slots()`, `equipped()`, `available(slot)`, `equip()`, `unequip()`, `apply(changes, cb)`), `player.wand` (`style()`, `styles()`, `setStyle(style, cb)`, `equip()`, `unequip()`), `player.house`, `player.gender`, `player.setScale()`, `player.equipProp()`.

### 4.4 `Camera`, `Hud`, `Game`, `Minimap`, `MapCapture`, `MapIcons` & `Spells`

* **`Camera`:** `capture()`, `activate(view, transition?)`, `setPose()`, `animateTo()`, `playPath(keyframes, { loop, pingPong })`, `orbit(target, { radius, height, speed })`, `lookAt(target, track?)`, `clearLookAt()`, `fade({ from, to, duration, hold, color, fadeAudio })`, `stopFade()`, `setLens({ fov, focalLength, aperture })`, `setPostProcess(key, layer)`, `setDistanceScale()`, `setFirstPerson()`, `setFovOffset()`, `getLookInput()`, `worldToScreen()`, `screenToRay()` (`1.16.0+`), `restore(transition?)`. *Sempre restaurar em `resourceStop` quando `Camera.active` pertencer ao resource.*
* **`Hud` & `Game`:** `Hud.groups()`, `Hud.hideGroup(g)`, `Hud.showGroup(g)` (empilha por dono e restaura ao desconectar; preferível a `Hud.setVisible`), `Hud.showPrompt(key, label, x, y, z)`; `Game.setPauseMenuEnabled(bool)`, `Game.setMenuPageEnabled(page, bool)` (`"inventory"`, `"gear"`, `"talents"`, `"quests"`, `"map"`, `"mail"`, `"collections"`, `"challenges"`, `"settings"`), `Game.setActionScreenEnabled(bool)`, `Game.setToolWheelEnabled(bool)`.
* **`Spells` (Client):** `Spells.currentLoadout()`, `Spells.loadout(index)` + eventos `spellLoadoutChanged`, `spellCast`, `spellStopped`.
* **Minimap, MapCapture, MapIcons, Billboards & Shapes:** leitura do andar/mapa atual (`Minimap.state()`, `floorAt(z)`), captura ortográfica top-down (`MapCapture.capture()` / `lastImage()`), ocultação/renomeação de ícones nativos (`MapIcons.setHidden`, `setLabel`), **`Billboards`** (`create`/`update`/`get`/`destroy`/`destroyAll`/`keys`) para texturas de imagem/CEF em materiais de entidades e **`Shapes`** (`ring`/`sphere`/`box`/`cylinder`/`polygon`/`line`) no espaço 3D.

### 4.5 Contratos Nativos de Substituição de UI no HMP Foundations

* **`hmp-inventory` (`hmp.inventory.ui/v1`):** substituível sem fork via `server/data/hmp-inventory.json` (`"ui": { "url": "fw://resources/..." }`).
* **`hmp-emotes` (`hmp.emotes.ui/v1`):** substituível sem fork via `server/data/hmp-emotes.json` (`"ui": { "url": "fw://resources/..." }`).
* **`hmp-ui`:** `hmp-ui` serializa notificações, alerts, inputs e menus de contexto; `Web.createView` aceita `x`, `y`, `width`, `height`, `zIndex`, `visible`, `focus` e é transparente por padrão.

---

## 5. Mudanças, Breaking Changes e Correções (`ArcaneMP v1.16.0 – v1.16.2`)

Baseado nos patch notes oficiais (`v1.16.0` → `v1.16.2`, Framework `44.2.0`) para o patch de dezembro de 2026 de *Hogwarts Legacy* (`1.0.2206568` — Steam & Epic Games Store):

### 5.1 Breaking Changes (Obrigatório Respeitar)

1. **`World.suppressLoot` e `World.lootSuppressed` removidos (`v1.16.0+`):** usar o evento de cliente **`worldLootRequest`** para recusar saques (baús, bolsas, pilhas de Nuques, pedras da lua). No `hmp-loot`, manter `suppressGameLoot.chests: false` e `suppressGameLoot.pouches: false` em `server/data/hmp-loot.json`.
2. **Chamadas debug com prefixo `_`:** chamadas exclusivas de depuração em `Blips`, `Races`, `Portrait`, `Spells` e `World` agora começam com underscore (ex.: `Blips._setHud`). Nunca usá-las em scripts de produção.

### 5.2 Novas APIs e Recursos (`v1.16.0+`)

* **Props & Cosméticos:** até **`6` props simultâneos** por jogador (escala e materiais próprios) + slots cosméticos extras sobre trajes.
* **Assentos (`seats`) & Salas Comunais:** jogadores sentam nativamente em cadeiras/bancos/sofás/poltronas (`F` para levantar; conjuração bloqueada enquanto sentado); portas comuns e entradas das salas comunais mantêm estado aberto/fechado sincronizado entre jogadores (`v1.16.2` corrigiu a dessincronização de portas).
* **Magias, Voz & Controle:** `playerSpellCast` expõe o alvo da conjuração; feitiços bloqueados pelo servidor reproduzem som e animação nativos de falha; suporte a encantamentos por voz via microfone no client script; bloqueio de conjuração, mira e teclas nativas; ataques nativos de forma animal.
* **Áudio, Câmera & Mundo:** `Audio.setMutedEvents` (silenciar sons nativos pelo nome); `Camera.worldToScreen` e `Camera.screenToRay`; marcadores do servidor aparecem nos mapas *Overland*, Castelo e Hogsmeade com rótulos; controle de estações da Sala Precisa (vasos, poções, Tear Encantado).
* **NPCs & Loot:** `NPC.create` aceita inimigos modificados (*modded*) e *kill loot* aceita itens modificados; recurso `roles` com hierarquias/poderes e APIs nativas de moderação.

### 5.3 Performance, Render & Correções (`v1.16.0 – v1.16.2`)

* **Multidões & Streaming:** Skin Cache padrão de **`1 GB`**, render de outros jogadores a **`200 m`** (NPCs e objetos permanecem a **`500 m`**), cache de proximidade de **`45 s`** e ocultação de jogadores até suas roupas carregarem.
* **UI / Frame Generation:** chat e menus CEF funcionam com **DLSS/FSR Frame Generation** sem flickering.
* **Correções `v1.16.2`:** fim do afundamento (`~60 cm`) em saltos, escaladas, escadas e nado; janela de `4 s` para troca de LOD animado em multidões; colisão pós-respawn/forma animal; escala de vassouras pequenas (ex.: dragão); correções de crash na Steam, shaders, desconexão durante startup, troca de mapa e scripts com objetos removidos; GPU/VRAM dump nos crash reports e logs mais enxutos.

### 5.4 Invariantes Verificados na `ArcaneMPClient.dll` (`1.16.2`)

* **`Web.focusView(viewId, focus?)`:** controla captura de teclado/mouse (`focus` default `true`). Overlays que permanecem visíveis (`viccs-ui` HUD em modo edição) ou cards clicáveis (`viccs-quests` reward) DEVEM chamar `Web.focusView(viewId, true)` ao pedir interação e `Web.focusView(viewId, false)` ao devolver o controle ao jogador.
* **`Camera.activate` / `Camera.restore` / `Camera.orbit`:** `activate(view, transition)` e `restore(transition)` aceitam objeto `CameraTransition` (`{ duration, curve, exponent, lockOutgoing }`) ou `undefined`; passar número solto (ex.: `0.35` ou `0`) lança `TypeError` silencioso em `try/catch` e trava a câmera mesmo após soltar os controles. `Camera.orbit(target, options)` usa apenas `{ radius, height, speed }` (default `radius: 300`, `speed: 20`).
* **`World.lineTrace(start, end, options)`:** retorna `null` quando não há colisão e `TraceHit` (`impactPoint`/`location`/`position`/`distance`/`fraction`/`levelObject`/`entity`) no primeiro bloqueio. Usar `{ channel: 'camera', ignoreSelf: true }` para validar cutscenes internas contra paredes. **Importante:** traços com `{ traceComplex: false, channel: 'visibility', ignoreLocalPlayer: true }` atravessam cápsulas de personagens/NPCs e acertam o piso atrás deles — sempre combinar com interseção 3D raio × cápsula (`raySegmentClosestDistance`) contra NPCs ativos antes de cair para `levelObject`.
* **Global `Input` inexistente:** `Input.showCursor` não existe no V8 client sandbox (`ReferenceError: Input is not defined`); sempre proteger com `typeof Input !== 'undefined'` e gerenciar cursor/trava exclusivamente via `Hmp.input.controls` + `Web.focusView`.

---

## 6. Novidades & Invariantes Verificados na `1.17.2` (`71f4f8f / FW 44.3.0`) + Modding HL (`UE 4.27.2`)

Diff direto observado nos logs de runtime (`ArcaneMP 1.16.2` → `1.17.2 / FW 44.3.0`) e sessões de produção:

1. **Novos Módulos e AOB Hooks Nativos (`1.17.2 / FW 44.3.0`):**
   * **Módulo `Gates` & `MenuGatePages`:** gerenciamento de portais/entradas e veto estrito de páginas do Guia de Campo quando `Game.setPauseMenuEnabled(false)` está ativo (`[MenuGate] ESC refused: PauseMenu=true`).
   * **Animation Sharing & LOD Esquelético (`Anim/UAnimationSharingManager`, `USkinnedMeshComponent::SetMasterPoseComponent`, `UpdateLODStatus_Internal`):** compartilhamento de animações de multidão e redução de custo de skeletons distantes. Em ferramentas como Gizmo 3D de NPCs, evitar destruir/recriar `Character.create` a cada frame de mouse; tentar mutação in-place e confirmar em `commit` (`mouseup`).
2. **Armadilhas Críticas de Client V8 / CEF Verificadas:**
   * **`Chat.isUIVisible()` retorna `true` continuamente** mesmo com a caixa de digitação fechada (`[chat] visible=true` no widget HUD). Nunca usar `Chat.isUIVisible()` para bloquear movimento/Noclip — usar `!Game?.areControlsLocked?.()` ou checar estado de digitação (`isInputActive` / `isTyping` / `isOpen`).
   * **`Web.showView(id)` antes de `Web.focusView(id, false)`:** sempre alterar visibilidade antes de soltar o foco para não prender mouse/WASD no CEF.
   * **Noclip Invisível Cross-Resource:** combinar `LocalPlayer.setVisibility(false)` local + `LocalPlayer.setCollision(false)` + ponte server `viccsCore.noclip.enter/exit` (que captura/restaura `player.getLook()`/`gear` ao pousar para preservar exatamente as vestes originais).
3. **World Objects & Map Editing em Tempo Real (`WorldObject` + `LevelObjects`):**
   * Props editáveis do jogo usam `LevelObjects.describe(key)` → `LevelObjects.hide(key)` + `WorldObject.create(worldKey, mesh, opts)` (persistidos no MySQL e transmitidos via `worldStreamer` / eventos em tempo real).
   * Para objetos nativos sem StaticMesh editável, usar `LevelObjects.hide/show` para ocultação/restauração persistente.
4. **Ponte com Modding Oficial de *Hogwarts Legacy* (`Phoenix` / UE `4.27.2`):**
   * HL usa **UE 4.27.2 customizada** (nome interno **`Phoenix`**) com **IoStore** (`.pak` + `.utoc` + `.ucas`). Conteúdo customizado empacotado com `Use Pak File`, `Use IO Store`, `Generate Chunks` e `Allow ChunkID Assignments` vai para `Pak` com chunk único (ex.: `pakchunk111`).
   * No ArcaneMP, publicar mods de mapas/assets customizados via **`server.json` → `mod.curseforge.mods`** (ex.: `1520949` -> `Sil_LondonDungeon`, sincronizado pelo módulo **`ModSync`**) ou em `client/files/paks/` (montado por **`PakMount`**, **sem duplicar** nas pastas `~mods/`/`Saved/Paks/` do jogo para evitar conflitos IoStore).
   * Caminhos `/Game/.../Asset.Asset` válidos nos `.pak` montados funcionam diretamente em `WorldObject.create`, `Character.equipProp`, `playClip` e inimigos/loot modificados.

---

## 7. Novidades & Correções Verificadas na `1.18.2` (`FW 44.4.0`)

1. **Nova API Client `Billboards` (`create`, `update`, `get`, `destroy`, `destroyAll`, `keys`, `_probe`):**
   * Substitui uma textura de material (`slot` `0..255`, padrão `0`; `parameter` ex.: `"Diffuse Map"`, `"Diffuse"`) em qualquer entidade (`entity` network id: player, NPC, beast, world object ou character) por uma imagem do resource (`image`: `PNG`, `JPEG` ou `BMP` declarada em `files`, até `512` chars) ou por uma página web offscreen (`web: { url, width?, height? }`, `16..4096`, padrão `1024×512`, **sem input**).
   * Escopo exclusivamente client-local; limite de **`256` billboards** por cliente; `key <= 128` chars; mantém a iluminação original do material; destruir (ou parar o resource) restaura o material original.
2. **Nova API Client `Shapes` (`create`, `update`, `setVisible`, `get`, `destroy`, `destroyAll`, `keys`):**
   * Desenha geometria real no mundo (`ring | sphere | box | cylinder | polygon | line`, até `1024` formas por cliente, suportando `attachTo`, `ground`, `outline`, `fill`).
3. **Correções Críticas em `AvatarPreview`, Expressões Faciais & `.pak` do Servidor:**
   * **Expressões Faciais Locais:** expressões enviadas pelo servidor (ex.: `/face` do `hmp-emotes`) agora também aparecem no rosto do próprio jogador local (antes apenas outros jogadores viam).
   * **`AvatarPreview` Estabilizado:** luz de estúdio não vaza mais para o personagem no mundo, outros jogadores, NPCs ou feixes na neblina; preview acompanha a câmera sem atraso/desvio de 1 frame; personagens em escala padrão (`1.0`) não sofrem reaplicação de escala e reconstrução de roupas a cada `500 ms`.
   * **Server `.pak` Loading:** pacotes `.pak` enviados pelo servidor voltaram a ser aceitos e carregados pelos clientes.

---

## 8. Novidades & Correções Verificadas na `1.19.2` + `1.19.3` (`FW 45.2.0` · Adotado em `2026-12-20`)

1. **Compatibilidade Obrigatória (`1.19.2+`):**
   * Clientes e servidores anteriores à `1.19.0` **não conectam** na `1.19.2`/`1.19.3`. Exige alinhamento de `launcher/manifest.json`, `arcanemp-client-1.19.3.zip` e pacote VPS.
2. **Voice Chat & Multidões:**
   * Novos alcances padrão adotados em `viccs-ui`: **`3 m` (sussurro) / `7 m` (fala normal) / `15 m` (grito)** (`300 / 700 / 1500 cm`); name tags permanecem em `25 m`.
   * Jitter buffer por falante **sem limite** de falantes simultâneos (`1.19.3`) e priorização dos mais próximos em multidão (`1.19.2`).
3. **Combate Aéreo, Animações & Mundo Sincronizado:**
   * **Feitiços em Vassoura (`1.19.3`):** feitiços agora acertam pilotos em voo e a altura replicada do piloto foi corrigida (antes `+83 cm`). Revisar regras RP aéreas antes de assumir imunidade em voo.
   * **Animações:** caminhada respeita o gênero do personagem (inclusive disfarces) e pernas se movem ao andar mirando.
   * **Vida Selvagem & Mods:** animais de fazenda e 9 tipos de vida selvagem sincronizados; checagem de espaço em disco antes de copiar mods e recuperação de mod parcial (evita crash em loop no boot).
4. **Novas APIs & Runtime (`Framework 45.2.0`):**
   * `Game.setCursorPosition(x, y)`: posiciona o cursor **somente** com cursor visível (control lock ou web view focada); caso contrário, não faz nada e retorna `false` (sempre checar retorno).
   * `Herbology.place`: nova opção `hideReadyIcon` para ocultar ícone de planta madura com rendimento nativo quando o servidor usar yield customizado.
   * Charmed Compass em rotas de blip, desligar execução automática por NPC, rotas aéreas para personagens, objetos com passageiros, push/velocidade de vassoura e rotação/escala de `LevelObjects`.
   * Save não bloqueante nos resources oficiais `roles`, `housing`, `npcs` e `rp-inventory` (no VICCS, os equivalentes `hmp-core`, `hmp-houses`, `hmp-inventory` e `hmp-npcs` já usam `stop()` assíncrono em `resourceStop` com `.catch(...)` e nenhum script `viccs-*` assume save síncrono).

---

## 9. Adoção do `ArcaneMP 1.20.0` (`Framework-46.0.0` · Preparado em `2026-12-25`)

1. **Identificação Binária Real (`2026-12-22 14:26`):**
   * `server/ArcaneMPServer.exe` (`22.402.776` B) e `client/ArcaneMPClient.dll` (`49.102.544` B) reportam versão **`1.20.0`**, **`Framework-46.0.0`**, commit **`55c497f727b49a32fc0f8c0d9f899b1d00dc`**.
   * `client/speech/` embarca modelos locais ONNX (`zipformer2` + `whisper/tiny.en`).
2. **Compatibilidade Dura:**
   * Cliente e servidor `1.20.0` exigem versão idêntica (cliente antigo não conecta em servidor novo e vice-versa). A virada exige servidor `1.20.0.0.0.10a` + `arcanemp-client-1.20.0.zip` + `Launcher v0.0.9.a` (`[OBRIGATÓRIA]`).
3. **Auditoria Upstream `arcane-mp/foundations` (`44ef561` · `v0.15.0` · `2026-12-25`):**
   * `COMPATIBILITY.md` oficial cobre até `ArcaneMP 1.18` (nenhum requisito obrigatório de `1.20.0`).
   * `hmp-inventory 0.15.0` **ainda não** corrige a convergência pós-`NATIVE_APPLY_FAILED` em `rev + 1` nem retorna a Promise de `hmp:character:loading`, e uma troca cega sobrescreveria PT-BR, ícones HL e `ui.url`.
   * Decisão: manter os `29` `hmp-*` em `0.12.0` (com patch local `hmp-inventory` intacto) + `hmp-loot` em `0.13.0` (`deps` fixadas em `0.12.0`). `playClip` com `upperBody`/`blendIn`/`blendOut` fica registrado como oportunidade futura (fora desta entrega).
