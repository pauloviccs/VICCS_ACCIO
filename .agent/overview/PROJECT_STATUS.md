# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP `1.19.3` · Framework `45.2.0`** (inclui `1.19.2`) + **HMP Foundations (`v0.12.0`)**, integrado a website de admissão (React/Three.js + editor Tiptap lazy + `AccioIcon`), Supabase PostgreSQL (`accio_news` v2 + `accio-news-media` + `launcher-updates`) e desktop launcher Windows em Tauri v2 + Rust (**`v0.0.8.a`**).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python (`OpenCV` / `Pillow` / `NumPy`).
- **Frameworks & Libs:** Arcane MP (`1.19.3` · FW `45.2.0`), HMP Foundations (`v0.12.0`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (isolado em lazy chunk do admin web), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`server-manager.ps1` / `start-server.ps1`), `scripts/sync-news-content.mjs --check`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (`0.0.8.a`), pacotes cumulativos em `.agent/vps/updates/` (atual: `1.19.3.0.0.9a`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, **`58` tabelas / `40` migrations** via `hmp-mysql` incluindo `viccs_map_blips`, `viccs_inventory_layouts` e `viccs_npc_shops`), Supabase (`ACCIO_Rp` — PostgreSQL 17.12, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_news` v2 com `body_doc`/`body_version`/`cover_alt`, `crystal_wallets`, `crystal_ledger`), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949` Diagon Alley London & Knockturn Alley).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context, overview, memory (past_bugs.md 0..56), artifacts/ (navbar_accio_icon_qa.md), plans (17 specs sistemas-futuros/, 5 guias assets-hl/, 2 docs arcanemp-updates/ v1.19.2–v1.19.3, noticias-editor-website.md, icones-*.md), 27 skills, keys/ (gitignored), vps/updates/ (66 pacotes até 1.19.3.0.0.9e)
├── client/                      # Binários ArcaneMP Client + files/paks (1.19.3 / FW 45.2.0, canal stable)
├── launcher/                    # Accio RP Launcher v0.0.8.a (Tauri v2 + updater assinado + Hero de notícias em slide + FloatingUpdateToast + <NewsContent> puro + portal https://acciorp.vercel.app) e manifest.json (1.19.3, 41 resources)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs 0..53 (incl. WIN-TVJFV24LUKT.txt e sessão 1.19.3), scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 61 arquivos JSON de configuração (33 viccs-* + 28 hmp-*, incl. voice chat 3/7/15m em viccs-ui.json)
│   ├── resources/               # 41 resources ativos (30 hmp-* + 11 viccs-*) e 11 suítes *.test.js (218/218 testes)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP (1.19.3 / FW 45.2.0, junto a libnode.dll e crashpad_handler.exe)
│   ├── runtime-tuning.ps1       # Auto-tuning de V8 Heap (NODE_OPTIONS), UV_THREADPOOL_SIZE, prioridade High, log rotation e MariaDB my.ini
│   ├── start-server.ps1         # Launcher headless/VPS com suporte a -AutoRestart e -AutoTuneMysql
│   ├── server-manager.ps1       # Gerenciador interativo (Super Admin, MariaDB, Backups, [T] Otimizar VPS)
│   ├── Accio_Server_Manager.bat # Atalho Windows do painel gerenciador
│   ├── Start_Server_VPS_Turbo.bat # Atalho direto Modo Performance VPS (-AutoRestart)
│   └── server.json              # Configuração local do servidor (porta 27016, masterlist 128 slots)
├── shared/
│   └── news-content/            # Fonte única (8 arquivos; 7 espelhados Website ⇄ Launcher, exceto news-content.test.ts): types, allowlist fechada, validator, legacy v1→v2, <NewsContent> e news-content.css
├── supabase/
│   ├── migrations/              # 0000_baseline.sql + 20261217103000_accio_news_rich_body.sql (aplicada ao vivo em ACCIO_Rp)
│   └── tests/                   # accio_news_rich_body.test.sql (testes transacionais RLS/allowlist/bucket)
└── website/                     # Plataforma Web ACCIO RP (React 19, Three.js, jsPDF, Supabase, Nova IDV, NewsSection portal, NewsAdminPanel Tiptap v3 lazy p/ admin/super_admin, CrystalsModal)
```

## Current Features Implemented

- **Fundação & Ponte Ecossistema (`viccs-core`):** `EraGate`, `roleBridge` (`user_roles` ↔ `hmp-core`), `viccs_audit`, `ticketBridge`, `noclipBridge` (`ViccsCore.noclip` entre `viccs-admin`, `viccs-zones` e `viccs-builder`), `ecosystemBridge.js` e snapshot do Livro.
- **Interface, Atlas Cartográfico 2D 4K, Radar & Inventário Grid (`viccs-ui` + `hmp-inventory`):**
  - **Atlas Cartográfico 2D Medieval 4K (`M`) & Radar da HUD:** Substituição completa do mapa 3D nativo (`MapPawn` bloqueado em `isCustomWorldMapActive` / `worldMapCloseGraceUntil`), NUI alinhada ao Design System (`tokens.css` + `ornaments.js`, `Cinzel`/`Spectral`, tema dinâmico `data-house-theme`, zero `backdrop-filter`), **9 mapas 4K** (`4096x4096` / `2730x4096`) + **9 tiles leves de radar** (`1536px` / `1024x1536` em `ui/assets/maps/radar/`) para Terras Altas 1:1, Castelo de Hogwarts por 4 andares (`Subsolo`, `Térreo`, `Salas`, `Torres`), Hogsmeade + Estação (`minX: 373500..405700`), Beco Diagonal (`Sil_LondonDungeon_DungeonMap` com prioridade real de `LocalPlayer.location().areaId`) e Pergaminho de Masmorras.
  - **Blips Semânticos & Ícones Nano Banana HL:** Removidos blips externos (`hl-world-atlas.json` e `showNativeMapIcons: false`), exibindo missões ativas automáticas, lojas/locais ativos, jogadores, waypoints e blips criados pela Staff com **8 medalhões PNG estilo Hogwarts Legacy** (`blip_{quest,shop,travel,danger,landmark,house,magic,potion}.png`) sem categoria `"Blips Admin"`.
  - **HUD 60fps, Livro `ESC` & `AvatarPreview` 1:1:** Escala esquelética `1.0` (`depth: 120, isolate: true`) impedindo explosão Chaos Cloth de vestes/cabelos, botão `Espaço` desprendendo de qualquer animação de sentar/deitar, bloqueio de `I` e `T` nativos, Inventário Espacial Grid Tarkov/DayZ (`viccs_inventory_layouts` v2 + todos os coletáveis do jogo + `magic_bag_expander`), Voice Chat (`F3`/`V`/`F8`), nametags de NPCs ajustadas (altura/alcance e supressão em menus) e `useMapCapture: false` (eliminando glitches de `Lumos`).
- **Identidade, Criador & Sync Supabase (`viccs-characters`):** Perfis RP (`v6`), 11 famílias de varinha (`v7`), criador de Vestes sem presets (`viccs-creator-wardrobe.json`), color wheel HSV `#RRGGBB`, persistência explícita dos 6 slots, captura/restauração de roupas pós-noclip e portão de whitelist (`requireWhitelistVerification: true`).
- **Admissão (`viccs-sorting`):** Cerimônia do Chapéu Seletor em `FT_HW_GreatHall` (`12` dilemas, Hatstall `< 1.6`).
- **Moderação, Gringotes & Blips do Mapa (`viccs-admin`):** Painel `F4` / `/painel` com **aba Blips do Mapa** (`viccs_map_blips` em `hmp-mysql` `statements[]`, categorias semânticas e medalhões HL), **aba Gringotes**, cargos + re-sync Supabase, modal de feitiços, PIN do Build Mode + requerimentos Super Admin, `Polyzone`, `F10` Staff, NoClip 3D, Wall Lines, Coords e Testar Varinha.
- **Jornada Inicial, Economia, Necessidades & Magias (`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`):** Sem recompensa automática de vassoura na chegada em Hogsmeade, controle preservado após teleporte para Hogsmeade, degradê suave no banner de missão concluída, debuff de regeneração de mana, Escudo Mágico (`viccs_character_needs.shield`), dano progressivo letal em fome/sede zeradas e catálogo de 39 feitiços (`41` ícones PNG).
- **PolyZone Studio (`viccs-zones`):** Zonas com `SpatialHashGrid`, Voo Noclip 3D, Preview 3D near-plane, fechamento via `ESC`, 39 entidades HL + Blueprints e Banner cinematográfico.
- **Build Mode 3D, NPC Studio, Diálogos & Lojas (`viccs-builder`):** 412 props HL corrigidos para visibilidade, catálogo completo de NPCs HL em interiores/exteriores, **`interaction.interactAnim`** configurável em lista + retorno obrigatório ao idle/neutral (`HL_NEUTRAL_TRANSITION_CLIP`, fim do loop infinito no `F`/`ALT`), transições suaves entre animações (`buildSmoothTransitionChain`), integração de todas as experiências de `viccs-locations.json` no NPC Creator e nas **opções de diálogo** (`locationBehaviorId`), e sistema **Create a Shop** (`viccs_npc_shops` v3).
- **Iniciadores & Otimização VPS (`server/*.ps1` / `*.bat`):** Auto-tuning baseado nas especificações reais da VPS (`4424 MB` RAM, `3 vCPUs AMD Ryzen 9 7900X @ 4.69 GHz`) com teto V8 (`--max-old-space-size=2524 --max-semi-space-size=16`), `UV_THREADPOOL_SIZE=6`, prioridade `High` (`ArcaneMPServer.exe`) / `AboveNormal` (`mysqld.exe`), plano Alto Desempenho Windows, rotação de logs `25 MB` e calibrador `[T]` de `my.ini` (`innodb_buffer_pool_size = 384M`, `skip-name-resolve`).
- **Launcher Desktop & Website (`launcher/` + `website/` + `shared/news-content/`):** Launcher Tauri v2 (**`0.0.8.a` / `0.0.8` assinado e publicado em `launcher-updates`**, `PORTAL_URL` `https://acciorp.vercel.app`, manifest `1.19.3` / `FW 45.2.0`, **Hero de notícias em slide inspirado no Riot Client**, **aviso flutuante `FloatingUpdateToast` com `[OBRIGATÓRIA]` e dispensa por sessão**, guard de navegador Web), Website React 19 + Three.js e Launcher unificados com Nova IDV ACCIO, sistema **`AccioIcon` (`18` variantes SVG animadas) + `Navbar` reorganizada + `MusicPlayerWidget` `360px`**, Carteira Global de Cristais e **Notícias ACCIO com Editor Rico Tiptap lazy (somente `admin`/`super_admin`) e renderização espelhada (`shared/news-content/` → `<NewsContent>` + `NEWS_CATEGORY_LABELS`, `body_doc` v2 + fallback legado `v1`, bucket `accio-news-media` e RPC `upsert_accio_news` v2)**.

