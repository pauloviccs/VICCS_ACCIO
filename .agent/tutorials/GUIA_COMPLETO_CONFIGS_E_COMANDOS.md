# Guia Completo de Configurações, Comandos e Atalhos — VICCS Accio Server

Este tutorial explica de forma prática **onde fica cada arquivo de configuração**, **o que cada parâmetro controla**, **quais comandos (`/`) existem no chat** e **quais atalhos de teclado estão ativos** para jogadores e Staff.

> **Regra de ouro (Como o servidor lê configurações):**
> Todos os scripts `viccs-*` seguem a ordem **Padrão do Resource -> Override em `server/data/`**:
> 1. Primeiro o script carrega `server/resources/viccs-<nome>/config/default.json`.
> 2. Depois ele mescla (sobrescreve apenas as chaves presentes) com `server/data/viccs-<nome>.json` (se existir).
> 3. Os arquivos `server/data/viccs-*.example.json` servem como **modelos documentados**: nunca edite só o `.example.json` esperando efeito em produção — copie/edite o `.json` real correspondente em `server/data/`.

---

## 1. Mapa Rápido dos Arquivos em `server/data/`

### 1.1 Arquivos `hmp-*.json` (Base ArcaneMP Foundations)
| Arquivo | Para que serve | Campos mais importantes |
|---|---|---|
| `server/data/hmp-audio.json` | Política de fala dos personagens, alcance de áudio 3D e aliases Wwise. | `dialogue: { player: "nonverbal", players: "nonverbal" }` (silencia falas de feitiços mantendo SFX mágicos e grunhidos), `aliases` (`accio`, `open`, `close`, `owl`, `brewdone`, `stinger`, etc.). |
| `server/data/hmp-characters.json` | Criador de personagens nativo HMP, abertura automática e `startingGear`. | `autoOpenOnJoin`, `allowDelete`, `command`, `startingGear`, `title`, `subtitle`. |
| `server/data/hmp-inventory.json` | Capacidade de mochila, peso máximo, auto-save e itens base. | `slots`, `maxWeight`, `autoSaveMs`, `allowInventoryCommand`, `gearCapacity`, `startingItems`, `items`. |
| `server/data/hmp-core.json` | Limite de personagens, auto-seleção e proteção contra sessão duplicada. | `maxCharacters`, `autoSelectSingleCharacter`, `duplicateSession`, `identityOrder`, `tickets`. |
| `server/data/hmp-admin.json` | Grupos base do `hmp-admin` (`roleRules`) e comando `/admin`. | `command`, `requireVerifiedIdentity`, `teleportTimeoutMs`, `roleRules`. |
| `server/data/hmp-houses.json` | Grupos das 4 Casas, bandeiras e comandos `/house` e `/points`. | `enableCommands`, `houseCommand`, `pointsCommand`, `adminGroups`, `groupPrefix`, `allowNegativePoints`. |
| `server/data/hmp-spells.json` | Definições nativas de magias HMP e comando `/spells`. | `command`, `enableCommands`, `adminGroups`, `maxCastReportsPerSecond`, `definitions`, `lessons`, `rules`. |
| `server/data/hmp-spawn.json` | Controle de spawn/respawn e salvamento da última posição. | `showSelector`, `allowLastLocation`, `saveLastLocation`, `defaultLocation`, `locations`. |
| `server/data/hmp-mysql.json` ⚠️ | Credenciais do banco MySQL/MariaDB. **Arquivo secreto (não enviar ao Git/ZIP público).** | `enabled`, `host`, `port`, `user`, `password`, `database`. |
| `server/data/hmp-webhooks.json` ⚠️ | URLs de webhooks do Discord. **Arquivo secreto.** | `enabled`, `destinations`, `routes`. |
| `server/data/hmp-*.json` (demais) | Recursos auxiliares do ArcaneMP (`hmp-activities`, `hmp-beasts`, `hmp-blips`, `hmp-business`, `hmp-doors`, `hmp-duels`, `hmp-emotes`, `hmp-express`, `hmp-interact`, `hmp-loot`, `hmp-npcs`, `hmp-progression`, `hmp-pvp`, `hmp-shops`, `hmp-world`, `hmp-worldstate`). | `enableCommands` / `command` permitem ativar, renomear ou desligar comandos de cada módulo. Em `hmp-loot.json` (ArcaneMP 1.16.0+), mantenha `suppressGameLoot.moonstones` e `foragables` em `false` (com `gameLoot: "native"`). |

