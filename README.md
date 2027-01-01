# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP `1.20.3` · FW `46.1.0`** + **HMP Foundations (`30` módulos `hmp-*`)**, com servidor autoritativo em Node.js, **painel web de balanceamento e calendário (`web_accio_adminDashboard`)**, painéis diegéticos em CEF, desktop launcher Tauri v2 (**`v0.0.10.a`**) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual (`2027-01-01` · HEAD `1740e0d` / código `14c`: `85a126b`):** **`47` resources** (`30` `hmp-*` + `17` `viccs-*`), **`98` tabelas MariaDB** (`37` `hmp-*` + `61` `viccs-*`), **`16` mods CurseForge** ativos em `server/server.json` e **`123` arquivos `*.test.js`** (`71` em `server/tests/` + `52` em `resources/`). **Supabase `launcher_manifest`** mantido em **`1.20.3.0.0.12o`** até deploy na VPS. Pacote cumulativo mais recente auditado localmente: **[`1.20.3.0.0.14c`](.agent/vps/updates/1.20.3.0.0.14c/README-DEPLOY.md)** (`2.913` entradas, `239.921.912` B, SHA-256 `088fb9aa…`, `CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`; rollback: `pre_14c`). **Suítes `14b`: `76/76 pass`** | **Suítes `14c`: `73/73 pass`** | **Dashboard: `18/18 pass`**.

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | `47` resources (`30` `hmp-*` + `17` `viccs-*`), `66` JSONs em `server/data/`, `123` arquivos `*.test.js`, binários **`1.20.3` (`FW 46.1.0`)**, tuning VPS ([`runtime-tuning.ps1`](server/runtime-tuning.ps1)) |
| [`web_accio_adminDashboard/`](web_accio_adminDashboard/) | Painel Web da Equipe | React 19 + Vite 6 servido por `node:http` (`server/{auth,index,manifestEngine,itemsEngine,stationsEngine,calendarEngine,launcherEngine}.mjs`), RBAC, hot-reload `5s`, conflitos 3 vias, histórico/undo, **`6` testes** |
| [`client/`](client/) | Runtime do Cliente Arcane MP | `ArcaneMPLauncher.exe` + `ArcaneMPClient.dll` **`1.20.3` (`FW 46.1.0`)**, `files/paks/` (`RemoteAvatar_P.*`), `speech/` (ONNX) e `logs/` |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.10.a`)** | Tauri v2 + `tauri-plugin-updater` assinado, **Enviar log do cliente**, mod-sync (`16` mods) e Discord OAuth2 *(manifest `14c` sem BOM pronto em `.agent/vps/updates/1.20.3.0.0.14c/launcher/manifest.v1.20.3.prepared.json`)* |
| [`shared/news-content/`](shared/news-content/) | Fonte Única Notícias (`v2`) | Allowlist fechada, validador TS, conversor legado e `<NewsContent>` sincronizados via [`scripts/sync-news-content.mjs`](scripts/sync-news-content.mjs) |
| [`supabase/`](supabase/) | Migrations, Edge Functions & Testes SQL | `4` migrations SQL, Edge Function [`submit-client-log`](supabase/functions/submit-client-log/index.ts) e `accio_news_rich_body.test.sql` |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | React 19, Three.js, jsPDF, `AccioIcon`, `O Profeta Diário`, Editor Tiptap lazy, Cofre de Cristais, aba Launcher e Staff RBAC |
| [`scripts/`](scripts/) | Utilitários VPS, Sync & SQL | [`sync-news-content.mjs`](scripts/sync-news-content.mjs), [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, memória, **`118` pastas VPS** até `1.20.3.0.0.14c` (rollback: `pre_14c`) e `.agent/keys/` (gitignored) |

---

## Ecossistema VICCS (`17` Resources em `server/resources/viccs-*`)

- **`viccs-admin` (`F4` + Radial `F6`):** Menu Radial administrativo (`F6` toggle, invisível para jogadores comuns, auditoria `admin.radial.denied`) com `13` ações canônicas alinhadas servidor⇄UI, RBAC (`open-polyzone` só `super_admin`), `ESC` por nível (`catálogo/subpainel → anel → fechar`), favoritos por `characterId`, `13/13` ícones raw HL, Director Cam (`ESC` + `hideHud`) e `builderAccess` endurecido (`passcodeHashes` `scrypt` + `timingSafeEqual`, zero PIN em texto plano).
- **`viccs-builder`:** Build Mode 3D com catálogo completo de **`412` props reais** (`/Game/...`, `15` categorias PT-BR), **`145` ícones raw HL** (`379/410` mapeados), busca instantânea, filtros por categoria/custo visual (`Leve`/`Médio`/`Alto`), NPCs com ações `gringottes_vault`, `gringottes_issue_key` e `market_open`.
- **`viccs-characters` & `viccs-core`:** Criador com taxonomia nativa, swatches honestos (`.is-indexed`), interior iluminado `FT_HW_HospitalWing`, colisão sempre ativa (`MOVE_Falling` corrigido) e `exitCreatorBackdrop()` desligando `creatorAnchorTimer` (`enabled: false`, zero rubberband); `mods-registry.default.json` com `15` mods verificados (`+1520949` Diagon Alley = `16` no `server.json`; mod `#12` `1868403` em `unresolved`); `calendarService.js`, `downedService.js`, `xpService.js` e `restartControl.js`.
- **`viccs-ui`:** Design System CEF (`2.107` arquivos em `ui/`, zero `backdrop-filter`), HUD minimalista sem `F10`, barra de XP, brasão `ACCIO_4Colors_RBG.svg` em cross-fade, bússola sem sobreposição nos graus (`#hud-compass-marker-pill`), `.hud-minimap-region` sem overflow, Relógio de Estações (`seasonClock`), Olho Mágico deduplicado, Inventário Grid com drop no chão e Atlas 2D 4K.
- **`viccs-economy`:** Cofre/Baú de Gringottes vinculado ao personagem (Ragnok, `300` + degraus `20`/`40`/`60` + expansão por Cristais), chave `gringottes_vault_key` `soulbound`, transferência atômica 2 fases e **Mercado Global** (escrow, order book, price discovery, taxa `5%` em Galeões, Cristais bloqueados).
- **`viccs-items`, `viccs-lifeskills` & `viccs-collectibles`:** Cadeias em PT-BR (`Corte de Madeira`, Herbologia, Mineração), coleta na base `Alt+F` até `10,5 m` com gasto de mana configurável, VFX mágico, cooldown visual e `Guia de Colecionáveis` (`5` categorias, `14` desafios).
- **`viccs-zones`, `viccs-talents`, `viccs-classes`, `viccs-sorting`, `viccs-quests`, `viccs-spells`, `viccs-voice`, `viccs-needs`:** zonas procedurais/Pedra da Lua em rota única `Alt+F`, talentos `60` pts, aulas/profissões, Chapéu Seletor, quests, loadouts I–IV + `Nox`, voz proximidade (`Mouse 4`) e necessidades vitais.

