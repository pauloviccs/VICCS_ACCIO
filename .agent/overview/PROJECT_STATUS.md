# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP `1.20.3` · Framework `46.1.0` (local & pacote `12e`)** *(live na VPS/Supabase ainda em `1.20.1` · `46.0.0` · `42` resources até subida da janela `12e`)* + **HMP Foundations (`30` módulos `hmp-*`, com patches locais mínimos documentados em `LOCAL_HMP_PATCHES.md`)**, integrado ao **Painel de Balanceamento (`web_accio_adminDashboard`)**, website de admissão (React 19 / Three.js + editor Tiptap lazy + `AccioIcon`), Supabase PostgreSQL (`ACCIO_Rp` — `accio_news` v2, `launcher-updates`, `client_log_submissions` + Edge Function **`submit-client-log` v2** com Vault) e desktop launcher Windows em Tauri v2 + Rust (**`v0.0.10.a`** / `0.0.10` assinado e **LIVE** na VPS e no Supabase Storage).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python (`OpenCV` / `Pillow` / `NumPy`).
- **Frameworks & Libs:** Arcane MP (`1.20.3` local · FW `46.1.0`; limites explícitos `max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`), HMP Foundations (`0.12.0` + `hmp-loot 0.13.0` + patches locais mínimos em `hmp-progression`, `hmp-interact`, `hmp-doors` via `LOCAL_HMP_PATCHES.md`, `hmp-inventory` via `.agent/context/hmp-inventory-local-patch.md` e `hmp-blips/dist/client.js`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (isolado em lazy chunk do admin web), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`server-manager.ps1` / `start-server.ps1`), `scripts/sync-news-content.mjs --check`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `launcher/scripts/generate-manifest.mjs`, `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (`0.0.10.a` live em VPS + `launcher-updates`), pacotes cumulativos em `.agent/vps/updates/` (**`88` pastas**; mais recente compilado: **`1.20.3.0.0.12e`**, rollback: **`1.20.3.0.0.12d`**; deploy remoto pendente por ausência de SSH/WinRM/SCP/RDP nesta máquina).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, via `hmp-mysql`), Supabase (`ACCIO_Rp` — PostgreSQL 17, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_news` v2, `crystal_wallets`, `crystal_ledger`, `client_log_submissions`, Supabase Vault `0.3.2` com `DISCORD_SUPPORT_LOG_WEBHOOK_URL` criptografado e Edge Function `submit-client-log` v2 `verify_jwt: true`), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949` Diagon Alley London & Knockturn Alley).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context/, overview/, memory/, artifacts/, implementation-plans/, skills/, keys/ (gitignored), vps/updates/ (88 pastas até 1.20.3.0.0.12e; rollback: 12d)
├── client/                      # Binários ArcaneMP v1.20.3 (FW v46.1.0, commit dd6a0baf…) + files/paks/RemoteAvatar_P.* + speech/ (ONNX zipformer2 + whisper/tiny.en) — arcanemp-client-1.20.3.zip
├── launcher/                    # Accio RP Launcher v0.0.10.a (Tauri v2 + updater assinado + Enviar Log do Cliente + UI_T_FG_OwlMail.png + NewsHeroCarousel + FloatingUpdateToast + <NewsContent> puro + portal https://acciorp.vercel.app; dist-assets/releases/0.0.10.a/ LIVE; manifest.json/latest.json na raiz mantidos em 1.20.1/0.0.9 até virada VPS)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, IniciarTray.vbs, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs (71 pastas: 0..70), 9 planos de implementação, scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 65 arquivos JSON de configuração (37 viccs-* + 28 hmp-*), incluindo viccs-xp.example.json e viccs-professions.example.json + overrides/.control/
│   ├── resources/               # 45 resources ativos (30 hmp-* + 15 viccs-*, incl. viccs-collectibles e viccs-talents) + LOCAL_HMP_PATCHES.md
│   ├── tests/                   # 13 suítes de integração/regressão (fase1-frente-*, fix-post-deploy-*, fix-retest-12d-*) — somadas às 50 em resources/ = 63 arquivos *.test.js
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP v1.20.3
│   ├── runtime-tuning.ps1       # Auto-tuning de V8 Heap, UV_THREADPOOL_SIZE, prioridade High, rotação de log e MariaDB my.ini
│   ├── start-server.ps1         # Launcher headless/VPS com suporte a -CheckOnly, -AutoRestart e -AutoTuneMysql
│   ├── server-manager.ps1       # Gerenciador interativo (Super Admin, MariaDB, Backups, [T] Otimizar VPS)
│   ├── Accio_Server_Manager.bat # Atalho Windows do painel gerenciador
│   ├── Start_Server_VPS_Turbo.bat # Atalho direto Modo Performance VPS (-AutoRestart)
│   ├── server.example.json      # Template v1.20.3 com max-script-ms 10000, max-script-heap-mb 1024, max-script-workers 64
│   └── server.json              # Configuração local do servidor (gitignored)
├── shared/
│   └── news-content/            # Fonte única (8 arquivos; 7 espelhados Website ⇄ Launcher, exceto news-content.test.ts)
├── supabase/
│   ├── functions/               # Edge Function submit-client-log/index.ts (v2 ACTIVE, verify_jwt: true, fallback Vault)
│   ├── migrations/              # 4 migrations: 0000_baseline.sql, 20261217103000_accio_news_rich_body.sql, 20261229123000_client_log_submissions.sql, 20261229124600_client_log_vault_secret_rpc.sql
│   └── tests/                   # accio_news_rich_body.test.sql
├── web_accio_adminDashboard/    # Painel web da equipe (React 19 + Vite 6 + node:http server/{auth,index,manifestEngine}.mjs) — balanceamento dinâmico via balance.manifest.json, hot-reload 5s, histórico/undo, RBAC, cache JWT SHA-256, rate limit, CSP e restart programado
└── website/                     # Plataforma Web ACCIO RP (v1.0.0, React 19, Three.js, jsPDF, Supabase, NewsSection, NewsAdminPanel Tiptap v3 lazy, CrystalsModal, AccioIcon 18 SVGs)
```

