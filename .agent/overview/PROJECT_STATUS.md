# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP `1.20.0` · Framework `46.0.0`** (commit `39e455c497f727b49a32fc0f8c0d9f899b1d00dc`) + **HMP Foundations (`29` módulos `0.12.0` + `hmp-loot 0.13.0` + patch local em `hmp-inventory`)**, integrado a website de admissão (React 19 / Three.js + editor Tiptap lazy + `AccioIcon`), Supabase PostgreSQL (`accio_news` v2 + `accio-news-media` + `launcher-updates`) e desktop launcher Windows em Tauri v2 + Rust (**`v0.0.9.a`** / `0.0.9` assinado e **LIVE**).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python (`OpenCV` / `Pillow` / `NumPy`).
- **Frameworks & Libs:** Arcane MP (`1.20.0` · FW `46.0.0` live na VPS, CDN `:27080` e Supabase), HMP Foundations (`0.12.0` + `hmp-loot 0.13.0`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (isolado em lazy chunk do admin web), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`server-manager.ps1` / `start-server.ps1`), `scripts/sync-news-content.mjs --check`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (`0.0.9.a`), pacotes cumulativos em `.agent/vps/updates/` (`67` pastas; mais recente: `1.20.0.0.0.10a`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, **`58` tabelas / `40` migrations** via `hmp-mysql` incluindo `viccs_map_blips`, `viccs_inventory_layouts` e `viccs_npc_shops`), Supabase (`ACCIO_Rp` — PostgreSQL 17.12, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_news` v2 com `body_doc`/`body_version`/`cover_alt`, `crystal_wallets`, `crystal_ledger`), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949` Diagon Alley London & Knockturn Alley).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context/ (10 .md, incl. hmp-inventory-local-patch.md, bug-hunting-pipeline-accio.md, learn-more-words-vocabulario-accio.md), overview/, memory/ (past_bugs.md 0..56), artifacts/ (navbar_accio_icon_qa.md), implementation-plans/ (17 .md raiz + 17 sistemas-futuros/ + 5 assets-hl/ + 2 arcanemp-updates/), 27 skills, keys/ (gitignored), vps/updates/ (67 pacotes até 1.20.0.0.0.10a)
├── client/                      # Binários ArcaneMP 1.20.0 (FileVersion 1.20.0; .mafiahub/build-manifest.json em 1.20.0 / v46.0.0) + files/paks/RemoteAvatar_P.* + speech/ (ONNX zipformer2 + whisper/tiny.en) — empacotado em arcanemp-client-1.20.0.zip
├── launcher/                    # Accio RP Launcher v0.0.9.a (Tauri v2 + updater assinado + NewsHeroCarousel + FloatingUpdateToast + <NewsContent> puro + portal https://acciorp.vercel.app) e manifest.json (1.20.0 / FW 46.0.0, 42 resources)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, IniciarTray.vbs, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs (59 pastas 0..58 + logs.zip; mais recente: 58/ de 2026-12-26), scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 61 arquivos JSON de configuração (33 viccs-* + 28 hmp-*, incl. viccs-worldmaps.json e voice chat 3/7/15m em viccs-ui.json)
│   ├── resources/               # 42 resources ativos (30 hmp-* + 12 viccs-*, incl. viccs-voice@0.1.0 PoC) e 33 suítes *.test.js (369/369 testes em 2026-12-26)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP (22.402.776 B, 22/12/2026; acompanhado por libnode.dll e crashpad_handler.exe)
│   ├── runtime-tuning.ps1       # Auto-tuning de V8 Heap (NODE_OPTIONS), UV_THREADPOOL_SIZE, prioridade High, log rotation e MariaDB my.ini
│   ├── start-server.ps1         # Launcher headless/VPS com suporte a -AutoRestart e -AutoTuneMysql
│   ├── server-manager.ps1       # Gerenciador interativo (Super Admin, MariaDB, Backups, [T] Otimizar VPS)
│   ├── Accio_Server_Manager.bat # Atalho Windows do painel gerenciador
│   ├── Start_Server_VPS_Turbo.bat # Atalho direto Modo Performance VPS (-AutoRestart)
│   └── server.json              # Configuração local do servidor (porta 27016, masterlist 128 slots; gitignored)
├── shared/
│   └── news-content/            # Fonte única (8 arquivos; 7 espelhados Website ⇄ Launcher, exceto news-content.test.ts): types, allowlist fechada, validator, legacy v1→v2, <NewsContent> e news-content.css
├── supabase/
│   ├── migrations/              # 0000_baseline.sql + 20261217103000_accio_news_rich_body.sql (aplicada ao vivo em ACCIO_Rp)
│   └── tests/                   # accio_news_rich_body.test.sql (testes transacionais RLS/allowlist/bucket)
└── website/                     # Plataforma Web ACCIO RP (v1.0.0, React 19, Three.js, jsPDF, Supabase, Nova IDV, NewsSection portal, NewsAdminPanel Tiptap v3 lazy p/ admin/super_admin, CrystalsModal, AccioIcon 18 SVGs)
```

## Key Files

- **Server & Runtime:** `server/ArcaneMPServer.exe`, `server/server.json`, `server/runtime-tuning.ps1`, `server/start-server.ps1`, `server/server-manager.ps1`, `server/Accio_Server_Manager.bat`, `server/Start_Server_VPS_Turbo.bat`.
- **Launcher & Sync:** `launcher/package.json` (`0.0.9`), `launcher/src-tauri/tauri.conf.json` (`0.0.9`), `launcher/manifest.json` (`1.20.0` / `FW 46.0.0` / `42` resources), `launcher/latest.json`, `scripts/sync-news-content.mjs`, `scripts/manifest-server.mjs`, `scripts/ManifestTray.ps1`.
- **Shared & Database:** `shared/news-content/` (`8` arquivos), `scripts/migration_accio_rp.sql`, `supabase/migrations/0000_baseline.sql`, `supabase/migrations/20261217103000_accio_news_rich_body.sql`, `supabase/tests/accio_news_rich_body.test.sql`.
- **Cortex & Patch Docs:** `.agent/context/stack.md`, `.agent/context/architecture.md`, `.agent/context/database_schema.md`, `.agent/context/hmp-inventory-local-patch.md`, `.agent/context/bug-hunting-pipeline-accio.md`, `.agent/context/learn-more-words-vocabulario-accio.md`, `.agent/memory/past_bugs.md`, `.agent/vps/updates/1.20.0.0.0.10a/README-DEPLOY.md`.

## Current Features Implemented

- **Fundação, Ponte Nativa & Ecossistema (`viccs-core` `1.0.0`):** `EraGate`, `roleBridge` (`user_roles` ↔ `hmp-core`), `viccs_audit`, `ticketBridge`, `noclipBridge` (`ViccsCore.noclip`), `ecosystemBridge.js`, `nativeAdoptionBridge.js` (`playerInventoryNativeDelta` com allowlist `BroomDarkWizard1@BroomStorage`/`ActiveBroom`, `Wolf_Byproduct`, `Moonstone`, guarda `loading -> loaded -> unloading`, `epochByPlayer`) e snapshot do Livro.
- **Interface, Atlas Cartográfico 2D 4K, Radar, Inventário Grid & Voz (`viccs-ui` `1.0.0` + `hmp-inventory` `0.12.0`):**
  - **Atlas Cartográfico 2D Medieval 4K (`M`) & Radar da HUD:** `viccs-worldmaps.json`, `9` mapas 4K + `9` tiles leves de radar + `8` medalhões PNG estilo Hogwarts Legacy (`blip_*.png`), projeções `det > 0` em Hogsmeade e Beco Diagonal, bússola real (`yawToCompassDeg`), blips de NPCs sincronizados (`viccs:map:npcsUpdated`), bloqueio do `MapPawn` 3D e `Game.setPauseMenuEnabled(false)` com Mapa 2D ativo (`MenuGate`).
  - **HUD 60fps, Livro `ESC` & `AvatarPreview`:** tema dinâmico `data-house-theme` (zero `backdrop-filter`), `AvatarPreview` isolado com roteamento por posse de view (`localAvatarViews` / `resolveAvatarStateRoute`), checagem real de `state.backdrop`, fallback honesto de `5s`, `Espaço` desprendendo de sentar/deitar, bloqueio de `I` e `T` nativos e `useMapCapture: false`.
  - **Inventário Grid Tarkov/DayZ & Consumíveis:** `viccs_inventory_layouts` v2, coletáveis HL (incl. `acromantula_venom`), `magic_bag_expander`, layout responsivo, swap autoritativo `BroomStorage ↔ ActiveBroom` (`player.inventory.move()`), aba `Wand` somente leitura e Poção Wiggenweld (`WoundCleaning`) atômica via `Pvp.getVitals` + `waitForRevision` estrito.
  - **Patch Local `hmp-inventory 0.12.0` (`dist/server.js`, gitignored):** retorno explícito da Promise em `hmp:character:loading` e convergência estrita pós-`NATIVE_APPLY_FAILED` em `rev + 1` (documentado em `.agent/context/hmp-inventory-local-patch.md`, validado por `inventory-load-convergence.test.js` e confirmado ao vivo em `logs/58`).
  - **Voice Chat (`3/7/15 m`) & Aba Voz no Livro:** alcance `300/700/1500 cm` (`F3`/`V`/`F8`), aba `Voz` em `viccs-ui/ui/book/` (sem `window.mafiahub`, calibração binária 3x dos 4 slots) e logs `[viccs-ui][wand-fsm]` com dedupe.
- **PoC de Conjuração por Voz (`viccs-voice` `0.1.0`):** usa apenas API nativa local `Speech` (`sherpa-onnx` + `zipformer2` + `whisper/tiny.en` em `client/speech/`), dependência `viccs-core` declarada (sem warning de boot em `logs/58`), padrão seguro `speechCastEnabled: false` / `cast: false` (modo sombra), `21/21` incantations cruzadas com o catálogo Accio (`Bombarda → Expulso`), escuta restrita aos 4 slots aprendidos com PTT + varinha sacada e `viccs-needs.refundMana` nativo (ledger apenas como fallback).
- **Identidade, Criador, Altura & Sync Supabase (`viccs-characters` `1.0.0`):** perfis RP (`v6`), 11 famílias de varinha (`v7`), seletor de modelo de varinha oculto/bloqueado pós-Olivaras, criador de Vestes sem presets (`viccs-creator-wardrobe.json`), color wheel HSV `#RRGGBB`, persistência dos 6 slots (`player.wand.equipped()`), `setVisible(true)` no `creator exit`, etapa pós-criação de altura (`ui/height/*`, `v8`: `Aluno 0.85x` / `Adulto 1.00x`, aguardando suporte visual de `player.setScale`), captura/restauração pós-noclip e portão de whitelist estrito.
- **Admissão (`viccs-sorting` `1.0.0`):** cerimônia do Chapéu Seletor em `FT_HW_GreatHall` (`12` dilemas, Hatstall `< 1.6`, `autoStartOnOnboarding: false`).
- **Moderação, Gringotes & Blips do Mapa (`viccs-admin` `1.0.0`):** painel `F4` / `/painel` com abas `Blips do Mapa` (`viccs_map_blips`), `Gringotes`, cargos + re-sync Supabase, modal de feitiços, PIN do Build Mode + requerimentos Super Admin (`viccs_builder_access_requests`), `Polyzone`, `F10` Staff, NoClip 3D, Wall Lines, Coords e Testar Varinha.
- **Jornada Inicial, Economia, Necessidades & Magias (`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells` — todos `1.0.0`):**
  - Economia em Galeões + ponte autoritativa de Cristais (`crystals.js`, sem conversão para Galeões).
  - Necessidades (`viccs_character_needs` v2): HP real via `Pvp.getVitals`/`hmp-pvp.vitals`, aviso diegético PT-BR + graça `16s`, pausa `setHealthRecovery(false)` + dreno `-5`/`-6`/`-11` em fome/sede zeradas, restauração no respawn (`isDead()`), `refundMana` nativo, debuff de mana e Escudo Mágico.
  - Feitiços (`39` feitiços / `41` ícones PNG): teto rígido **`MAX_SPELL_SLOTS = 4`** com migração preguiçosa idempotente (`slot_5` dormente), alias `Bombarda → Expulso`, `Accio` → `ABL_WandCast.ABL_WandCast`, trava `WAND_APPEARANCE_LOCKED`, FSM varinha/mana/ataque básico (`F5` single-flight + backoff `1800ms`), `Pvp.getVitals` em cura/dano/`patronus_ward`.