---

## Verificação e Operação Local / VPS

```powershell
# Suítes da wave 14c (73 testes)
node --test server/tests/fix-3014c-anchor-hud-overlap.test.js server/tests/fix-3013b-creator-limbo-director.test.js server/tests/fix-3012t-creator-spawn.test.js server/tests/fix-3012u-hud-rework-xp-nof10.test.js server/resources/viccs-ui/test/service.test.js

# Suítes da wave 14b (76 testes)
node --test server/resources/viccs-admin/test/service.test.js server/tests/fix-3014a-admin-radial-rbac.test.js server/tests/fix-3014a-admin-radial-integration.test.js server/tests/fix-3014a-builder-prop-catalog.test.js server/tests/fix-3012u-builder-real-icons.test.js server/tests/fix-3013a-loadorder-posture.test.js server/tests/fix-3013a-camera-director.test.js server/tests/fix-3013b-creator-limbo-director.test.js server/tests/fase1-frente-d-combat.test.js

# Painel da equipe & CheckOnly
npm --prefix web_accio_adminDashboard test
powershell -ExecutionPolicy Bypass -File server/start-server.ps1 -CheckOnly
```

- **Documentação interna:** [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md) e [`.agent/vps/updates/1.20.3.0.0.14c/README-DEPLOY.md`](.agent/vps/updates/1.20.3.0.0.14c/README-DEPLOY.md).
- **Pendências conhecidas:** deploy/virada `14c` na VPS (preservar `server.json` com `16` IDs CurseForge, configurar `builderAccess.passcodeHashes` ou `VICCS_BUILDER_PASSCODES`, confirmar HTTP `200` e SHA-256 antes de virar Supabase), `fileId`/`sha256` do mod `#12` (`1868403`) e avaliar novo pacote de deploy do `web_accio_adminDashboard`.
