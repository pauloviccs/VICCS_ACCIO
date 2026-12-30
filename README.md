# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP `1.20.3` · FW `46.1.0`** *(local e pacote `12e`; live na VPS/Supabase ainda em `1.20.1` · `46.0.0` · `42` resources até virada da janela `12e`)* + **HMP Foundations (`30` módulos `hmp-*`)**, com servidor autoritativo em Node.js, **painel web de balanceamento (`web_accio_adminDashboard`)**, painéis diegéticos em CEF, desktop launcher Tauri v2 (**`v0.0.10.a` LIVE**) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual (`2026-12-30`):** **`45` resources** locais (`30` `hmp-*` com patches mínimos em [`LOCAL_HMP_PATCHES.md`](server/resources/LOCAL_HMP_PATCHES.md) + `hmp-inventory` em [`.agent/context/hmp-inventory-local-patch.md`](.agent/context/hmp-inventory-local-patch.md) + `15` `viccs-*`, incluindo **`viccs-collectibles`** e **`viccs-talents`**) e **`86` tabelas MariaDB** (`37` HMP + `49` VICCS). **Launcher `v0.0.10.a` (`0.0.10`) assinado e LIVE** (VPS `:27080` + Supabase Storage `launcher-updates/latest.json`) com **Enviar log do cliente** via Edge Function **`submit-client-log` v2 (`ACTIVE`, `verify_jwt: true`, Vault `0.3.2`)**. Pacote cumulativo mais recente auditado localmente: **[`1.20.3.0.0.12e`](.agent/vps/updates/1.20.3.0.0.12e/README-DEPLOY.md)** (`2.592` entradas, `225.892.834` B, SHA-256 `b4de151e…`; rollback: `12d`). Verificação verde: **`548/548` servidor** (`63` arquivos), **`14/14` painel**, **`14/14` Shared/Website/Launcher TS** e **`sync-news-content --check` OK**.

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | `45` resources (`30` `hmp-*` + `15` `viccs-*`), `65` JSONs em `server/data/` (`37` `viccs-*` + `28` `hmp-*`), `13` suítes em `server/tests/`, binários **`1.20.3` (`FW 46.1.0`)**, limites explícitos `max-script-*` em `server.example.json`, tuning VPS ([`runtime-tuning.ps1`](server/runtime-tuning.ps1)) |
| [`web_accio_adminDashboard/`](web_accio_adminDashboard/) | Painel Web da Equipe | React 19 + Vite 6 servido por `node:http` (`server/{auth,index,manifestEngine}.mjs`), login com RBAC, cache JWT SHA-256 `20s`, rate limit, CSP/HSTS, hot-reload `5s`, conflitos 3 vias, órfãos, histórico/undo e restart programado (`/api/server/*`) |
| [`client/`](client/) | Runtime do Cliente Arcane MP | `ArcaneMPLauncher.exe` + `ArcaneMPClient.dll` **`1.20.3` (`FW 46.1.0`)**, `files/paks/` (`RemoteAvatar_P.*`) e `speech/` (`zipformer2` + `whisper/tiny.en` ONNX) |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.10.a`)** | Tauri v2 + `tauri-plugin-updater` assinado (**`0.0.10.a` LIVE** em `dist-assets/releases/0.0.10.a/` + Supabase), **Suporte ao Jogador / Enviar log do cliente** (`client_log.rs`, `UI_T_FG_OwlMail.png`, redação `[REDACTED]`, `.zip` `8 MiB`, cooldown `5 min`), Hero de notícias, `<NewsContent>` puro, mod-sync (`#1520949`) e Discord OAuth2 *(manifesto `1.20.3` preparado em `.agent/vps/updates/1.20.3.0.0.12e/launcher/manifest.v1.20.3.prepared.json`)* |
| [`shared/news-content/`](shared/news-content/) | Fonte Única Notícias (`v2`) | `8` arquivos (`7` espelhados via [`scripts/sync-news-content.mjs`](scripts/sync-news-content.mjs) `--check`): allowlist fechada, validador TS, conversor legado `v1 → v2`, renderer puro `<NewsContent>` e CSS |
| [`supabase/`](supabase/) | Migrations, Edge Functions & Testes SQL | `4` migrations (`0000_baseline.sql`, `20261217103000_accio_news_rich_body.sql`, `20261229123000_client_log_submissions.sql`, `20261229124600_client_log_vault_secret_rpc.sql`), Edge Function [`submit-client-log`](supabase/functions/submit-client-log/index.ts) (`v2 ACTIVE`, Vault) e `accio_news_rich_body.test.sql` |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | React 19, Three.js, jsPDF, `AccioIcon` (18 SVGs animados), `O Profeta Diário` (`<NewsContent>`), Editor Rico Tiptap lazy, Cofre de Cristais global, whitelist com pré-cadastro e Staff RBAC (`https://acciorp.vercel.app/`) |
| [`scripts/`](scripts/) | Utilitários VPS, Sync & SQL | [`sync-news-content.mjs`](scripts/sync-news-content.mjs), [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, schema SQL, memória, **`27` skills**, **`88` pastas VPS** até `1.20.3.0.0.12e` (rollback: `12d`) e `.agent/keys/` (gitignored) |

---

## Ecossistema VICCS (`15` Resources em `server/resources/viccs-*`)

- **`viccs-core`:** Fundação autoritativa, `EraGate`, `roleBridge`, `noclipBridge`, `ticketBridge`, `ecosystemBridge.js`, `nativeAdoptionBridge.js` (`WoundCleaning@HealthPotionStorage` liberado; `BroomDarkWizard1` bloqueado), `xpService.js` (`viccs_xp_ledger`, curva até nv. 60), **`downedService.js`** (desmaio com countdown `90s`, Enfermaria/Hogsmeade, `purgeUnsafeItems`, Wiggenweld/Episkey), **`mobHealthState.js`** (histerese + `npcDied` + `stop()`), `restartControl.js` e `viccs_audit`.
- **`viccs-ui`:** Design System CEF (zero `backdrop-filter`), Hub `ESC`, Grimório no Livro, **Crosshair (`#xh-anchor`)**, **Menu Radial `TAB`**, **Inventário Grid**, **Atlas 2D 4K com pirâmide de tiles (`M`)**, **Glifo Diegético de Mob** (`mob-glyph-bridge.js` + `mob-state-glyph.{js,css}`, pool `12` nós GPU, `<= 25m`), telas `ui/downed/`, `ui/restart/`, `ui/keybinds/` (`F7` e **Atalhos & Câmera**), `camera-controller.js` e **brasão neutro `seals/hogwarts-crest.png` para `Sem Casa`**.
- **`viccs-collectibles` & `viccs-talents`:** Desafios 0–100% com baús idempotentes via `hmp-loot` (`suppressGameLoot.chests`) e skill tree de `60` pontos (`T` / hub, validação server-side, guardrail de Cristais).
- **`viccs-classes` (`priority 52`):** Painel do Aluno, Painel do Professor com CRUD de aulas, minigame gerenciável (cancelar, deletar, expirar, reenviar, fila `pendingMinigamePayload`, reativação automática das `18` lições), export `professions` e migrations `v2`/`v3`.
- **`viccs-sorting` (`v3`):** Cerimônia do Chapéu Seletor em fila (`ceremony-queue.js`, sem teleporte manual para comunal), `12` dilemas + Hatstall, desempate determinístico e XP `milestone_completed`.
- **`viccs-quests` (`v2`) & `viccs-builder` (`v3`):** Ordem estrita de passos, Painel de Gestão de Quests (`/questsadmin`), Build Mode 3D, NPC Studio, **Create a Shop** e **recompensas de XP configuráveis** (`viccs-xp.example.json`: etapa máx `200`, quest máx `500`, padrão `80` idempotente; exibido em Carta e Gringotes).
- **`viccs-admin` (`F4`):** **`ExecutionEnvironment.maxPlayers`**, card **Cargos Escolares & Profissões** (`viccs_class_teachers` + `viccs_character_professions` com auditoria), Gestão de Quests, Blips do Mapa, Gringotes, cargos + re-sync Supabase, modal de feitiços, Build Mode PIN, Polyzone, `F10` Staff e NoClip 3D.
- **`viccs-spells`, `viccs-voice` (`0.1.0`), `viccs-zones`, `viccs-characters`, `viccs-economy`, `viccs-needs`:** `39` feitiços + **`Nox`** (também por voz), **conjuntos I–IV persistentes** (`loadout-service.js`, `X`/`U`/badge, `active_loadout_index` v3), **PvP global** calibrável em `viccs-zones` (zona segura + loot procedural seguro), perfis RP `v8`, Galeões + Cristais (sem compra de progressão) e necessidades vitais + Escudo Mágico.

---

## Verificação e Operação Local / VPS

```powershell
# Suíte completa do servidor (63 arquivos *.test.js)
$files = @(Get-ChildItem "server/resources" -Recurse -Filter "*.test.js") + @(Get-ChildItem "server/tests" -Filter "*.test.js") | ForEach-Object FullName
node --test $files

# Painel da equipe
npm --prefix web_accio_adminDashboard test

# Shared + Website + Launcher TS + Sync
node --experimental-strip-types --test shared/news-content/news-content.test.ts website/tests/newsEditorSchema.test.ts launcher/tests/clientLogValidation.test.ts
node scripts/sync-news-content.mjs --check
```

*(Validado em `2026-12-30`: **`548/548` servidor**, **`14/14` painel**, **`14/14` Shared/Website/Launcher TS** e **`sync --check` OK**.)*

- **Operação:** `server/Accio_Server_Manager.bat` (gerenciador completo), `server/Start_Server_VPS_Turbo.bat` (`-AutoRestart`), `server/start-server.ps1 -CheckOnly`.
- **Documentação interna:** [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md), [`.agent/memory/active_task.md`](.agent/memory/active_task.md) e [`.agent/memory/past_bugs.md`](.agent/memory/past_bugs.md).
