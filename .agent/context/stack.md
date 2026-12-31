# Stack Tecnológico — VICCS Accio HL Server

## Runtime & Framework

| Camada | Tecnologia | Versão | Notas |
| -------- | ----------- | -------- | ------- |
| Framework Core | Arcane MP (MafiaHub) | `1.20.3` (FW `46.1.0`) local & Supabase `12o` / VPS `12p` pendente | Binários locais em `v1.20.3` (`max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`), Supabase `public.accio_settings.launcher_manifest` virado em **`1.20.3.0.0.12o`** (sem BOM, `47` resources); pacote servidor **`1.20.3.0.0.12p`** auditado localmente (`rollback: pre_12p`), aguardando deploy VPS e remoção de BOM em `:27080/manifest.json` |
| HMP Foundations | Base Resources (`hmp-*`) | `0.12.0` (`29`) + `hmp-loot 0.13.0` | `30` resources em `server/resources/` (patches locais mínimos documentados em `server/resources/LOCAL_HMP_PATCHES.md`, `hmp-inventory-local-patch.md` e `hmp-ui/dist/index.html` GPU modal `Aguarde`) |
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
| Website | TypeScript + React 19 + Vite 6 | Tailwind CSS v4, Three.js, `AccioIcon` (18 SVGs animados), Tiptap v3 (lazy-loaded só em `NewsAdminPanel`), jsPDF, html2canvas |
| Desktop Launcher (`launcher/`) | Tauri v2 (`~2.12.0`) + Rust + React 19 + TypeScript (`v0.0.10.a` LIVE) | Vite 6, Tailwind CSS v4, **Enviar log do cliente** (`client_log.rs`, `SendClientLogModal.tsx`, `UI_T_FG_OwlMail.png`, Edge Function `submit-client-log` v2 + Vault), `NewsHeroCarousel`, `FloatingUpdateToast`, `<NewsContent>` puro, `tauri-plugin-updater`, `tauri-plugin-process`, `reqwest` (`multipart`), `tokio`, `sha2`, `zip`, NSIS x64 assinado (`latest.json` `0.0.10`) |
| Fonte Compartilhada (`shared/news-content/`) | TypeScript + CSS + Node ESM | Allowlist fechada, validador, extração/fallback legado, `<NewsContent>` e `scripts/sync-news-content.mjs` (`--check`) espelhados em `website/` e `launcher/` |
| Edge Functions | TypeScript (Deno) | `supabase/functions/submit-client-log/index.ts` (**v2 ACTIVE**, `verify_jwt: true`, Vault `0.3.2`) |
| Admin Dashboard (`web_accio_adminDashboard/`) | React 19 + Vite 6 + `node:http` (`server/*.mjs`) | Balanceamento dinâmico via `balance.manifest.json`, **Itens (`itemsEngine`/`ItemsSection`), Estações (`stationsEngine`/`StationsSection`), Calendário/AutoSeason (`calendarEngine`/`CalendarSection`)**, proxy `/api/item-assets`, hot-reload `5s`, RBAC, cache JWT SHA-256 `20s`, rate limit, CSP/HSTS, conflitos 3 vias, órfãos e `/api/server/*` restart programado |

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

## Ecossistema VICCS (17 Resources Autorais em `server/resources/`)

