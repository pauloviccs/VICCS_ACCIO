# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP `1.20.1` · Framework `46.0.0`** + **HMP Foundations (`29` módulos `0.12.0` + `hmp-loot 0.13.0` + patch local em `hmp-inventory`)**, integrado a website de admissão (React 19 / Three.js + editor Tiptap lazy + `AccioIcon`), Supabase PostgreSQL (`accio_news` v2 + `accio-news-media` + `launcher-updates`) e desktop launcher Windows em Tauri v2 + Rust (**`v0.0.9.a`** / `0.0.9` assinado e **LIVE**).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python (`OpenCV` / `Pillow` / `NumPy`).
- **Frameworks & Libs:** Arcane MP (`1.20.1` local + `manifest.json` · FW `46.0.0`), HMP Foundations (`0.12.0` + `hmp-loot 0.13.0`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (isolado em lazy chunk do admin web), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`server-manager.ps1` / `start-server.ps1`), `scripts/sync-news-content.mjs --check`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `launcher/scripts/generate-manifest.mjs`, `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (`0.0.9.a`), pacotes cumulativos em `.agent/vps/updates/` (**`82` pastas**; mais recente compilado: **`1.20.1.0.0.11i`**, rollback: **`1.20.1.0.0.11h`**; deploy remoto pendente por ausência de SSH/RDP nesta máquina).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, **`78` tabelas / `49` migrations** via `hmp-mysql` — `37` HMP / `17` migrations + `41` VICCS em `32` versões / `12` streams — incluindo `viccs_hub_preferences`, `viccs_problem_reports`, `viccs_crosshair_presets`, `viccs_radial_bindings`, `viccs_quests`, `viccs_character_quest_steps`, `viccs_character_xp`, `viccs_xp_ledger`, `viccs_sorting_ceremonies`, `viccs_sorting_ceremony_queue`, tabelas `viccs_class_*`, `viccs_house_point_entries` e `viccs_character_professions` *[no working tree `logs/64`]*), Supabase (`ACCIO_Rp` — PostgreSQL 17.12, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_news` v2 com `body_doc`/`body_version`/`cover_alt`, `crystal_wallets`, `crystal_ledger`), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949` Diagon Alley London & Knockturn Alley).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context/ (10 .md), overview/, memory/ (past_bugs.md), artifacts/ (navbar_accio_icon_qa.md), implementation-plans/ (17 .md raiz + 17 sistemas-futuros/ + 5 assets-hl/ + 2 arcanemp-updates/), 27 skills (.md), keys/ (gitignored), vps/updates/ (82 pastas até 1.20.1.0.0.11i; rollback: 11h)
├── client/                      # Binários ArcaneMP 1.20.1 (.mafiahub/build-manifest.json em 1.20.1 / c4c93b1, channel=stable) + files/paks/RemoteAvatar_P.* + speech/ (ONNX zipformer2 + whisper/tiny.en) — arcanemp-client-1.20.1.zip
├── launcher/                    # Accio RP Launcher v0.0.9.a (Tauri v2 + updater assinado + NewsHeroCarousel + FloatingUpdateToast + <NewsContent> puro + portal https://acciorp.vercel.app) e manifest.json (1.20.1 / FW 46.0.0)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, IniciarTray.vbs, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs (68 pastas 0..67), scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 65 arquivos JSON de configuração (37 viccs-* + 28 hmp-*, incl. viccs-worldmaps.json, viccs-xp.json, viccs-professions.json)
│   ├── resources/               # 43 resources ativos (30 hmp-* + 13 viccs-*, incl. viccs-classes@1.0.0 e viccs-voice@0.1.0) e 41 suítes *.test.js (431/431 testes no working tree / 428/428 isolado em e3adf04)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP 1.20.1 (22.401.904 B, SHA-256 ca87f9f3...)
│   ├── runtime-tuning.ps1       # Auto-tuning de V8 Heap (NODE_OPTIONS), UV_THREADPOOL_SIZE, prioridade High, log rotation e MariaDB my.ini
│   ├── start-server.ps1         # Launcher headless/VPS com suporte a -AutoRestart e -AutoTuneMysql
│   ├── server-manager.ps1       # Gerenciador interativo (Super Admin, MariaDB, Backups, [T] Otimizar VPS)
│   ├── Accio_Server_Manager.bat # Atalho Windows do painel gerenciador
│   ├── Start_Server_VPS_Turbo.bat # Atalho direto Modo Performance VPS (-AutoRestart)
│   └── server.json              # Configuração local do servidor (porta 27016, masterlist 128 slots; gitignored)
├── shared/
│   └── news-content/            # Fonte única (8 arquivos; 7 espelhados Website ⇄ Launcher, exceto news-content.test.ts): types, allowlist fechada, validator, legacy v1→v2, <NewsContent> e news-content.css
├── supabase/
│   ├── migrations/              # 0000_baseline.sql + 20261217103000_accio_news_rich_body.sql (aplicada ao vivo em ACCIO_Rp)
│   └── tests/                   # accio_news_rich_body.test.sql (testes transacionais RLS/allowlist/bucket)
└── website/                     # Plataforma Web ACCIO RP (v1.0.0, React 19, Three.js, jsPDF, Supabase, Nova IDV, NewsSection portal, NewsAdminPanel Tiptap v3 lazy p/ admin/super_admin, CrystalsModal, AccioIcon 18 SVGs)
```

