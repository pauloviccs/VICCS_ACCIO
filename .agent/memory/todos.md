# TODO List — VICCS Accio HL Server

## Fase 0 — Biblioteca de Contexto & Governança ✅

- [x] Criar `.agent/context/architecture.md`
- [x] Criar `.agent/context/stack.md`
- [x] Criar `.agent/context/database_schema.md`
- [x] Criar `.agent/guidelines/code_style.md`
- [x] Criar `.agent/guidelines/ui_ux.md`
- [x] Criar `.agent/guidelines/resource_conventions.md`
- [x] Criar skills de desenvolvimento (`wand-asset-artisan.md` + SOPs Arcane MP + 4 skills do GDD/Chapéu Seletor + `visual-consistency-and-magic-motion.md`)
- [x] Atualizar `ui_ux.md` e `create-ui-panel.md` com o padrão visual `website/` + ArcaneMP + HL native assets (`Web.createView`/`callEvent`)
- [x] Mapear APIs reais dos 30 módulos HMP Foundations `v0.12.0` e regras de ecossistema em `.agent/context/arcanemp-scripting-foundations.md`
- [x] Criar planos de implementação (`master-plan.md` e `phase-2-core-resources-plan.md`)
- [x] Criar e sincronizar `.agent/overview/PROJECT_STATUS.md`

## Plataforma Web & Pré-Registro (Entregue Antecipadamente) ✅

- [x] Scaffolding do projeto web com Vite 6, React 19, TypeScript e Tailwind CSS v4 (`website/`)
- [x] Modal interativo da Carta de Hogwarts abrindo em perspectiva 3D na primeira visita (`HogwartsLetterModal`)
- [x] Autenticação OAuth2 via Discord associada ao pré-registro oficial
- [x] Estandartes 3D das Quatro Casas com WebGL Three.js e física de tecido (`CastleBanners3D`)
- [x] Criação de personagem em 4 etapas no padrão de Hogwarts Legacy (`WhitelistFormModal`)
- [x] 11 famílias canônicas de cabos de varinhas recortadas em PNG transparente (`public/wands/cutouts/`)
- [x] Pedestal cinematográfico de inspeção com modos `3D Macro` e `Guia de Campo`
- [x] Seletores canônicos de Garrick Ollivanders (madeira, núcleos, comprimento e flexibilidade)
- [x] Motor universal de cores e temas dinâmicos das 4 Casas (`data-house-theme`)
- [x] Cronômetro Apple responsivo com roleta animada sincronizado via Realtime (`AppleTimerModal`)
- [x] Engine de áudio com SFX procedurais (Web Audio API) e player MP3 de 6 faixas (`MusicPlayerWidget`)
- [x] Gerador de pergaminho oficial de admissão em PDF (`jsPDF` + `html2canvas`) e upload em `character_sheets`
- [x] Webhook Discord com Rich Embed diagramado formatado para cada nova submissão (`discordWebhook.ts`)
- [x] Migração oficial do banco de dados Supabase no projeto `ACCIO_Rp` (`siwjyavftankitbdagzo`) via `scripts/migration_accio_rp.sql`
- [x] Controle de acesso RBAC (`user`, `student`, `mod`, `admin`, `super_admin`) e Painel Ministerial (`AdminPanelModal`)
- [x] Auditoria e sincronização completa de documentação (`README.md`, `website/README.md`, `.agent/`)

## Fase 1 — Setup do Servidor Arcane MP ✅ (Ambiente Local Operacional)

- [x] Instalar Arcane MP Server (`1.15.1` / Framework `44.1.1`) no diretório `server/` e launcher em `client/`
- [x] Configurar `server.json` (porta `27016` UDP/TCP local para evitar conflito com Apple Devices em `27015`, `maxplayers: 32`)
- [x] Configurar banco MariaDB local (`hogwartsmp` via `hmp-mysql` + usuário dedicado)
- [x] Instalar HMP Foundations `v0.12.0` (30 resources `hmp-*`) e validar carregamento + migrations (37 tabelas)
- [x] Criar painel gerenciador `Accio_Server_Manager.bat` com opções de Super Admin, backup e logs
- [x] Testar inicialização local e conexão do cliente no servidor
- [ ] Configurar Supabase CLI local (`supabase/`) se necessário para edge functions/migrations
- [x] Endurecer políticas RLS do Supabase (`harden_rls_and_join_ticket_gate` aplicada no `ACCIO_Rp`)
- [ ] Atualizar banco para MySQL 8.x / MariaDB 10.6+ antes da abertura pública em larga escala (se aplicável na VPS)

## Fase 2 — Core Resources, Ponte Universal, Visual & PT-BR ✅ (Concluída & Validada Ao Vivo)