---

## 2. Configuração Detalhada de Cada Script `viccs-*`

### 2.1 `viccs-core` — Núcleo, Era Canônica, Auditoria e Identidade
- **Padrão:** `server/resources/viccs-core/config/default.json`
- **Override:** `server/data/viccs-core.json` (modelo: `viccs-core.example.json`)
- **Principais seções:**
  - `featureToggles`: `enabled`, `debugMode`, `auditEnabled`, `tickEnabled`, `enforceEraGate`, `ecosystemWebhooks`.
  - `canonEra`: Define a era oficial do servidor (`eraId`: `"post-war-2000s"`, `academicYear`: `2000`, `headmaster`, `term`).
  - `tick.intervalMs`: Intervalo do pulso global (`15000` ms padrão; mínimo `1000`, máximo `300000`).
  - `audit`: `maxReasonLength` (`240`) e `defaultQueryLimit` (`20`) para consultas na tabela `viccs_audit`.
  - `commands.adminGroups`: Quais grupos HMP têm acesso aos comandos admin globais (`admin`, `super_admin`).
  - `identity` ⚠️: `supabaseTicketValidation`, `supabaseUrl`, `supabaseServiceKey`, `timeoutMs`. Mantenha chaves reais apenas em `server/data/viccs-core.json` fora do repositório público se houver segredos.

### 2.2 `viccs-characters` — Personagens, Supabase, Roupas das Casas e Varinhas
- **Padrão:** `server/resources/viccs-characters/config/default.json`
- **Override:** `server/data/viccs-characters.json` ⚠️ (contém `supabase.serviceRoleKey` / webhooks — **arquivo secreto**) e modelo `viccs-characters.example.json`.
- **Guarda-roupa do Criador:** `server/data/viccs-creator-wardrobe.json` (modelo: `viccs-creator-wardrobe.example.json`)
  - `initialStats`: Garante zero bônus inicial (`enforceZeroBonusStats`, `maxRarityTier`, `baseCharacterStats`).
  - `blockedCategories`, `blockedTags`, `blockedPatterns`, `blockedItems`: Filtram uniformes escolares/itens raros da tela de criação.
  - `defaults`: Roupas padrão ao abrir o criador (`outfit: "Outfit_003_Basic"`, `back`, `neck`, `head`, `hand`, `face`, `hoodUp`).
- **Principais seções de `viccs-characters`:**
  - `featureToggles`: `enablePlayerCommands` (habilita `/ficha` e `/varinha` se `true`), sincronização Supabase, etc.
  - `creatorBackdrop`: Mapa e coordenadas do cenário de fundo do criador de personagens.
  - `houseRobes`: IDs das vestes aplicadas automaticamente quando o aluno entra em uma Casa (`Gryffindor`, `Ravenclaw`, `Hufflepuff`, `Slytherin`) — **nunca sobrescreve jogadores que já têm roupa salva no relog**.
  - **Color Wheel & Cores Livres (`#RRGGBB`) no Criador:** Suportadas e persistidas no banco (chave de metadado `look` do `hmp-characters`) após a criação para **Olhos** (`eyeColour`), **Cabelo** (`hairColour`), **Sobrancelhas** (`browColour`) e **Barba** (`facialHairColor`), além do botão **"Cabelo"** (`"hair"`) para sincronizar sobrancelha/barba com o cabelo.
  - `wandHandles`: Catálogo visual de cabos/estilos 3D de varinha usados no minigame do Olivaras.
  - `supabase`, `statusSync`, `webhooks`: Integração entre fichas do site e o servidor.