## Work in Progress / Known Gaps

- **Bug Crítico (`server/.agent/logs/53`) Resolvido em `c959534`:** `ReferenceError: Core is not defined` em `viccs-ui/server/main.js` corrigido com `getOptApi('hmp-core')?.characters?.active?.(player)` + callbacks protegidos (`280/280` testes verdes).
- **3 Levas do Pipeline Swarm (`A–K`) + `hmp-loot v0.13.0` Publicadas (`2026-12-21`):**
  - **Leva 1:** `5fb394a` (A: `Bombarda -> Expulso`, slot 5 Opção B, `input buffering`), `20b0075` (B: editor visual loot Polyzone), `5918c75` (C: pouso seguro no-fly + throttle), `fcee90c` (D: drops `itemId` + fallback real + falha alta), `bfcc2f4` (E: `interactAnim`/`thanksAnim` padrão `'none'` + migração legado).
  - **Leva 2:** `9a9245e` (F: Londres `PlayerWorld` + `playerMapTravelComplete` + altura `v8` `aluno 0.85`/`adulto 1.0`), `06992c0` (G: inventário responsivo + slot Vassoura somente leitura), `c959534` (H: dono único `Nametags`, mute caldeirão, fix `Core`).
  - **Leva 3 + Upstream:** `96d61bb` (I: `acromantula_venom` + `presets.items` sem `require` cruzado), `87cfa56` (J: `viccs-core/server/nativeAdoptionBridge.js` via `playerInventoryNativeDelta` + `delta.change` `int32`), `5e74dbd` (K: `Audio.setMutedEvents`/nametags no servidor + fixes `RESOURCE_NAME` e `activeView`/`setControlsLocked`), `1bdb15e` (`hmp-loot-compat.test.js` validando **`hmp-loot 0.13.0` oficial** com deps fixadas em `0.12.0`).
  - **Pacote VPS Cumulativo:** `.agent/vps/updates/1.19.3.0.0.9b/server.zip` (`720` arq. / `114.889.834` B, SHA-256 `f3e75e34af5b54b6d187c56581d59673825c6769b56de260084486ab2abccd8b`, `0` segredos, `BAD_SLASH=0`, `BAD_CRC=None`, rollback `1.19.3.0.0.9a` preservado).
  - **Limitações de API do Host (`1.19.3` / `foundations 0.13.0`):** `player.setScale` (só `HogwartsMpNpc.setScale`), troca autoritativa de vassoura (`hmp-inventory`), oclusão/ducking acústicos Wwise, `Spells.cast(4)` no slot 5 (Opção B definitiva), vazamento SFX/VFX entre `virtualWorld`s e 3 `Asset load failed` colaterais (`ABL_WandCastFail`, `VFX_P_BasicCast_Fizzle`, `ABL_WandCast_Revelio`).
  - Commits locais: `7de4324` (Etapa 1 — `1.19.3` / `FW 45.2.0` + voz `3/7/15 m`), `eb3d6f0` (Etapa 2 — `NewsHeroCarousel`), `8d74fe3` (Etapa 3 — `FloatingUpdateToast`), `dffe193` (Etapa 4 — `0.0.8.a` + `manifest.json` + `latest.json`), `fc61cbf` (docs cortex).
  - Supabase ao vivo: `launcher-updates` com `0.0.8` `.exe` (`8.683.470` B) / `.sig` (`448` B) / `latest.json` (`1.197` B, `[OBRIGATÓRIA]`), mantendo `0.0.5`–`0.0.7` intactos para rollback; `public.accio_settings.launcher_manifest` atualizado (`0.0.8.a` / `1.19.3` / `45.2.0` / `41` resources).
  - Pacote VPS: `.agent/vps/updates/1.19.3.0.0.9a/` (`server.zip` `715` arq. / `114.836.407` B, `1.19.3.0.0.9a.zip` `123.535.743` B, `client/arcanemp-client-1.19.3.zip` `257` arq. / `321.673.208` B, `0` segredos, `README-DEPLOY.md`).
  - Arquivos untracked no working tree: `.agent/artifacts/navbar_accio_icon_qa.md`, `.agent/assets/mp4/`, `.agent/assets/pottermore-assets/assets-images/`, `.agent/implementation-plans/icones-animados-menu-website.md`, `.agent/implementation-plans/icones-etapa-final-commit-deploy.md`.
  - Conferir acessibilidade externa da porta TCP `27080` (deu timeout a partir do ambiente local na checagem de `2026-12-20`).