- [x] Desenvolver `viccs-core` (identidade, `EraGate`, `ticketBridge`, auditoria, `safeImport` e eventos compartilhados)
- [x] Desenvolver `viccs-ui` (kit visual `tokens.css`, `ornaments.js`, Pergaminho, Fade, Olho Mágico `Alt`, Livro do Jogador `Esc` e sincronia de tema por casa)
- [x] Desenvolver `viccs-characters` (perfis, 11 famílias de varinhas, ponte Supabase e pré-preenchimento do criador)
- [x] Desenvolver `viccs-sorting` (motor do Chapéu Seletor com 12 dilemas, Hatstall `< 1.6`, persistência `viccs_sorting_sessions` e integração `hmp-houses`)
- [x] Construir Ponte Universal do Ecossistema (`viccs-core/server/ecosystemBridge.js`) conectando os 30 `hmp-*` e 5 `viccs-*`
- [x] Aplicar design system `viccs-ui` / ArcaneMP nas 7 WebViews CEF do `hmp-*` (`hmp-ui`, `hmp-spawn`, `hmp-characters`, `creator.js`, `hmp-inventory`, `hmp-emotes`, `hmp-business`)
- [x] Localizar 100% das interfaces, scripts `hmp-*` (`server.js` / `client.js`) e dados/catálogos de `server/data/` para PT-BR
- [x] Implementar trava anti-loop de áudio pós-Chapéu Seletor (`resolveAudioCue` one-shot + `stopPlayerAudio` em `viccs-ui`)
- [x] Implementar fluxo automático contínuo pós-spawn (`Fade` → `viccs-sorting` → `Fade` → Ficha/Varinha → Olho Mágico `Alt`)
- [x] Implementar ponte segura anti-spoofing Site ↔ Jogo (`server_join_tickets`, `server_link_codes`, RPC `issue_server_link_code`, `TicketModal.tsx`, `ticketBridge.js`, `idx_viccs_profiles_app_unique` e sync `sorted_*`)
- [x] Configurar `server/data/viccs-core.json`, `server/data/viccs-characters.json` e `server/data/hmp-webhooks.json` + aplicar todas as migrations em `scripts/migration_accio_rp.sql` no `ACCIO_Rp`
- [x] Implementar webhooks temáticos deduplicados (Pendente, Aprovado, Reprovado e Chapéu Seletor) + sincronia Supabase ↔ Servidor (`application_status`, `/fichastatus`)
- [x] Integrar escolha prévia de Casa do portal no Chapéu Seletor (`AWAITING_CHOICE`), sincronia bidirecional de Casas e responsividade/cantoneiras fixas no `website/`
- [x] Validar ao vivo no servidor ArcaneMP (`server/.agent/logs/9.log`): boot `34/34` resources, vínculo `ACCIO-*`, Chapéu Seletor -> `Hufflepuff`, sync Supabase e disparo via `hmp-webhooks`
- [x] Gerar e validar dump SQL da Fase 2 para VPS/HeidiSQL (`server/.agent/banco-de-dados/viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql` — 42 tabelas, 25 migrations) e sincronizar monorepo (`9b319bf`) + subtree web (`f4ad0f5`)
- [x] Desenvolver `viccs-admin` (Painel Admin/Moderação com God Powers, NoClip, Wall Lines, Coords + copiar, Teleport To/Me/Coords/Mapa, Inspecionar Inventário, Reviver Jogador e Reviver Todos + necessidades)
- [x] Executar Rework UI/UX completo da Fase 2 (`v0.4.3`: HUD minimalista, Livro `Esc` com Diamond Cards + `AvatarPreview` 3D, Inventário Tarkov + Equipamento 3D `hmp.inventory.ui/v1`, Criador Vanilla JS, Ficha 3D + Varinhas e Câmera Orbital no Chapéu Seletor)
- [x] Expandir aba **Teleportes** do F4 (`56` localidades com Azkaban, Beco Diagonal, Gringotes, Sala Precisa, Provas/Masmorras e retorno a Hogwarts via `/tpworld`), corrigir `options.yaw` sem `position`, estabilizar subníveis `.utoc`, configurar/instalar mod CurseForge `#1520949` e corrigir toggle global `F10` do Menu Nativo em todas as UIs
- [ ] Validar em teste ao vivo na VPS (`45.146.81.41:27016`) os teleports especiais (`Azkaban`, `Beco Diagonal #1520949`, `Sala Precisa`, `Relíquias`, `Loja Assombrada`) e o toggle `F10` após atualizar `server.json` (`"mods": ["1520949"]`) e os resources na VPS
- [ ] Concluir subida definitiva em produção na VPS (usuário MySQL `hogwartsmp` com `GRANT ALL PRIVILEGES`, importação do dump `.sql`, firewall `27016` TCP+UDP e conferência de `server/server.json`)

## Accio RP Launcher (`v0.0.4.a`), ArcaneMP `1.16.1` & Exclusão Sincronizada ✅

- [x] Planejar arquitetura Tauri v2 + Rust + React 19 (`.agent/implementation-plans/accio-rp-launcher-plan.md`) e estruturar `launcher/`
- [x] Gerar ícones e assets oficiais a partir de `.agent/assets/IDV_Logo/logohigh_4x.jpg` (`launcher/scripts/generate-icons.py`)
- [x] Criar gerador de manifesto `launcher/scripts/generate-manifest.mjs` (`npm run manifest`), `scripts/manifest-server.mjs` (porta `27080`) e publicar `launcher_manifest` em `public.accio_settings` (Supabase + `scripts/migration_accio_rp.sql`)
- [x] Implementar login Discord OAuth2 unificado (`auth_loopback.rs`), RPC `issue_server_join_ticket` no Supabase e auto-claim no `viccs-characters`
- [x] Implementar sincronização automática de mods CurseForge (`#1520949` + `library.json` BOM), `customPaks`, runtime ArcaneMP `1.16.1` (`44.1.6`), limpeza `.fwpak`, auto-updater (`updater.rs`) e logs datados (`logger.rs` -> `9/9` testes Rust)
- [x] Remover dependência de GitHub Releases (`githubRepo: ""`) e centralizar downloads em VPS (`45.146.81.41:27080`) + fallback Supabase + guia `GUIA_ATUALIZACAO_E_SINCRONIA.md`
- [x] Implementar sincronização bidirecional completa de **exclusão de personagens** entre ArcaneMP/MariaDB (`viccs_character_profiles` v6, `viccs-characters`, `viccs-sorting`), Supabase (`character_delete_sync_20261201`), Website (`ValidationModal`/`AdminPanelModal`/`GameSyncCodeCard`, push `4f1703d`) e SQL incremental + geral (`73/73` testes `node --test`)
- [x] Lançar **Accio RP Launcher `v0.0.4.a`** (`Accio.RP.Launcher_0.0.4_x64-setup.exe`), restringindo seleção e Play apenas a personagens **aprovados e não deletados** (Realtime + foco + pós-jogo + polling `20s`), atualizar Splash Screen dinâmica e sincronizar `launcher_manifest` no Supabase + manifestos locais
- [x] Atualizar `stack.md`, `database_schema.md`, `master-plan.md`, `launcher/README.md`, `server/README.md`, `PROJECT_STATUS.md`, `memory/*` e `README.md` com o estado verificado em `2026-12-02`