### 2.3 `viccs-ui` — HUD, Minimapa, Olho Mágico (Alt), Livro do Jogador (Esc) e Áudio UI
- **Padrão:** `server/resources/viccs-ui/config/default.json`
- **Override:** `server/data/viccs-ui.json` (modelo: `viccs-ui.example.json`)
- **Notificações & VFX de Missões:** `server/data/viccs-notifications.json` (modelo: `viccs-notifications.example.json`)
  - `notifications`: Posição (`"top-left"`), `offsetX`, `offsetY`, `maxWidth`, `maxVisible`, `opacity`, `defaultDurationMs`, `suppressDuplicateMs` e `sounds` (`inform`, `success`, `warning`, `error`).
  - `questsAudio` & `questsVfx`: Eventos Wwise e partículas Niagara usados nas quests e na aquisição da varinha.
- **Principais seções de `viccs-ui`:**
  - `featureToggles`: `enabled`, `hudEnabled`, `hideNativeHudGroups`, `reduceMotion`, `magicEyeEnabled`, `playerBookEnabled`, `disableNativePauseMenu`, `fadeEnabled`, `audioEnabled`.
  - `hud`:
    - `pollIntervalMs` (`180`): Frequência de atualização de vida/mana/necessidades na HUD.
    - `minimapPollMs` (`1800`): Intervalo entre capturas aéreas do minimapa.
    - `minimapSpellSuppressMs` (`2800`): Pausa temporária nas capturas do minimapa ao conjurar feitiços (evita clarões verdes/brancos do VFX no radar).
    - `minimapStyle` (`"illustrated"` ou `"raw"`): Modo padrão `"illustrated"` estiliza o minimapa em paleta pergaminho/ardósia cartográfica com contornos arquitetônicos no padrão de Hogwarts Legacy, removendo a saturação de câmera superior.
    - `useNativeMinimap` (`false`): Se `true`, exibe o minimapa circular nativo do Hogwarts Legacy no lugar do frame quadrado customizado.
    - `minimapCaptureSpanCm` (`5500`) & `minimapCaptureHeightCm` (`1600`/`1800`): Zoom e altura da câmera aérea do radar.
    - `nativeGroupsToHide` (`["*"]`) & `nativeGroupsKeepVisible` (`[]`): Controle fino de grupos nativos ocultados.
    - **Editor de HUD (aba Sistema do Livro `Esc`):** Além de reposicionar os 4 módulos (`compass`, `quests`, `vitals`, `spells`), permite **ocultar/mostrar individualmente** cada elemento por slot salvo (`viccs_hud_layouts.layout_json`).
  - `eye` (Olho Mágico): `key` (`"alt"`), `mode` (`"hold"` ou `"toggle"`), `radiusCm` (`1800`), `scanIntervalMs`, `syncIntervalMs`, `closeOnTrigger`.
  - **Catálogo de Móveis & Sentar/Deitar (`server/data/viccs-seating.json`, modelo `viccs-seating.example.json`):**
    - `settings`: `enabled`, `scanRadiusCm` (`900`), `interactRadiusCm` (`260`), `includeProplessSeats`, `allowFallbackMeshScan`, `lockSpellsWhileSeated` (`true`), `alignCameraOnSit` (`false`), `standKeys` (`["space", "w"]`), `standGraceMs` (`850`) e `excludePropTypes`.
    - `categories`, `propTypes`, `models` e `patterns`: Mapeiam todos os `PropTypeIDs` e modelos `SM_*` default de Hogwarts Legacy (cadeiras, carteiras escolares, poltronas, bancos, sofás, banquetas, degraus, muretas e camas) com `action` (`"sit"` / `"lie"`), `yawOffset`, `positionOffset`, `exitOffset` e animações `enter`/`loop`/`exit` por gênero. Pressionar **`Espaço`**, **`W`** ou **`Alt`+`F` (`Levantar`)** encerra a pose na direção segura.
  - `book` (Livro / Configurações): `key` (`"escape"`), `settingsKey` (`"f10"`), rótulos das abas (`pages`).
  - `logout` (**Ritual de Saída / Sair e Fechar o Jogo** na aba Sistema):
    - `enabled` (`true`), `countdownSeconds` (`10`): Duração do timer mágico antes do desligamento.
    - `closeGameOnComplete` (`true`): Fecha o cliente do jogo (`app:quit`) após salvar o estado do personagem e executar o efeito final (fallback no servidor garante desconexão limpa).
    - `moveCancelDistanceCm` (`35`): Distância máxima de deslocamento (ou uso de `W/A/S/D`, `Space`, `Esc`) antes de cancelar o ritual automaticamente.
    - `fadeOutMs` (`650`), `hudFadeInMs` (`700`), `standUpHoldMs` (`2200`): Tempos do fade na volta do jogador, duração da animação de levantar e fade-in suave da HUD.
    - `vfxSpawnAsset`, `vfxAuraAsset`, `vfxFinishAsset` & `sfxStart`, `sfxTick`, `sfxCancel`, `sfxComplete`, `sfxWake`: Assets Niagara e eventos Wwise do ciclo de saída e despertar.
    - `sitMale*Clip` / `sitFemale*Clip`, `sitFallbackClip` & `standFallbackAbility`: Animações de sentar no chão durante o timer e levantar ao relogar (**ao retornar ao servidor, o personagem nasce sentado com HUD oculta, levanta suavemente e só então libera o controle com fade-in da HUD**).
  - `theme`, `parchment`, `fade`, `audio.maxCueDurationSeconds` (`3`), `audioCues` (`uiOpen`, `uiClose`, `uiClick`, `parchmentOpen`, `sortingComplete`, etc.).

