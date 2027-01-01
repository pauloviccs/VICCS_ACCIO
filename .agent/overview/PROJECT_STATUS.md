# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP `1.21.1`** *(pacote cumulativo mais recente auditado localmente: **`1.21.1.0.0.14g`**, incl. catálogo de `7` vilas `pending_capture` + `/housingpin`, fix `housing_shop`/`housing_broker` no NPC Creator e blips de Housing no mapa/minimapa via Dashboard)* + **HMP Foundations (`30` módulos `hmp-*`)** + **`18` recursos `viccs-*`** (`48` resources ativos, `105` tabelas MariaDB, `13` manifests de balanceamento), integrado ao **Painel de Balanceamento e Calendário (`web_accio_adminDashboard`)**, website React 19 / Three.js + Tiptap (`website/`), Supabase PostgreSQL (`ACCIO_Rp`) e desktop launcher Windows em Tauri v2 + Rust (**`v0.0.10.a`**).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python.
- **Frameworks & Libs:** Arcane MP (`1.20.3` · FW `46.1.0`; `max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`), HMP Foundations (`30` módulos `hmp-*`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (lazy), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + `server/runtime-tuning.ps1`, `scripts/sync-news-content.mjs`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (`0.0.10.a`), pacotes cumulativos em `.agent/vps/updates/` (**`118` pastas**; mais recente: **`1.20.3.0.0.14c`**, rollback: **`pre_14c`** / `manifest.json.pre_14c_14b`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, via `hmp-mysql`), Supabase (`ACCIO_Rp` — PostgreSQL 17, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_settings`, `accio_news` v2, `crystal_wallets`, `crystal_ledger`, `client_log_submissions`, Vault e Edge Function `submit-client-log` v2), Discord OAuth2 + Webhooks, CurseForge ModSync (**`16` IDs ativos** em `server/server.json`).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context/, overview/, memory/, assets/, implementation-plans/, keys/ (gitignored), vps/updates/ (118 pastas; até 1.20.3.0.0.14c)
├── client/                      # Binários ArcaneMP v1.20.3 (FW v46.1.0) + files/paks/RemoteAvatar_P.* + speech/ (ONNX) + logs/ (ArcaneMP.log, cef.log)
├── launcher/                    # Accio RP Launcher v0.0.10.a (Tauri v2 + updater assinado + Enviar Log do Cliente + mod-sync 16 mods)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, IniciarTray.vbs, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs (90 pastas; até logs/89), análises, planos e scripting
│   ├── data/                    # 66 JSONs de configuração (incl. viccs-locations.json, viccs-builder-catalog.json, hmp-loot.json, viccs-zones.json) + overrides/
│   ├── resources/               # 47 resources ativos (30 hmp-* + 17 viccs-*)
│   ├── tests/                   # 71 suítes *.test.js (somadas às 52 em resources/ = 123 arquivos *.test.js)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP v1.20.3
│   ├── runtime-tuning.ps1       # Auto-tuning de V8 Heap, UV_THREADPOOL_SIZE, prioridade e MariaDB
│   ├── start-server.ps1         # Launcher headless/VPS (-CheckOnly, -AutoRestart, -AutoTuneMysql)
│   ├── server-manager.ps1       # Gerenciador interativo
│   ├── Accio_Server_Manager.bat # Atalho Windows do painel gerenciador
│   ├── Start_Server_VPS_Turbo.bat # Atalho Modo Performance VPS (-AutoRestart)
│   ├── server.example.json      # Template v1.20.3
│   └── server.json              # Configuração local do servidor (gitignored; 16 IDs CurseForge)
├── shared/
│   └── news-content/            # Fonte única de notícias v2 (Website ⇄ Launcher)
├── supabase/
│   ├── functions/               # submit-client-log/index.ts
│   ├── migrations/              # 4 migrations SQL (0000_baseline .. 20261229124600_client_log_vault_secret_rpc)
│   └── tests/                   # accio_news_rich_body.test.sql
├── web_accio_adminDashboard/    # Painel web (React 19 + Vite 6 + node:http) — calendarEngine, itemsEngine, launcherEngine, manifestEngine, stationsEngine, auth + 6 testes
└── website/                     # Plataforma Web ACCIO RP (React 19, Three.js, jsPDF, Supabase, Tiptap v3 lazy, aba Launcher)
```

## Key Files

- **HEAD Git:** `1740e0dfb989963bd175225545a620444314d47d` (docs/deploy notes pós-`14c`; código da wave `1.20.3.0.0.14c`: `85a126b49f59220bc77929f18a260da1b2be9916`, `origin/main` sem `--force`).
- **Pacote Servidor Mais Recente (`1.20.3.0.0.14c`):** `.agent/vps/updates/1.20.3.0.0.14c/server_1.20.3.0.0.14c.zip` (`239.921.912` B, `2.913` entradas, SHA-256 `088fb9aaa2ec51c89a29796902335e883ee1363e37a62a2cf67520665cf228a4`, `CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`), rollback `rollback/manifest.json.pre_14c_14b`, manifesto preparado `launcher/manifest.v1.20.3.prepared.json` e `README-DEPLOY.md`.
- **Pacote Dashboard Mais Recente:** `.agent/vps/updates/1.20.3.0.0.12m/dashboard_1.20.3.0.0.12m.zip` *(engines mais recentes em `web_accio_adminDashboard/server/` incluem `launcherEngine.mjs` e testes `launcher-upload.test.mjs`, `lifeskills-12s-balance.test.mjs` ainda sem novo zip dedicado)*.
- **Admin Radial (`F6`) & Segurança Builder (`14a`–`14b`):**
  - `server/resources/viccs-admin/ui/radial/{index.html,styles.css,app.js}` + `ui/assets/hl/*.png` (`13` ícones raw HL).
  - `server/resources/viccs-admin/server/{service.js,main.js,builder-gate.js}` + `client/main.js` + `config/default.json` (`passcodes: []`, `passcodeHashes: []`, `scrypt` + `timingSafeEqual`, `VICCS_BUILDER_PASSCODES`).
- **Build Editor Props Completos (`14a`):**
  - `server/resources/viccs-builder/shared/constants.js` (`412` props reais `/Game/...`, `15` categorias, `visualCost`), `ui/assets/prop-icon-map.json` + `ui/assets/hl-props/*.png` (`145` PNGs raw HL, `379/410` mapeados), `ui/studio/{index.html,app.js,styles.css}`.
- **Criador de Personagens, Mods & Spawn (`13a`–`13f`, `14b`–`14c`):**
  - `server/resources/viccs-core/config/mods-registry.default.json` (`15` mods verificados + `1520949` Diagon Alley em `server.json` = `16` montados; mod `#12` `character` com `modId: "1868403"` em `unresolved`).
  - `server/resources/viccs-characters/{server/handlers.js,client/main.js}` (`exitCreatorBackdrop` emite `enabled: false`, ancora com `setCollision(true)`, `FT_HW_HospitalWing` como interior iluminado).
  - `server/data/{viccs-locations.json,viccs-locations.example.json}` (`diagon-alley` alinhado a `londonDiagonAlley`: `244.48, -561.85, 302.82`, `yaw: 99.42`; `hogsmeade-station` `z: -84839.85`).
- **HUD, Bússola, Minimapa, Gringottes & Mercado (`12q`–`12z`, `14c`):**
  - `server/resources/viccs-ui/ui/hud/{index.html,styles.css,app.js}` (`#hud-compass-marker-pill` fora da fita de graus, `.hud-minimap-region` sem overflow, brasão `ACCIO_4Colors_RBG.svg` em cross-fade, barra de XP, remoção do `F10` nativo).
  - `server/resources/viccs-economy/` (Cofre/Baú de Gringottes vinculado ao personagem + chave `soulbound` `gringottes_vault_key` + Mercado Global com escrow, order book, taxa `5%` em Galeões e bloqueio de Cristais).

## Current Features Implemented

- **Menu Radial Administrativo (`F6` toggle, `mod`+ apenas — `14a`/`14b`):**
  - Invisível para jogadores comuns (zero WebView criada; tentativas forjadas auditadas em `admin.radial.denied`).
  - `13` ações canônicas alinhadas `RADIAL_ACTION_DEFS == ACTIONS_DEF` com RBAC (`open-polyzone` restrito a `super_admin`), `ESC` fechando 1 nível por vez (`catálogo/subpainel → anel → fechar`), busca instantânea, favoritos escopados por `characterId`, exclusão mútua `F4 ↔ F6` e `13/13` ícones raw HL.
  - Hardening de `builderAccess.passcodes` (zero PIN em texto plano em `default.json` e `server/main.js`; suporte a hashes `scrypt` + `timingSafeEqual` e `VICCS_BUILDER_PASSCODES`).
- **Catálogo Completo de Props no Build Editor (`14a`):**
  - `412` props reais (`/Game/...`) em `15` categorias PT-BR, `145` ícones raw HL (`379/410 = 92,4%`), busca instantânea, filtro por categoria/custo visual (`Leve`/`Médio`/`Alto`), `costScore` determinístico e contador real.
- **Mods CurseForge, Criador de Personagens & Câmera (`13a`–`13f`, `14c`):**
  - `16` mods CurseForge montados no `server.json` (`loadOrder` determinístico em `mods-registry.default.json`), postura `ereta`/`padrao`, taxonomia nativa no criador (sem tags artificiais `Mod`), swatches honestos (`.is-indexed` sem reciclagem módulo 32), interior iluminado `FT_HW_HospitalWing` sem clima/noite global, colisão sempre ativa (`MOVE_Falling` corrigido) e `exitCreatorBackdrop()` sempre desligando `creatorAnchorTimer` (`enabled: false`, zero rubberband).
  - Director Cam no `F4` com `hideHud` CEF+nativo e saída por `ESC`; correção do falso erro de cross-map em `hmp-spawn/dist/server.js`.
- **Gringottes (`12w`–`12y`) & Mercado Global (`12z`):**
  - Cofre vinculado ao personagem (Ragnok, capacidade `300` + degraus `20`/`40`/`60` + expansão por Cristais), chave `gringottes_vault_key` `soulbound` emitida por NPC (`gringottes_issue_key` / `gringottes_vault`), transferência atômica 2 fases, listagem real da mochila e enriquecimento de títulos/ícones.
  - Mercado Global e entre jogadores (`market_open` no menu de NPCs) com escrow atômico, order book, price discovery, taxa configurável de `5%` em Galeões (Cristais bloqueados), entregas pendentes, cancelamento/expiração e histórico.
- **Life Skills, AutoSeason, HUD & Colecionáveis (`12i`–`12v`):**
  - Coleta procedural em árvores/rochas/ervas na base com `Alt+F` até `10,5 m`, gasto de mana configurável com estorno, localização PT-BR (`Corte de Madeira`), VFX mágico por cadeia, cooldown visual, drop de itens no chão coletável por qualquer jogador, relógio avançando com `seasonClock`, HUD redesenhada sem `F10`, bússola com marcadores sem sobreposição nos graus (`#hud-compass-marker-pill`), `.hud-minimap-region` sem overflow, `viccs-collectibles` (`5` categorias) e download do launcher no site/aba Launcher.

## Work in Progress / Known Items

- **Deploy e virada na VPS (`45.146.81.41`):**
  - Supabase `public.accio_settings.launcher_manifest` permanece em **`1.20.3.0.0.12o`** até subir `server_1.20.3.0.0.14c.zip`, confirmar boot limpo, HTTP `200` e SHA-256 idêntico.
  - `server/server.json` não entra no ZIP por segurança; preservar os `16` CurseForge IDs na VPS.
  - `builderAccess.passcodeHashes` (`scrypt`) ou `VICCS_BUILDER_PASSCODES` deve ser configurado na VPS para desbloqueio global do Build Mode (ou usar pedidos de PIN pessoal aprovados pelo Super Admin).
- **Mod `#12` (`character`):** Project ID confirmado como **`1868403`** em `mods-registry.default.json` (`unresolved`), ainda sem `fileId`/`sha256` verificados devido a `403` na API pública. Não adicionado ao `server.json`.
- **Dashboard (`web_accio_adminDashboard`):** último zip em `.agent/vps/updates/` é `dashboard_1.20.3.0.0.12m.zip`; avaliar novo pacote/deploy caso alterações pós-`12m` (`launcherEngine.mjs`, `lifeskills-12s-balance`) ainda não tenham sido publicadas na VPS.
- **Conflito de tecla a observar em jogo:** `viccs-quests` define `reopenTermsKey: "f6"` vs `staff-radial-toggle` (`f6`, `priority: 46`, registrado apenas para `mod`+).
- **Streaming `hogsmeade-station`:** piso confirmado em `(399893.75, -486100.75, -84960)`; `z` ajustado para `-84839.85` (`+120 cm`), mas ArcaneMP `1.20.3` pode sofrer timeout de streaming em `20005 ms` vindo de longe (fallback rápido: `hogsmeade-three-broomsticks`).
- **Working tree local:** apenas artefatos locais/untracked (`.agent/assets/mp4/`, `.agent/assets/pottermore-assets/assets-images/`, `.agent/assets/screenshots/{1,2,3}/`, `.agent/mods_staging/`, `server/.agent/scripting/gringottes.zip`, `server/data/overrides/`, `server/resources/viccs-ui/scripts/__pycache__/`).

## Verification Status (`2027-01-01`)

- **Escala atual:** `47` resources (`30` `hmp-*` + `17` `viccs-*`), **`98` tabelas MariaDB** (`37` `hmp-*` + **`61` `viccs-*`**), `66` JSONs em `server/data/`, `123` arquivos `*.test.js` (`52` em `resources/` + `71` em `server/tests/`), `6` arquivos de teste em `web_accio_adminDashboard/tests/`, `2.107` arquivos em `viccs-ui/ui/` (`2.020` assets, `427` em `hl/`), `145` ícones em `viccs-builder/ui/assets/hl-props/`, `13` em `viccs-admin/ui/assets/hl/`, `118` pastas em `.agent/vps/updates/`, `90` pastas em `server/.agent/logs/`, `4` migrations em `supabase/migrations/` e `16` CurseForge IDs ativos em `server/server.json`.
- **Sincronização Cortex (`2027-01-01`):**
  - `node scripts/sync-news-content.mjs --check`: **OK (`7` arquivos sincronizados)**.
  - `npm --prefix web_accio_adminDashboard test`: **`18/18` aprovados** (`4` suítes incluídas no script `test` de `6` arquivos em `tests/`, `446ms`).
  - Banco MariaDB auditado no código: **`61` tabelas `viccs_*`** (`+7` de `viccs-economy`: `viccs_gringottes_*` e `viccs_market_*`) + `37` `hmp_*` = **`98` tabelas totais** (`57` versões `MySQL.migrate` + `9` `CREATE TABLE IF NOT EXISTS`).
- **Wave `1.20.3.0.0.14c` (`85a126b`):**
  - `node --check`: **OK** (`handlers.js`, `ui/hud/app.js`).
  - `node --test` (foco `14c`: `fix-3014c-anchor-hud-overlap`, `fix-3013b-creator-limbo-director`, `fix-3012t-creator-spawn`, `fix-3012u-hud-rework-xp-nof10`, `viccs-ui/test/service.test.js`): **`73/73 pass, 0 fail` (`2.75s`)**.
  - Pacote `server_1.20.3.0.0.14c.zip`: `CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`.
- **Wave `1.20.3.0.0.14b` (`d439c5e`):**
  - `node --test` (9 arquivos: `viccs-admin/test/service.test.js`, `fix-3014a-*`, `fix-3012u-builder-real-icons`, `fix-3013a-*`, `fix-3013b-*`, `fase1-frente-d-combat`): **`76/76 pass, 0 fail` (`584.51ms`)**.
  - Auditoria JSON sem BOM (`default.json`, `mods-registry.default.json`, `viccs-locations.json`, `viccs-locations.example.json`): **OK**.

## Next Steps

1. Subir `server_1.20.3.0.0.14c.zip` na VPS na janela de deploy preservando `server/server.json` (`16` IDs CurseForge), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json` e `overrides/`.
2. Configurar `builderAccess.passcodeHashes` (`scrypt`) ou `VICCS_BUILDER_PASSCODES` na VPS se desejar PIN global do Build Mode.
3. Validar boot limpo, HTTP `200` e SHA-256 (`088fb9aa…`) antes de virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.14c` (rollback `pre_14c` preservado).
4. Aceite em jogo (`1360x768` e `1920x1080`): sair do criador sem rubberband, bússola sem sobreposição nos graus, pílula do minimapa contida, radial `F6` (RBAC, `ESC` por nível, `13` ações, favoritos por personagem), `412` props no Build Editor, `diagon-alley` e `hogsmeade-station`.
5. Opcional: obter `fileId`/`sha256` do mod `#12` (`1868403`) e avaliar novo pacote de deploy do `web_accio_adminDashboard`.