## Key Files

- **Server & Runtime:** `server/ArcaneMPServer.exe`, `server/server.json`, `server/runtime-tuning.ps1`, `server/start-server.ps1`, `server/server-manager.ps1`, `server/Accio_Server_Manager.bat`, `server/Start_Server_VPS_Turbo.bat`.
- **Launcher & Sync:** `launcher/package.json` (`0.0.9`), `launcher/src-tauri/tauri.conf.json` (`0.0.9`), `launcher/manifest.json` (`1.20.1` / `FW 46.0.0`), `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` (`258` entradas / `321.710.906` B / SHA-256 `4dc1d828…`), `launcher/latest.json` (`0.0.9`), `scripts/sync-news-content.mjs`, `scripts/manifest-server.mjs`, `scripts/ManifestTray.ps1`.
- **VPS Package Latest:** `.agent/vps/updates/1.20.1.0.0.11i/server_1.20.1.0.0.11i.zip` (`944` arquivos, `131.576.315` B, SHA-256 `fa1f7a3fb86d64a16160278e9a797b9ca3c15b011f5085336de05b81f92a0b44`), [README-DEPLOY.md](../../.agent/vps/updates/1.20.1.0.0.11i/README-DEPLOY.md).
- **Shared & Database:** `shared/news-content/` (`8` arquivos), `scripts/migration_accio_rp.sql`, `supabase/migrations/0000_baseline.sql`, `supabase/migrations/20261217103000_accio_news_rich_body.sql`, `supabase/tests/accio_news_rich_body.test.sql`.
- **Cortex & Patch Docs:** `.agent/context/stack.md`, `.agent/context/architecture.md`, `.agent/context/database_schema.md`, `.agent/context/hmp-inventory-local-patch.md`, `.agent/context/bug-hunting-pipeline-accio.md`, `.agent/context/learn-more-words-vocabulario-accio.md`, `.agent/memory/past_bugs.md`.

## Current Features Implemented