## Fase 3 — PolyZone Studio (`viccs-zones`), Voo Noclip & Polish CEF (`1.64.1.0.0.6i` → `1.64.1.0.0.6n`) ✅

- [x] Implementar `viccs-zones` (`SpatialHashGrid`, `PolyZone`/`BoxZone`/`SphereZone`, banner cinematográfico, modificadores PvP/voo/magias e motor procedural)
- [x] Integrar `/poly` + `/polynodes` + botão exclusivo **`Polyzone`** (`super_admin`) no Painel `F4` (`viccs-admin`) + senha `159159` em `server.json`
- [x] Substituir popups `<select>` brancos do CEF OSR pelo componente escuro `ViccsOrnaments.enhanceSelects()` em todas as interfaces (`viccs-ui`, `viccs-zones`, `viccs-admin`)
- [x] Implementar **Voo Noclip 3D** no `/poly`, **Preview 3D** crash-safe com near-plane clipping e **Visualizador In-Game de Nodes Procedurais**
- [x] Corrigir Blueprints oficiais de recursos (`BP_Moonstone_*`, `BP_Horklump`, etc.), IDs `<= 64` chars, aterramento real no terreno com filtro anti-copa e centralização do banner + barra de voo
- [ ] Extrair `.agent/vps/updates/1.64.1.0.0.6n/server.zip` na VPS e validar em jogo (`/poly`, Noclip, Nodes no terreno, banner e dropdowns)
- [x] Atualizar manifestos, seed SQL, pacote `arcanemp-client-1.16.2.zip`, `hmp-loot.json` e montar pacote de deploy VPS em `.agent/vps/updates/1.62.1/` para o ArcaneMP `1.16.2` (`FW 44.2.0`)
- [x] Criar scripts auxiliares de bandeja Windows para o servidor de manifesto (`scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`) e sincronizar documentação/memória completa do projeto
- [ ] Subir na VPS os binários/manifesto de `.agent/vps/updates/1.62.1/` (`launcher/` + `ArcaneMP 1.16.2`), `Accio.RP.Launcher_0.0.4_x64-setup.exe`, atualizar `accio_settings.launcher_manifest` no Supabase (com `39` resources) e rodar `viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` se o banco da VPS vier do dump `0.4.0`
- [x] **Corrigir avisos de dependências/manifestos (`hmp-pvp` em `viccs-admin/package.json`, `hmp-interact` em `viccs-ui/package.json`, `locations` em `viccs-core/package.json`) e ajustar `hmp-loot.json`** (`5o`); pendente apenas conferência de `package-secret` em `server.json` e job `pippins` se necessário na VPS
- [ ] Subir alterações locais (`1.62.1.0.0.5n` → `1.64.1.0.0.6h`, `.agent/tutorials/` e documentação sincronizada) com commit + push da branch `main` para `origin` (`VICCS_ACCIO.git`)

## Fase 3 — Sistemas Iniciais de Gameplay (Entregues `viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`) 🔄