## Key Files

- **Server & Runtime:** `server/ArcaneMPServer.exe`, `server/server.example.json`, `server/server.json` (gitignored), `server/runtime-tuning.ps1`, `server/start-server.ps1`, `server/server-manager.ps1`, `server/Accio_Server_Manager.bat`, `server/Start_Server_VPS_Turbo.bat`, `server/resources/LOCAL_HMP_PATCHES.md`.
- **Admin Dashboard (`web_accio_adminDashboard/`):** `server/index.mjs`, `server/auth.mjs`, `server/manifestEngine.mjs`, `src/App.tsx`, `src/components/{CollectionEditor,FieldControl,HistoryDrawer,LoginScreen,OrphansModal,RestartModal}.tsx`, `tests/{manifest-sync,fase1-frente-c,fix-post-deploy-conflicts}.test.mjs`.
- **Launcher & Sync:** `launcher/package.json` (`0.0.10` / `0.0.10.a`), `launcher/src-tauri/tauri.conf.json` (`0.0.10`), `launcher/src-tauri/src/client_log.rs`, `launcher/src/components/SendClientLogModal.tsx`, `launcher/src/lib/clientLogValidation.ts`, `launcher/tests/clientLogValidation.test.ts`, `launcher/dist-assets/releases/0.0.10.a/` (`latest.json`, `.exe`, `.sig`), `launcher/dist-assets/client/arcanemp-client-1.20.3.zip` (`257` entradas, `363.806.157` B, SHA-256 `33b0e302…`), `scripts/sync-news-content.mjs`, `scripts/manifest-server.mjs`, `scripts/ManifestTray.ps1`.
- **VPS Package Latest (`1.20.3.0.0.12e`):** `.agent/vps/updates/1.20.3.0.0.12e/server_1.20.3.0.0.12e.zip` (`2.592` entradas, `225.892.834` B, SHA-256 `b4de151e7d1616d2eecdd892a0fe3c1da682d2464e74bc0b59a3a6204d69c691`), `dashboard_1.20.3.0.0.12e.zip` (`23` entradas, `598.071` B, SHA-256 `7d1c5f41ea4e8c9b133b1c3c83e72740a8c5d07c2f6efab5def74dbf5dfec33f`), `launcher/manifest.v1.20.3.prepared.json` (`7.995` B, SHA-256 `0734d894…`), [README-DEPLOY.md](../../.agent/vps/updates/1.20.3.0.0.12e/README-DEPLOY.md).
- **Shared & Database:** `shared/news-content/`, `scripts/migration_accio_rp.sql`, `supabase/functions/submit-client-log/index.ts`, `supabase/migrations/*.sql`, `supabase/tests/accio_news_rich_body.test.sql`.
- **Cortex & Patch Docs:** `.agent/context/{stack,architecture,database_schema,hmp-inventory-local-patch}.md`, `.agent/memory/past_bugs.md`.

## Current Features Implemented

