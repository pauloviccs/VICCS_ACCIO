# Stack Tecnológico — VICCS Accio HL Server

## Runtime & Framework

| Camada | Tecnologia | Versão | Notas |
| -------- | ----------- | -------- | ------- |
| Framework Core | Arcane MP (MafiaHub) | `1.21.1` (FW `46.1.0`) local / pacote `14g` auditado | Binários locais em `v1.21.1` (Epic Games compatibility, `wand look`, `voice normalization`, `billboard budget 0/32`, `download-origin-secret`, **`16` mods CurseForge** em `server/server.json`); pacote cumulativo mais recente auditado localmente: **`1.21.1.0.0.14g`** (`rollback: pre_14g_14f`, `manifest.v1.21.1.prepared.json` sem BOM) |
| HMP Foundations | Base Resources (`hmp-*`) | `0.12.0` (`29`) + `hmp-loot 0.13.0` | `30` resources em `server/resources/` (patches locais mínimos documentados em `server/resources/LOCAL_HMP_PATCHES.md`, `hmp-inventory-local-patch.md`, `hmp-spawn/dist/server.js` cross-map `13e` e `hmp-ui/dist/index.html` GPU modal `Aguarde`) |
| Server Runtime | Node.js | 18+ LTS | Runtime dos serverScripts |
| Client Runtime | V8 (Sandboxed) | Embarcado | Execução isolada no cliente |
| UI Framework | CEF (Chromium) | Embarcado | Renderiza HTML/CSS/JS sobre o jogo |

## Linguagens

| Contexto | Linguagem | Padrão |
| ---------- | ----------- | -------- |
| Server Scripts | JavaScript (ES2022+) | Módulos, async/await, classes |
| Client Scripts | JavaScript (ES2022+) | Sandbox V8 |
| UI Panels | HTML5 + CSS3 + JavaScript | Web standards |
| Shared Scripts | JavaScript (ES2022+) | Lógica compartilhada client/server |
| Config Files | JSON | Configurações parametrizadas |
| Website | TypeScript + React 19 + Vite 6 | Tailwind CSS v4, Three.js, `AccioIcon` (18 SVGs animados), Tiptap v3 (lazy-loaded só em `NewsAdminPanel`), aba Launcher (`LauncherAdminPanel`, `LauncherDownloadButton`), jsPDF, html2canvas |
| Desktop Launcher (`launcher/`) | Tauri v2 (`~2.12.0`) + Rust + React 19 + TypeScript (**`v0.0.12.a` LIVE**) | Rework wireframe (trilho `64px`, hero bordô/ouro, abas segmentadas, `AccountDrawer`), logos SVG oficiais (`launcher/public/assets/logo/`), `LAUNCHER_DISPLAY_VERSION` via `env!("CARGO_PKG_VERSION")`, fix `os error 32` (`sync_all` + `drop`), `mod_sync.rs` (`CF Error 25` + `latestUpdatedFile` + prioridade), **Enviar log do cliente** (`submit-client-log` v2 + Vault), `tauri-plugin-updater` assinado (**`latest.json` `0.0.12` LIVE**) |
| Fonte Compartilhada (`shared/news-content/`) | TypeScript + CSS + Node ESM | Allowlist fechada, validador, extração/fallback legado, `<NewsContent>` e `scripts/sync-news-content.mjs` (`--check`) espelhados em `website/` e `launcher/` |
| Edge Functions | TypeScript (Deno) | `supabase/functions/submit-client-log/index.ts` (**v2 ACTIVE**, `verify_jwt: true`, Vault `0.3.2`) |
| Admin Dashboard (`web_accio_adminDashboard/`) | React 19 + Vite 6 + `node:http` (`11` engines `server/*.mjs`) | **`14` manifests** `balance.manifest.json`, **Atualizar ArcaneMP (`arcanempEngine`), Moradias Sala Precisa (`housingCoordsEngine`), Tela de Carregamento (`loadingEngine`), Fila & Cargos (`queueEngine`), Itens (`itemsEngine`), Estações (`stationsEngine`), Calendário (`calendarEngine`), Launcher (`launcherEngine`)**, proxy `/api/item-assets`, hot-reload `5s`, RBAC, conflitos 3 vias, histórico/undo e restart programado |

## Banco de Dados & Backend

| Serviço | Tecnologia | Uso |
| --------- | ----------- | ----- |
| Banco Primário (Jogo) | MySQL / MariaDB | Via hmp-mysql (HMP Foundations) |
| Backend Plataforma | Supabase | Auth, Storage, Realtime, Edge Functions |
| Banco Supabase | PostgreSQL | Dados do website, analytics, logs |

## HMP Foundations (Base)