- **Fundação, Ponte Nativa & Sistema de XP (`viccs-core` `1.0.0`):** `EraGate`, `roleBridge` (`user_roles` ↔ `hmp-core`), `viccs_audit`, `ticketBridge`, `noclipBridge` (`ViccsCore.noclip`), `ecosystemBridge.js`, `nativeAdoptionBridge.js` e **`xpService.js`** (contrato único `xp.grant` server-authoritative com ledger idempotente `viccs_xp_ledger`, `viccs_character_xp`, curva configurável em `server/data/viccs-xp.json`: `100` XP nv.1, `+75`/nível, `50` feitiço, `40` lição, além de fontes preparadas para quests/mobs/coleta).
- **Hub do Menu de Pausa, Grimório no Livro, Radial `TAB`, Inventário, Crosshair & Voz (`viccs-ui` `1.0.0` + `hmp-inventory` `0.12.0`):**
  - **Hub do Menu de Pausa (`ESC`, `viccs-ui:4`):** evolução do Livro do Jogador com perfil à esquerda (brasão, casa/ano, local, nível/XP, vitais % via `viccs-needs`, Galeões, voz), grade de destinos em 2 colunas (disponíveis: inventário, feitiços, animações, personagens, livro do aluno, mapa, voz, ajuda, relatar problema, Painel do Professor p/ docentes e Editor de Crosshair; bloqueados com motivo sem emitir evento), `viccs_hub_preferences`, `viccs_problem_reports` com rate-limit e snapshot server-side (`server/hub-snapshot.js`, `hub.registerDestination`, atualização ao vivo por eventos sem polling no CEF).
  - **Grimório de Feitiços dentro do Livro:** fonte única do `viccs-spells` renderizada diretamente na página do Livro e no modal `K` (com scroll interno corrigido sem corte em `1360x768`/`1920x1080`, sem conjuntos bônus).
  - **Crosshair Personalizável (`viccs-ui:5`, `/mira` & Hub):** editor estilo Valorant/CS2 (`ui/crosshair/`), até `12` presets por personagem (`viccs_crosshair_presets`), importar/exportar código `ACCIO-XH1:...`, detecção dupla do botão direito (`mouse2` shortcut + poll `33ms`), log diagnóstico `[crosshair:diag]`, e **âncora central fixa `#xh-anchor` fora de `#hud-root`** (`e3adf04`, offsets inteiros `Math.round`, `0.00px` de desvio em `1360x768` e `1920x1080`, visível só com RMB pressionado).
  - **Inventário Grid Tarkov/DayZ, Radial `TAB`, Compartimento Seguro & Equipamento 3D:** `viccs_inventory_layouts` v2 + `viccs_radial_bindings` v3 (badges `TAB 4–8` sincronizados ao vivo na grade; slots fixos `1–3` sem badge), motivos reais em PT-BR no compartimento seguro (recusa honestamente o 5º item sem substituir o 4º), imagens originais HL (`ui/assets/hl/gear/`, `wands/`, `icons/`) e rótulos legíveis no Equipamento 3D (nunca hash cru), layout flex column sem overlap e SFX único discreto por categoria (`450 ms`).
  - **Atlas Cartográfico 2D Medieval 4K (`M`), Radar, Bússola, HUD 60fps & Voz:** `viccs-worldmaps.json`, `9` mapas 4K + `9` tiles de radar + `8` medalhões PNG HL, `AvatarPreview`, Voice Chat `3/7/15 m` (`F3`/`V`/`F8`), `viccs-ui` zero `backdrop-filter`.
  - **Patch Local `hmp-inventory 0.12.0` (`dist/server.js`, gitignored):** convergência estrita pós-`NATIVE_APPLY_FAILED` em `rev + 1` (`.agent/context/hmp-inventory-local-patch.md`).
- **Ciclo Escolar Completo (`viccs-classes` `1.0.0`, `priority 52`):**
  - **Painel do Aluno (`viccs-ui/ui/book/classes-tab.js`):** capítulos `Meu Registro`, `Aulas`, `Estudos`, `Minha Casa`, `Escola`, `Quadribol`; sub-abas `Horário`, `Aulas Marcadas`, `Minhas Aulas` (`18` aulas do programa em `6` matérias), `Caderno de Reposições` (`6` páginas na Season 1).
  - **Painel do Professor (`ui/teacher/`):** visível apenas para quem possui papel em `viccs_class_teachers` (`teacher` no Hub, abertura via `Events.onClient` + log `[teacher:open]`), exibe **todas** as `18` aulas do programa (com os mesmos ícones HL) e aulas marcadas (`Minha Aula` vs `Corpo Docente`), edição auditada (`INSERT IGNORE` em `seedCatalog`, `updateLesson`, `viccs:classes:curriculumUpdated`), chamada/presença, pontos de casa, aba **Cerimônia** do Chapéu Seletor e ferramenta **Ensinar Feitiço**.
  - **Minigame de Aprendizado de Feitiços (`ui/minigame/`):** canvas CEF para os `39` feitiços (traçado do movimento da varinha seguindo ponto luminoso), tentativas configuráveis (padrão `3`), telemetria mínima validada no servidor; concede feitiço, conclusão da lição e XP só após aprovação server-side (prática sem duplicar se já aprendido).
  - **Correção de Boot (`0a8027c`):** usa `Imports.get` e APIs reais do host no boot (sem `Exports.import`), com teste de regressão dedicado.
