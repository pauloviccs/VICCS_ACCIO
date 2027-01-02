# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP `1.21.1` · FW `46.1.0`** + **HMP Foundations (`30` módulos `hmp-*`)** + **`19` recursos `viccs-*`** (**`49` resources ativos**, **`108` tabelas MariaDB**, **`14` manifests de balanceamento**), integrado ao **Painel de Balanceamento e Calendário (`web_accio_adminDashboard`, `11` engines)**, website React 19 / Three.js + Tiptap (`website/`), Supabase PostgreSQL (`ACCIO_Rp`) e desktop launcher Windows em Tauri v2 + Rust (**`v0.0.12.a` LIVE**).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python.
- **Frameworks & Libs:** Arcane MP **`1.21.1`** (`FW 46.1.0`; Epic Games compatibility, `wand look`, `voice normalization`, `billboard budget 0/32`, `World.startEvent`, `download-origin-secret`, `Sanctuary` / Sala Precisa), HMP Foundations (`30` módulos `hmp-*`), CEF OSR, Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (lazy), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + `server/runtime-tuning.ps1`, `scripts/sync-news-content.mjs`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (**`0.0.12` LIVE**), pacotes cumulativos em `.agent/vps/updates/` (**`136` pastas**; mais recentes: **`1.21.1.0.0.14s`** e **`launcher-0.0.12`**).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, via `hmp-mysql`), Supabase (`ACCIO_Rp` — PostgreSQL 17, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_settings`, `accio_news` v2, `crystal_wallets`, `crystal_ledger`, `client_log_submissions`, Vault e Edge Function `submit-client-log` v2), Discord OAuth2 + Webhooks, CurseForge ModSync (**`16` IDs ativos**).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context/, overview/, memory/, assets/, implementation-plans/, keys/ (gitignored), vps/updates/ (136 pastas; até 1.21.1.0.0.14s e launcher-0.0.12)
├── client/                      # Binários ArcaneMP v1.21.1 (FW v46.1.0) + files/paks/RemoteAvatar_P.* + speech/ (ONNX) + logs/
├── launcher/                    # Accio RP Launcher v0.0.12.a (Tauri v2 + rework wireframe + SVG oficiais + updater assinado + mod-sync 16 mods + manifest.json)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, IniciarTray.vbs, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs (97 pastas), análises, planos e scripting (incl. housing docs)
│   ├── data/                    # 68 JSONs de configuração (incl. viccs-housing-villages.json [gitignored], viccs-locations.json, viccs-builder-catalog.json, hmp-loot.json, viccs-zones.json) + overrides/
│   ├── resources/               # 49 resources ativos (30 hmp-* + 19 viccs-*, incl. viccs-housing e viccs-loading)
│   ├── tests/                   # 88 suítes *.test.js (somadas às 68 em resources/ = 156 arquivos *.test.js)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP v1.21.1
│   ├── runtime-tuning.ps1       # Auto-tuning de V8 Heap, UV_THREADPOOL_SIZE, prioridade e MariaDB
│   ├── start-server.ps1         # Launcher headless/VPS (-CheckOnly, -AutoRestart, -AutoTuneMysql)
│   ├── server-manager.ps1       # Gerenciador interativo
│   ├── Accio_Server_Manager.bat # Atalho Windows do painel gerenciador
│   ├── Start_Server_VPS_Turbo.bat # Atalho Modo Performance VPS (-AutoRestart)
│   ├── server.example.json      # Template v1.21.1 (incl. download-origin-secret)
│   └── server.json              # Configuração local do servidor (gitignored; 16 IDs CurseForge)
├── shared/
│   └── news-content/            # Fonte única de notícias v2 (Website ⇄ Launcher)
├── supabase/
│   ├── functions/               # submit-client-log/index.ts
│   ├── migrations/              # 4 migrations SQL
│   └── tests/                   # accio_news_rich_body.test.sql
├── web_accio_adminDashboard/    # Painel web (React 19 + Vite 6 + node:http) — 14 manifests, 11 engines (incl. arcanempEngine, housingCoordsEngine, loadingEngine, queueEngine) + 10 arquivos de teste
└── website/                     # Plataforma Web ACCIO RP (React 19, Three.js, jsPDF, Supabase, Tiptap v3 lazy, aba Launcher)
```

## Key Files & Releases

- **HEAD Git:** `bcdefa1` (`origin/main` sem `--force`; rework launcher `v0.0.11.a`: `d7c4c2f`; wave `14s`: `58cf4cd`; `14r`: `daa3099`; `14q`: `02b3833`; `14p`: `323b50c`; `14o`: `9d06313`).
- **Live Remoto Verificado (`2027-01-02`):**
  - Supabase Storage `launcher-updates/latest.json`: **`0.0.12`** (assinado, Minisign `DED6972351D99D15`).
  - VPS `45.146.81.41:27080/manifest.json`: **`launcher=0.0.12.a`**, **`server=1.21.1.0.0.14s`**, **`49` resources**, **`16` mods** (`launcher/manifest.json` local alinhado, **sem BOM**).
- **Pacote Servidor (`1.21.1.0.0.14s`):** `.agent/vps/updates/1.21.1.0.0.14s/server_1.21.1.0.0.14s.zip` (`243.469.212` B, `3.195` entradas, `12` overrides, SHA-256 `6432c81db016124d539785ded70531db121dab23b11e34b5f2da1dbb861856cd`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), rollback `pre_14s_14r`.
- **Pacote Dashboard (`1.21.1.0.0.14s`):** `dashboard_1.21.1.0.0.14s.zip` (`1.320.172` B, `78` entradas, SHA-256 `9b2659854add194a05b2c4da2185543d5a795d5683c23bd5f713607ad2047c28`, `DASH_CRC=OK DASH_LEAKS=0`).
- **Release Launcher (`v0.0.12.a`):** `Accio_RP_Launcher_0.0.12_x64-setup.exe` (`9.275.691` B, SHA-256 `5f72f8d8f0ae868b975e4a4f255b1965a6e0b4bedb7cd3b127c03e11a6ff1c92`) + `.sig` (`452` B, SHA-256 `4b968c4c9a803ecab0757f87c46d773ef245184610eec35d92b247aad293c013`), rollback `0.0.11` em `.agent/vps/updates/launcher-0.0.12/rollback/`.

## Current Features Implemented

- **Accio RP Launcher (`v0.0.12.a`, `d7c4c2f` + `bcdefa1`):**
  - Wireframe modernizado (trilho `64px`, hero bordô/ouro sem costura vertical, abas segmentadas `Visão geral` / `Notas de atualização`, botão `Jogar` em pílula, `AccountPill` + `AccountDrawer` `340px` com trap `Tab`, Destino Staff, zero emojis, zero rolagem horizontal em `1360×768` e `1920×1080`).
  - Logos vetoriais oficiais em SVG (`launcher/public/assets/logo/`), botão de toast em bordô/ouro, `LAUNCHER_DISPLAY_VERSION` derivado de `Cargo.toml` (`env!("CARGO_PKG_VERSION")`), fix `os error 32` (`sync_all` + `drop(out)` + retry) e `mod_sync.rs` (`CF Error 25`, `latestUpdatedFile`, ordenação por `priority`).
- **Dashboard (`web_accio_adminDashboard`, `11` engines, `14` manifests):**
  - Aba **Atualizar ArcaneMP** (`arcanempEngine.mjs`), **Moradias — Âncoras & Vilas** em modo Sala Precisa + editor de portas de lotes (`housingCoordsEngine.mjs`), **Tela de Carregamento** (`loadingEngine.mjs` + `FilePickerField`), **Fila & Cargos de Prioridade** (`queueEngine.mjs`), **Itens**, **Estações**, **Calendário/AutoSeason** e **Launcher**.
- **Housing — Sala Precisa (`viccs-housing`, `14d`–`14r`):**
  - Modo **`Sanctuary`** (`13` locks nativos, `roomId = "house:" + houseId`, `viccs_house_sanctuary_{layouts,history}`, `viccs_house_expansion_ops`, debounce `2s`, rollback versionado), expansões compráveis/negociáveis em Galeões (Ala I–III, 4 viveiros, `dressing_01..04`, `3` presets), fallback legado `Três Vassouras`, preços balanceados (`1.500/18.000`, `4.500/55.000`, `12.000/150.000`), HUD minimalista dentro da casa, retorno garantido a `VW 0`, portas opcionais configuráveis, blips `viccs_housing_*`, `housing_broker` (`brokerOnly: true`) e hot-reload `5s`.
- **Combate, PvP, Debuffs, Drops & Peso (`14k`–`14q`):**
  - Feitiços server-authoritative (cooldown/mana, `Avada Kedavra`, `Crucio`, `Imperius` Mente Controlada, debuffs pesados balanceáveis com VFX global no alvo e UI ajustável), HUD PvP igual aos mobs (`viccs:combat:pvpDamage` + dano flutuante), queda/desmaio real no chão, drop ao morrer preservando `safePins`, pilar de luz bem visível (`TTL 190 s`), peso afetando mobilidade (mochila cheia não corre), anel 3D `F3` (`Shapes` RGBA 0..1), polyzone com cor + `locked` + área completa de Hogwarts (`hogwarts_castle_area`).
- **Inventário & Equipamentos (`14q`):**
  - Apply/persistência server-authoritative com verificação pós-condição (`GEAR_APPLY_NOT_CONFIRMED`), cancelamento de checkpoints via `restoringGeneration` + proteção `30s`, `8` PNGs raw `UI_T_Empty_*.png`, drag-and-drop, duplo clique, comparação rápida, toast diegético, chimes Web Audio e animações 60fps.
- **Tela de Carregamento & Fila Invisível (`viccs-loading`, `14l`–`14m`):**
  - Vídeo `.mp4` + áudio YouTube autoplay, controles minimalistas, botões configuráveis no Dashboard e fila invisível por prioridade de cargo (`Fundador 100`, `Staff 80`, `VIP 50`, `Padrão 0`, tempo mínimo `8s`).
- **6 Mods & Compatibilidade (`14s`):**
  - `Stand Up Straight` (`posture-service.js`), `ForgeFx` (`15` Niagara VFX reais) & `ImperioCurseColors` (com fallback nativo), `Director Cam` (fecha F4 + `180ms` + rollback), `First Person` (fim do toggle otimista + avisos `F7`) e chips `Vanilla`/`Mods` no Criador de Personagem.
- **Core, Economia, Progressão & ArcaneMP `v1.21.1`:**
  - `viccs-core`, `viccs-items`, `viccs-lifeskills` (ALT + anti-parede em nodes), `viccs-ui`, `viccs-characters` (migration `v9` `wand_look_json`), `viccs-sorting`, `viccs-classes`, `viccs-collectibles`, `viccs-talents`, `viccs-admin` (Radial `F6`, `/test1210`, `/testwand1211`), `viccs-economy` (Gringottes + Mercado Global `5%`), `viccs-needs`, `viccs-quests`, `viccs-spells`, `viccs-voice` (`1.21.0`), `viccs-zones`, `viccs-builder` (`412` props).

## Work in Progress / Known Items

- **Captura in-game das 7 vilas (`viccs-housing-villages.json`):** lotes ainda marcados como `pending_capture` até captura via `/housingpin` ou editor de portas no Dashboard.
- **Mod `#12` (`character`):** Project ID `1868403` em `mods-registry.default.json` (`unresolved`, API pública `403`).
- **Aceite em jogo pendente (`14s` + `0.0.12.a`):** validar auto-update `0.0.11 → 0.0.12.a` sem loop de atualização, aba `ArcaneMP`, `Director Cam`, `First Person`, chips `Vanilla`/`Mods`, `ForgeFx` e `ImperioCurseColors`.
- **Arquivos locais fora do git (não commitados propositalmente):** mídia pesada/staging (`.agent/assets/mp4/`, `.agent/assets/pottermore-assets/`, `.agent/assets/screenshots/`, `.agent/mods_staging/`), `.exe`/`.sig`/`.key`/`.env`/`.zip`, `server/.agent/scripting/` PDFs/ZIPs, `server/data/overrides/` e `__pycache__`.

## Verification Status (`2027-01-02`)

- **Escala atual verificada em disco:** **`49` resources** (`30` `hmp-*` + **`19` `viccs-*`**), **`108` tabelas MariaDB**, **`68` JSONs** em `server/data/`, **`156` arquivos `*.test.js`** (`68` em `resources/` + `88` em `server/tests/`), **`10` arquivos de teste** em `web_accio_adminDashboard/tests/`, **`14` manifests** `balance.manifest.json`, **`11` engines** no Dashboard, `2.114` arquivos em `viccs-ui/ui/` (`2.027` em `assets/`, `433` em `assets/hl/`), `145` ícones em `viccs-builder/ui/assets/hl-props/`, `13` em `viccs-admin/ui/assets/hl/`, `22` em `viccs-housing/ui/assets/`, **`136` pastas** em `.agent/vps/updates/`, **`97` pastas** em `server/.agent/logs/`, `4` migrations em `supabase/migrations/` e **`16` CurseForge IDs ativos**.
- **Suites verdes mais recentes:**
  - Launcher `v0.0.12.a`: **`23/23` Rust (`cargo test -j 1 --lib`)**, **`4/4` TS (`clientLogValidation.test.ts`)**, `tsc -b && vite build` (`3,40 s`), `HTTP 200` + SHA-256 conferido no Supabase Storage.
  - Wave `14s`: **`44/44` Dashboard**, **`54/54` (`viccs-core` + `viccs-spells`)**, **`5/5` Rust `mod_sync`**, `START_SERVER_OK`.
  - Waves `14o`–`14r`: `14o` (`97/97` + `34/34`), `14p` (`162/162` + `34/34`), `14q` (`75/75`), `14r` (`158/158` + `36/36`).

## Next Steps

1. Confirmar em cliente real a atualização `0.0.11 → 0.0.12.a` sem novo prompt de update e com logos SVG oficiais.
2. Executar aceite em jogo (`1360×768` e `1920×1080`) da wave `14s` (`ArcaneMP` tab, `Director Cam`, `First Person`, `Vanilla`/`Mods`, `ForgeFx`, `ImperioCurseColors`).
3. Capturar portas/lotes reais das 7 vilas via `/housingpin` ou Dashboard `Moradias — Âncoras & Vilas`.
4. Opcional: resolver `fileId`/`sha256` do mod `#12` (`1868403`).
