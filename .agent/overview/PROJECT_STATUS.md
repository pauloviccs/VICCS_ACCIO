# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP `1.21.1` · FW `46.1.0`** *(pacotes mais recentes auditados localmente: **`1.21.1.0.0.14s`** — aba `Atualizar ArcaneMP` no Dashboard, `mods-registry` 16/16, `Stand Up Straight`, `ForgeFx` 15 VFX + `ImperioCurseColors`, `Director Cam`, `First Person`, chips `Vanilla`/`Mods` e `mod_sync.rs`)* + **HMP Foundations (`30` módulos `hmp-*`)** + **`19` recursos `viccs-*`** (**`49` resources ativos**, **`108` tabelas MariaDB**, **`14` manifests de balanceamento**), integrado ao **Painel de Balanceamento e Calendário (`web_accio_adminDashboard`)**, website React 19 / Three.js + Tiptap (`website/`), Supabase PostgreSQL (`ACCIO_Rp`) e desktop launcher Windows em Tauri v2 + Rust (**`v0.0.10.a`**).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python.
- **Frameworks & Libs:** Arcane MP **`1.21.1`** (`FW 46.1.0`; Epic Games compatibility, `wand look`, `voice normalization`, `billboard budget 0/32`, `World.startEvent`, `download-origin-secret`, `max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`), HMP Foundations (`30` módulos `hmp-*`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (lazy), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + `server/runtime-tuning.ps1`, `scripts/sync-news-content.mjs`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (`0.0.10`), pacotes cumulativos em `.agent/vps/updates/` (**`122` pastas**; mais recente: **`1.21.1.0.0.14g`**, rollback: **`pre_14g_14f`**).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, via `hmp-mysql`), Supabase (`ACCIO_Rp` — PostgreSQL 17, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_settings`, `accio_news` v2, `crystal_wallets`, `crystal_ledger`, `client_log_submissions`, Vault e Edge Function `submit-client-log` v2), Discord OAuth2 + Webhooks, CurseForge ModSync (**`16` IDs ativos** em `server/server.json`).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context/, overview/, memory/, assets/, implementation-plans/, keys/ (gitignored), vps/updates/ (122 pastas; até 1.21.1.0.0.14g)
├── client/                      # Binários ArcaneMP v1.21.1 (FW v46.1.0) + files/paks/RemoteAvatar_P.* + speech/ (ONNX) + logs/
├── launcher/                    # Accio RP Launcher v0.0.10.a (Tauri v2 + updater assinado + Enviar Log do Cliente + mod-sync 16 mods + manifest.json)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, IniciarTray.vbs, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs (90 pastas), análises, planos e scripting (incl. housing docs)
│   ├── data/                    # 68 JSONs de configuração (incl. viccs-housing-villages.json [gitignored], viccs-locations.json, viccs-builder-catalog.json, hmp-loot.json, viccs-zones.json) + overrides/
│   ├── resources/               # 48 resources ativos (30 hmp-* + 18 viccs-*, incl. viccs-housing)
│   ├── tests/                   # 75 suítes *.test.js (somadas às 58 em resources/ = 133 arquivos *.test.js)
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
│   ├── migrations/              # 4 migrations SQL (0000_baseline .. 20261229124600_client_log_vault_secret_rpc)
│   └── tests/                   # accio_news_rich_body.test.sql
├── web_accio_adminDashboard/    # Painel web (React 19 + Vite 6 + node:http) — 13 manifests (incl. Housing), calendarEngine, itemsEngine, launcherEngine, manifestEngine, stationsEngine, auth + 6 arquivos de teste
└── website/                     # Plataforma Web ACCIO RP (React 19, Three.js, jsPDF, Supabase, Tiptap v3 lazy, aba Launcher)
```

## Key Files

- **HEAD Git:** wave `1.21.1.0.0.14g` (`1c71512`, `origin/main` sem `--force`; base anterior `14f`: `563b88e`, `14e`: `0a38e71`, `14d`: `3ba9621d`).
- **Pacote Servidor Mais Recente (`1.21.1.0.0.14g`):** `.agent/vps/updates/1.21.1.0.0.14g/server_1.21.1.0.0.14g.zip` (`240.483.419` B, `2.986` entradas, `14` arquivos sobre `14f` incl. `data/viccs-housing-villages.json` gitignored, SHA-256 `90150bfb35ffac5227d45c6bead0b29c410764299539e98e5bf511a376c8ba24`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_GITIGNORED_VILLAGES=True CF_MODS=16 RES_COUNT=48`), rollback `rollback/manifest.json.pre_14g_14f`, manifesto preparado `launcher/manifest.v1.21.1.prepared.json` e [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14g/README-DEPLOY.md).
- **Pacote Cliente (`1.21.1`):** `.agent/vps/updates/1.21.1.0.0.14f/launcher/dist-assets/client/arcanemp-client-1.21.1.zip` (`325.728.215` B, `260` entradas, `CRC=OK`, SHA-256 `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Pacote Dashboard Mais Recente:** `.agent/vps/updates/1.20.3.0.0.12m/dashboard_1.20.3.0.0.12m.zip` *(engines mais recentes em `web_accio_adminDashboard/server/` incluem `launcherEngine.mjs` e descoberta automática dos `13` manifests incl. `viccs-housing`)*.
- **Housing Instanciado & 7 Vilas (`14d`, `14f`, `14g`):**
  - `server/resources/viccs-housing/` (`virtualWorld = 30000 + houseId`, 3 tiers `60/120/220`, `388` props reais + `4` Marcenaria `ls_*`, `16` PNGs raw HL, `7` tabelas `viccs_house*`, `config/balance.manifest.json` com hot-reload `5s` e categoria `Mapa & Minimapa`, `config/villages.default.json`, `server/{villages,map-blips,commands,main}.js`).
  - `server/data/viccs-housing-villages.json` *(gitignored, incluído no ZIP `14g`; apenas `hogsmeade_hub` verificado em `FT_CentralHogsmeade`; `7` vilas e `27` lotes em `pending_capture` para captura via `/housingpin`)*.
  - `server/resources/viccs-ui/server/worldmap-bridge.js` (escuta `viccs:map:housingBlipsUpdated`, merge com `admin_blip_*` sem sobrescrever).
  - `server/resources/viccs-quests/server/service.js` + `server/resources/viccs-builder/server/catalogs.js` (`housing_shop` e `housing_broker` preservados via merge por `id`).
- **ArcaneMP `v1.21.0`–`v1.21.1` & Wand Look (`14e`, `14f`):**
  - `server/resources/viccs-characters/server/{database.js,wand-look.js,handlers.js}` (migration **`v9`** `wand_look_json`, guarda Elder Wand, reapply no relog).
  - `server/resources/viccs-lifeskills/server/main.js:536` (`player.wand.isEquipped()` → `equipped()`).
  - `server/resources/viccs-admin/server/{smoke-1210.js,smoke-wand-1211.js}` (`/test1210` e `/testwand1211` staff-only).
  - `server/server.example.json` (`download-origin-secret`).
- **Admin Radial (`F6`), Build Editor (`412` Props), Criador, Gringottes & Mercado (`12w`–`14c`):**
  - `viccs-admin/ui/radial/` (`13` ações, RBAC, `ESC` por nível, `13` ícones raw HL, `builderAccess` com `scrypt` + `timingSafeEqual`).
  - `viccs-builder/shared/constants.js` (`412` props reais, `15` categorias, `145` ícones raw HL).
  - `viccs-economy/` (Cofre/Baú de Gringottes vinculado ao personagem + chave `soulbound` `gringottes_vault_key` + Mercado Global com escrow e taxa `5%` em Galeões).

## Current Features Implemented

- **Housing Instanciado (`viccs-housing`, `14d`–`14g`):**
  - Interior instanciado fora de Hogwarts (`virtualWorld = 30000 + houseId`; dormitórios proibidos via `assertOutsideHogwarts`), 3 tiers (`cottage_entry` `60p`, `hogsmeade_home` `120p`, `manor_prestige` `220p`), modo decorar isométrico (grade, snap, mover/girar/elevar, copiar, desfazer/refazer, vender 50%), loja NPC Hogsmeade, anti-P2W (Cristais só cosmético, vantagens com teto, score só prestígio sem Taça das Casas), baú doméstico 2 fases, `7` tabelas MariaDB e `balance.manifest.json` (`13º` manifesto no Dashboard, hot-reload `5s`).
  - **Catálogo de 7 vilas (`14g`):** `1` hub verificado (`hogsmeade_hub` com `2` NPCs: `housing_shop_hogsmeade` e `housing_broker_hogsmeade`), `7` vilas e `27` lotes em `pending_capture` (zero coordenadas inventadas), comando staff `/housingpin <villageId> [lotId]` via `hmp-lib.command.createRouter` + `chatCommand` com RBAC assíncrono (`viccsAdmin` / `viccsCore.roles.getPlayerRoleInfo` / `hmpAdmin` / `hmpCore`).
  - **Blips no mapa mundial e minimapa (`14g`):** `viccs_housing_*` filtrando exclusivamente `coordsStatus === "verified"`, merge sem sobrescrever `admin_blip_*`, `8` chaves `map.*` configuráveis no Dashboard, e `housing_shop`/`housing_broker` disponíveis no Criador de NPC.
- **ArcaneMP `v1.21.1` (`14e`–`14f`):**
  - Compatibilidade Epic Games, `voice normalization` (zero `getUserMedia` em CEF), `billboard budget 0/32`, `.fwpak` com hash + `download-origin-secret`, **Wand Look (`v9` `wand_look_json`)** server-authoritative com reaplicação no relog e guarda Elder Wand, smoke tests staff `/test1210` e `/testwand1211`.
- **Menu Radial Administrativo (`F6`), `412` Props, Gringottes & Mercado (`12w`–`14c`):**
  - `13` ações canônicas no radial `F6`, invisível a jogadores comuns (`admin.radial.denied`), `412` props reais no Build Editor (`145` ícones raw HL), criador `FT_HW_HospitalWing` sem rubberband (`exitCreatorBackdrop` com `enabled: false`), Director Cam `F4`, bússola/minimapa sem overlap, Cofre de Gringottes (`300` + degraus + expansão por Cristais) e Mercado Global (escrow, taxa `5%` em Galeões).
- **Life Skills, AutoSeason, HUD & Colecionáveis (`12i`–`12v`):**
  - Coleta na base `Alt+F` até `10,5 m`, gasto de mana com estorno, PT-BR `Corte de Madeira`, VFX mágico, drop coletável no chão, `seasonClock`, HUD minimalista sem `F10`, `viccs-collectibles` (`5` categorias, `14` desafios) e Launcher `v0.0.10.a` com **Enviar log do cliente**.

## Work in Progress / Known Items

- **Deploy e virada na VPS (`45.146.81.41`):**
  - Subir `arcanemp-client-1.21.1.zip` (se ainda não publicado em `:27080/client/`) e `server_1.21.1.0.0.14g.zip` preservando `server/server.json` (`16` IDs CurseForge, `server-token`), segredos, `server/data/overrides/` e eventuais capturas prévias de `server/data/viccs-housing-villages.json`.
  - Trocar `:27080/manifest.json` por `manifest.v1.21.1.prepared.json` **sem BOM** e só virar Supabase `public.accio_settings.launcher_manifest` após HTTP `200` + SHA-256 (`90150bfb…` / `9c50a860…`).
- **Captura in-game das 7 vilas (`14g`):** todas as `7` vilas e `27` lotes permanecem honestamente em `pending_capture` até a equipe capturar as coordenadas reais via **`/housingpin <villageId> [lotId]`**.
- **Mod `#12` (`character`):** Project ID `1868403` em `mods-registry.default.json` (`unresolved`), ainda sem `fileId`/`sha256` verificados (`403` API pública).
- **Segurança/UX:** configurar `builderAccess.passcodeHashes` (`scrypt`) ou `VICCS_BUILDER_PASSCODES` na VPS se desejar PIN global do Build Mode; observar potencial conflito `F6` vs `viccs-quests.reopenTermsKey` e streaming timeout `hogsmeade-station` (`20005 ms`).
- **Dashboard (`web_accio_adminDashboard`):** último zip em `.agent/vps/updates/` é `dashboard_1.20.3.0.0.12m.zip`; avaliar novo pacote/deploy pós-`12m` (`launcherEngine.mjs`, `13` manifests).
- **Arquivos locais fora do git (não commitados propositalmente):** mídia pesada/staging (`.agent/assets/mp4/` `72 MB`, `.agent/assets/pottermore-assets/` `2,87 GB`, `.agent/assets/screenshots/` `91 MB`, `.agent/mods_staging/13a/` `565 MB`), PDFs/ZIPs de referência (`server/.agent/scripting/`), estado runtime (`server/data/overrides/.control/server-status.json`) e `__pycache__`.

## Verification Status (`2027-01-01`)

- **Escala atual:** **`48` resources** (`30` `hmp-*` + **`18` `viccs-*`**), **`105` tabelas MariaDB** (`37` `hmp-*` + **`68` `viccs-*`**), **`68` JSONs** em `server/data/`, **`133` arquivos `*.test.js`** (`58` em `resources/` + `75` em `server/tests/`), **`6` arquivos de teste** em `web_accio_adminDashboard/tests/`, **`13` manifests** `balance.manifest.json`, `2.107` arquivos em `viccs-ui/ui/` (`2.020` assets, `427` em `hl/`), `145` ícones em `viccs-builder/ui/assets/hl-props/`, `13` em `viccs-admin/ui/assets/hl/`, `16` PNGs raw HL em `viccs-housing/ui/assets/`, **`122` pastas** em `.agent/vps/updates/`, `90` pastas em `server/.agent/logs/`, `4` migrations em `supabase/migrations/` e `16` CurseForge IDs ativos em `server/server.json`.
- **Wave `1.21.1.0.0.14g` (`1c71512`):**
  - `node --check`: **OK (`7/7`)** (`main.js`, `commands.js`, `villages.js`, `map-blips.js`, `worldmap-bridge.js`, `catalogs.js`, `service.js`).
  - `node --test` (`viccs-housing/test/*.test.js` + `fix-14g-housing-npc-actions` + `housing-integration` + `arcanemp-1211-migration`): **`54/54 pass, 0 fail` (`235.5ms`)**.
  - `npm --prefix web_accio_adminDashboard test`: **`18/18 pass, 0 fail`**.
  - `start-server.ps1 -CheckOnly`: **`START_SERVER_OK`** (`exe=True`, `ram_mb=16312`, `cpus=12`).
  - Pacote `server_1.21.1.0.0.14g.zip`: **`CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_GITIGNORED_VILLAGES=True CF_MODS=16 RES_COUNT=48`**.
- **QA somente leitura (`14g`):** `5` bugs reais detectados e corrigidos antes do empacotamento (`readHubNpcs`, `normalizeHub`, `behaviorId`, `commands.js` migrado para `hmp-lib.command.createRouter` + `isStaff` assíncrono, `worldmap-bridge.js` export wrapper).

## Next Steps

1. Subir `arcanemp-client-1.21.1.zip` e `server_1.21.1.0.0.14g.zip` na VPS preservando `server/server.json`, segredos, `overrides/` e eventuais capturas de `viccs-housing-villages.json`.
2. Confirmar migration `v9` (`wand_look_json`), tabelas `viccs_house*`, boot `48/48`, HTTP `200` e SHA-256 (`90150bfb…` / `9c50a860…`) antes de virar Supabase `public.accio_settings.launcher_manifest`.
3. Aceite em jogo (`1360x768` e `1920x1080`): Epic Games, `/test1210`, `/testwand1211`, Housing (comprar/decorar/salvar/relogar/visita), `2` blips do Hub Hogsmeade no mapa/minimapa, `housing_shop`/`housing_broker` no Criador de NPC, `/moradia`/`/decorar`/`/lojamoveis`, hot-reload `map.*` no Dashboard e captura das `7` vilas + `27` lotes via `/housingpin <villageId> [lotId]`.
4. Opcional: obter `fileId`/`sha256` do mod `#12` (`1868403`) e gerar novo pacote de deploy do `web_accio_adminDashboard` pós-`12m`.