Resources padrão do Arcane MP que utilizamos como fundação:

| Resource | Função |
| ---------- | -------- |
| `hmp-lib` | Utils, validação, comandos, localização, logging |
| `hmp-mysql` | Conexão pooled MySQL/MariaDB |
| `hmp-core` | Accounts, identity, characters, groups |
| `hmp-ui` | Notifications, dialogs, menus, inputs |
| `hmp-characters` | Criação e seleção de personagens |
| `hmp-houses` | Casas de Hogwarts, sincronização |
| `hmp-inventory` | Sistema de inventário base |
| `hmp-spawn` | Spawn e persistência de localização |
| `hmp-blips` | Marcadores no mapa e minimapa |
| `hmp-interact` | Zonas e prompts de interação |
| `hmp-shops` | Lojas e comércio |
| `hmp-pvp` | Arbitragem PvP |
| `hmp-admin` | Moderação e administração |
| `hmp-audio` | Playback de áudio via Wwise |
| `hmp-webhooks` | Envio de Rich Embeds e notificações para webhooks Discord |

## Ecossistema VICCS (19 Resources Autorais em `server/resources/`)

| Resource | Categoria | Função |
| ---------- | ----------- | -------- |
| `viccs-core` | Fundação (`priority 20`) | `19` exports: `EraGate`, `roleBridge`, `noclipBridge`, `viccs_audit`, `ticketBridge`, `ecosystemBridge.js`, `nativeAdoptionBridge.js`, `xpService.js`, **`downedService.js`** (desmaio `90s`), **`mobHealthState.js`**, `damageNumbers`, **`calendarService.js` (AutoSeason server-authoritative)**, **`restartControl.js`**, `mods-registry.default.json` (`15` verificados + `1520949` = `16` ativos; mod `#12` `1868403` `unresolved`) e snapshot do Livro |
| `viccs-items` | Catálogo (`priority 21`) | Fonte única de verdade de itens: schema canônico, aliases, preços reconciliados, overrides dinâmicos, `worldNodes`, `tools` e `worldInteractionService.js` (auto-equip de ferramenta) |
| `viccs-lifeskills` | Ofícios (`priority 32`) | Life Skills v1: `3` cadeias PT-BR (Herbologia/Poções, Mineração/Forja, Corte de Madeira/Marcenaria), `13` estações, `12` nós estáticos, `35` receitas, `4` tabelas `viccs_lifeskill_*`, `hmp-audio` declarado, mana na coleta com estorno, ritual `Alt+F` até `10,5m`, VFX Niagara/varinha, barra GPU `scaleX`, cooldown visual, fly-to-bag e `procedural-nodes.js` |
| `viccs-ui` | Interface & HUD | Design System CEF (`2.107` arq. em `ui/`, `2.020` assets, `427` HL raw, zero `backdrop-filter`), Hub `ESC` (`v6` `system_prefs_json`), **`collectiblesView`**, **Relógio de Estações (`seasonClock`)**, **Olho Mágico deduplicado (`ui/eye/app.js`)**, bússola sem sobreposição nos graus (`#hud-compass-marker-pill`), `.hud-minimap-region` sem overflow, brasão `ACCIO_4Colors_RBG.svg` em cross-fade, barra de XP, sem `F10` nativo, Grimório, Crosshair (`/mira`, `#xh-anchor`), Glifo diegético de mob, Keybinds (`F7`), `camera-controller.js`, Menu Radial `TAB` (`v3`), Inventário Grid Tarkov/DayZ com drop no chão, Atlas 2D 4K (`M`) & Radar, HUD 60fps + `F5` + Voice, `ui/downed/`, `ui/restart/`, `ui/logout/` |
| `viccs-characters` | Identidade | Perfis RP (`v6`), 11 varinhas (`v7`), criador com taxonomia nativa e swatches honestos (`.is-indexed`), interior iluminado `FT_HW_HospitalWing`, colisão sempre ativa (`MOVE_Falling` corrigido), `exitCreatorBackdrop()` com `enabled: false` (zero rubberband), Vestes sem presets (`viccs-creator-wardrobe.json`), roda HSV `#RRGGBB`, persistência dos 6 slots, `houseRobes` com cachecol `Neck_001_Basic`, `captureStealthAppearance`/`restoreStealthAppearance`, altura pós-criação (`v8`), portão whitelist estrito e sync Supabase ↔ MariaDB |
| `viccs-sorting` | Admissão | Cerimônia do Chapéu Seletor em fila (`v3`, `ceremony-queue.js`, `viccs_sorting_ceremonies`, `viccs_sorting_ceremony_queue`, `12` dilemas + Hatstall Pottermore, desempate determinístico `["G","R","H","S"]`, escolha final minigame vs `preferred_house` do website, envio aos Salões Comunais e XP `milestone_completed`) |
| `viccs-classes` | Escolar (`priority 52`) | Painel do Aluno, Painel do Professor com CRUD das `18` aulas (reativação automática se todas arquivadas, `v3` `icon`/`archived`), **minigame gerenciável** (cancelar/deletar/expirar/reenviar, fila `pendingMinigamePayload`, `39` feitiços), export **`professions`** (`viccs_character_professions` v2) e pontos de casa |
| `viccs-collectibles` | Progressão (`priority 54`) | **`Guia de Colecionáveis`** no Livro (`id: 'collectibles'`, `order: 54`, zero preview 3D), **5 categorias** (`collectibles`, `combat`, `exploration`, `beasts`, **`field_guide` Revelio/Accio**), `14` desafios, busca anti-spoiler, silhuetas com pista, tracking via `hmp-loot` e celebração `variant-collectible` (`viccs_collectible_progress`, `viccs_challenge_claims`, `viccs_chest_claims`) |
| `viccs-talents` | Progressão | Árvore de talentos (`60` pontos: `1` inicial + `1`/nível até `60`), tecla `T` e acesso pelo hub, validação server-side e guardrail impedindo compra por Cristais (`viccs_character_talents`, `viccs_talent_ledger`) |
| `viccs-admin` | Moderação | Painel `F4` / `/painel` + **Menu Radial `F6`** (toggle, `mod`+ apenas, invisível a jogadores, auditoria `admin.radial.denied`, `13` ações alinhadas, RBAC `open-polyzone` só `super_admin`, `ESC` por nível, favoritos por `characterId`, `13` ícones raw HL), **Director Cam** (`ESC` + `hideHud`), `builderAccess` hardened (`scrypt` + `timingSafeEqual`, zero PIN texto plano, `VICCS_BUILDER_PASSCODES`), `ExecutionEnvironment.maxPlayers`, Cargos Escolares & Profissões, Gestão de Quests, Blips do Mapa, Gringotes, cargos + re-sync Supabase, modal de feitiços, `Polyzone`, God, NoClip 3D, Wall Lines, Coords, Teleportes e Testar Varinha |
| `viccs-economy` | Economia & Premium | Política econômica central (`viccs-economy.json`), daily mint (`viccs_economy_daily_mint`), **Cofre/Baú de Gringottes** vinculado ao personagem (`gringottes-db.js`, `gringottes-vault.js`, Ragnok, `300` + degraus `20`/`40`/`60` + expansão por Cristais, chave `soulbound` `gringottes_vault_key`, transferência atômica 2 fases), **Mercado Global** (`market-db.js`, `market-service.js`, escrow, order book, price discovery, taxa `5%` em Galeões, Cristais bloqueados) e ponte autoritativa de **Cristais (`crystals.js` / `Exports['viccs-economy'].crystals`)** |
| `viccs-needs` | Gameplay Inicial | Necessidades vitais (`viccs_character_needs` v2 com **`shield` Escudo Mágico**), debuff de regeneração de mana, dano letal em fome/sede zeradas, consumo/dreno contínuo de mana (`tryDrainMana`, `setManaRegenPaused`, `refundMana`), regen e HUD |
| `viccs-quests` | Gameplay Inicial | Termos em tela cheia, Carta, Jornada Q1→Q3 (`onboarding_diagon` editável), **Painel de Gestão de Quests (`v2`, `/questsadmin`, ordem estrita de passos)** e **recompensas de XP configuráveis** (`viccs-xp.example.json`: etapa máx `200`, quest máx `500`, padrão `80`) |
| `viccs-spells` | Gameplay Inicial | Catálogo dos `39` feitiços + **`Nox`**, Grimório `K` e Livro, **conjuntos I–IV persistentes** (`loadout-service.js`, `viccs_character_spell_loadouts` v2 + `active_loadout_index` v3, troca `X`/`U`/badge), fizzle sem mana, política `nonverbal` e dreno contínuo (`Lumos`) |
| `viccs-zones` | Mundo Espacial | PolyZone Studio (`/poly`, `/polynodes`), **PvP global calibrável**, **Pedra da Lua em rota única `Alt+F`** (`hmp-loot.json`: `suppressGameLoot.moonstones: true`, `handleSpellCastOnNodes` bloqueado para `moonstone`), `SpatialHashGrid`, Voo Noclip 3D invisível, Preview 3D near-plane e Banner cinematográfico |
| `viccs-builder` | Construção & NPCs | Build Mode 3D (`/builder`), **catálogo completo de `412` props HL** (`15` categorias PT-BR, `visualCost`, `145` ícones raw HL, `379/410` mapeados) + Mira Universal, Gizmo 3D (`FreeCam` `RMB`, `Collider.create`), NPC Studio (`interactAnim`, `viccs:map:npcsUpdated`, ações `gringottes_vault`, `gringottes_issue_key`, `market_open`), **diálogos com XP configurável** (`viccs-xp.example.json`), **Create a Shop** (`viccs_npc_shops` v3 + `ui/shop/`) e streaming espacial |
| `viccs-voice` | Voz (`1.21.0`) | Conjuração por voz **server-authoritative** (`speechCastEnabled: true`, `cast: true`) via API nativa local `Speech` (`sherpa-onnx` + `zipformer2` + `whisper/tiny.en`), `18` feitiços aprendidos + **`Nox`**, PTT único configurável (`Mouse 4` protegido), zero `getUserMedia` em CEF, `unwrapSpellsApi()` + mana real via `viccs-spells`/`viccs-needs.refundMana` |
| `viccs-housing` | Moradias (`14d`–`14r`) | Modo **Sala Precisa (`Sanctuary`, `13` locks nativos)** + fallback legado `Três Vassouras`, expansões negociáveis em Galeões (Ala I–III, 4 viveiros, `dressing_01..04`, `3` presets), 3 tiers (`60/120/220`), `388` props + `4` Marcenaria, `22` assets UI, portas opcionais configuráveis, HUD minimalista, `10` tabelas `viccs_house*`, `14º` `balance.manifest.json` (hot-reload `5s`), `/housingpin` e blips `viccs_housing_*` |
| `viccs-loading` | Entrada (`14l`–`14m`) | Tela de carregamento configurável (vídeo `.mp4` + áudio YouTube autoplay, botões, controles minimalistas) e fila invisível por prioridade de cargo (`Fundador 100`, `Staff 80`, `VIP 50`, `Padrão 0`, mínimo `8s`) |