- **Migração ArcaneMP `v1.20.3` · Framework `46.1.0`:** limites explícitos em `server.json`/`server.example.json` (`max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`), correção de `Key.unbind` em `viccs-ui`, clamp de NPC em `viccs-builder`, deduplicação de requests no `worldReady`, `ExecutionEnvironment.maxPlayers` no `F4` e patches HMP mínimos documentados (`LOCAL_HMP_PATCHES.md`).
- **Progressão, Balanceamento, Colecionáveis & Skill Tree:**
  - `balance.manifest.json` nos recursos com overrides fora do ZIP (`ACCIO_OVERRIDES_DIR`), histórico e desfazer.
  - **`web_accio_adminDashboard`:** servidor `node:http` separado, login validado no servidor com RBAC, cache JWT SHA-256 `20s`, rate limit, CSP/HSTS, HTTPS opcional, webhook de auditoria env-only, `sliderStep`, detecção de conflitos 3 vias e órfãos, `modifiedSinceBoot`, **hot-reload 5s** nos manifestos prontos (`viccs-core`, `viccs-collectibles`, `viccs-spells`) e `/api/server/*` com countdown programado de restart dentro do jogo (`ui/restart/`).
  - **`viccs-collectibles`:** desafios por categoria (0–100%), tracking autoritativo de itens/criaturas/baús via `hmp-loot` (`suppressGameLoot.chests`) e recompensas idempotentes.
  - **`viccs-talents`:** árvore de talentos (60 pontos: 1 inicial + 1/nível até 60), tecla `T` e acesso pelo hub, validação server-side, guardrail de Cristais impedindo compra de XP/ponto/talento.
- **Fundação, Desmaio, Combate, PvP & Controles (`viccs-core`, `viccs-ui`, `viccs-zones`, `viccs-spells`, `viccs-voice`):**
  - **Desmaio em vez de morte (`downedService.js` + `ui/downed/`):** countdown `90s`, destinos validados no servidor (**Enfermaria de Hogwarts** / **Hogsmeade** em `viccs-locations.json`), `purgeUnsafeItems` preservando os 4 slots seguros, resolução automática ao zerar ou desconectar, reanimação via **Episkey** e **Wiggenweld** (`WoundCleaning@HealthPotionStorage` na allowlist; `BroomDarkWizard1` bloqueado).
  - **PvP Global (`viccs-zones`):** gate em zona segura, manifesto calibrável no painel, correção de `setLethal(false)` em `modifiers.js`, correção de loot procedural com `#undefined`.
  - **Glifo Diegético de Mob (`mobHealthState.js` + `mob-glyph-bridge.js` + `mob-state-glyph.{js,css}`):** Opção A sem barra de vida, pool fixo `12` nós GPU (`<= 25m`), âmbar `< 35%`, carmesim pulsante `< 15%`, bridge cosmética client-side `OnActorDamaged` (sem autoridade de HP/XP), limpeza em `npcDied` e `stop()`.
  - **Conjuntos de Feitiços I–IV (`loadout-service.js`):** 4×4 persistentes (`viccs_character_spell_loadouts` + `active_loadout_index` v3 em `viccs_character_spell_slots`), troca por `X`/`U`/clique no badge, seletor I–IV em `K` e no Livro, `Nox` conjurável inclusive por voz.
  - **Câmera, Atalhos Remapeáveis & HUD:** `camera-controller.js`, `keybind-service.js` (`ui/keybinds/` em `F7` e entrada **Atalhos & Câmera** no Livro), `viccs-voice` (`F11` diag / `F8` mute), Atlas 2D 4K com pirâmide de tiles, Hub `ESC`, Crosshair `#xh-anchor`, inventário grid, radial `TAB`, alertas diegéticos e **brasão neutro `seals/hogwarts-crest.png` para personagens `Sem Casa` / `unaffiliated`**.
- **Ciclo Escolar, Profissões, Quests & Admin:**
  - **`viccs-classes` (`priority 52`):** Painel do Aluno, Painel do Professor com CRUD de aulas, minigame gerenciável (cancelar, deletar, expirar, reenviar, fila `pendingMinigamePayload`, reativação automática das `18` lições se `activeCount === 0`), export **`professions`** e migration `v2`/`v3`.
  - **`viccs-admin` (`F4`):** card **Cargos Escolares & Profissões** (`viccs_class_teachers` + `viccs_character_professions` com auditoria, sem alterar staff/Supabase), Gestão de Quests, Blips do Mapa, Gringotes, Build Mode, Polyzone, `F10` Staff, NoClip 3D, `maxPlayers` ao vivo.
  - **`viccs-builder` & `viccs-quests`:** recompensa de **XP configurável** em diálogos/quests (`viccs-xp.example.json`: `maxStepXp: 200`, `maxQuestXp: 500`, `quest_completed: 80` idempotente), validação estrita de ordem de passos nas quests, Gringotes e Carta exibindo `+XP`.
