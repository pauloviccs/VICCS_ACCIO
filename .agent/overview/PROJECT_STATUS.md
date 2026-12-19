# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre **Arcane MP (`1.18.2` · Framework `44.4.0`)** + **HMP Foundations (`v0.12.0`)**, integrado a website de admissão (React/Three.js + editor Tiptap lazy), Supabase PostgreSQL (`accio_news` v2 + `accio-news-media`) e desktop launcher Windows em Tauri v2 + Rust (`v0.0.7.a`).

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python (`OpenCV` / `Pillow` / `NumPy`).
- **Frameworks & Libs:** Arcane MP (`1.18.2`, FW `44.4.0`), HMP Foundations (`v0.12.0`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, Tiptap v3 (isolado em lazy chunk do admin web), jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`server-manager.ps1` / `start-server.ps1`), `scripts/sync-news-content.mjs --check`, `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado (`0.0.7.a`), pacotes cumulativos em `.agent/vps/updates/` (atual: `1.82.2.0.0.8f`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, **`58` tabelas / `40` migrations** via `hmp-mysql` incluindo `viccs_map_blips`, `viccs_inventory_layouts` e `viccs_npc_shops`), Supabase (`ACCIO_Rp` — PostgreSQL 17.12, Auth, Storage `character_sheets` + `launcher-updates` + `accio-news-media`, Realtime, `accio_news` v2 com `body_doc`/`body_version`/`cover_alt`, `crystal_wallets`, `crystal_ledger`), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949` Diagon Alley London & Knockturn Alley).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context, overview, memory (past_bugs.md 0..52), plans (17 specs sistemas-futuros/, 5 guias assets-hl/, noticias-editor-website.md), 27 skills, keys/ (gitignored), vps/updates/ (61 pacotes até 1.82.2.0.0.8f)
├── client/                      # Binários ArcaneMP Client + files/paks (1.18.2 / FW 44.4.0)
├── launcher/                    # Accio RP Launcher v0.0.7.a (Tauri v2 + updater assinado + React 19 + <NewsContent> puro + portal https://acciorp.vercel.app) e manifest.json (1.18.2, 41 resources)
├── scripts/                     # sync-news-content.mjs, manifest-server.mjs, ManifestTray.ps1, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs 0..52 (incl. WIN-TVJFV24LUKT.txt), scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 61 arquivos JSON de configuração (33 viccs-* + 28 hmp-*, incluindo viccs-worldmaps, viccs-inventory e viccs-ui)
│   ├── resources/               # 41 resources ativos (30 hmp-* + 11 viccs-*) e 11 suítes *.test.js (218/218 testes)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP (vinculado a libnode.dll)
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
- **Launcher Desktop & Website (`launcher/` + `website/` + `shared/news-content/`):** Launcher Tauri v2 (`0.0.7.a` / `0.0.7` assinado apontando `PORTAL_URL` para `https://acciorp.vercel.app`, manifest `1.18.2` + guard de navegador Web em `TitleBar.tsx`/`App.tsx`), Website React 19 + Three.js e Launcher unificados com Nova IDV ACCIO, Carteira Global de Cristais e **Notícias ACCIO com Editor Rico Tiptap lazy (somente `admin`/`super_admin`) e renderização espelhada (`shared/news-content/` → `<NewsContent>` + `NEWS_CATEGORY_LABELS`, documento Tiptap/ProseMirror JSON em `body_doc` v2 + fallback legado `v1`, bucket `accio-news-media` e RPC `upsert_accio_news` v2 autorizada via `public.is_accio_admin()`)**.

## Work in Progress / Known Gaps

- **Deploy & Publicação da Entrega `1.82.2.0.0.8f` / `Launcher 0.0.7.a` / Website Live (`2026-12-19`):** Pacote cumulativo compilado e validado ([`.agent/vps/updates/1.82.2.0.0.8f/`](../vps/updates/1.82.2.0.0.8f/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8f.md)): `server.zip` (`711` arquivos, `61.163.556` bytes, SHA-256 `919066a734b47834cf2cb08f8e09cb71588a3271d094483d532a9fe2d1c63616`, `BAD_SLASH=0`, `LEAKED=0`, `MISMATCH=0`) e instalador assinado `Accio_RP_Launcher_0.0.7_x64-setup.exe` (`8.688.943` bytes, `.sig` `448` bytes, `latest.json` `1.039` bytes). Migration Supabase `20261217103000_accio_news_rich_body`, bucket `accio-news-media`, artefatos **`0.0.7.a`** no bucket `launcher-updates` (`HTTP 200`, `0.0.5`/`0.0.6` preservados), `public.accio_settings.launcher_manifest` (`0.0.7.a` / `1.18.2` / `41` resources) e portal Web [`https://acciorp.vercel.app/`](https://acciorp.vercel.app/) (Notícias v2 + `NewsAdminPanel` lazy + abertura sob demanda de `Validação` + `AccioIcon` 18 variantes + `Navbar` reorganizada + `MusicPlayerWidget` `360px`). Pendente apenas espelhar `.exe` + `manifest.json` na CDN `:27080` (se usada) e extrair `server.zip` na VPS caso ainda anterior à `1.82.2.0.0.8d`.
- **Pacotes/Gateway de Cristais & Segurança Website:** Pacotes, preços BRL e provedor de pagamento permanecem isolados como pendentes em `website/src/lib/crystalsCatalog.ts`; webhook Discord em `constants.ts` planejado para Edge Function.
- **Sistemas de Gameplay Fases 4–6 / Phase 5 Pendentes:** referências futuras em `.agent/implementation-plans/sistemas-futuros/` (não iniciados) + `viccs-combat`, `viccs-classes`, `viccs-houses`, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`.
- **Pipeline de Assets HL (`assets-hl/` + `viccs-ui`):** `225` arquivos de UI em `server/resources/viccs-ui/ui/assets/` (`129` em `hl/`) documentados junto aos `5` guias/checklists operacionais de extração via FModel em `.agent/implementation-plans/assets-hl/` (prontos para uso nas próximas fases).
- **Testes Automatizados Locais Validados (`2026-12-19`):** re-executados ao vivo **`218/218` testes do servidor** (`11/11` suítes `*.test.js`, `0` falhas), **`10/10` testes Notícias/Editor** (`website/tests/newsEditorSchema.test.ts` + `shared/news-content/news-content.test.ts`) e **`sync-news-content.mjs --check` OK** (`7` arquivos espelhados); mantidos da última build registrada (`2026-12-17`) os **`10/10` testes Rust** (`cargo test`), builds isolado + monorepo `website` (`tsc -b --force` + `vite build`, `NewsAdminPanel` lazy `481.64 kB`, zero Tiptap no chunk inicial), `launcher` `v0.0.7.a` e QA ao vivo em `localhost:3000` (`0f9789a`).

## Next Steps

1. Espelhar `.exe` + `manifest.json` da `0.0.7.a` na CDN HTTP `:27080` (se utilizada) e extrair `server.zip` da `1.82.2.0.0.8f` na VPS caso ainda esteja na `8c` ou anterior.
2. Confirmar backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key` (fora do repositório), definir pacotes/gateway de Cristais (`website/src/lib/crystalsCatalog.ts`) e avançar na Phase 5 somente após validação do usuário.