### 2.4 `viccs-spells` — Repertório, Meta de Balanceamento, Mana Contínua e Cooldowns
- **Padrão:** `server/resources/viccs-spells/config/default.json` e `server/resources/viccs-spells/config/balance.default.json`
- **Overrides:**
  - `server/data/viccs-spells.json` (modelo: `viccs-spells.example.json`): catálogo, atalho `K`, política nonverbal e slots iniciais.
  - **`server/data/viccs-spells-balance.json`** (modelo: `viccs-spells-balance.example.json`): **arquivo dedicado ao meta dinâmico do servidor** (custos de mana, dreno contínuo, cooldowns, dano PvE/objetos, alcance, duração e multiplicador PvP por feitiço).
- **Seções de `viccs-spells` (`default.json`):**
  - `featureToggles`: `enabled`, `enforceStrictLearnedPolicy` (bloqueia uso de feitiços não aprendidos), `allowDuplicateSlots`, `syncNativeLoadout`.
  - `dialoguePolicy`: `enabled: true`, `player: "nonverbal"`, `players: "nonverbal"` (silencia as falas de feitiço preservando grunhidos e SFX mágicos).
  - `panel`: `shortcutKey` (`"k"`), `slotCount` (`5`).
  - `starter`: `initialSpells` (`["Lumos"]`) e `initialSlots` (`["Lumos", null, null, null, null]`).
- **Seções de `viccs-spells-balance.json` (Meta Constante):**
  - `global`: `manaDrainTickMs` (`500`), `globalCooldownSeconds` (`0.4`), `pauseManaRegenWhileChanneling` (`true`), `autoDeactivateOnEmptyMana` (`true` — apaga `Lumos` automaticamente quando a mana zera), `enforceManaOnNativeCast`, `enforceCooldownOnNativeCast`, `notifyOnCooldown`, `notifyOnInsufficientMana`, além de multiplicadores globais (`manaMultiplier`, `cooldownMultiplier`, `damageMultiplier`).
  - `spells.<NomeFeitico>`: `enabled`, `isToggle` (`true` para `Lumos` e `Disillusionment`), `manaCost` (custo inicial ao conjurar), `manaDrainPerSecond` (dreno contínuo enquanto ativo — ex.: `Lumos` drena `2.5/s`), `cooldownSeconds` (recarga exibida na HUD com varredura radial), `cooldownOnDeactivate` (`true` nos toggles: só inicia o cooldown quando o jogador apaga/desativa o feitiço), `damage`, `objectDamage`, `rangeMeters`, `durationSeconds`, `pvpDamageMultiplier`.