| Resource | Categoria | Função |
| ---------- | ----------- | -------- |
| `viccs-core` | Fundação (`priority 20`) | `19` exports: `EraGate`, `roleBridge`, `noclipBridge`, `viccs_audit`, `ticketBridge`, `ecosystemBridge.js`, `nativeAdoptionBridge.js`, `xpService.js`, **`downedService.js`** (desmaio `90s`), **`mobHealthState.js`**, `damageNumbers`, **`calendarService.js` (AutoSeason server-authoritative)**, **`restartControl.js`** e snapshot do Livro |
| `viccs-items` | Catálogo (`priority 21`) | Fonte única de verdade de itens: schema canônico, aliases, preços reconciliados, overrides dinâmicos, `worldNodes`, `tools` e `worldInteractionService.js` (auto-equip de ferramenta) |
| `viccs-lifeskills` | Ofícios (`priority 32`) | Life Skills v1: `3` cadeias (Herbologia/Poções, Mineração/Forja, Lenha/Marcenaria), `13` estações, `12` nós estáticos, `35` receitas, `4` tabelas `viccs_lifeskill_*`, `hmp-audio` declarado, ritual imediato `Alt+F`, barra GPU `scaleX`, fly-to-bag e `procedural-nodes.js` (`ensureStarted` idempotente + `[procedural-diag]` imediato) |
| `viccs-ui` | Interface & HUD | Design System CEF (`2.092` arq. em `ui/`, `2.013` assets, `425` HL raw, zero `backdrop-filter`), Hub `ESC` (`v6` `system_prefs_json`), **`collectiblesView` (`service.js:660`)**, **Relógio de Estações estilo Don't Starve (`seasonClock`)**, **Olho Mágico deduplicado (`ui/eye/app.js`)**, Grimório, Crosshair (`/mira`, `#xh-anchor`), **Glifo diegético de mob**, **Keybinds (`F7`)**, `camera-controller.js`, **brasão neutro `seals/hogwarts-crest.png`**, Menu Radial `TAB` (`v3`), Inventário Grid Tarkov/DayZ, Atlas 2D 4K (`M`) & Radar, HUD 60fps + `F5` + Voice, `ui/downed/`, `ui/restart/`, `ui/logout/` e `F10` Staff |
| `viccs-characters` | Identidade | Perfis RP (`v6`), 11 varinhas (`v7`), criador Vestes sem presets (`viccs-creator-wardrobe.json`), roda HSV `#RRGGBB`, persistência explícita dos 6 slots, `houseRobes` com cachecol `Neck_001_Basic`, `captureStealthAppearance`/`restoreStealthAppearance`, altura pós-criação (`v8`), portão whitelist estrito e sync Supabase ↔ MariaDB |
| `viccs-sorting` | Admissão | Cerimônia do Chapéu Seletor em fila (`v3`, `ceremony-queue.js`, `viccs_sorting_ceremonies`, `viccs_sorting_ceremony_queue`, `12` dilemas + Hatstall Pottermore, desempate determinístico `["G","R","H","S"]`, escolha final minigame vs `preferred_house` do website, envio aos Salões Comunais e XP `milestone_completed`) |
| `viccs-classes` | Escolar (`priority 52`) | Painel do Aluno, Painel do Professor com CRUD das `18` aulas (reativação automática se todas arquivadas, `v3` `icon`/`archived`), **minigame gerenciável** (cancelar/deletar/expirar/reenviar, fila `pendingMinigamePayload`, `39` feitiços), export **`professions`** (`viccs_character_professions` v2) e pontos de casa |
| `viccs-collectibles` | Progressão (`priority 54`) | **`Guia de Colecionáveis`** no Livro (`id: 'collectibles'`, `order: 54`, zero preview 3D), **5 categorias** (`collectibles`, `combat`, `exploration`, `beasts`, **`field_guide` Revelio/Accio**), `14` desafios, busca anti-spoiler, silhuetas com pista, tracking via `hmp-loot` e celebração `variant-collectible` (`viccs_collectible_progress`, `viccs_challenge_claims`, `viccs_chest_claims`) |
| `viccs-talents` | Progressão | Árvore de talentos (`60` pontos: `1` inicial + `1`/nível até `60`), tecla `T` e acesso pelo hub, validação server-side e guardrail impedindo compra por Cristais (`viccs_character_talents`, `viccs_talent_ledger`) |
| `viccs-admin` | Moderação | Painel `F4` / `/painel`: **`ExecutionEnvironment.maxPlayers`**, card **Cargos Escolares & Profissões**, **Gestão de Quests**, **aba Blips do Mapa**, **aba Gringotes**, cargos + re-sync Supabase, modal de feitiços, Gate Build Mode, `Polyzone`, `F10` Staff, God, NoClip 3D, Wall Lines, Coords, Teleportes e Testar Varinha |
| `viccs-economy` | Economia & Premium | Política econômica central (`viccs-economy.json`), daily mint (`viccs_economy_daily_mint`), Galeões e Gringotts ↔ Lojas, mais ponte autoritativa de **Cristais (`crystals.js` / `Exports['viccs-economy'].crystals`)** vinculada ao Supabase sem conversão para Galeões |
| `viccs-needs` | Gameplay Inicial | Necessidades vitais (`viccs_character_needs` v2 com **`shield` Escudo Mágico**), debuff de regeneração de mana, dano letal em fome/sede zeradas, consumo/dreno contínuo de mana (`tryDrainMana`, `setManaRegenPaused`, `refundMana`), regen e HUD |
| `viccs-quests` | Gameplay Inicial | Termos em tela cheia, Carta, Jornada Q1→Q3 (`onboarding_diagon` editável), **Painel de Gestão de Quests (`v2`, `/questsadmin`, ordem estrita de passos)** e **recompensas de XP configuráveis** (`viccs-xp.example.json`: etapa máx `200`, quest máx `500`, padrão `80`) |
| `viccs-spells` | Gameplay Inicial | Catálogo dos `39` feitiços + **`Nox`**, Grimório `K` e Livro, **conjuntos I–IV persistentes** (`loadout-service.js`, `viccs_character_spell_loadouts` v2 + `active_loadout_index` v3, troca `X`/`U`/badge), fizzle sem mana, política `nonverbal` e dreno contínuo (`Lumos`) |
| `viccs-zones` | Mundo Espacial | PolyZone Studio (`/poly`, `/polynodes`), **PvP global calibrável**, **Pedra da Lua em rota única `Alt+F`** (`hmp-loot.json`: `suppressGameLoot.moonstones: true`, `handleSpellCastOnNodes` bloqueado para `moonstone`), `SpatialHashGrid`, Voo Noclip 3D invisível, Preview 3D near-plane e Banner cinematográfico |
| `viccs-builder` | Construção & NPCs | Build Mode 3D (`/builder`), `412` props HL + Mira Universal, Gizmo 3D (`FreeCam` `RMB`, `Collider.create`), NPC Studio (`interactAnim`, `viccs:map:npcsUpdated`), **diálogos com XP configurável** (`viccs-xp.example.json`), **Create a Shop** (`viccs_npc_shops` v3 + `ui/shop/`) e streaming espacial |
| `viccs-voice` | Voz (`0.1.0`) | Conjuração por voz **server-authoritative** (`speechCastEnabled: true`, `cast: true`) via API nativa local `Speech` (`sherpa-onnx` + `zipformer2` + `whisper/tiny.en`), `18` feitiços aprendidos + **`Nox`**, PTT único configurável (`Mouse 4` protegido), `unwrapSpellsApi()` + mana real via `viccs-spells`/`viccs-needs.refundMana` |

## Ferramentas de Desenvolvimento

| Ferramenta | Uso |
| ----------- | ----- |
| Git | Versionamento (monorepo `VICCS_ACCIO.git` + subtree `accio_rp_website.git`) |
| `node --test` / `node --check` | Suíte unitária/DOM/VM (**`84` arquivos `*.test.js`** no servidor: `52` em `resources/` + `32` em `server/tests/`; **`234/234` na bateria alvo `12p`**; **`18/18` no painel** em `4` suítes; `14/14` Shared/Website/Launcher TS) e validação sintática JS |
| `cargo test` / `tauri build` | Testes unitários Rust (`16/16` aprovados) + validação TS (`4/4` em `clientLogValidation.test.ts`) e empacotamento NSIS assinado (`Accio_RP_Launcher_0.0.10_x64-setup.exe`, `.sig` `keynum=DED6972351D99D15` e `latest.json` **LIVE** em `launcher-updates` e VPS `:27080`) |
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