## Ferramentas de Desenvolvimento

| Ferramenta | Uso |
| ----------- | ----- |
| Git | Versionamento (monorepo `VICCS_ACCIO.git` + subtree `accio_rp_website.git`) |
| `node --test` / `node --check` | Suíte unitária/DOM/VM (**`156` arquivos `*.test.js`** no servidor: `68` em `resources/` + `88` em `server/tests/`; **`10` arquivos de teste** no painel — **`44/44` pass** na `14s`) e validação sintática JS |
| `cargo test` / `tauri build` | Testes unitários Rust (**`23/23` pass** com `-j 1`) + validação TS (`4/4` em `clientLogValidation.test.ts`) e empacotamento NSIS assinado (`Accio_RP_Launcher_0.0.12_x64-setup.exe`, `.sig` `DED6972351D99D15` e `latest.json` **`0.0.12` LIVE** em `launcher-updates` e VPS `:27080`) |
| `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` | Painel Windows + iniciador VPS com [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`NODE_OPTIONS` V8 heap, `UV_THREADPOOL_SIZE`, prioridade `High`/`AboveNormal`, `[T]` MariaDB `my.ini`) |
| `scripts/manifest-server.mjs` | Servidor HTTP leve na VPS (`45.146.81.41:27080`) para `/manifest.json`, `/launcher/*.exe`, `/mods/*.zip` e `/client/*.zip` (com bandeja Windows em `scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`) |
| Vite 6 + TypeScript | Build, `tsc --noEmit` e bundling de `website/` e `launcher/` |
| Python / OpenCV | Processamento e recorte alfa de assets de varinhas |
| Supabase CLI / SQL | Migrations versionadas (`supabase/migrations/`) e testes transacionais (`supabase/tests/`) aplicados ao `ACCIO_Rp` |

## Integrações Web (Website)

| Tecnologia | Uso |
| ----------- | ----- |
| Three.js | Estandartes 3D das Quatro Casas |
| jsPDF + html2canvas | Geração de ficha oficial em PDF e upload no Storage |
| Web Audio API + HTMLAudioElement | SFX procedurais e trilha sonora orquestral MP3 |
| Discord OAuth2 + Webhooks | Autenticação de jogadores e Rich Embeds ministeriais |

## Networking

| Aspecto | Detalhe |
| --------- | --------- |
| Protocolo | MafiaNet (UDP) + HTTP/TCP | Mesma porta para jogo e download de `.fwpak` |
| Porta | 27016 (Dev Local) / 27015 (Padrão) | Porta local alterada para 27016 para evitar conflito com `AppleMobileDeviceProcess.exe` em `127.0.0.1:27015` |
| Replicação | Interest-based spatial grid |
| VoIP | Proximity Voice (Opus, server-relayed) |
| Instâncias | Virtual Worlds para isolamento |
