# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP `1.21.1` · FW `46.1.0`** + **HMP Foundations (`30` módulos `hmp-*`)**, com servidor autoritativo em Node.js, **painel web de balanceamento e operações (`web_accio_adminDashboard`, `11` engines)**, painéis diegéticos em CEF, desktop launcher Tauri v2 (**`v0.0.12.a` LIVE**) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual (`2027-01-02` · ArcaneMP `v1.21.1` · Launcher `v0.0.12.a`):** **`49` resources** (`30` `hmp-*` + **`19` `viccs-*`**, incl. `viccs-housing` modo **Sala Precisa / `Sanctuary`** e `viccs-loading`), **`108` tabelas MariaDB**, **`14` manifests** no Dashboard e **`16` mods CurseForge**.
> - **Launcher `v0.0.12.a` (LIVE em Supabase `latest.json` e VPS `:27080`):** [`README-DEPLOY.md`](.agent/vps/updates/launcher-0.0.12/README-DEPLOY.md) (`9.275.691` B, SHA-256 `5f72f8d8…`, **`23/23` Rust**, **`4/4` TS**, rework wireframe + logos SVG oficiais + fix loop de update + fix `os error 32`).
> - **Servidor & Dashboard `1.21.1.0.0.14s` (LIVE em VPS `:27080`):** [`README-DEPLOY.md`](.agent/vps/updates/1.21.1.0.0.14s/README-DEPLOY.md) (`server_1.21.1.0.0.14s.zip`: `243.469.212` B, `3.195` entradas, SHA-256 `6432c81d…`; `dashboard_1.21.1.0.0.14s.zip`: `1.320.172` B, `78` entradas, SHA-256 `9b265985…`; **`44/44` Dashboard**, **`54/54` Core/Spells**, `START_SERVER_OK`).

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | **`49` resources** (`30` `hmp-*` + **`19` `viccs-*`**), **`68` JSONs** em `server/data/`, **`156` arquivos `*.test.js`**, binários **`1.21.1` (`FW 46.1.0`)**, tuning VPS ([`runtime-tuning.ps1`](server/runtime-tuning.ps1)) |
| [`web_accio_adminDashboard/`](web_accio_adminDashboard/) | Painel Web da Equipe | React 19 + Vite 6 servido por `node:http`, **`11` engines** (`arcanempEngine`, `auth`, `calendarEngine`, `housingCoordsEngine`, `index`, `itemsEngine`, `launcherEngine`, `loadingEngine`, `manifestEngine`, `queueEngine`, `stationsEngine`), **`14` manifests**, RBAC, hot-reload `5s`, histórico/undo e **`10` arquivos de teste** |
| [`client/`](client/) | Runtime do Cliente Arcane MP | `ArcaneMPLauncher.exe` + `ArcaneMPClient.dll` **`1.21.1` (`FW 46.1.0`)**, `epic_sign_in.exe`, `files/paks/` (`RemoteAvatar_P.*`), `speech/` (ONNX) e `logs/` |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.12.a`)** | Tauri v2 + rework wireframe (trilho `64px`, hero bordô/ouro, abas segmentadas, `AccountDrawer`), logos SVG oficiais, `tauri-plugin-updater` assinado, **Enviar log do cliente**, mod-sync (`16` mods, `CF Error 25` corrigido) e Discord OAuth2 |
| [`shared/news-content/`](shared/news-content/) | Fonte Única Notícias (`v2`) | Allowlist fechada, validador TS, conversor legado e `<NewsContent>` sincronizados via [`scripts/sync-news-content.mjs`](scripts/sync-news-content.mjs) |
| [`supabase/`](supabase/) | Migrations, Edge Functions & Testes SQL | `4` migrations SQL, Edge Function [`submit-client-log`](supabase/functions/submit-client-log/index.ts) e `accio_news_rich_body.test.sql` |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | React 19, Three.js, jsPDF, `AccioIcon`, `O Profeta Diário`, Editor Tiptap lazy, Cofre de Cristais, aba Launcher e Staff RBAC |
| [`scripts/`](scripts/) | Utilitários VPS, Sync & SQL | [`sync-news-content.mjs`](scripts/sync-news-content.mjs), [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, memória, **`136` pastas VPS** até `1.21.1.0.0.14s` e `launcher-0.0.12`, e `.agent/keys/` (gitignored) |

---

## Ecossistema VICCS (`19` Resources em `server/resources/viccs-*`)

- **`viccs-housing` (`14d`–`14r`):** modo **Sala Precisa (`Sanctuary`, `13` locks nativos)** + fallback legado `Três Vassouras`, expansões negociáveis em Galeões (Ala I–III, 4 viveiros, `dressing_01..04`, `3` presets), preços balanceados (`1.500/18.000`, `4.500/55.000`, `12.000/150.000`), HUD minimalista dentro da casa, retorno garantido a `VW 0`, portas opcionais configuráveis no Dashboard, blips `viccs_housing_*`, `housing_broker` (`brokerOnly: true`), `/housingpin` e hot-reload `5s`.
- **`viccs-loading` (`14l`–`14m`):** tela de carregamento com vídeo `.mp4` + áudio YouTube autoplay, controles minimalistas, botões configuráveis no Dashboard e fila invisível por prioridade de cargo (`Fundador 100`, `Staff 80`, `VIP 50`, `Padrão 0`, tempo mínimo `8s`).
- **`viccs-ui` (`14p`–`14s`):** Design System CEF (`2.114` arq. em `ui/`, zero `backdrop-filter`), inventário/equipamentos premium (`8` PNGs raw `UI_T_Empty_*.png`, DnD, comparação rápida, toast diegético, chimes Web Audio, 60fps), peso afetando mobilidade, pilar de luz (`TTL 190 s`), anel 3D `F3`, HUD PvP igual aos mobs + dano flutuante, notificação de debuff ajustável, `First Person` (`F7`), Hub `ESC`, Relógio de Estações, Grimório e Atlas 2D 4K (`M`).
- **`viccs-core`, `viccs-spells` & `viccs-zones` (`14k`–`14s`):** `posture-service.js` (`Stand Up Straight`), `ForgeFx` (`15` Niagara VFX reais) + `ImperioCurseColors` (fallback nativo), debuffs pesados balanceáveis com VFX global no alvo, `Avada Kedavra`/`Crucio`/`Imperius` corrigidos, queda/desmaio no chão, drop ao morrer preservando `safePins`, polyzone com cor + `locked` + área completa de Hogwarts (`hogwarts_castle_area`).
- **`viccs-admin` & `viccs-builder` (`14a`–`14s`):** Radial `F6` (`13` ações, RBAC), `Director Cam` (`F4`, `180ms` + rollback), `builderAccess` hardened (`scrypt`), smoke tests `/test1210` e `/testwand1211`, **`412` props HL** (`145` ícones raw HL) e NPC Studio (`gringottes_vault`, `gringottes_issue_key`, `market_open`, `housing_shop`, `housing_broker`).
- **`viccs-characters` (`v9` `wand_look_json`), `viccs-economy` (Gringottes + Mercado Global `5%`), `viccs-items`, `viccs-lifeskills` (ALT + anti-parede), `viccs-collectibles`, `viccs-talents`, `viccs-classes`, `viccs-sorting`, `viccs-quests`, `viccs-voice` (`1.21.0`) e `viccs-needs`.**

---

## Verificação Rápida

```powershell
# Launcher (23 Rust + 4 TS)
cargo test --manifest-path launcher/src-tauri/Cargo.toml -j 1 --lib
node --experimental-strip-types --test launcher/tests/clientLogValidation.test.ts

# Painel da equipe (44 testes) & CheckOnly do servidor
npm --prefix web_accio_adminDashboard test
powershell -ExecutionPolicy Bypass -File server/start-server.ps1 -CheckOnly
```

- **Documentação interna:** [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/architecture.md`](.agent/context/architecture.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md), [`.agent/memory/changelog.md`](.agent/memory/changelog.md) e [`.agent/memory/todos.md`](.agent/memory/todos.md).
- **Pendências conhecidas:** aceite em jogo de `14s` e auto-update `0.0.11 → 0.0.12.a`, captura in-game das `7` vilas em `viccs-housing-villages.json` e `fileId`/`sha256` do mod `#12` (`1868403`).
