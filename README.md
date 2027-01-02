# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP `1.21.1` · FW `46.1.0`** + **HMP Foundations (`30` módulos `hmp-*`)**, com servidor autoritativo em Node.js, **painel web de balanceamento e calendário (`web_accio_adminDashboard`)**, painéis diegéticos em CEF, desktop launcher Tauri v2 (**`v0.0.10.a`**) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual (`2027-01-01` · ArcaneMP `v1.21.1`):** **`49` resources** (`30` `hmp-*` + **`19` `viccs-*`** incl. `viccs-housing` e **`viccs-loading`**), **`105` tabelas MariaDB**, **`14` manifests** no Dashboard, **`16` mods CurseForge**. Pacotes mais recentes auditados localmente: **[`server_1.21.1.0.0.14m.zip`](.agent/vps/updates/1.21.1.0.0.14m/README-DEPLOY.md)** (`3.072` entradas, `241.085.587` B, SHA-256 `95d54f2d…`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`) e `dashboard_1.21.1.0.0.14m.zip` (`76` entradas, `1.271.141` B, SHA-256 `2b9a25f8…`, `DASH_CRC=OK DASH_LEAKS=0`; rollback: `pre_14m_14l`). **Suítes `14m`: `126/127` pass** *(única falha pré-existente `14h` em `fix-post-deploy-c-combat.test.js`)* | **Rust `mod_sync`: `4/4` pass** | **CheckOnly: `START_SERVER_OK`**.

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | **`48` resources** (`30` `hmp-*` + **`18` `viccs-*`**), **`68` JSONs** em `server/data/`, **`133` arquivos `*.test.js`**, binários **`1.21.1` (`FW 46.1.0`)**, tuning VPS ([`runtime-tuning.ps1`](server/runtime-tuning.ps1)) |
| [`web_accio_adminDashboard/`](web_accio_adminDashboard/) | Painel Web da Equipe | React 19 + Vite 6 servido por `node:http` (`server/{auth,index,manifestEngine,itemsEngine,stationsEngine,calendarEngine,launcherEngine}.mjs`), **`13` manifests** (incl. Housing), RBAC, hot-reload `5s`, conflitos 3 vias, histórico/undo, **`6` arquivos de teste** |
| [`client/`](client/) | Runtime do Cliente Arcane MP | `ArcaneMPLauncher.exe` + `ArcaneMPClient.dll` **`1.21.1` (`FW 46.1.0`)**, `epic_sign_in.exe`, `files/paks/` (`RemoteAvatar_P.*`), `speech/` (ONNX) e `logs/` |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.10.a`)** | Tauri v2 + `tauri-plugin-updater` assinado, **Enviar log do cliente**, mod-sync (`16` mods) e Discord OAuth2 *(manifest `14g` sem BOM pronto em `.agent/vps/updates/1.21.1.0.0.14g/launcher/manifest.v1.21.1.prepared.json`)* |
| [`shared/news-content/`](shared/news-content/) | Fonte Única Notícias (`v2`) | Allowlist fechada, validador TS, conversor legado e `<NewsContent>` sincronizados via [`scripts/sync-news-content.mjs`](scripts/sync-news-content.mjs) |
| [`supabase/`](supabase/) | Migrations, Edge Functions & Testes SQL | `4` migrations SQL, Edge Function [`submit-client-log`](supabase/functions/submit-client-log/index.ts) e `accio_news_rich_body.test.sql` |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | React 19, Three.js, jsPDF, `AccioIcon`, `O Profeta Diário`, Editor Tiptap lazy, Cofre de Cristais, aba Launcher e Staff RBAC |
| [`scripts/`](scripts/) | Utilitários VPS, Sync & SQL | [`sync-news-content.mjs`](scripts/sync-news-content.mjs), [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, memória, **`122` pastas VPS** até `1.21.1.0.0.14g` (rollback: `pre_14g_14f`) e `.agent/keys/` (gitignored) |

---

## Ecossistema VICCS (`18` Resources em `server/resources/viccs-*`)

- **`viccs-housing` (`14d`, `14f`, `14g`):** Housing instanciado (`virtualWorld = 30000 + houseId`, fora de Hogwarts), 3 tiers (`60/120/220`), `388` props reais + `4` Marcenaria `ls_*`, `16` PNGs raw HL, modo decorar isométrico, loja NPC Hogsmeade, anti-P2W (Cristais só cosmético, score só prestígio), `7` tabelas `viccs_house*`, `balance.manifest.json` (`13º` manifesto no Dashboard, hot-reload `5s`), catálogo de `7` vilas + `27` lotes `pending_capture` (apenas `hogsmeade_hub` verificado), `/housingpin`, comandos `/moradia`/`/decorar`/`/lojamoveis` via `hmp-lib.command.createRouter` e blips `viccs_housing_*` no mapa/minimapa.
- **`viccs-admin` (`F4` + Radial `F6`):** Menu Radial administrativo (`13` ações, RBAC, `ESC` por nível, favoritos por `characterId`, `13` ícones raw HL), Director Cam, `builderAccess` endurecido (`scrypt` + `timingSafeEqual`), e smoke tests staff **`/test1210`** (`1.21.0`) e **`/testwand1211`** (`1.21.1`).
- **`viccs-builder`:** Build Mode 3D com **`412` props reais** (`/Game/...`, `15` categorias PT-BR, `145` ícones raw HL), NPCs com ações `gringottes_vault`, `gringottes_issue_key`, `market_open`, **`housing_shop`** e **`housing_broker`** (merge por `id` preservando ações locais).
- **`viccs-characters` & `viccs-core`:** Criador com taxonomia nativa, `FT_HW_HospitalWing`, `exitCreatorBackdrop()` sem rubberband, **Wand Look (`v9` `wand_look_json`)** server-authoritative com guarda Elder Wand e reaplicação no relog; `mods-registry.default.json` (`16` mods ativos); `calendarService.js`, `downedService.js`, `xpService.js` e `restartControl.js`.
- **`viccs-ui`:** Design System CEF (`2.107` arquivos em `ui/`, zero `backdrop-filter`), HUD minimalista sem `F10`, bússola e minimapa sem overlap, `worldmap-bridge.js` integrando blips `admin_blip_*` + `viccs_housing_*`, Relógio de Estações, Inventário Grid e Atlas 2D 4K.
- **`viccs-economy`:** Cofre/Baú de Gringottes vinculado ao personagem (`gringottes_vault_key` `soulbound`, transferência atômica 2 fases) e **Mercado Global** (escrow, order book, taxa `5%` em Galeões, Cristais bloqueados).
- **`viccs-items`, `viccs-lifeskills` & `viccs-collectibles`:** Cadeias PT-BR (`Corte de Madeira`, Herbologia, Mineração; `player.wand.equipped()` corrigido em `14f`), coleta `Alt+F` até `10,5 m`, VFX mágico e `Guia de Colecionáveis` (`5` categorias, `14` desafios).
- **`viccs-zones`, `viccs-talents`, `viccs-classes`, `viccs-sorting`, `viccs-quests`, `viccs-spells`, `viccs-voice`, `viccs-needs`:** zonas procedurais/Pedra da Lua, talentos `60` pts, aulas/profissões, Chapéu Seletor, quests (incl. `housing_shop`/`housing_broker` no catálogo), loadouts I–IV + `Nox`, voz proximidade (`1.21.0`, zero `getUserMedia`) e necessidades vitais.

---

## Verificação e Operação Local / VPS

```powershell
# Suítes da wave 14g + Housing + ArcaneMP 1.21.1 (54 testes)
node --test server/resources/viccs-housing/test/*.test.js server/tests/fix-14g-housing-npc-actions.test.js server/tests/housing-integration.test.js server/tests/arcanemp-1211-migration.test.js

# Painel da equipe (18 testes) & CheckOnly
npm --prefix web_accio_adminDashboard test
powershell -ExecutionPolicy Bypass -File server/start-server.ps1 -CheckOnly
```

- **Documentação interna:** [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/architecture.md`](.agent/context/architecture.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md) e [`.agent/vps/updates/1.21.1.0.0.14g/README-DEPLOY.md`](.agent/vps/updates/1.21.1.0.0.14g/README-DEPLOY.md).
- **Pendências conhecidas:** deploy/virada `14g` na VPS (preservar `server.json` com `16` IDs CurseForge + `server-token` + eventuais capturas de `viccs-housing-villages.json`, confirmar HTTP `200` e SHA-256 antes de virar Supabase), captura in-game das `7` vilas + `27` lotes via `/housingpin`, `fileId`/`sha256` do mod `#12` (`1868403`) e avaliar novo pacote de deploy do `web_accio_adminDashboard` pós-`12m`.
