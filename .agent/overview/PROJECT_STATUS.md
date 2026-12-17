# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído em arquitetura modular server-authoritative sobre o **Arcane MP (`1.18.2` · Framework `44.4.0`)** + **HMP Foundations (`v0.12.0`)**, integrado a website de admissão (React/Three.js com nova Identidade Visual), Supabase PostgreSQL e desktop launcher Windows em Tauri v2 + Rust.

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python (`OpenCV` / `Pillow` / `NumPy`).
- **Frameworks & Libs:** Arcane MP (`1.18.2`, FW `44.4.0`), HMP Foundations (`v0.12.0`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`server-manager.ps1` / `start-server.ps1`), `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, `tauri-plugin-updater` assinado, pacotes cumulativos em `.agent/vps/updates/` (atual: `1.82.2.0.0.8d`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, **`58` tabelas / `40` migrations** via `hmp-mysql` incluindo `viccs_map_blips`, `viccs_inventory_layouts` e `viccs_npc_shops`), Supabase (`ACCIO_Rp` — PostgreSQL 17.12, Auth, Storage `character_sheets` + `launcher-updates`, Realtime, `accio_news`, `crystal_wallets`, `crystal_ledger`), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949` Diagon Alley London & Knockturn Alley).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context, overview, memory (past_bugs.md 0..52), plans (17 specs Phase 5), 27 skills, keys/ (gitignored), vps/updates/ (59 pacotes até 1.82.2.0.0.8d)
├── client/                      # Binários ArcaneMP Client + files/paks (1.18.2 / FW 44.4.0)
├── launcher/                    # Accio RP Launcher v0.0.5.a (Tauri v2 + updater assinado + React 19) e manifest.json (1.18.2, 41 resources)
├── scripts/                     # manifest-server.mjs, ManifestTray.ps1, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs 0..52 (incl. WIN-TVJFV24LUKT.txt), scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 61 arquivos JSON de configuração (hmp-* e viccs-*, incluindo viccs-worldmaps, viccs-inventory e viccs-ui)
│   ├── resources/               # 41 resources ativos (30 hmp-* + 11 viccs-*) e 11 suítes *.test.js (218/218 testes)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP (vinculado a libnode.dll)
│   ├── runtime-tuning.ps1       # Auto-tuning de V8 Heap (NODE_OPTIONS), UV_THREADPOOL_SIZE, prioridade High, log rotation e MariaDB my.ini
│   ├── start-server.ps1         # Launcher headless/VPS com suporte a -AutoRestart e -AutoTuneMysql
│   ├── server-manager.ps1       # Gerenciador interativo (Super Admin, MariaDB, Backups, [T] Otimizar VPS)
│   ├── Accio_Server_Manager.bat # Atalho Windows do painel gerenciador
│   ├── Start_Server_VPS_Turbo.bat # Atalho direto Modo Performance VPS (-AutoRestart)
│   └── server.json              # Configuração local do servidor (porta 27016, masterlist 128 slots)
├── supabase/                    # Estrutura reservada Supabase CLI
└── website/                     # Plataforma Web ACCIO RP (React 19, Three.js, jsPDF, Supabase, nova IDV)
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
- **Build Mode 3D, NPC Studio, Diálogos & Lojas (`viccs-builder`):** 412 props HL corrigidos para visibilidade, catálogo completo de NPCs HL em interiores/exteriores, **`interaction.interactAnim`** configurável em lista no Studio + retorno obrigatório ao idle/neutral (`HL_NEUTRAL_TRANSITION_CLIP`, fim do loop infinito no `F`/`ALT`), transições suaves entre animações (`buildSmoothTransitionChain`), integração de todas as experiências de `viccs-locations.json` no NPC Creator e nas **opções de diálogo** (`locationBehaviorId`), e sistema **Create a Shop** (`viccs_npc_shops` v3).
- **Iniciadores & Otimização VPS (`server/*.ps1` / `*.bat`):** Auto-tuning baseado nas especificações reais da VPS (`4424 MB` RAM, `3 vCPUs AMD Ryzen 9 7900X @ 4.69 GHz`) com teto V8 (`--max-old-space-size=2524 --max-semi-space-size=16`), `UV_THREADPOOL_SIZE=6`, prioridade `High` (`ArcaneMPServer.exe`) / `AboveNormal` (`mysqld.exe`), plano Alto Desempenho Windows, rotação de logs `25 MB` e calibrador `[T]` de `my.ini` (`innodb_buffer_pool_size = 384M`, `skip-name-resolve`).
- **Launcher Desktop & Website (`launcher/` + `website/`):** Launcher Tauri v2 (`0.0.5.a` / `0.0.5` com Auto-Update assinado em `launcher-updates`, manifest `1.18.2` + `arcanemp-client-1.18.2.zip`); Website React 19 + Three.js e Launcher unificados com Nova IDV ACCIO (`Obsidian #0A0808`, `Carmesim #2B080A`, `Ouro Real #D89B35`), Central de Notícias (`accio_news`) e Carteira Global de Cristais (`crystal_wallets`/`crystal_ledger` + `viccs-economy/server/crystals.js`).

## Work in Progress / Known Gaps

- **Deploy na VPS & Validação da Entrega `1.82.2.0.0.8d` (`ArcaneMP 1.18.2 / FW 44.4.0`):** Pacote cumulativo compilado e verificado ([`.agent/vps/updates/1.82.2.0.0.8d/`](../vps/updates/1.82.2.0.0.8d/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8d.md)): `server.zip` (`705` arquivos, `61.140.451` bytes, SHA-256 `a8d82a170909ce22e5936a95ec0e2f1f01f82cf228e200174ebb74bfa293a4b3`, `BAD_SLASH=0`, `LEAKED=0`, `MISMATCH=0`), suíte Node `218/218` + Rust `10/10`. Migrations (`20261217063910` + `20261217064010`) e artefatos `0.0.5.a` no bucket público `launcher-updates` já aplicados e validados no Supabase. Falta extrair `server.zip` na VPS (e espelhar `manifest.json` + `.exe` ponte na CDN `:27080`).
- **Pacotes/Gateway de Cristais & Segurança Website:** Pacotes, preços BRL e provedor de pagamento permanecem isolados como pendentes em `website/src/lib/crystalsCatalog.ts`; webhook Discord em `constants.ts` planejado para Edge Function.
- **Sistemas de Gameplay Fases 4–6 / Phase 5 Pendentes:** referências futuras em `.agent/implementation-plans/sistemas-futuros/` (não iniciados) + `viccs-combat`, `viccs-classes`, `viccs-houses`, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`.
- **Testes Automatizados Locais Validados:** `11` suítes `*.test.js` em `server/resources/viccs-*` com **`218/218` testes passando** (`0` falhas, `0` pulados) + **`10/10` testes Rust** (`cargo test`) + builds `website` e `launcher` verdes.

## Next Steps

1. Extrair `.agent/vps/updates/1.82.2.0.0.8d/server.zip` na VPS (apagando `server/.packages/` e preservando os JSONs secretos em `server/data/`), atualizar `manifest.json` + `Accio_RP_Launcher_0.0.5_x64-setup.exe` na CDN HTTP `:27080` (`scripts/manifest-server.mjs`) e subir com `Start_Server_VPS_Turbo.bat`.
2. Fazer backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key` (fora do repositório).
3. Definir pacotes, valores e provedor de pagamento de Cristais (`website/src/lib/crystalsCatalog.ts` + webhook idempotente) e avançar na Phase 5 somente após validação da entrega atual.