- **PolyZone Studio (`viccs-zones` `1.0.0`) & `hmp-loot` `0.13.0`:** zonas com `SpatialHashGrid`, Voo Noclip 3D, Preview 3D near-plane, fechamento via `ESC`, editores visuais de loot/variantes (`item-catalog.js`, `loot-editor.js`), pouso seguro no-fly + throttle, drops com `itemId` correto e `hmp-loot@0.13.0` isolado (deps fixadas em `0.12.0`).
- **Build Mode 3D, NPC Studio, Diálogos & Lojas (`viccs-builder` `1.0.0`):** 412 props HL + Mira Universal (`viccs_world_level_overrides`), Gizmo 3D (`Quaternion.fromEuler`, `FreeCam RMB`, `Collider.create`), `interactAnim`/`thanksAnim` padrão `'none'` (migração de legado), transições suaves, `viccs-locations.json` nas opções de diálogo (`locationBehaviorId`) e **Create a Shop** (`viccs_npc_shops` v3 + venda corrigida `amount`/`totalPrice` + atomicidade).
- **Iniciadores & Otimização VPS (`server/*.ps1` / `*.bat`):** auto-tuning para `4424 MB` RAM / `3 vCPUs` (`NODE_OPTIONS=--max-old-space-size=2524 --max-semi-space-size=16`, `UV_THREADPOOL_SIZE=6`, prioridade `High` / `AboveNormal`, rotação de logs `25 MB` e calibrador `[T]` de `my.ini`).
- **Launcher Desktop & Website (`launcher/` + `website/` + `shared/news-content/`):** Launcher Tauri v2 (**`0.0.9.a` / `0.0.9` assinado e LIVE em `launcher-updates`**, `PORTAL_URL` `https://acciorp.vercel.app`, `NewsHeroCarousel`, `FloatingUpdateToast` `[OBRIGATÓRIA]`, `<NewsContent>` puro) e Website React 19 + Three.js (`https://acciorp.vercel.app/`, Nova IDV ACCIO, `AccioIcon` `18` variantes, `Navbar` reorganizada, `MusicPlayerWidget` `360px`, `NewsSection` + `NewsAdminPanel` Tiptap v3 lazy, `CrystalsModal`).