- **Pacotes/Gateway de Cristais & Segurança Website:** Pacotes, preços BRL e provedor de pagamento permanecem isolados como pendentes em `website/src/lib/crystalsCatalog.ts`; webhook Discord em `constants.ts` planejado para Edge Function.
- **Sistemas de Gameplay Fases 4–6 / Phase 5 Pendentes:** referências futuras em `.agent/implementation-plans/sistemas-futuros/` (não iniciados) + `viccs-combat`, `viccs-classes`, `viccs-houses`, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`.
- **Pipeline de Assets HL (`assets-hl/` + `viccs-ui`):** `225` arquivos de UI em `server/resources/viccs-ui/ui/assets/` (`129` em `hl/`) documentados junto aos `5` guias/checklists operacionais de extração via FModel em `.agent/implementation-plans/assets-hl/`.
- **Leva 4/5 (`logs/54`, Frentes `L–Q` + `ActiveBroom` + trava varinha pós-Olivaras, `2026-12-21`):**
  - `449f97c` (L: venda NPC `entry.amount`/`tx.totalPrice`, atomicidade + PT-BR), `efff554` (M: skin varinha travada `WAND_APPEARANCE_LOCKED`, `Accio` → `ABL_WandCast`, single-flight/backoff `F5`), `249c7f4` (N: swap real `ActiveBroom`/`BroomStorage` via `player.inventory.move()` + aba `Wand` somente leitura), `23661c6` (O/P: `setVisible(true)` no `creator exit` + log por etapa + etapa pós-criação `ui/height/*`), `8d60d45` (Q: `AvatarPreview` `resetYaw(-14)`/`slab`/reuso + `ESC` `MenuGate` + `F5` `clientApplied: true`).
  - Ajustes finais: `70b8196` (`BroomDarkWizard1@ActiveBroom` na allowlist de `nativeAdoptionBridge`, `uniqueOnly: true`) e `4205852` (seletor de modelo de varinha oculto e bloqueado em `viccs-characters` após concluir Olivaras).
- **Leva 6 (`R–U` + `equipped()` + `refundMana`, `2026-12-21`):**
  - `80b8d86` (R: slot 5 removido, teto rígido 4 slots + migração preguiçosa idempotente com `slot_5` dormente), `e0074c6` (T: `AvatarPreview` instrumentado + `state.backdrop` + fallback honesto `5s`), `3acbeb9` (S: FSM varinha/mana/ataque básico + `mouse1` bufferizado + backoff BT + patch `AvatarPreview`), `c4121ac` (U: PoC `viccs-voice` nativa `Speech` com `cast: false`), `8943db1` (`viccs-characters/server/handlers.js` `equipped()` nas 3 ocorrências) e `1f54a06` (`viccs-needs.refundMana` nativo ligado ao `viccs-voice` com ledger apenas como fallback).
  - Pacote VPS cumulativo `1.19.3.0.0.9d`: `server_1.19.3.0.0.9d.zip` (`731` arq., `114.944.369` B, SHA-256 `62215618235f260b436fcf3900e33318b533dfe436579e117df98e0207d28159`, `0` segredos) + `README-DEPLOY.md` com query `slot_5`. Bateria: **`332/332` servidor (`28` suítes)**, `10/10` Rust, `10/10` Notícias/Editor, `sync --check` OK.
- **Leva 7 (`V–AA` + 3 ajustes + patch local `hmp-inventory`, `2026-12-21`):**
  - `a483071` (V+AA+bridge Z), `29e419f` (W), `df3a114` (X), `1208286` (Y), `c2a5bb5` (Z), `558b86e` (`viccs-spells` `Pvp.getVitals`), `59e9fc9` (`viccs-needs` `isDead` `setHealthRecovery(true)`) e patch local `hmp-inventory/dist/server.js` (`.agent/context/hmp-inventory-local-patch.md` + `inventory-load-convergence.test.js`).
  - Pacote VPS cumulativo `1.19.3.0.0.9e`: `server_1.19.3.0.0.9e.zip` (`733` arq., `114.969.370` B, SHA-256 `b9b5e1418cd8e1059d26e8827768c7cf1d494cc0eb39c773184ee36a4b5791f0`, `0` segredos). Bateria: **`365/365` servidor (`32` suítes)**, `10/10` Rust, `10/10` Notícias/Editor, `sync --check` OK.
  - **Confirmado ao vivo em `logs/54`:** `hmp-loot v0.13.0` sem `"no Lootables builtin"`, `nativeAdoptionBridge` adotando `BroomDarkWizard1@BroomStorage` e `Moonstone@ResourceInventory`.
  - **Pacote VPS Cumulativo:** `.agent/vps/updates/1.19.3.0.0.9c/server.zip` (`723` arq. / `114.909.413` B, SHA-256 `36d31eb714412692b36d76619e5e798c2d4aeeea6bcc81f900a48a278c5be3b5`, `0` segredos, `BAD_SLASH=0`, `BAD_CRC=None`).
  - **Testes Automatizados Locais Validados (`2026-12-21`):** **`312/312` testes do servidor** (`25/25` suítes `*.test.js`, `0` falhas), **`10/10` testes Notícias/Editor** (`node --experimental-strip-types --test`), **`sync-news-content.mjs --check` OK** (`7` arquivos espelhados) e **`10/10` testes Rust** (`cargo test`).

## Next Steps

1. Extrair `.agent/vps/updates/1.19.3.0.0.9c/server.zip` na VPS (backup `server_backup_1.19.3.0.0.9b/` primeiro, limpar `server/.packages/`, subir com `Start_Server_VPS_Turbo.bat`).
2. Executar reteste in-game (`README-DEPLOY.md` de `9c`: venda NPC + relog, `F5`/`Accio`, trocar 2ª vassoura + `ActiveBroom`, `creator exit errors=0`, altura `Aluno/Adulto` verificando `Player.setScale` em runtime, preview + `ESC`).
3. Confirmar acessibilidade externa TCP `27080`, backup offline de `%USERPROFILE%\.tauri\accio-rp-launcher.key`, e decidir pacotes/gateway de Cristais (`website/src/lib/crystalsCatalog.ts`).
