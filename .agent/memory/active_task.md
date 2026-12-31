# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `SYNC 2026-12-31 — Pacote cumulativo 1.20.3.0.0.12p (HEAD 1be4336) auditado e pronto localmente; Cortex, README e PROJECT_STATUS sincronizados com o disco`

## Artefatos & Estado Atual

- **ArcaneMP local:** `v1.20.3` · `Framework-46.1.0` (`max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`).
- **Supabase `public.accio_settings.launcher_manifest`:** virado em **`1.20.3.0.0.12o`** (sem BOM, `47` recursos, `1.20.3` / `46.1.0`, `updated_at: 2026-12-31 03:49:08.415204+00`).
- **VPS (`45.146.81.41:27080`):** aguarda subida da wave **`1.20.3.0.0.12p`** e substituição do `manifest.json` (atualmente ainda com BOM UTF-8 `EF BB BF`) pelo `manifest.v1.20.3.prepared.json` sem BOM (`7b 0a ...`).
- **Pacote VPS mais recente:** [server_1.20.3.0.0.12p.zip](../vps/updates/1.20.3.0.0.12p/server_1.20.3.0.0.12p.zip) (`2.726` entradas / `231.851.679` B / SHA-256 `ed6de73092ca5cccc81c3e12fe44666fe2bb84848098e466ec68a009958d6bcc`, `ALL_12P_CHECKS_PASSED`), rollback `pre_12p` (`1.20.3.0.0.12o`).
- **Pacote Dashboard mais recente:** [dashboard_1.20.3.0.0.12m.zip](../vps/updates/1.20.3.0.0.12m/dashboard_1.20.3.0.0.12m.zip) (`42` entradas / `545.803` B / SHA-256 `ceb39b8076108b58f16125595011e7f124d23e52aeb26b17b29852b10522413e`).
- **Launcher `v0.0.10.a` (`0.0.10`) LIVE:** `launcher-updates/latest.json` e Edge Function `submit-client-log` v2 (`ACTIVE`, `verify_jwt: true`, Vault `0.3.2`).
- **Painel da equipe (`web_accio_adminDashboard/`):** React 19 + Vite 6 + `node:http` (`{auth,index,manifestEngine,itemsEngine,stationsEngine,calendarEngine}.mjs`), seções **Itens**, **Estações** e **Calendário/AutoSeason**, hot-reload `5s`, RBAC e `/api/server/*` restart programado.

## Entregas Consolidando na Wave `12f` → `12p` (`2026-12-31`)

- `1d02275`, `3ee066e`: dano flutuante, notificações IDV, desmaio seguro, XP Guia, `playerDamaged` real, escala/crítico proporcional e toast reward PT-BR.
- `ed39525`, `ced5c59`: **`viccs-items`** (`priority 21`), seção Itens no dashboard e proxy `/api/item-assets` para `fw://`.
- `6933aa6`, `9091f3b`, `6e35c5f`, `f7bd3a6`: **`viccs-lifeskills`** (`priority 32`, 3 cadeias, 13 estações, 12 nós estáticos, 35 receitas, 4 tabelas `viccs_lifeskill_*`), rework `ESC` sem avatar, levelup animado, anti-flicker, coleta com varinha/foco, SFX suave e PTT `Mouse 4`.
- `b837ee0` (`12m`): **AutoSeason server-authoritative** (`viccs-core/server/calendarService.js`, `19` exports), relógio circular estilo Don't Starve (`season-clock.{js,css}`) e `CalendarSection.tsx`.
- `0edb22f` (`12n`): gathering real, ritual imediato `Alt+F`, prompts diegéticos, modal `Aguarde` GPU (`hmp-ui/dist/index.html`) e Relógio no Editor de HUD (`seasonClock`).
- `599562f` (`12o`): **Guia de Colecionáveis** no Livro (`viccs-collectibles`, `priority 54`, 5 categorias incl. `field_guide` Revelio/Accio, 14 desafios, busca anti-spoiler, silhuetas e celebração `variant-collectible`).
- `1be4336` (`12p`): scanner procedural vivo (`ensureStarted` idempotente + `[procedural-diag]` imediato + `hmp-audio` declarado), `collectiblesView` na whitelist (`viccs-ui/server/service.js:660`), Pedra da Lua em rota única `Alt+F` (`hmp-loot.json` `suppressGameLoot.moonstones: true`) e dedup no Olho Mágico (`ui/eye/app.js`).

## Verificação (`2026-12-31`)

- **Escala no disco:** `47` resources (`30` `hmp-*` + `17` `viccs-*`), `66` JSONs em `server/data/`, `84` arquivos `*.test.js`, `2.092` arquivos em `viccs-ui/ui/` (`2.013` assets, `425` em `hl/`), `99` pastas em `.agent/vps/updates/`, `80` logs, `4` migrations Supabase e **`91` tabelas MariaDB** (`37` HMP + `54` VICCS).
- **Wave `12p`:** `node --check` `10/10`, suítes alvo `234/234` (`29` arq.), `QA PASS` (`0 BLOCKER`), `start-server.ps1 -CheckOnly` OK, ZIP `ALL_12P_CHECKS_PASSED`.
- **Dashboard (`web_accio_adminDashboard`):** **`18/18` verde** (`4` suítes, `390ms`).
- **`scripts/sync-news-content.mjs --check`:** **OK (`7` arquivos)**.

## Próximos Passos

1. Na janela de deploy da VPS (`45.146.81.41`), extrair `server_1.20.3.0.0.12p.zip` (preservando `server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e `overrides/`, deixando atualizar `hmp-loot.json` e `viccs-zones.json`) e substituir `:27080/manifest.json` por `manifest.v1.20.3.prepared.json` **sem BOM**.
2. Após servidor online + HTTP 200 + SHA-256 conferido, virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12p` (rollback `pre_12p` salvo).
3. Retestar em jogo e coletar log pós-`12p` (`[procedural-diag]`, coleta `Alt+F`, Guia de Colecionáveis, Pedra da Lua rota única e Olho Mágico sem texto duplicado).
4. Opcional: corrigir a asserção pré-existente `viccs-spells/test/service.test.js:510` (`playedSounds.includes('close')`).