- [x] `viccs-economy` (política econômica configurável `server/data/viccs-economy.json`, ajuste inicial de Galeões e sincronia Gringotts ↔ Lojas)
- [x] `viccs-needs` (fome, sede, energia e bem-estar em `viccs_character_needs` + barra HUD com ícones SVG)
- [x] `viccs-quests` (Termos de Uso em tela cheia, Carta no inventário, jornada inicial Q1→Q3 no Beco Diagonal/Gringotts, Olivaras cutscene fixa, Chave de Portal → Hogsmeade, vassoura inicial *Aparadora da Lua*, card de recompensa clicável, banners épicos + VFX/SFX oficiais)
- [x] `viccs-spells` (magias básicas, barra rápida de 5 slots em HUD/atributos `K` e persistência `viccs_character_spells` / `viccs_character_spell_slots`)
- [x] **Patches Cumulativos `1.62.1.0.0.5b` → `1.62.1.0.0.5k`:** criador de Vestes sem presets + bloqueio de casas/status zero (`viccs-creator-wardrobe.json`), coordenadas reais do Beco Diagonal (`viccs-locations.json`) + botão `Copiar Todas` no F4, Olho Mágico hold-`ALT` mantendo HUD sem prompt duplicado, Mapa `M` liberando `ESC` e ocultando HUD, ícones PNG estilo Hogwarts Legacy para itens/ações HUD, minimapa clareado, spawn automático na última posição de logout (`hmp-spawn`), Editor Visual de HUD (`viccs_hud_layouts` + `Web.focusView(hudView, false)` ao salvar), notificações `hmp-ui` sutis `top-left` com SFX por severidade (`viccs-notifications.json`) e `114/114` testes `node --test` aprovados.
- [x] **Patches Cumulativos `1.62.1.0.0.5l` → `1.62.1.0.0.5m` (Rework Olivaras HL, Separação Canônica v7 & Staff Test F4):** palco isolado em `interactions.ollivandersStage` (Virtual World `20000+id` + `setVisibleFor` + retorno suave ao ponto de origem), minigame 3 etapas `ui/wand/*` com grade numerada estilo Criador (`01..N` cobrindo todos os `1.034` modelos nativos), câmera calibrada para Horizontal FOV `16:9` (modos `Corpo Inteiro`, `Foco na Varinha` em mão direita, `Erguer Varinha` e cutscene em 2 estágios sem cortar cabeça/axila), persistência separada canônica vs. in-game (`viccs_character_wands` v7 + spawn auto-apply), botão **Testar Varinha** (`admin.quests.testWand`) no Painel F4 e `120/120` testes `node --test` aprovados.
- [x] **Patches Cumulativos `1.62.1.0.0.5n` → `1.62.1.0.0.5p` (Fine-tunings Fase 2, Color Wheel `#RRGGBB`, Ritual de Logout, Minimapa & Retorno Exato no Relog):** persistência exata dos 6 slots de gear/look no relog (`viccs-characters` + `hmp-characters`), política de fala `nonverbal` nos feitiços (`viccs-spells` + `hmp-audio`), roda de cores HSV `#RRGGBB` no Criador CEF (Cabelo, Olhos, Sobrancelhas, Barba + botão `Cabelo`), proteção do minimapa contra clarões de magia (`minimapSpellSuppressMs` + grade `24x24` + opção `useNativeMinimap`), ocultação individual por widget no Editor de HUD, ritual diegético **"Sair e Fechar o Jogo"** (`viccs-ui/ui/logout/*` com sentar/levantar ao relogar), retorno garantido ao ponto exato de log-off (`hmp-spawn` preservando `areaId`/`map` + `viccs-sorting` `autoStartOnOnboarding: false`), correções gerais de `logs/19`, guia `.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md` e **`130/130` testes `node --test` aprovados**.
- [x] **Patch `1.62.1.0.0.5q` (Correções `logs/20`, Hot-Fix Coat/Capa Fantasma, Dreno Contínuo de Mana, Cooldown Toggle, Config Meta & HUD Mágica HL):** corrigido `player.gear.equipped()` como método em `viccs-characters` e `hmp-characters` + limpeza segura de `Back` fantasma/erro `GEAR_SLOT_EMPTY` e `hmp-loot.json` para ArcaneMP `1.16.0+`; criado `server/data/viccs-spells-balance.json` (`.example.json` + `balance.default.json`); implementados consumo/dreno contínuo de mana (`tryDrainMana`, `setManaRegenPaused`, auto-desativação em `forceStop`), cooldown iniciando ao desativar feitiços toggle (`Lumos`), sincronização nativa (`Spells.loadout`/`cast`/`cooldowns`) e animações mágicas a 60fps na HUD (varredura radial `conic-gradient`, `.draining`, aura arcana, `-X/s`, `.no-mana` e `.cd-ready-burst`) com **`134/134` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6a` (ArcaneMP `1.64.1`, Logs `21` & Hot-Fix Definitivo Coat / "Sobretudo reforçado (Comum)"):** corrigido crash `GEAR_SLOTS is not defined` na importação de `viccs-characters/server/handlers.js`; alinhado `HMP_LOOK_KEY = 'look'` à chave real de aparência do `hmp-characters`; implementada limpeza `sanitizeLookGearWithSnapshot` + filtragem de `look.gear` em `onAppearanceChanged`; adicionados `unequip('Back')` incondicional + timer tardio de confirmação (`1200ms`) + `"unaffiliatedBackItemId": ""`; limpo `lootables: []` em `server/data/hmp-loot.json` e atualizada regra de versionamento `1.64.1.*` em `rules.md` com **`135/135` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6b` (Notificações Cooldown `Lumos` + `F10` Exclusivo Staff & Painel `F4`):** normalizados caminhos Unreal (`/Game/.../Spells/Lumos/...` → `Lumos`) em `viccs-spells/server/service.js`, adicionada deduplicação `1200ms` e quebra de linha `overflow-wrap: anywhere` nos toasts `hmp-ui`; removido `F10`/Menu Nativo do Livro `[ESC]` e ocultado na HUD comum, restringindo `F10`/`viccs:ui:nativeMenu:toggle` à Staff (`viccs-ui/server/main.js` + `client/main.js`) e adicionando botão **Abrir Menu Nativo (`F10`)** no Painel `F4` (`viccs-admin`) com **`138/138` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6c` (HUD: Cooldown Sem Loop, Ocultação Total no Mapa `M` & Minimapa Ilustrado HL):** eliminado loop infinito pós-cooldown em `viccs-ui/ui/hud/app.js` + `viccs-ui/client/main.js` + `viccs-spells`; corrigido reaparecimento prematuro da HUD em `tryOpenNativeWorldMap()` (`2600ms` grace + confirmação `nativeMapConfirmedOpen` + `Minimap.state`); criado renderizador cartográfico ilustrado (`#hud-minimap-art` / `hud.minimapStyle: "illustrated"`) substituindo filtros super saturados com **`142/142` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6d` (Sistema de Sentar & Deitar via Olho Mágico `Alt` + `F`):** criado catálogo central `server/data/viccs-seating.json` (+ `.example.json` + `seating.default.json`) cobrindo `10` categorias, todos os `PropTypeIDs` (`bed`, `studydesk`, `chair1p`, `bench2*`, `couch*`, `stooltall`, `stairssit*`, `wallsit`, `groundsit`) e malhas `SM_*` do jogo com animações `enter`/`loop`/`exit` verificadas em `hmp-emotes`; integrado scanner `LevelObjects.seats()`/`objects()`/`World.lineTrace`, âncoras direcionais (`LocalPlayer.anchor`/`releaseAnchor`) e controle de ocupação `SeatingOccupancyTracker` em `viccs-ui` com **`144/144` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6e` (Voice Chat por Proximidade, Cargos em Tempo Real no `F4` & Sync `user_roles`):** criado [`viccs-core/server/roleBridge.js`](server/resources/viccs-core/server/roleBridge.js) sincronizando `public.user_roles` ↔ `hmp-core`; adicionada troca de cargo ao vivo com hierarquia na aba Jogadores do `F4` (`viccs-admin`); criado controlador [`viccs-ui/server/voice.js`](server/resources/viccs-ui/server/voice.js) conectado ao `Voice` nativo do ArcaneMP (`Sussurro 6m` / `Normal 25m` / `Grito 60m`, `F3`/`V`/`F8`, medalhão animado na HUD, indicador em `Nametags` e mute automático ao cair) com **`148/148` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6f` (Modal F4 de Feitiços, Falha Sem Mana & Contador Mágico no Log-Off):** implementado modal mágico no `F4` para ensinar/revogar feitiços de qualquer jogador (incluindo self) persistindo em `viccs_character_spells`; adicionados `Spells.fizzle()` + VFX/SFX de falha ao tentar conjurar sem mana (`viccs-spells`); redesenhado overlay centralizado com astrolábio SVG em `viccs-ui/ui/logout/*` corrigindo `callEvent('ready')` com **`151/151` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6g` (Expansão Sentar + `Espaço`, Correção Grimório `K` & 39 Feitiços/41 Ícones Completos):** ampliado catálogo `viccs-seating.json` (`70+` `propTypes` / `60+` modelos HL), `LevelObjects.near` + probing direcional e cancelamento imediato com `Espaço`; corrigido `Input.showCursor` e payload único de `Events.emitServer` no Grimório `K` + slots `1..5`; baixados/gerados `41` ícones `.png` (`server/resources/viccs-ui/ui/assets/hl/spells/`) e sincronizados todos os `39` feitiços (VFX, SFX, dano/cura/dissipação) em `hmp-spells.json` + `viccs-spells-balance.json` com **`155/155` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6h` (Hotfix `logs/22`: Teleporte/Spawn, Persistência de Roupas/Sobretudo & Alturas/Posições de Sentar/Deitar):** pausado `MapCapture` e `restorePlayerInput()` durante `hmp-spawn:transition` + adicionadas retentativas e fallback em `hmp-spawn/dist/server.js` contra `DestinationTeleport status 4`; adicionados `playerGearChanged` (`allowAllEmpty`), `appearanceOverrides`, filtro de `Overcoat`/`Coat`/`Back` em `look.gear`, settle em ondas (`1200/3200/6500ms`) e recuperação em `hmp:spawn:failed` em `viccs-characters`; corrigidos piso real (`roomFloorZ`), altura segura de colchão (`mattressZ` em camas centralizadas), cadeiras no piso + `AnimStart`, exclusão de `wall`/`stairs`/`ground`/malhas gigantes e fallback de saída para `preSitFloorPos` com **`157/157` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6o` (`viccs-builder`: Build Mode 3D com Gizmo, NPC Studio com Animações em Loop & Diálogos Server-Authoritative + Modal `F4`):** criado resource completo `viccs-builder` (`412` props HL verificados, Gizmo 3D crash-safe em canvas 2D via `Camera.capture()`, Voo Noclip, NPCs `Character.create` + `hmp-npcs`, agendador `500 ms` de animações em loop sobre `10.750+` clipes de `hmp-emotes`, árvore de diálogos com condições/recompensas atômicas + rollback e `once`/`cooldown` em MariaDB, streaming espacial `BuilderSpatialIndex` + `WorldStreamer`, e botão `Build Mode` no Painel `F4` via `admin.builder.manage`) com **`175/175` testes `node --test` aprovados** e pacote `.agent/vps/updates/1.64.1.0.0.6o/server.zip`.
- [x] **Patch `1.64.1.0.0.6p` (Gate de Senha 4 Dígitos `"8827"` & Lista de Requerimentos Super Admin no `F4`):** liberado card **`Build Mode`** no `F4` para toda a staff (`admin.panel`), adicionado modal mágico solicitando PIN de 4 dígitos (`builderAccess.passcodes`: `["8827", "4913", "7364"]`) + formulário de pedido e cadastro de senha pessoal, criada tabela `viccs_builder_access_requests` + lista exclusiva para `super_admin` aprovar/recusar no `F4` e sessão autorizada via `grantAuthorizedSession` no `viccs-builder`, com **`176/176` testes `node --test` aprovados** e pacote `.agent/vps/updates/1.64.1.0.0.6p/server.zip`.
- [x] **Patch `1.64.1.0.0.6q` (Correção Crítica de Boot Client `viccs-builder`):** corrigido `Events.onServer` → `Events.on`, `Input.isKeyDown` → `Key.isDown`, `Hmp.input.shortcuts.register` e contratos `Web.on(viewId, ...)` / `Web.showView` / `Web.hideView` / `Web.emit` em `viccs-builder/client/main.js` e `dialogue-view.js`, adicionado teste de contrato em `builder.test.js` e pacote `.agent/vps/updates/1.64.1.0.0.6q/server.zip` (**`179/179` testes `node --test` aprovados** após ajuste local `willReadFrequently` em `viccs-ui/ui/hud/app.js`).
- [x] **Patch `1.64.1.0.0.6r` (Correções `logs/29` + NoClip Invisível Unificado com Retorno Exato de Roupas):** criada ponte `ViccsCore.noclip` (`noclipBridge.js`) + snapshot/restauração de aparência e roupas (`captureStealthAppearance` / `restoreStealthAppearance` em `viccs-characters`), ocultamento local e remoto em `viccs-admin` (`hideLocal: true`), `viccs-zones` e `viccs-builder`, supressão de `Nametags` em `viccs-ui`, correção de hover no `/builder` para não derrubar/matar ao abrir Gizmo/Painel, prevenção de duplo spawn no `commitProp`, `{ willReadFrequently: true }` no minimapa e pacote `.agent/vps/updates/1.64.1.0.0.6r/server.zip` (**`184/184` testes `node --test` aprovados**).
- [x] **Patch `1.64.1.0.0.6s` (Correções `logs/30` + Mira Universal do Mundo, Voo/Atalhos no Gizmo & Rework Catálogo/NPCs HL):** corrigido import `extractGhostGearSlotsFromLook` em `viccs-characters`; adicionada seleção universal de props nativos (`LevelObjects.describe` + `viccs_world_level_overrides` v2 → **`55` tabelas / `35` migrations**), atalhos HUD (`1,2,3...`) + Voo Livre ativos no Gizmo, 18 placeholders SVG por categoria e galeria oficial HL de arquétipos/feras (**`186/186` testes `node --test` aprovados**, pacote `1.64.1.0.0.6s`).
- [x] **Upgrade ArcaneMP `1.72.2` + Patches `1.72.2.0.0.7a` → `1.72.2.0.0.7c` (`logs/31`..`logs/32`):** atualizado `launcher/manifest.json` para `1.72.2` após diagnóstico de `2026-12-08_13-55-19_log_068.log`; destravado voo `WASD` no `/builder` (`!isChatTypingActive()` contornando `Chat.isUIVisible() === true` no `1.17.2`), removida sobra de Gizmo na Mira, corrigida arte de categorias dark/curiosidades, otimizado `WorldObject` in-place + log de exclusões `viccs-characters` (`7b`), e implementada detecção raio × cápsula 3D (`raySegmentClosestDistance`) + `transformNpc`/`commitNpc` para selecionar e manipular NPCs no Gizmo (`7c`).
- [x] **Upgrade ArcaneMP `1.17.4` + Pacotes `1.17.4.0.0.7a` → `1.17.4.0.0.7c` (`logs/33`..`logs/36`):** atualizado `launcher/manifest.json` para `1.17.4` (`FW 44.3.0`, **`41` resources**); corrigido alinhamento 3D da bounding box e Gizmo (`Quaternion.fromEuler`, `computeBoxCorners`, `Camera.worldToScreen`/`screenToRay`, respawn sync em `commitNpc`) em `1.17.4.0.0.7a`; eliminada sobreposição de nametags de NPCs em HUDs (`#hud-npc-nametags` + `viccs:ui:menuState`), adicionada colisão física `Collider.create` (`viccs-builder/server/colliders.js`) em NPCs e props com bypass de NoClip e corrigida câmera `RMB` 360° no Voo Livre/Gizmo (`1.17.4.0.0.7b` — **`190/190` testes `node --test` aprovados**, `614` arquivos em `server.zip`); configurado `"server-token"` da masterlist (`128` slots, sem senha fixa), endurecido portão de whitelist (`requireWhitelistVerification: true` / `allowAssertedDiscordInDev: false`) e aplicada migration Supabase `harden_rls_and_join_ticket_gate` (`1.17.4.0.0.7c` — `615` arquivos, `15.604.957` bytes).
- [x] **Pacotes `1.17.4.0.0.7d` → `1.17.4.0.0.7h` (`logs/37`..`logs/41`, Create a Shop, Gringotes, Escudo Mágico, Inventário Grid Tarkov/DayZ & Fixes):** modais por listas no `/builder`, **Create a Shop** (`viccs_npc_shops` v3 + NUI `ui/shop/`), menu expansível no Livro `ESC` e fechamento do Mapa `M` via `ESC` (`7d`); **aba Gringotes** no F4, **debuff de mana + Escudo Mágico (`viccs_character_needs` v2) + dano progressivo letal em fome/sede zeradas**, fade suave da HUD no Mapa `M` e conflito `ESC` no Studio/PolyZone resolvido via `viccs:ui:overlayClosed` (`7e`); **Inventário Espacial Grid Tarkov/DayZ** (`viccs_inventory_layouts` v2, `grid-engine.js`, `viccs-inventory.json`, consumo visual em tempo real, **`magic_bag_expander`** com ícone PNG oficial) + fim do loop de "borbulhar" (`Nurturing_Brewing_CompleteBrewing_Play`) e clipes inválidos em NPCs (`7f`); abertura garantida do Grid em `hmp-inventory`, seletor `#inp-node-speaker` por lista e pré-load de soundbanks (`7g`); correção `safeParse` em `consumeFx`, rollback de tile em `actionError`, re-registro resiliente em `viccs-needs`, bloqueio de tecla `I` contra `Equipamento` nativo (`setInventoryKeySwallowed`) e SFX server-authoritative nas lojas (`7h` — **`200/200` testes `node --test` aprovados**, `627` arquivos em `server.zip`).
- [x] **Website Responsivo Mobile + Favicons Multi-Dispositivo:** ajustada responsividade completa para iOS/Android em `website/` e adicionados favicons/ícones de dispositivo, sincronizados com `accio_rp_website.git` (`ce90822`).
- [x] **Auditoria Completa de Logs (`0..35`) & Memória Histórica:** analisados todos os `36` grupos em `server/.agent/logs/`, documentado histórico completo em [`.agent/memory/past_bugs.md`](past_bugs.md) e sincronizados `PROJECT_STATUS.md`, `README.md` e memória do projeto (`2026-12-09` → `2026-12-10`).
- [x] **Pacotes `1.17.4.0.0.7i` → `1.17.4.0.0.7m` (IDV Website, Sentar+Espaço, Coletáveis HL, Builder Fixes, Atlas Medieval 1:1 & Mapas/Diálogo):**
  - Aplicada nova Identidade Visual no `website/` (`341cf1d`) + deploy no repositório `website`.
  - Corrigido desprendimento universal via `Espaço` no sentar/deitar, adicionados todos os coletáveis do HL no Grid Inventory e corrigido catálogo de NPCs em interiores (`1.17.4.0.0.7i`, `d97f7e1`); corrigido bug de TDZ no Studio Builder (`1.17.4.0.0.7j`, `cec43c8`).
  - Bloqueada tecla `T` nativa do menu de feitiços, expostas `interactions` de `viccs-locations.json` no NPC Creator + opções de diálogo (`locationBehaviorId`), ajustadas nametags (altura/alcance), adicionadas transições suaves entre animações (`buildSmoothTransitionChain`), visibilidade de props corrigida, degradê suave no banner de missão, controle preservado após teleporte para Hogsmeade e removida vassoura gratuita pós-Hogsmeade (`1.17.4.0.0.7k`, `8cf3ed5`, `1.17.4.0.0.7l`).
  - Desativado `useMapCapture: false` e removido `backdrop-filter` eliminando glitches visuais em `Lumos` (`logs/45`), adicionada aba `Blips do Mapa` no `F4` e criado Atlas Cartográfico 2D (`M`) + Radar 2D + correção de handshake CEF (`callEvent`/`CustomEvent`) e nomes das 14 regiões + 4 andares de Hogwarts (`1.17.4.0.0.7l` → `1.17.4.0.0.7m`).