### 2.5 `viccs-quests` — Onboarding (Beco Diagonal -> Hogsmeade), Lojas, Coordenadas e Termos
- **Padrão:** `server/resources/viccs-quests/config/default.json`
- **Override:** `server/data/viccs-quests.json` (modelo: `viccs-quests.example.json`)
- **Coordenadas Centralizadas:** `server/data/viccs-locations.json` (modelo: `viccs-locations.example.json`)
  - `spawns`: Posições exatas de `londonDiagonAlley` e `hogsmeadeStation`.
  - `interactions`: Pontos de `gringottsCounter` e `ollivandersStage` (incluindo `virtualWorldBase: 20000` para isolar a cena da varinha).
  - `diagonShops`: Coordenadas, raios de interação e catálogo das lojas do Beco Diagonal (`ollivanders_diagon`, `potages_diagon`, `flourish_blotts_diagon`, `malkin_diagon`, `quality_quidditch_diagon`).
  - `creatorBackdrop` & `adminPresets`: Cenário do criador e destinos de teleporte rápido.
- **Principais seções de `viccs-quests`:**
  - `featureToggles`: `requireTermsAcceptance`, `disconnectOnTermsDecline`, `teleportNewCharactersToLondon`, `deferSortingUntilJourneyCompleted`, `registerDiagonShops`, `registerWorldMarkers`.
  - `shortcuts.reopenTermsKey`: `"f6"` (permite reabrir os Termos de Uso a qualquer momento).
  - `terms`: `version`, `eyebrow`, `title`, `intro`, `clauses` e rótulos dos botões.
  - `rewards`: `quest1Galleons` (`40`), `quest3Galleons` (`35`).
  - `items` & `diagonShops`: Nomes, descrições e preços base dos itens de missão.

### 2.6 `viccs-sorting` — Chapéu Seletor
- **Padrão:** `server/resources/viccs-sorting/config/default.json`
- **Override:** Crie `server/data/viccs-sorting.json` (modelo: `viccs-sorting.example.json`).
- **Principais seções:**
  - `featureToggles`: `enabled`, `announceVerdictToAll`, `autoStartOnOnboarding` (`false` por padrão para nunca forçar o Chapéu Seletor nem mover jogadores sem Casa para dentro de Hogwarts ao relogar — o jogador inicia pelo Livro `[ESC]`), `enablePlayerCommands` (`false` por padrão para evitar que jogadores reabram `/chapeu` fora de hora).
  - `ceremonyLocation`: Teleporte automático ao Salão Principal (`fastTravelId: "FT_HW_GreatHall"` ou `coordinates`).
  - `rules`: `questionsPerSession` (`8`), `hatstallThreshold` (`1.6`), `deliberationMs` (`2400`), `rateLimitWindowMs`, `rateLimitMaxRequests`.
  - `whispers`, `houses`, `questionBank`, `hatstallQuestion`: Textos, cartas de boas-vindas e pesos das perguntas.

### 2.7 `viccs-economy` — Economia Bruxa, Preços, Salários e Taxas
- **Padrão:** `server/resources/viccs-economy/config/default.json`
- **Override:** `server/data/viccs-economy.json` (modelo: `viccs-economy.example.json`)
- **Principais seções:**
  - `featureToggles`: `auditHighValueCredits`, `enforceMintGuardrails`, `registerTreasuryOrganization`, `registerBookPage`.
  - `currency`: `galleons`, `sicklesPerGalleon` (`17`), `knutsPerSickle` (`29`).
  - `quests` & `items`: Preços `buyPrice`/`sellPrice` unificados para itens do Beco Diagonal, alimentos, poções e vassouras.
  - `salaries`: Pagamentos por cargo (`student_stipend`, `shop_apprentice`, `prefect`, `auror_trainee`, `shop_keeper`, `healer`, `professor`).
  - `fiscal`: `treasuryOrgId`, `commercialTaxPercent` (`4%`), `transferFeePercent` (`2%`), `transferFeeMinAmount` (`50`), `dailySystemMintCapPerChar` (`120`), `suspiciousCreditThreshold` (`150`).

