# Plano de Implementação — Correções Críticas de Fluxo Inicial, HUD MMORPG, Assets Originais & Reset no Painel Admin (F4)

> **Diagnóstico baseado em:** `server/.agent/logs/11.log` (sessão `2026-12-02 08:16–08:25`), captura de tela in-game, inspeção direta de `client/ArcaneMPClient.dll`, `server/ArcaneMPServer.exe` e recursos `viccs-*`.  
> **Coordenadas Oficiais:** `server/.agent/scripting/coordenadas/londres_beco_diagonal.txt` & `hogsmead_estacao_trem.txt`.  
> **Arquitetura de UI:** Filosofia **100% sem comandos de chat**, animações mágicas, `viccs-ui/ui/tokens.css`, `ornaments.js` e assets originais de Hogwarts Legacy.

---

## 1. Diagnóstico Exato dos Problemas Encontrados (`11.log` + Screenshot)

1. **Por que o jogador nasceu em Hogwarts e não foi para Londres (nem usou a Chave de Portal):**
   - Em `viccs-characters/server/handlers.js` e `viccs-quests/server/main.js`, `player.travelToMap` foi chamado com um objeto `{ areaId, position, yaw }` no 1º parâmetro. No runtime `ArcaneMP 1.16.2`, a assinatura real (validada em `viccs-admin/server/main.js#L490`) é `player.travelToMap(mapAssetPath, { position, yaw })`, onde os caminhos reais são:
     - **Londres / Beco Diagonal:** `map: "/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap"`
     - **Overland / Estação de Trem de Hogsmeade:** `map: "/Game/Levels/Overland/Overland"`
   - Por isso, a chamada falhou silenciosamente dentro do `try/catch` no spawn (`08:22:46` do `11.log`), mantendo o jogador em Hogwarts (`366784, -461527, -82610`).
2. **Por que os Termos não abriram automaticamente e houve dependência de `/termos`:**
   - `viccs-quests` disparava `viccs:quests:terms:open` em `hmp:character:loaded` (`+900ms`, por volta de `08:22:44`), enquanto `hmp-spawn` ainda estava concluindo o `[DestinationTeleport]` (`08:22:45.6`), e a UI/tracker exibia `(/termos)` incentivando comando manual (que o jogador tentou usar às `08:23:14` no `11.log`).
3. **Por que `malkin_diagon` falhou no boot (`11.log` linha `25707`):**
   - `Erro ao registrar loja malkin_diagon: shop 'malkin_diagon' references unknown item 'pumpkin_juice'`. Ambos `viccs-needs` e `viccs-quests` rodavam `await database.init()` em paralelo antes de registrar itens, fazendo `viccs-quests` registrar a loja `4 ms` antes de `viccs-needs` registrar `pumpkin_juice` e `cornish_pasty`.
4. **Por que a Bússola ficou travada em `N 0°` e sem aparência MMORPG:**
   - `viccs-ui/client/main.js` leu `cam.yaw` e `LocalPlayer.position`, mas na API cliente real de `ArcaneMP 1.16.2` (`hmp-admin/dist/client.js#L74,78,94`) as propriedades são **`Camera.capture()?.rotation?.yaw`** (fallback `LocalPlayer.getControlRotation()?.yaw`) e **`LocalPlayer.getPosition()`**.
   - Além disso, o HTML da bússola exibia apenas uma caixa estática mínima (`N 0°`) em vez de uma fita deslizante estilo **World of Warcraft / New World** com pontos cardeais e marcadores de objetivo.
5. **Por que o Minimapa apareceu branco e o HUD nativo continuou aparecendo por trás:**
   - `Hud.hideGroup` no `viccs-ui/client/main.js` filtrava `Hud.groups()` por nomes fixos (`MiniMap`, `SpellHud`, etc.), perdendo os nomes reais retornados pela tabela `UIHUDGroups` do jogo — deixando o minimapa circular e os slots `1 2 3 4` nativos visíveis atrás do nosso HUD.
   - `MapCapture` na API do DLL retorna PNG via evento `mapCaptured` / `MapCapture.lastImage()` e, com altitude padrão `+5000 cm` em pátios claros de Hogwarts, fotografa o telhado/piso claro lavado.