- [x] **Pacote `1.17.4.0.0.7n` (Atlas 4K, Radar Tiles, Medalhões Nano Banana HL, Fix Beco Diagonal, `AvatarPreview` 1:1 & Interação NPC Configurável):**
  - Priorizado `LocalPlayer.location().areaId` via `resolveEffectiveAreaId` e geofence em `projection.js`, corrigindo Beco Diagonal exibindo `"dungeon"` e Estação de Hogsmeade abrindo como Castelo de Hogwarts (e calibrados bounds `hogsmeade` 1:1 + rótulo `· AQUI` exclusivo + clipping fora das bordas + trava completa do `MapPawn` nativo ao fechar `M`/`ESC`).
  - Removidos marcos externos de `hl-world-atlas.json` e desligado `showNativeMapIcons: false`; corrigida migration `viccs-admin-blips` (`statements[]` em `hmp-mysql`), removida categoria `"Blips Admin"` (`custom`) e gerados `8` medalhões PNG estilo HL via Nano Banana para todas as categorias semânticas no `F4` e no Mapa `M`.
  - Elevados todos os `9` mapas para **`4K` real** (`4096x4096` / `2730x4096`) + criados `9` tiles leves de radar (`1536px` / `1024x1536`), refeita a NUI do Mapa `M` no padrão Obsidian/Dourado (`tokens.css` + `ornaments.js`) e adicionado redraw instantâneo no `onload` do Radar da HUD.
  - Alterado `claimAvatarPreview` para escala esquelética `1:1` (`scale: 1.0`) resolvendo explosão Chaos Cloth no `ESC` e criada animação de interação configurável (`interaction.interactAnim` + retorno obrigatório ao idle/neutral sem loop infinito no `F`/`ALT`).