- **Cerimônia do Chapéu Seletor em Fila (`viccs-sorting` `1.0.0`, migration `v3`):**
  - Fila conduzida pelo corpo docente (`ceremony-queue.js`, `viccs_sorting_ceremonies`, `viccs_sorting_ceremony_queue`) no Salão Principal; reusa as `12` perguntas + `1` Hatstall de `viccs-sorting/config/default.json` (método Pottermore); desempate determinístico `tieBreakOrder: ["G","R","H","S"]` (prioridade `preferredHouse`, zero `Math.random`); escolha final lado a lado entre minigame e `preferred_house` do website; aplicação automática de `Neck_001_Basic` + vestes em `viccs-characters` (`houseRobes`); envio final aos Salões Comunais, XP `milestone_completed` idempotente e auditoria completa.
- **Gestão de Quests da Equipe (`viccs-quests` `1.0.0`, migration `v2`):**
  - Painel separado `viccs-quests/ui/editor/` aberto pelo botão **Gestão de Quests** no `F4` ou `/questsadmin`, capability `admin.quests.manage` (`admin`, `super_admin`, `bootstrap`).
  - Tabelas `viccs_quests` e `viccs_character_quest_steps`, CRUD completo (criar, editar, duplicar, ativar/desativar, arquivamento suave/exclusão auditada), seed idempotente de `onboarding_diagon` editável como qualquer quest, objetivos/marcadores/diálogos e recompensas (itens, Galeões, feitiço, pontos de casa e XP por etapa e total via `viccs-core`).
- **Administração (`viccs-admin` `1.0.0`):** painel `F4` / `/painel` com capability `admin.school.manage` corrigida em `ALL_CAPABILITIES` (`34dcfaf`), contenção/scroll da aba **Blips do Mapa** (`34dcfaf`), **Gestão de Quests** (`0a17d05`), **Gringotes**, cargos + re-sync Supabase, modal de feitiços, PIN do Build Mode + requerimentos Super Admin, `Polyzone`, `F10` Staff, NoClip 3D, Wall Lines, Coords e Testar Varinha.
- **Conjuração por Voz Server-Authoritative (`viccs-voice` `0.1.0`):** API nativa local `Speech`, `speechCastEnabled: true`, PTT único configurável, `unwrapSpellsApi()` com mana real e reembolso (`viccs-needs.refundMana`), `18` feitiços `nativeCastable: true` aprendidos (equipados ou não nos 4 slots).
- **Identidade, Economia, Necessidades, Feitiços, PolyZone, Builder & Web/Launcher:** `viccs-characters` (`v8`), `viccs-economy` (Galeões + Cristais), `viccs-needs` (`v2`), `viccs-spells` (`39` feitiços, `4` slots), `viccs-zones`, `viccs-builder` (`v3` NPC Shops, 412 props), Launcher Tauri v2 (`0.0.9.a` live) e Website React 19 (`https://acciorp.vercel.app/` live).

## Work in Progress / Uncommitted Local Changes