6. **Por que o Quest Tracker e novas UIs precisam de rework visual:**
   - As telas de Termos, Carta, Gringotts e Grimório não herdavam `tokens.css`, `ornaments.js`, selos reais (`hogwarts-crest.png`, `ministry-of-magic-seal.png`) nem animações mágicas.
   - O Quest Tracker no HUD precisa ocupar claramente o **lado direito estilo MMORPG (WoW / New World)**, com estética do Hogwarts Legacy e sem mencionar nenhum comando `/`.

---

## 2. Alterações Planejadas por Módulo

### Módulo A — `viccs-ui` (Assets Oficiais, Ocultação Nativa Total, Bússola Sliding, Minimapa & Quest Tracker Direito)
1. **Assets Oficiais no Resource (`server/resources/viccs-ui/`):**
   - Copiar os selos originais do projeto (`website/public/assets/seals/hogwarts-crest.png`, `ministry-of-magic-seal.png`, `accio-roleplay-identidade.svg`, `logohigh_4x.jpg`) para `viccs-ui/ui/assets/seals/`.
   - Atualizar `viccs-ui/package.json` (`files`) se necessário para garantir inclusão em `.fwpak` (já usa `"ui/**/*"`).
2. **Ocultação Centralizada do HUD Nativo (`viccs-ui/client/main.js` & `config/default.json`):**
   - Em `syncNativeHudPolicy(shouldHideNative)`, ler **todos** os grupos retornados por `Hud.groups()` (igual `hmp-characters/dist/client.js`), ocultando todos exceto uma allowlist configurável (`hud.nativeGroupsKeepVisible`, ex.: `["InteractionPrompt", "Subtitles", "Notifications"]`, vazia por padrão para ocultar minimapa, barra `1-4`, barra `Tab`/`R`/`T`, vida e tracker nativos).
   - Manter fallback via `Hud.setVisible?.(false)` opcionalmente controlado por config caso algum widget do jogo escape de `UIHUDGroups`, sempre restaurando tudo no `F10` (`nativeSettingsBypass`) e `resourceStop`.
3. **Leitura Real de Câmera, Posição & Minimapa (`viccs-ui/client/main.js`):**
   - Ler yaw da câmera via `Camera.capture()?.rotation?.yaw ?? LocalPlayer.getControlRotation()?.yaw ?? 0`.
   - Ler posição do jogador via `LocalPlayer.getPosition() ?? LocalPlayer.position`.
   - Configurar `MapCapture.capture({ x, y, z: pos.z + 2400, span: 6500, size: 512, yaw: 0, atmosphere: false, name: 'viccs_minimap' })`, escutando `Events.on('mapCaptured', ...)` para atualizar `hudMinimapImage = MapCapture.lastImage({ name: 'viccs_minimap' })`, e enviar `minimapRegion = Minimap.state()?.region` / `floor`.
4. **Novo HUD Diegético MMORPG (`viccs-ui/ui/hud/`):**
   - **Bússola Horizontal Superior:** fita rolável contínua (régua de 0°–360° com pontos cardeais `N · NE · L · SE · S · SO · O · NO` deslizando conforme `cameraYaw`), marcador luminoso do objetivo ativo posicionado proporcionalmente ao ângulo relativo e badge de distância (`142m`), com animação suave respeitando `.reduce-motion`.
   - **Painel de Quests (Lado Direito MMORPG — estilo World of Warcraft / New World):** posicionado na lateral direita (`top: 96px; right: 24px`), com moldura de pergaminho arcano escuro (`tokens.css` + `ornaments.js` + selo de Hogwarts `hogwarts-crest.png`), título dourado da missão, resumo curto, lista de objetivos com transição suave e rodapé interativo de atalho visual (ex.: `[L]` / `[ESC] Diário` — **zero `/comandos`**!).
   - **Minimapa Quadrado Inferior Esquerdo:** aplicar filtro escuro/contraste (`brightness(0.75) contrast(1.25)`) + vinheta escura nas bordas para nunca estourar em branco, rótulo da região atual (`Londres · Beco Diagonal` / `Hogwarts`), rosa dos ventos `N` e indicador de jogador rotacionado em tempo real.