- [x] **Pacote `1.17.4.0.0.7o_specs_update` (Otimização de Hardware VPS `WIN-TVJFV24LUKT`: `4424 MB` RAM / `3 vCPUs`):**
  - Criado módulo compartilhado [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) + atalho [`server/Start_Server_VPS_Turbo.bat`](../../server/Start_Server_VPS_Turbo.bat) e atualizados `start-server.ps1` / `server-manager.ps1` com `NODE_OPTIONS=--max-old-space-size=2524 --max-semi-space-size=16`, `UV_THREADPOOL_SIZE=6`, prioridade `High` (`ArcaneMPServer.exe`) / `AboveNormal` (`mysqld.exe`), Alto Desempenho Windows, rotação de logs `25 MB` e calibrador `[T]` de `my.ini` (`innodb_buffer_pool_size = 384M`, `skip-name-resolve`).
  - Corrigido override ativo `showNativeMapIcons: false` em `server/data/viccs-ui.json`, otimizados intervalos CEF (`pollIntervalMs: 220`, `syncIntervalMs: 500`) e `connectionLimit: 12` em `hmp-mysql.example.json` (**`214/214` testes `node --test` aprovados**, pacote `1.17.4.0.0.7o_specs_update` compilado e verificado).
- [x] **Sincronização Completa Cortex, Overview, Memória (`logs/36..49`) & Skills (`2026-12-14`):** atualizados `stack.md`, `architecture.md`, `database_schema.md` (`21` tabelas VICCS / `58` totais / `40` migrations), `arcanemp-scripting-foundations.md`, `rules.md`, `master-plan.md`, `past_bugs.md` (`0..49`), `launcher/README.md`, `README.md`, `PROJECT_STATUS.md`, `7` skills existentes e criadas `3` novas skills (`worldmap-and-radar-2d.md`, `builder-studio-and-shops.md`, `vps-deploy-and-tuning.md` → `26` skills totais).
- [x] Regenerar `launcher/manifest.json` para incluir os `41` resources (`viccs-zones` e `viccs-builder`) e runtime `1.17.4` (`FW 44.3.0`)
- [x] **Upgrade ArcaneMP `1.18.2` (`FW 44.4.0`) + Pacote VPS `1.82.2.0.0.8a` (`2026-12-14`):** atualizadas skills globais e do projeto (`Billboards`, `Shapes`, `AvatarPreview` sem vazamento de luz/neblina/drift/rebuild de roupas, expressões faciais locais, server `.pak` fix), compilado `arcanemp-client-1.18.2.zip` (`257` arquivos, `320.249.990` bytes) + regenerado `launcher/manifest.json` (`41` resources) e empacotado [`.agent/vps/updates/1.82.2.0.0.8a/`](../vps/updates/1.82.2.0.0.8a/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8a.md) (`server.zip`: `703` arquivos, `113.334.728` bytes).
- [ ] `viccs-combat` (PvP e PvE com duelos formais)
- [ ] `viccs-classes` (aulas acadêmicas, matérias e pontuação das Casas)
- [ ] Extrair `.agent/vps/updates/1.82.2.0.0.8a/server.zip` na VPS (`ArcaneMP 1.18.2`), limpar `.packages/`, rodar opção `[T]` no `Accio_Server_Manager.bat` (se ainda não aplicado) e subir via `Start_Server_VPS_Turbo.bat`
- [ ] Atualizar `accio_settings.launcher_manifest` no Supabase e espelhar `manifest.json` + `arcanemp-client-1.18.2.zip` na CDN `:27080` (`scripts/manifest-server.mjs`)