- **Launcher `v0.0.10.a` LIVE & Supabase (`ACCIO_Rp`):** envio de log do cliente (`client_log.rs`, redação `[REDACTED]`, `.zip` `8 MiB`, `submit-client-log` v2 com Vault `0.3.2`, rate limit `1/5 min`), `NewsHeroCarousel`, `FloatingUpdateToast`, `<NewsContent>` puro e Website live em `https://acciorp.vercel.app/`.

## Work in Progress / Known Items

- **Deploy remoto `1.20.3.0.0.12e` pendente na VPS (`45.146.81.41`):** pacotes `server_1.20.3.0.0.12e.zip` e `dashboard_1.20.3.0.0.12e.zip` auditados localmente; manifesto live, `latest.json` e Supabase `launcher_manifest` permanecem em `1.20.1` / `46.0.0` / `42` resources até subida da VPS.
- **Glifo de mob — melhoria opcional de leitura em jogo:** hoje projeta no `entry.pos` cru (`24×24px`); offset vertical `+Z` (`+130cm`) e tamanho `32–36px` ficam como ajuste opcional futuro.
- **Arquivos locais intencionalmente fora do Git:** screenshots, vídeos, zips Pottermore, planos de implementação, anotações QA/contexto avulsas, snapshots de rollback `12d`/`12e`, `server/data/overrides/.control/server-status.json`, `__pycache__` e todos os gitignored (`server.json`, `.env`, `viccs-locations.json`, patches HMP em `dist/`).
- **Subtree `website/`** divergido no remoto (`accio_rp_website.git`) e catálogo de preços BRL de Cristais em `website/src/lib/crystalsCatalog.ts`.

## Verification Status (`2026-12-30` — Re-executado neste Sync)

- **Banco MariaDB (`hogwartsmp` — esquema no código):** **`86` tabelas** (`37` HMP em `17` migrations + **`49` VICCS** em `38` versões / `15` streams `MySQL.migrate` + `viccs_player_downed` em `downedService.js`).
- **Assets UI (`viccs-ui/ui/assets/`):** **`1.935` arquivos** (`347` em `hl/`).
- **Documentação interna (`.agent/`):** `27` skills, `88` pacotes em `vps/updates/`, `18` planos raiz + `17` `sistemas-futuros/` + `5` `assets-hl/` + `2` `arcanemp-updates/`, `9` em `server/.agent/implementation-plans/`, `1` em `launcher/.agent/implementation-plans/`.
- **Servidor completo (`63` arquivos `*.test.js` em `server/resources/` + `server/tests/`):** **`548/548` aprovados** (`0` falhas, `13.51s`).
- **Painel da equipe (`web_accio_adminDashboard`, `npm test`):** **`14/14` aprovados** (`3` suítes, `0` falhas, `0.36s`).
- **Shared + Website + Launcher TS (`news-content`, `newsEditorSchema`, `clientLogValidation`):** **`14/14` aprovados** (`0` falhas, `0.34s`).
- **Sync de Fonte Única (`node scripts/sync-news-content.mjs --check`):** **OK** (`7` arquivos sincronizados).
- **Boot local:** `start-server.ps1 -CheckOnly` OK (`exe=True`, `ram_mb=16312`, `cpus=12`, `v8_old_mb=11092`, `uv_pool=16`); último boot `45/45` sem falhas registrado em `server/logs/hogwarts-mp.log` (`2026-12-30 00:43:45.499`, porta `27016`, `maxPlayers: 128`). *(Nesta rodada final o XAMPP MariaDB local não respondeu ao `mysqladmin ping` após `Server socket created` por aviso InnoDB alheio `open77_lifesim.properties`, mantendo os dados locais do XAMPP intocados.)*
- **Teste visual do glifo de mob (`ui/hud/index.html` em Chrome headless):** `1360x768` e `1920x1080` verificados (71% oculto, 32% âmbar, 12,5% carmesim, `npcDied` limpa pool).
- **Pacote VPS `1.20.3.0.0.12e`:** `ALL_12E_CHECKS_PASSED` (zero segredos, `45` resources, rollback `12d` preservado).

## Next Steps

1. Subir `server_1.20.3.0.0.12e.zip` na VPS (`45.146.81.41`), validar `45/45` resources, `:27090/health`, migração v3 de `viccs-spells`, reativação das `18` lições e virar manifesto/latest/Supabase para `1.20.3` / `46.1.0` conforme [README-DEPLOY.md](../../.agent/vps/updates/1.20.3.0.0.12e/README-DEPLOY.md).
2. Executar reteste em jogo dos itens corrigidos na `12e` (desmaio nos 3 caminhos, loadouts I–IV após relog, glifo em mobs nativos/procedurais e minigame do professor).
3. Decidir se deseja aplicar offset `+Z` (`+130cm`) e tamanho `32–36px` no glifo de mob para maior visibilidade em combate.
