# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP `1.20.3` · FW `46.1.0`** + **HMP Foundations (`30` módulos `hmp-*`)**, com servidor autoritativo em Node.js, **painel web de balanceamento e calendário (`web_accio_adminDashboard`)**, painéis diegéticos em CEF, desktop launcher Tauri v2 (**`v0.0.10.a`**) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual (`2026-12-31` · HEAD `1be4336`):** **`47` resources** (`30` `hmp-*` + `17` `viccs-*`, incluindo **`viccs-items`**, **`viccs-lifeskills`**, **`viccs-collectibles`**, **`viccs-talents`** e **`viccs-classes`**) e **`91` tabelas MariaDB** no esquema do código (`37` `hmp_*` + `54` `viccs_*`, incl. `viccs_economy_daily_mint`). **Supabase `launcher_manifest`** virado em **`1.20.3.0.0.12o`** (sem BOM, `47` recursos, `1.20.3` / `46.1.0`). Pacote cumulativo mais recente auditado localmente: **[`1.20.3.0.0.12p`](.agent/vps/updates/1.20.3.0.0.12p/README-DEPLOY.md)** (`2.726` entradas, `231.851.679` B, SHA-256 `ed6de730…`, manifest sem BOM `7b 0a …`; rollback: `pre_12p`). **Suítes alvo `12p`: `234/234` pass** (`29` arquivos), **Dashboard: `18/18` pass** (`4` suítes), `node --check` `10/10`, `sync-news-content` **OK (`7` arq.)**, `QA PASS` (`0 BLOCKER`).

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | `47` resources (`30` `hmp-*` + `17` `viccs-*`), `66` JSONs em `server/data/`, `84` arquivos `*.test.js` (`32` em `server/tests/` + `52` em `resources/`), binários **`1.20.3` (`FW 46.1.0`)**, tuning VPS ([`runtime-tuning.ps1`](server/runtime-tuning.ps1)) |
| [`web_accio_adminDashboard/`](web_accio_adminDashboard/) | Painel Web da Equipe | React 19 + Vite 6 servido por `node:http` (`server/{auth,index,manifestEngine,itemsEngine,stationsEngine,calendarEngine}.mjs`), RBAC, hot-reload `5s`, conflitos 3 vias, histórico/undo, **Itens (`ItemsSection`), Estações (`StationsSection`), Calendário/AutoSeason (`CalendarSection`)** e restart programado (`/api/server/*`) |
| [`client/`](client/) | Runtime do Cliente Arcane MP | `ArcaneMPLauncher.exe` + `ArcaneMPClient.dll` **`1.20.3` (`FW 46.1.0`)**, `files/paks/` (`RemoteAvatar_P.*`) e `speech/` (`zipformer2` + `whisper/tiny.en` ONNX) |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.10.a`)** | Tauri v2 + `tauri-plugin-updater` assinado, **Enviar log do cliente** (`submit-client-log` v2 com Vault), mod-sync (`#1520949` Diagon Alley) e Discord OAuth2 *(manifest `12p` sem BOM pronto em `.agent/vps/updates/1.20.3.0.0.12p/launcher/manifest.v1.20.3.prepared.json`)* |
| [`shared/news-content/`](shared/news-content/) | Fonte Única Notícias (`v2`) | Allowlist fechada, validador TS, conversor legado e renderer puro `<NewsContent>` sincronizados via [`scripts/sync-news-content.mjs`](scripts/sync-news-content.mjs) |
| [`supabase/`](supabase/) | Migrations, Edge Functions & Testes SQL | `4` migrations SQL, Edge Function [`submit-client-log`](supabase/functions/submit-client-log/index.ts) (`v2 ACTIVE`, `verify_jwt: true`, Vault) e `accio_news_rich_body.test.sql` |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | React 19, Three.js, jsPDF, `AccioIcon`, `O Profeta Diário` (`<NewsContent>`), Editor Rico Tiptap lazy, Cofre de Cristais, whitelist e Staff RBAC |
| [`scripts/`](scripts/) | Utilitários VPS, Sync & SQL | [`sync-news-content.mjs`](scripts/sync-news-content.mjs), [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, schema SQL, memória, **`99` pastas VPS** até `1.20.3.0.0.12p` (rollback: `pre_12p`) e `.agent/keys/` (gitignored) |

---

## Ecossistema VICCS (`17` Resources em `server/resources/viccs-*`)

- **`viccs-core`:** Fundação autoritativa (`19` exports), **`calendarService.js` (AutoSeason server-authoritative)**, `EraGate`, `roleBridge`, `noclipBridge`, `ticketBridge`, `ecosystemBridge.js`, `nativeAdoptionBridge.js`, `xpService.js`, `downedService.js` (desmaio `90s`), `mobHealthState.js` e `restartControl.js`.
- **`viccs-items` & `viccs-lifeskills`:** `3` cadeias (Herbologia/Poções, Mineração/Forja, Lenha/Marcenaria), `13` estações, `12` nós estáticos, `35` receitas, `4` tabelas MariaDB, auto-equip de ferramenta, ritual imediato `[Alt+F]` (`gatherStarted`/cancelamento limpo), barra GPU `scaleX` (`gather-focus`), fly-to-bag, SFX suave, **`procedural-nodes.js` com `ensureStarted({ logger })` idempotente e `[procedural-diag]` imediato** e `hmp-audio` declarado.
- **`viccs-collectibles`:** **`Guia de Colecionáveis`** no Livro (`id: 'collectibles'`, `order: 54`, zero preview 3D), **5 categorias** (`collectibles`, `combat`, `exploration`, `beasts`, **`field_guide` Revelio/Accio**), `14` desafios, busca anti-spoiler, silhuetas com pista, painel de detalhe animado, celebração `variant-collectible` e `collectiblesView` preservado em `viccs-ui/server/service.js`.
- **`viccs-ui`:** Design System CEF (`2.092` arquivos em `ui/`, `2.013` assets, `425` HL raw, zero `backdrop-filter`), Hub `ESC` (`v6` `system_prefs_json`), **Relógio de Estações estilo Don't Starve (`seasonClock`)** integrado ao Editor de HUD, **Olho Mágico deduplicado (`ui/eye/app.js`)**, **modal `Aguarde` GPU sem flicker (`hmp-ui/dist/index.html`)**, Grimório, Crosshair, Radial `TAB`, Inventário Grid, Atlas 2D 4K, Glifo Diegético de Mob e Atalhos & Câmera (`F7`).
- **`viccs-zones`:** Zonas procedurais, PvP global calibrável e **Pedra da Lua em rota única `Alt+F`** (`hmp-loot.json`: `suppressGameLoot.moonstones: true`, `gameLoot.moonstones: "suppressed"`, `handleSpellCastOnNodes` bloqueado para `moonstone`).
- **`viccs-talents`, `viccs-classes`, `viccs-sorting`, `viccs-quests`, `viccs-builder`, `viccs-admin` (`F4`), `viccs-spells`, `viccs-voice` (`0.1.0`), `viccs-characters`, `viccs-economy`, `viccs-needs`:** skill tree `60` pts, Aluno/Professor/Minigame/Profissões, Chapéu Seletor em fila, quests/XP configurável, Build Mode 3D, loadouts I–IV + `Nox`, voz proximidade (`Mouse 4`), perfis RP, Galeões (Cristais proibidos em progressão/ofícios) e necessidades vitais.

---

## Verificação e Operação Local / VPS

```powershell
# Suítes alvo da wave 12p (29 arquivos)
$uiT = Get-ChildItem "server/resources/viccs-ui/test" -Filter "*.test.js" -File | ForEach-Object FullName
$zT = Get-ChildItem "server/resources/viccs-zones/test" -Filter "*.test.js" -File | ForEach-Object FullName
$lsT = Get-ChildItem "server/tests" -Filter "*lifeskill*.test.js" -File | ForEach-Object FullName
node --test $uiT $zT $lsT server/tests/fix-3012f-procedural-bench.test.js server/resources/viccs-collectibles/test/collectibles.test.js

# Suíte completa (84 arquivos *.test.js)
$all = @(Get-ChildItem "server/resources" -Recurse -Filter "*.test.js" | Where-Object { $_.FullName -notmatch "\\node_modules\\" }) + @(Get-ChildItem "server/tests" -Filter "*.test.js") | ForEach-Object FullName
node --test $all

# Painel da equipe & CheckOnly
npm --prefix web_accio_adminDashboard test
powershell -ExecutionPolicy Bypass -File server/start-server.ps1 -CheckOnly
```

- **Documentação interna:** [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md) e [`.agent/vps/updates/1.20.3.0.0.12p/README-DEPLOY.md`](.agent/vps/updates/1.20.3.0.0.12p/README-DEPLOY.md).
- **Pendências conhecidas:** deploy/virada `12p` na VPS (copiar `manifest.v1.20.3.prepared.json` **sem BOM** para `:27080/manifest.json` e virar Supabase pós-HTTP 200/SHA-256), log pós-`12p` com `[procedural-diag]` real e `viccs-spells/test/service.test.js:510` pré-existente.