### 2.8 `viccs-needs` — Fome, Sede, Mana e Alimentos
- **Padrão:** `server/resources/viccs-needs/config/default.json`
- **Override:** Crie `server/data/viccs-needs.json` (modelo: `viccs-needs.example.json`).
- **Principais seções:**
  - `featureToggles`: `decayEnabled`, `manaEnabled`, `registerConsumables`, `offlineDecayEnabled`, `notifyCritical`.
  - `vitals`: Intervalos (`decayIntervalMs: 60000`, `manaRegenIntervalMs: 5000`), máximos (`100`), taxas de queda (`hungerDecayPerTick: 1.5`, `thirstDecayPerTick: 2.0`), regeneração de mana (`manaRegenPerTick: 4.0`) e limites críticos de alerta.
  - `consumables`: Catálogo completo de comidas/bebidas (`cauldron_cake`, `chocolate_frog`, `cornish_pasty`, `pumpkin_juice`, `butterbeer`, etc.) com seus deltas de fome, sede, mana e vida.

### 2.9 `viccs-admin` — Painel F4, Permissões Staff, NoClip e Teleportes
- **Padrão:** `server/resources/viccs-admin/config/default.json`
- **Override:** Crie `server/data/viccs-admin.json` (modelo: `viccs-admin.example.json`).
- **Principais seções:**
  - `featureToggles`: Ativa/desativa painel, God Mode, NoClip, Wall Lines, Coords, Teleportes, Inspeção de Inventário, Reviver, Reset/Teste de Cutscenes e comandos (`enableCommands`).
  - `access.roleRules`: Define capacidades de cada grupo (`mod`, `moderator`, `admin`, `super_admin`). Grupos `admin`/`super_admin` possuem `["*"]`.
  - `shortcut`: `{ "key": "f4", "priority": 45 }`.
  - `builderAccess`: `{ "passcodes": ["8827", "4913", "7364"], "pinLength": 4, "maxAttemptsPerMinute": 8 }` — senhas de 4 dígitos para liberar o Build Mode pelo `F4`, com fluxo de pedido/aprovação pessoal por Super Admin.
  - `godMode`, `noclip` (`speed: 4500`, `boost: 3`, `slow: 0.25`, `hideFromPlayers: true`, mapeamento `movement`), `wallLines`, `coords`, `teleport`, `teleportCatalog`.

### 2.10 `viccs-builder` — Build Mode 3D, NPCs & Diálogos
- **Padrão:** `server/resources/viccs-builder/config/default.json`
- **Overrides e Dados:** `server/data/viccs-builder.json` (`.example.json`) e `server/data/viccs-builder-catalog.json` (412 assets HL verificados).
- **Principais seções:** `limits` (`maxPropsTotal`, `maxPropsPerCell`, `minScale`/`maxScale`, `maxEditDistanceCm`), `streaming` (`cellSizeCm`, `activateRadiusCm`, `hibernateAfterMs`), `gizmo`, `npc` (`animationTickMs`, `playerAnimActivationRangeCm`), `dialogue`, `rewards` (`maxGalleonsPerOption`, `maxItemsPerOption`, `maxHousePointsPerOption`) e `rateLimits`.

---

## 3. Lista Completa de Comandos de Chat (`/`)