## Fase 4 — Mundo e Imersão ⏳

- [ ] `viccs-world` (clima dinâmico, ciclo dia/noite, estações)
- [ ] `viccs-npc` (NPCs com inteligência, schedules e diálogos)
- [ ] `viccs-beasts` (criaturas mágicas e vivários)
- [ ] `viccs-housing` (acomodações comunais e casas de jogadores)
- [ ] `viccs-crafting` (herbologia e caldeirões de poções)
- [ ] `viccs-social` (chat RP por proximidade, emotes e correio coruja)

## Fase 5 — Administração e Integração Plataforma ⏳

- [x] `viccs-admin` — Painel Administrativo e de Moderação in-game (entregue antecipadamente na Fase 2)
- [ ] `viccs-admin` — Heurísticas anti-cheat server-side (anti-speedhack/teleporte não-autorizado) e auditoria econômica
- [ ] Mover Webhook URL do Discord (`constants.ts`) para Supabase Edge Function / variável server-side segura

## Fase 6 — Polish e Launch ⏳

- [ ] Testes de carga e stress testing
- [ ] Balanceamento geral de feitiços e economia
- [ ] Beta fechado para pioneiros pré-registrados
- [ ] Lançamento público oficial

## Imersão, Controles & Fluxo Pós-Spawn Fase 2 (Concluído em 2026-11-27) ✅

