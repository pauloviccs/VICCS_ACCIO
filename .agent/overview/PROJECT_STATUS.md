# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP `1.20.3` · Framework `46.1.0`** *(Supabase `public.accio_settings.launcher_manifest` virado em **`1.20.3.0.0.12o`**, sem BOM, `47` resources; VPS aguarda troca do `manifest.json` sem BOM e subida da wave **`1.20.3.0.0.12p`**)* + **HMP Foundations (`30` módulos `hmp-*`, com patches locais mínimos documentados em `LOCAL_HMP_PATCHES.md`)**, integrado ao **Painel de Balanceamento e Calendário (`web_accio_adminDashboard`)**, website de admissão (React 19 / Three.js + editor Tiptap lazy + `AccioIcon`), Supabase PostgreSQL (`ACCIO_Rp` — `accio_news` v2, `launcher-updates`, `client_log_submissions` + Edge Function **`submit-client-log` v2** com Vault) e desktop launcher Windows em Tauri v2 + Rust (**`v0.0.10.a`** / `0.0.10`).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python (`OpenCV` / `Pillow` / `NumPy`).
- **Frameworks & Libs:** Arcane MP (`1.20.3` · FW `46.1.0`; limites explícitos `max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`), HMP Foundations (`0.12.0` + `hmp-loot 0.13.0` + patches locais mínimos em `hmp-progression`, `hmp-interact`, `hmp-doors`, `hmp-ui`, `hmp-audio`, `hmp-inventory` e `hmp-blips`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (lazy chunk), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + `server/runtime-tuning.ps1`, `scripts/sync-news-content.mjs --check`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (`0.0.10.a`), pacotes cumulativos em `.agent/vps/updates/` (**`99` pastas**; mais recente: **`1.20.3.0.0.12p`**, rollback: **`pre_12p`** / `1.20.3.0.0.12o`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, via `hmp-mysql`), Supabase (`ACCIO_Rp` — PostgreSQL 17, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_settings`, `accio_news` v2, `crystal_wallets`, `crystal_ledger`, `client_log_submissions`, Vault `0.3.2` e Edge Function `submit-client-log` v2 `verify_jwt: true`), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949` Diagon Alley London & Knockturn Alley).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context/, overview/, memory/, artifacts/, implementation-plans/, keys/ (gitignored), vps/updates/ (99 pastas; 1.20.3.0.0.12a..12p)
├── client/                      # Binários ArcaneMP v1.20.3 (FW v46.1.0, commit dd6a0ba) + files/paks/RemoteAvatar_P.* + speech/ (ONNX)
├── launcher/                    # Accio RP Launcher v0.0.10.a (Tauri v2 + updater assinado + Enviar Log do Cliente + mod-sync #1520949)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, IniciarTray.vbs, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs (80 pastas), planos de implementação, scripting GDD/coordenadas, SQLs e referências
│   ├── data/                    # 66 JSONs de configuração (incl. hmp-loot.json, viccs-zones.json, viccs-calendar.example.json) + overrides/
│   ├── resources/               # 47 resources ativos (30 hmp-* + 17 viccs-*, incl. viccs-items, viccs-lifeskills, viccs-collectibles, viccs-talents, viccs-classes) + LOCAL_HMP_PATCHES.md
│   ├── tests/                   # 32 suítes de integração/regressão (somadas às 52 em resources/ = 84 arquivos *.test.js)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP v1.20.3
│   ├── runtime-tuning.ps1       # Auto-tuning de V8 Heap, UV_THREADPOOL_SIZE, prioridade e MariaDB
│   ├── start-server.ps1         # Launcher headless/VPS (-CheckOnly, -AutoRestart, -AutoTuneMysql)
│   ├── server-manager.ps1       # Gerenciador interativo
│   ├── Accio_Server_Manager.bat # Atalho Windows do painel gerenciador
│   ├── Start_Server_VPS_Turbo.bat # Atalho Modo Performance VPS (-AutoRestart)
│   ├── server.example.json      # Template v1.20.3 (max-script-ms 10000, heap 1024, workers 64)
│   └── server.json              # Configuração local do servidor (gitignored)
├── shared/
│   └── news-content/            # Fonte única de notícias v2 (espelhada Website ⇄ Launcher via sync-news-content.mjs)
├── supabase/
│   ├── functions/               # submit-client-log/index.ts (v2 ACTIVE, verify_jwt: true, fallback Vault)
│   ├── migrations/              # 4 migrations SQL
│   └── tests/                   # accio_news_rich_body.test.sql
├── web_accio_adminDashboard/    # Painel web (React 19 + Vite 6 + node:http) — balanceamento dinâmico, Calendário/AutoSeason (calendarEngine.mjs), hot-reload 5s, conflitos 3 vias, histórico/undo, RBAC e restart programado
└── website/                     # Plataforma Web ACCIO RP (React 19, Three.js, jsPDF, Supabase, Tiptap v3 lazy, CrystalsModal, AccioIcon)
```

## Key Files

- **HEAD Git:** `1be43365376558ca770ff087d7484c2329f63718` (`1.20.3.0.0.12p`, sincronizado com `origin/main` sem force).
- **Pacote Servidor Mais Recente (`1.20.3.0.0.12p`):** `.agent/vps/updates/1.20.3.0.0.12p/server_1.20.3.0.0.12p.zip` (`231.851.679` B, `2.726` entradas, SHA-256 `ed6de73092ca5cccc81c3e12fe44666fe2bb84848098e466ec68a009958d6bcc`, `ALL_12P_CHECKS_PASSED`), `launcher/manifest.v1.20.3.prepared.json` (`7.790` B, UTF-8 sem BOM `7b 0a 20 20 22 73`, `47` recursos), `README-DEPLOY.md` e rollback `pre_12p`.
- **Pacote Dashboard Mais Recente (`1.20.3.0.0.12m`):** `.agent/vps/updates/1.20.3.0.0.12m/dashboard_1.20.3.0.0.12m.zip` (`545.803` B, `42` entradas, SHA-256 `ceb39b8076108b58f16125595011e7f124d23e52aeb26b17b29852b10522413e`).
- **Core, Coleta, Estações & Colecionáveis:**
  - `server/resources/viccs-core/server/calendarService.js` (AutoSeason server-authoritative, 19 exports em `viccs-core`).
  - `server/resources/viccs-items/server/worldInteractionService.js` (auto-equip ferramenta, sem `progress` duplicado em `node`).
  - `server/resources/viccs-lifeskills/client/{procedural-nodes.js,main.js,gather-vfx.js}` + `server/main.js` + `package.json` (`hmp-audio` declarado, `ensureStarted` idempotente, `[procedural-diag]` imediato).
  - `server/resources/viccs-collectibles/server/{catalog.js,service.js,main.js,database.js}` + `config/balance.manifest.json` (5 categorias incl. `field_guide`, 14 desafios, `buildBookPayload`, `catcomplete:<catId>` idempotente).
  - `server/resources/viccs-ui/ui/book/{collectibles-tab.js,collectibles-tab.css,app.js,index.html}`, `ui/hud/{season-clock.js,season-clock.css,gather-focus.js,gather-focus.css,hud-alerts.js,app.js}`, `ui/eye/app.js`, `server/service.js` (`collectiblesView` preservado).
  - `server/resources/viccs-zones/{shared/constants.js,server/procedural-engine.js,config/default.json}` + `server/data/{hmp-loot.json,viccs-zones.json,viccs-zones.example.json}`.
  - `server/resources/hmp-ui/dist/index.html` (modal `Aguarde` GPU `scaleX` + `contain: layout paint`, sem flicker).
- **Admin Dashboard:** `web_accio_adminDashboard/server/{calendarEngine,itemsEngine,stationsEngine,manifestEngine,auth,index}.mjs`, `src/components/{CalendarSection,ItemsSection,StationsSection}.tsx`, `src/App.tsx`.

## Current Features Implemented

- **AutoSeason Server-Authoritative & Relógio de Estações (`12m` + `12n`):**
  - `viccs-core/server/calendarService.js` controla estação, decoração (`halloween`/`christmas`/`none`/`game`), clima, data e escala de tempo usando APIs nativas de `ArcaneMP 1.20.3` (sem mod cliente externo).
  - Relógio circular estilo Don't Starve (`season-clock.{js,css}`) com `Alt+E`, configurável em Sistema, integrado ao Editor de HUD (`seasonClock` em `ELEMENTOS VISÍVEIS NA HUD` com rótulo/botão sem sobreposição) e sincronizado com `viccs-lifeskills`, `viccs-builder` (estoque sazonal), `viccs-zones` e painel `web_accio_adminDashboard` (`CalendarSection.tsx`).
- **Life Skills, Gathering Real & Itens (`12i`–`12p`):**
  - `viccs-items` (`priority 21`) e `viccs-lifeskills` (`priority 32`) com 3 cadeias (Herbologia/Poções, Mineração/Forja, Lenha/Marcenaria), 13 estações, 12 nós estáticos, 35 receitas, 4 tabelas MariaDB (`viccs_lifeskill_{progress,discoveries,furniture,ledger}`).
  - Ritual imediato no 1º `Alt+F` (`gatherStarted` / cancelamento limpo por movimento `>90cm`, dano ou disconnect), auto-equip da melhor ferramenta compatível, barra de progresso GPU `scaleX` (`gather-focus.{js,css}`), fly-to-bag (`gather-fly.js`), prompts diegéticos `[Alt+F]` (`world-drops.{js,css}`), e scanner procedural real (`procedural-nodes.js`) com `ensureStarted({ logger })` idempotente, `1º [procedural-diag]` imediato e `hmp-audio` declarado.
  - **Pedra da Lua em rota única `Alt+F` (`12p`):** `hmp-loot.json` suprime quebra nativa (`suppressGameLoot.moonstones: true`, `gameLoot.moonstones: "suppressed"`), `viccs-zones` força `interact`/`hitsRequired: 1`/`requiredSpells: []` e bloqueia `handleSpellCastOnNodes` em `moonstone`, `worldDrops` não duplica nó já registrado em `hmp-interact`, e `ui/eye/app.js` deduplica `"Aproxime-se para interagir"` e glints próximos (`±4%`).
- **Guia de Colecionáveis no Livro (`12o` + `12p`):**
  - `viccs-collectibles` (`priority 54`) registra **`Guia de Colecionáveis`** (`id: 'collectibles'`, `group: 'collections'`, `order: 54`, sem colisão com `album`, zero preview 3D).
  - 5 categorias (`collectibles`, `combat`, `exploration`, `beasts`, `field_guide` com 18 páginas curadas Revelio/Accio + `fgpage:*`/`fgcol:*` dinâmicas), 14 desafios, zero tabela MariaDB nova, busca instantânea anti-spoiler, filtros (`Todos`, `Coletados`, `Faltando`, `Revelio`, `Accio`), coletados coloridos com data pt-BR + região + `xN`, faltantes em silhueta com pista, painel de detalhe animado (GPU), e celebração `hud-levelup-banner.variant-collectible` com chime suave respeitando `sfxEnabled`/`volume`.
  - Fix `12p`: `collectiblesView` incluído na whitelist de `viccs-ui/server/service.js:660`.
- **Áudio, Voz & Estabilidade UI (`12k`–`12n`):**
  - Limpeza de `COM_38_Chest_Appearing_Stinger` ativo (`com38Active: []`), silenciamento de `fgb_magic_item_pickup_Play` em proximidade de nós, PTT `Mouse 4` protegido, e modal `Aguarde` de `hmp-ui/dist/index.html` estabilizado em GPU `scaleX` + `contain: layout paint`.
- **Sistemas Core, Escolares, Quests, Admin & Web:**
  - `viccs-core` (`downedService.js`, `xpService.js`, `mobHealthState.js`, `restartControl.js`), `viccs-talents` (60 pts), `viccs-classes` (Aluno/Professor/Minigame/Profissões), `viccs-sorting` (`ceremony-queue.js`), `viccs-quests`, `viccs-builder`, `viccs-admin` (`F4`), `viccs-spells` (loadouts I–IV + `Nox`), `viccs-voice`, `viccs-characters`, `viccs-economy` (Galeões; Cristais bloqueados em progressão/ofícios), `viccs-needs`, `launcher` (`v0.0.10.a`, `submit-client-log` v2) e `website` (React 19 + Three.js + Tiptap).

## Work in Progress / Known Items

- **Deploy e virada `1.20.3.0.0.12p` pendentes na VPS (`45.146.81.41`):**
  - Sem SSH/WinRM/SCP/RDP configurado nesta máquina para a VPS.
  - `http://45.146.81.41:27080/manifest.json` ainda serve arquivo com BOM UTF-8 (`EF BB BF`) até substituição pelo `manifest.v1.20.3.prepared.json` sem BOM (`7b 0a ...`).
  - Supabase `public.accio_settings.launcher_manifest` está virado em **`1.20.3.0.0.12o`** (sem BOM, `47` recursos, `1.20.3` / `46.1.0`, `updated_at: 2026-12-31 03:49:08.415204+00`). Virada para `12p` apenas após servidor rodando, HTTP 200 e SHA-256 conferido.
- **Limitação do cliente `ArcaneMP 1.20.3`:** árvores pintadas em foliage (`Foliage`/`HISM`) não são expostas por `LevelObjects.near` (sem API de foliage no binário). Telemetria real `[procedural-diag]` pós-`12p` provará o que `LevelObjects.near` + `World.lineTrace` enxergam em jogo.
- **Falha pré-existente de teste fora do escopo `12o`/`12p`:** `server/resources/viccs-spells/test/service.test.js:510` (`playedSounds.includes('close')`).
- **MariaDB local:** sem serviço Windows ativo / parado localmente durante as últimas ondas (`start-server.ps1 -CheckOnly` OK).
- **Hook de push do subtree `website/`:** `.git/hooks/pre-push` diverge de `accio_rp_website.git`; pushes sem alteração em `website/` usam `VICCS_SKIP_WEBSITE_SUBTREE_HOOK=1`.
- **Arquivos locais fora do Git:** screenshots/evidências, zips, `server/data/overrides/`, `server/data/hmp-loot.json`, `server/data/viccs-zones.json`, `server/server.json`, `.env`, patches `hmp-*` em `dist/` (incluídos nos pacotes `.zip` de deploy).

## Verification Status (`2026-12-31`)

- **Escala atual:** `47` resources (`30` `hmp-*` + `17` `viccs-*`), `66` JSONs em `server/data/`, `84` arquivos `*.test.js` (`52` em `resources/` + `32` em `server/tests/`), `2.092` arquivos em `viccs-ui/ui/` (`2.013` assets, `425` em `hl/`), `99` pastas em `.agent/vps/updates/`, `80` pastas de log em `server/.agent/logs/`, `4` migrations em `supabase/migrations/` e **`91` tabelas MariaDB** no esquema do código (`37` `hmp_*` incl. `hmp_schema_migrations` + `54` `viccs_*`, incl. `4` `viccs_lifeskill_*` e `viccs_economy_daily_mint`; `16` streams VICCS = `40` versões + `17` HMP = `57` versões de migration + `2` tabelas via `CREATE TABLE IF NOT EXISTS`).
- **Wave `1.20.3.0.0.12p` (commit `1be4336`):**
  - `node --check`: **10/10 OK**.
  - Suítes alvo (29 arquivos: `viccs-ui`, `viccs-zones`, `viccs-collectibles`, `lifeskills`, `fix-3012f-procedural-bench`): **234/234 pass, 0 fail**.
  - QA somente leitura: **PASS** (`0 BLOCKER`, `24/24` nos testes direcionados).
  - `start-server.ps1 -CheckOnly`: `START_SERVER_OK exe=True`.
  - Pacote `server_1.20.3.0.0.12p.zip`: `ALL_12P_CHECKS_PASSED` (`bomJsonFiles=[]`, `com38Active=[]`, `leaks=[]`, `tests=[]`).
  - Evidências visuais `1360x768` e `1920x1080` + MP4: Guia de Colecionáveis via `buildPlayerBookPayload` e Olho Mágico deduplicado verificados.
- **Wave `1.20.3.0.0.12o` (commit `599562f`):** suíte completa `668/669` pass (única falha pré-existente `viccs-spells/test/service.test.js:510`), `viccs-collectibles` `10/10`, `viccs-ui` `157/157`.
- **Dashboard (`web_accio_adminDashboard`):** **`18/18` pass** (`4` suítes: `fase1-frente-c`, `fix-post-deploy-conflicts`, `items-section`, `manifest-sync` em `390ms`, re-executado em `2026-12-31`); `typecheck` + `build` verdes na `12m` (`3.12s`).
- **Notícias compartilhadas:** `node scripts/sync-news-content.mjs --check` **OK (`7` arquivos, `2026-12-31`)**.

## Next Steps

1. Na janela de deploy da VPS (`45.146.81.41`), extrair `server_1.20.3.0.0.12p.zip` (deixando atualizar `server/data/hmp-loot.json` e `server/data/viccs-zones.json`, preservando `server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e `overrides/`), e copiar `manifest.v1.20.3.prepared.json` **sem BOM** para `:27080/manifest.json`.
2. Após servidor rodando + HTTP 200 + SHA-256 conferido, virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12p` (rollback `pre_12p` salvo).
3. Retestar em jogo e coletar log pós-`12p` para validar: `[procedural-diag]` real (`nearCount`/`traceHits`/`sample`), coleta `Alt+F` + `[gather]`, Guia de Colecionáveis populado, Pedra da Lua em rota única `Alt+F` e Olho Mágico sem `"Aproxime-se para interagir"` duplicado.
4. Opcional: corrigir a asserção pré-existente `viccs-spells/test/service.test.js:510` (`playedSounds.includes('close')`).