### 3.1 Comandos do Ecossistema VICCS
| Comando | Aliases | Quem pode usar | O que faz | Resource |
|---|---|---|---|---|
| `/painel` | `/staff`, `/viccsadmin`, `/mod`, `/adminpanel` | Staff (`admin.panel`) | Abre o Painel Administrativo (F4). | `viccs-admin` |
| `/god` | `/godmode` | Staff (`admin.god`) | Liga/desliga invencibilidade total (God Powers). | `viccs-admin` |
| `/nc` | `/noclip`, `/voar` | Staff (`admin.noclip`) | Liga/desliga voo livre atravessando paredes. | `viccs-admin` |
| `/wall` | `/walllines`, `/esp` | Staff (`admin.walllines`) | Liga/desliga linhas/indicadores ESP de jogadores próximos. | `viccs-admin` |
| `/coords` | `/pos`, `/coordenadas` | Staff (`admin.coords`) | Abre o painel F4 diretamente na aba Coordenadas / Raycast. | `viccs-admin` |
| `/tpto <playerId>` | `/ir`, `/goto` | Staff (`admin.teleport.to`) | Teleporta você até o jogador pelo ID de sessão. | `viccs-admin` |
| `/tpme <playerId>` | `/puxar`, `/trazer`, `/bring` | Staff (`admin.teleport.me`) | Traz o jogador conectado até sua posição. | `viccs-admin` |
| `/inspec <playerId>` | `/inspecionar`, `/invsee` | Staff (`admin.inspect.inventory`) | Abre inspeção do inventário e equipamentos de outro jogador. | `viccs-admin` |
| `/reviver <playerId\|all>` | `/revive`, `/curar` | Staff (`admin.revive`) | Restaura 100% de vida/fome/sede/mana de 1 jogador ou de todos (`all`). | `viccs-admin` |
| `/tpcoords <x> <y> <z>` | `/tppos`, `/tpxyz` | Staff (`admin.teleport.coords`) | Teleporta você para coordenadas exatas (em centímetros). | `viccs-admin` |
| `/tpmap` | `/tpwaypoint`, `/tpw`, `/tpm` | Staff (`admin.teleport.waypoint`) | Teleporta até o marcador (waypoint) colocado no mapa do jogo. | `viccs-admin` |
| `/tpworld [destino]` | `/tplocal`, `/irmapa`, `/tpmundo` | Staff (`admin.teleport.maps`) | Sem argumento, abre a aba Teleportes do F4; com destino (`hogwarts`, `beco`, `gringotes`, `azkaban`, etc.), viaja direto. | `viccs-admin` |
| `/fichastatus <id\|#ACCIO-0001\|charId> <pending\|approved\|rejected> [nota]` | `/appstatus`, `/fstatus` | Admin (`admin`, `super_admin`) | Altera status da ficha no Supabase, sincroniza in-game e dispara webhook. | `viccs-characters` |
| `/ficha` ⚠️ | `/perfil`, `/sheet` | Jogador *(se `viccs-characters.featureToggles.enablePlayerCommands: true`)* | Abre a ficha diegética do personagem (por padrão, acesse pelo Livro com `Esc`). | `viccs-characters` |
| `/varinha` ⚠️ | `/wand`, `/ollivanders` | Jogador *(se `enablePlayerCommands: true`)* | Abre os detalhes da varinha pessoal (por padrão, acesse pelo Livro com `Esc`). | `viccs-characters` |
| `/viccsstatus` | `/vstatus` | Admin (`admin`, `super_admin`) | Exibe Era canônica ativa e status de saúde de todos os resources `viccs-*`. | `viccs-core` |
| `/builder [open\|probe\|export\|status]` | `/build` | Admin (`admin`, `super_admin`) | Abre o Build Mode 3D (também acessível no botão `Build Mode` do `F4`), testa modelos ou exporta backup. | `viccs-builder` |
| `/viccsaudit [limite] [resource]` | `/vaudit` | Admin (`admin`, `super_admin`) | Mostra os últimos registros da tabela `viccs_audit`. | `viccs-core` |
| `/resorting [me\|nick\|#id] [motivo]` | — | Admin (`admin`, `super_admin`) | Reseta a Casa de um personagem e reinicia o Chapéu Seletor. | `viccs-sorting` |
| `/chapeu` ⚠️ | `/sorting`, `/selecao` | Jogador *(desativado por padrão: `enablePlayerCommands: false`)* | Inicia/retoma manualmente a cerimônia do Chapéu Seletor quando habilitado. | `viccs-sorting` |

### 3.2 Comandos Base ArcaneMP (`hmp-*`) Ativos
Configurados pelos arquivos `server/data/hmp-*.json` (todos habilitados nos configs atuais, sujeitos às regras de grupo de cada módulo):
- `/admin` (`hmp-admin`), `/characters` (`hmp-characters`), `/house` e `/points` (`hmp-houses`), `/spells` (`hmp-spells`), `/audio` (`hmp-audio`), `/emote` (`hmp-emotes`), `/duel` (`hmp-duels`), `/pvp` (`hmp-pvp`), `/doors` (`hmp-doors`), `/activities` (`hmp-activities`), `/beasts` (`hmp-beasts`), `/blips` (`hmp-blips`), `/business` (`hmp-business`), `/interact` (`hmp-interact`), `/loot` (`hmp-loot`), `/progression` (`hmp-progression`), `/worldstate` (`hmp-worldstate`) e comando de inventário (`allowInventoryCommand: true` em `hmp-inventory.json`).