## Work in Progress / Known Gaps

- **Virada `ArcaneMP 1.20.0` (`Framework-46.0.0`) LIVE & Validada em Sessão Real (`logs/58`, `2026-12-26`):**
  - Confirmada conexão cliente/servidor `1.20.0 39e455c fw 46.0.0` em `45.146.81.41:27016`.
  - Confirmados no boot/sessão: `viccs-voice` sem warning de dependência de `viccs-core` (`modo=shadow | cast=false | incantations=21`), `hmp-loot v0.13.0` limpo (`0` lootables configurados), patch local `hmp-inventory` convergindo ao vivo (`rev 3 -> 4`, `7 rows intact after BroomDarkWizard1@BroomStorage ROW_MISMATCH`) e logs `[viccs-ui][wand-fsm]` (`GUARDADA`, `SACANDO`, `NA_MAO`, `GUARDANDO`, `bt_revert`, `stow_skipped_backoff:f5`).
- **Warnings Observados em `logs/58` (`2026-12-25`–`2026-12-26`):**
  - Cliente: `AvatarPreview slab inativo (book): backdrop=false slab=undefined match=off status=aguardando fundo` (`2026-12-26 18:42:14` e `18:44:10`).
  - Servidor: `[viccs-voice] Falha ao ler hmp-spells: Player does not have a ready hmp-core session` (`2026-12-25 11:03:20`).