- **Working tree fora dos commits (`logs/64` + adendo de XP):** alterações ainda não commitadas em `server/data/viccs-xp.example.json`, `server/data/viccs-professions.example.json`, `viccs-admin`, `viccs-builder`, `viccs-characters/ui/app.js`, `viccs-classes` (`professions` / migration v2 / `test/logs64-fixes.test.js` com `3` testes), `viccs-core/server/xpService.js`, `viccs-quests` (XP Q1–Q3) e `viccs-ui` (brasão neutro `seals/hogwarts-crest.png` para `Sem Casa` / `school-*`). *(Nota: os arquivos de `logs/64` entraram nos pacotes `11h`/`11i` gerados do working tree, mas ainda não estão em commit isolado no Git.)*
- **Arquivos locais pré-existentes fora de commit:** `M .agent/vps/updates/1.19.3.0.0.9{b,c,d,e}/README-DEPLOY.md` e untracked em `.agent/` (`artifacts/`, `assets/`, `context/bug-hunting-pipeline-accio.md`, `context/learn-more-words-vocabulario-accio.md`, `implementation-plans/icones-*`, `vps/updates/1.20.1.0.0.11a..11i/`) + `server/.agent/implementation-plans/plano-implementacao-hub-menu-pausa.md`.
- **Deploy remoto pendente na VPS (`45.146.81.41`):** pacote **`1.20.1.0.0.11i`** compilado e auditado localmente; upload e restart remoto aguardam acesso SSH/RDP.
- **Limitações / Pendências Conhecidas:**
  - `Web.focusView(view, true)` no `ArcaneMPClient.dll` `1.20.1` mantém captura combinada de teclado e mouse (sem API JS de `GameAndUI`).
  - Subtree `website/` divergido no remoto (`accio_rp_website.git`).
  - `client/build-manifest.json` na raiz ainda exibe metadata `1.16.1` (binários e `.mafiahub/build-manifest.json` estão em `1.20.1`).
  - Pacotes/preços BRL/gateway de Cristais pendentes em `website/src/lib/crystalsCatalog.ts`.
  - Sistemas futuros ainda em planejamento em `.agent/implementation-plans/sistemas-futuros/`.

## Verification Status (`2026-12-29`)

- **Servidor — Working tree completo (`server/resources/**/*.test.js`, `41` arquivos):** **`431/431` testes aprovados** (`0` falhas, `13.29s`).
- **Servidor — Worktree isolado em `e3adf04`:** **`428/428` testes aprovados** (`0` falhas, `13.24s`; diferença exata = `3` testes untracked em `viccs-classes/test/logs64-fixes.test.js`).
- **Notícias / Editor (`shared/news-content/news-content.test.ts`, `website/tests/newsEditorSchema.test.ts`):** **`10/10` aprovados** (`0` falhas, `0.23s`).
- **Sync de Fonte Única (`node scripts/sync-news-content.mjs --check`):** **OK** (`7` arquivos sincronizados).
- **Pacote VPS mais recente (`1.20.1.0.0.11i`):** `944` arquivos, `131.576.315` B, SHA-256 `fa1f7a3fb86d64a16160278e9a797b9ca3c15b011f5085336de05b81f92a0b44`, `bad_crc = null`, `bad_slash = 0`, `secret_leaks = []`, `test_leaks = []`, `missing_must_have = []`, `43` resources (`30 hmp-*` + `13 viccs-*`).
- **Launcher Rust (`cargo test`):** não re-executado nesta rodada; último registro verde: **`10/10` aprovados** (`2026-12-25`).

## Next Steps

1. Efetuar deploy remoto do pacote **`1.20.1.0.0.11i`** na VPS (`45.146.81.41`) conforme [README-DEPLOY.md](../../.agent/vps/updates/1.20.1.0.0.11i/README-DEPLOY.md) (backup de `server/` para `server_backup_1.20.1.0.0.11h/`, extrair na pasta pai de `server/`, limpar `server/.packages/`, subir `Start_Server_VPS_Turbo.bat`).
2. Reteste dirigido em jogo: crosshair central imóvel (`#xh-anchor`) em `1360x768` e `1920x1080` apenas com botão direito pressionado, `18` aulas do programa editáveis no Painel do Professor, cerimônia do Chapéu Seletor em fila, Painel de Quests (`F4` / `/questsadmin`) e cargos/profissões.
3. Avaliar commit isolado do lote `logs/64` + adendo de XP atualmente no working tree e reconciliar o subtree `website/` quando houver atualização web.