---

## 4. Atalhos de Teclado (Keybinds)

| Tecla | Função | Contexto / Regra | Onde Configurar |
|---|---|---|---|
| **Segurar `Alt`** | Ativa o **Olho Mágico** (retícula de inspeção de jogadores/alvos a até 18m). Soltar `Alt` fecha automaticamente (ou modo `toggle`). | Apenas fora de menus abertos. | `viccs-ui` (`eye.key`, `eye.mode`) |
| **`F` ou `Enter`** *(com Olho Mágico aberto)* | Confirma/interage com o alvo selecionado no Olho Mágico. | Enquanto o Olho Mágico está visível. | `viccs-ui/client/main.js` |
| **`Esc`** | Abre/fecha o **Livro do Jogador** (Personagem, Varinha, Aulas, Magias, Grimório e Sistema) ou fecha painéis/cutscenes abertas. | Substitui o menu nativo de pausa quando `disableNativePauseMenu: true`. | `viccs-ui` (`book.key`) |
| **`F10`** | *(Exclusivo Staff)* Alterna para o menu nativo de **Configurações / Gráficos / Áudio** do jogo (ou pelo botão **Abrir Menu Nativo (`F10`)** no Painel **`F4`**). | Desativado para jogadores comuns e removido do Livro `[ESC]`. | `viccs-ui` (`book.settingsKey`) + `viccs-admin` (`F4`) |
| **`M`** | Abre o mapa/viagem rápida sem conflitar com o Livro do Jogador. | Fora de interfaces abertas. | `viccs-ui/client/main.js` |
| **`K`** | Abre/fecha o **Painel de Magias** (seleção dos 5 slots da barra). | Livre em gameplay. | `viccs-spells` (`panel.shortcutKey`) |
| **`F6`** | Reabre o pergaminho dos **Termos de Uso**. | Útil para reler regras a qualquer momento. | `viccs-quests` (`shortcuts.reopenTermsKey`) |
| **`F4`** | Abre/fecha o **Painel Administrativo** (incluindo aba de teste da Cutscene do Olivaras para Staff). | Apenas contas autorizadas em `access.roleRules`. | `viccs-admin` (`shortcut.key`) |
| **NoClip (`W/A/S/D`, `Space`, `Ctrl`, `Shift`, `Alt`)** | Move na horizontal (`WASD`), sobe (`Space`), desce (`Ctrl`), acelera 3x (`Shift`) e desacelera 0.25x (`Alt`). | Enquanto NoClip está ativo (`/nc` ou F4). | `viccs-admin` (`noclip.movement`) |
| **Build Mode (`TAB`, `1/2/3`, `O`, `G`, `N`, `Enter`, `Delete`)** | Alterna Painel/Mira/Gizmo (`TAB`), muda Mover/Rotacionar/Escalar (`1/2/3`), Mundo/Local (`O`), gruda no chão (`G`), Noclip (`N`), coloca (`Enter`), remove (`Delete`). | Dentro do Studio `/builder`. | `viccs-builder/client/main.js` |

---

## 5. Boas Práticas Antes de Subir Alterações na VPS

1. **Valide todo `.json` editado** antes de reiniciar (`node -e "JSON.parse(require('fs').readFileSync('arquivo.json','utf8'))"`): uma vírgula sobrando quebra o carregamento do resource.
2. **Mantenha os `.example.json` sincronizados** sempre que adicionar uma nova chave em `config/default.json` ou `server/data/*.json` (sem incluir senhas ou tokens reais).
3. **Nunca commite segredos** (`hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` ou chaves `supabaseServiceKey` em `viccs-core.json`).
4. **Reinício:** Alterações em `server/data/*.json` e `config/default.json` exigem reinício do respectivo resource ou do servidor ArcaneMP para entrar em vigor.