---

### Módulo B — `viccs-quests` & `viccs-needs` & `viccs-characters` (Fluxo Cadenciado + Sem Comandos + Telas Mágicas)
1. **Ordem de Inicialização (`viccs-needs` & `viccs-quests`):**
   - Em `viccs-needs/server/main.js`: mover `registerConsumableItems()` para rodar **antes** de `await database.init()`.
   - Em `viccs-quests/package.json`: adicionar `{ "name": "viccs-needs", "version": "1.0.0" }` em `resourceDependencies`.
   - Em `viccs-quests/server/main.js`: registrar `registerQuestItems()` antes de `await database.init()`. Assim `malkin_diagon` encontra `pumpkin_juice` e `cornish_pasty` 100% das vezes.
2. **Fluxo Cadenciado Correto (`Boas-Vindas/Termos -> Teleporte Londres -> Carta -> Materiais -> Gringotts -> Portkey Hogsmeade`):**
   - Adicionar `map` em `viccs-quests/config/default.json` usando exatamente os arquivos de coordenadas:
     - `londonSpawn`: `map: "/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap"`, `areaId: "Sil_LondonDungeon_DungeonMap"`, `regionId: "Hogwarts"`, `virtualWorld: 0`, `position: { x: 305.65, y: -1162.27, z: 308.65 }`, `yaw: 109.96`.
     - `hogsmeadeStation`: `map: "/Game/Levels/Overland/Overland"`, `areaId: "Overland"`, `regionId: "RegionNameMouthOfForbiddenForest"`, `virtualWorld: 0`, `position: { x: 399893.84, y: -486100.69, z: -84959.85 }`, `yaw: -73.38`.
   - **Em `viccs-characters/server/handlers.js` (`beginOnboardingAfterSpawn`):**
     - Quando o jogador spawna após `hmp:spawn:complete`:
       - Se `termsAccepted === false`: **NÃO** teleporta ainda (ou mantém na sala neutra com a UI de Termos abrindo imediatamente) e notifica `viccs-quests` via `viccs:characters:onboardingReady` para abrir a tela de **Boas-Vindas & Termos** imediatamente assim que o spawn terminar (`+500ms` e com retry automático se a WebView estiver carregando)!
       - Se `termsAccepted === true` e `journeyCompleted === false` e `currentArea !== 'Sil_LondonDungeon_DungeonMap'`: aplica **Fade Out** e chama `player.travelToMap(londonSpawn.map, { position: londonSpawn.position, yaw: londonSpawn.yaw })` (`virtualWorld: 0`) para trazê-lo de volta a Londres.
   - **Ao Aceitar os Termos (`viccs:quests:terms:decision = true`):**
     1. Salva aceite em `viccs_character_terms`.
     2. Dispara **Fade Out** mágico (`"Embarcando para Londres..."`).
     3. Chama `player.travelToMap('/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap', { position: { x: 305.65, y: -1162.27, z: 308.65 }, yaw: 109.96 })` e define `virtualWorld = 0`.
     4. Entrega `instructions_letter` no inventário e ativa Quest 1 (`q1_instructions_letter`).
     5. Após chegada/delay seguro, dispara **Fade In** em Londres (`"Beco Diagonal — Londres"`).
   - **Zero Comandos de Chat (`/termos`):**
     - Remover o comando de chat `/termos` e qualquer menção a `/termos` no Quest Tracker, notificações e UIs.
     - Se o jogador recusar/fechar a tela de Termos por engano, disponibilizar reabertura via **tecla de atalho (`F6` ou no Livro `[ESC] → Diário de Jornada`)**, nunca via comando `/termos`.