- [x] Governança imersiva (`Alt` vs `Esc` e 6 perguntas) propagada para Fases 2 a 6 em `.agent/`
- [x] `viccs-core`: snapshot do Livro do Jogador, análise de vestes (`summarizeRobesInventory`) e serviços `'book'` / `'reapply-robes'`
- [x] `viccs-ui`: `Alt` Olho Mágico (`handler(physicalKey, state)`, `alt`/`lalt`/`ralt` com debounce e revalidação server-side)
- [x] `viccs-ui`: `Esc` Livro do Jogador (`injectFrameCorners` corrigido em `book/app.js`, pré-aquecimento no `worldReady`, `Game.setPauseMenuEnabled(false)` e bypass `F10`)
- [x] `viccs-characters`: `applyUnaffiliatedOnJoin` (`Outfit_001_Basic` + `Back_001_Basic` antes da Seleção), separação `inventory.patch` (`give`) + `gear.equip` (`variation`) e `PlayerManager.getById`
- [x] `viccs-sorting`: correção `PlayerManager.getById`, teleporte automático para o Salão Principal (`FT_HW_GreatHall` via `player.fastTravel` + fallback) e início automático do Chapéu Seletor pós-criação
- [x] Validação automatizada completa pós-edição (`31/31` testes `node --test`, `node --check` em todos os `.js` e JSONs válidos)
- [x] Teste funcional in-game ao vivo no ArcaneMP local (`127.0.0.1:27016`) — validado em `server/.agent/logs/9.log`
- [ ] Fase 3 (`viccs-houses` — Sala Comunal, Quadro de Pontos e Eventos de Casa integrados ao `book.registerPageProvider` e `eye.registerTargetProvider`)