- **Artefato Local Defasado (metadata):** `client/build-manifest.json` na raiz ainda exibe `version: 1.16.1` / `framework: v44.1.6`, enquanto `client/.mafiahub/build-manifest.json`, `ArcaneMPClient.dll` (`FileVersion 1.20.0`), `ArcaneMPLauncher.exe` (`1.20.0`) e `launcher/manifest.json` estão em `1.20.0` / `v46.0.0`.
- **Arquivos Locais Não Commitados (`.agent/`):** 4 `README-DEPLOY.md` antigos (`9b`–`9e`) modificados e 5 markdowns + pastas de mídia não rastreados (`artifacts/navbar_accio_icon_qa.md`, `context/bug-hunting-pipeline-accio.md`, `context/learn-more-words-vocabulario-accio.md`, `implementation-plans/icones-animados-menu-website.md`, `implementation-plans/icones-etapa-final-commit-deploy.md`, `assets/mp4/`, `assets/pottermore-assets/assets-images/`).
- **Auditoria Upstream `foundations 0.15.0` (`44ef561`):** zero requisito `1.20.0`; `hmp-inventory` local (`0.12.0` + patch convergência), `hmp-loot` (`0.13.0`) e demais `28` `hmp-*` (`0.12.0`) mantidos intactos. `playClip` (`upperBody`/`blendIn`/`blendOut`) reservado como oportunidade futura.
- **Pacotes/Gateway de Cristais & Segurança Website:** pacotes, preços BRL e provedor de pagamento permanecem isolados como pendentes em `website/src/lib/crystalsCatalog.ts`; webhook Discord em `constants.ts` planejado para Edge Function.
- **Sistemas Futuros / Fases 4–6 Não Iniciados:** `17` specs em `.agent/implementation-plans/sistemas-futuros/` + `viccs-combat`, `viccs-classes`, `viccs-houses`, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`.

## Verification Status (`2026-12-26`)

- **Servidor — Workspace completo (`server/resources/**/*.test.js`):** **`369/369` testes aprovados** em **`33` suítes** (`0` falhas, `13.3s`).
- **Notícias / Editor (`shared/news-content/news-content.test.ts`, `website/tests/newsEditorSchema.test.ts`):** **`10/10` testes aprovados** (`0` falhas, `0.3s`).
- **Sync de Fonte Única (`node scripts/sync-news-content.mjs --check`):** **OK** (`7` arquivos sincronizados entre `shared`, `website` e `launcher`).
- **Launcher Rust (`cargo test`):** não re-executado nesta rodada de sync; último registro verde: **`10/10` aprovados** (`2026-12-25`).
- **Clone limpo `git archive HEAD` (`QA-08` conhecido, sem `server/resources/hmp-*/` gitignored):** não re-executado nesta rodada; último registro: `293` pass / `58` fail (`13` suítes que leem `hmp-*` diretamente).

## Next Steps

1. Investigar/acompanhar os 2 warnings registrados em `logs/58` (`AvatarPreview` `backdrop=false` no livro e leitura de `hmp-spells` no `viccs-voice` antes da sessão `hmp-core` pronta) e concluir os itens restantes do checklist em `.agent/vps/updates/1.20.0.0.0.10a/README-DEPLOY.md` (recusa de cliente `1.19.3`, update `0.0.8.a → 0.0.9.a`, aglomeração/de-sync, fome/sede/Wiggenweld).
2. Decidir sobre commit/limpeza dos arquivos `.agent/` não rastreados e atualização ou remoção do `client/build-manifest.json` legado (`1.16.1`).
3. Testar matriz de acerto pt-BR da PoC `viccs-voice` em campo (ainda `cast: false`) e definir pacotes/gateway de Cristais (`website/src/lib/crystalsCatalog.ts`).