3. **Identidade Visual Mágica e Assets Reais nas Novas Telas (`viccs-quests/ui/{terms,letter,gringotts}` & `viccs-spells/ui/`):**
   - Todas as 4 UIs importarão `fw://resources/viccs-ui/ui/tokens.css`, `fw://resources/viccs-ui/ui/ornaments.js`, selos reais (`ministry-of-magic-seal.png`, `hogwarts-crest.png`, ícones das magias/itens) e cantos ornamentados (`ViccsOrnaments.injectFrameCorners` + `createDivider`).
   - Adicionar fundo arcano translúcido com partículas flutuantes suaves em CSS + transições mágicas de entrada/saída (`modalArcaneEnter`), mantendo o visual coeso com `viccs-ui/ui/book/` e `viccs-ui/ui/parchment/`.

---

### Módulo C — `viccs-admin` (`F4`) + `viccs-characters` (Botão "Reiniciar Criação de Personagem" Mantendo Chave/Ficha Vinculada)
1. **Fluxo no Painel F4 (`viccs-admin/ui/panel/`):**
   - Na aba **Jogadores** (`tab-players`), adicionar botão **`Reiniciar Criação`** (permissão `admin.characters.resetCreation`, liberada para `admin` e `super_admin` e configurável em `viccs-admin/config/default.json`).
   - Ao clicar, abre confirmação simples no próprio painel explicando que o personagem atual do jogador será removido e substituído pelo Criador já pré-vinculado à chave/ficha do website (caso existente).
2. **Orquestração Segura Server-Side (`viccs-admin` -> `viccs-characters` -> `hmp-characters`):**
   - Criar export `resetCreationForPlayer(targetPlayer, { actor })` em `viccs-characters/server/main.js` & `handlers.js`:
     1. Captura `activeChar = core.characters.active(targetPlayer)` e busca `profile = await database.getProfile(activeChar.id)`.
     2. Se `profile?.supabase_application_id` existir: busca a ficha correspondente no Supabase (`fetchApplicationById`), constrói `normalizedProfile` e `prefill = buildCreatorPrefillFromApplication(...)` e registra `pendingCreatorClaims.set(targetPlayer.id, { code: 'ADMIN-RESET', discordId: profile.discord_id, application: remoteApp, normalizedProfile, prefill, verifiedAt: Date.now() })`.
     3. Adiciona `activeChar.id` a um `Set` temporário `adminResetInProgress` antes de deletar, para que `handleCharacterDeleted` limpe o registro local em `viccs_character_profiles` e **NÃO** marque a ficha no Supabase como `deleted` (preservando a chave e a aprovação intactas!).
     4. Emite evento/limpeza para zerar dados do personagem antigo em `viccs_character_terms`, `viccs_character_quests`, `viccs_character_spells`, `viccs_character_spell_slots`, `viccs_character_needs`.
     5. Executa `await core.characters.unload(targetPlayer)` e `await core.characters.delete(targetPlayer, activeChar.id)`.
     6. Envia `viccs:characters:creator:policy` (`synced: Boolean(claim), code: claim?.code, prefill`) + `viccs:characters:creatorPrefill` e abre diretamente o Criador via `hmpCharacters.ui.open(targetPlayer, { mode: 'create' })`.
     7. Grava auditoria (`viccsCore.audit.record`) e notifica o administrador e o jogador.

---

### Módulo D — Sincronização Final com VPS (`1.62.1.0.0.5a`) & Testes
1. Atualizar e expandir `viccs-characters/test/`, `viccs-admin/test/`, `viccs-quests/test/` e `viccs-ui/test/` cobrindo:
   - Assinatura `player.travelToMap(mapPath, { position, yaw })` para Londres e Hogsmeade;
   - Reabertura automática dos Termos após `hmp:spawn:complete` + zero menções a `/termos`;
   - Ordem síncrona de registro de itens antes do `database.init()` para `malkin_diagon` subir sem erro;
   - `Camera.capture()?.rotation?.yaw`, `LocalPlayer.getPosition()`, `Hud.groups()` ocultando todos os grupos nativos, bússola MMORPG e Quest Tracker na direita;
   - Reset de criação de personagem via F4 mantendo vínculo da ficha Supabase sem marcar `deleted` remoto.
2. Rodar `node --test` (100% pass), `node --check`, validação JSON e sincronizar todos os arquivos finais para `.agent/vps/updates/1.62.1.0.0.5a/` + atualizar `launcher/manifest.json`.

