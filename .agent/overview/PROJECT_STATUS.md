# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído em arquitetura modular server-authoritative sobre o **Arcane MP (`1.18.2` · Framework `44.4.0`)** + **HMP Foundations (`v0.12.0`)**, integrado a website de admissão (React/Three.js com nova Identidade Visual), Supabase PostgreSQL e desktop launcher Windows em Tauri v2 + Rust.

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell 5.1 / Batch, Python (`OpenCV` / `Pillow` / `NumPy`).
- **Frameworks & Libs:** Arcane MP (`1.18.2`, FW `44.4.0`), HMP Foundations (`v0.12.0`), Chromium Embedded Framework (`CEF` OSR), Vite 6, Tailwind CSS v4, Three.js, jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` + [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`server-manager.ps1` / `start-server.ps1`), `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, pacotes cumulativos em `.agent/vps/updates/` (atual: `1.82.2.0.0.8c`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, **`58` tabelas / `40` migrations** via `hmp-mysql` incluindo `viccs_map_blips`, `viccs_inventory_layouts` e `viccs_npc_shops`), Supabase (`ACCIO_Rp` — PostgreSQL 17.12, Auth, Storage `character_sheets`, Realtime), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949` Diagon Alley London & Knockturn Alley).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context, overview, memory (past_bugs.md 0..49), plans, 26 skills, vps/updates/ (57 pacotes até 1.82.2.0.0.8c)
├── client/                      # Binários ArcaneMP Client + files/paks (1.18.2 / FW 44.4.0)
├── launcher/                    # Accio RP Launcher v0.0.4.a (Tauri v2 + Rust + React 19) e manifest.json (1.18.2, 41 resources)
├── scripts/                     # manifest-server.mjs, ManifestTray.ps1, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs 0..49 (incl. WIN-TVJFV24LUKT.txt), scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 59 arquivos JSON de configuração (hmp-* e viccs-*, incluindo viccs-inventory e viccs-ui)
│   ├── resources/               # 41 resources ativos (30 hmp-* + 11 viccs-*) e 11 suítes *.test.js (217/217 testes)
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
- **Launcher Desktop & Website (`launcher/` + `website/`):** Launcher Tauri v2 (`0.0.4.a`, manifest `1.18.2` + `arcanemp-client-1.18.2.zip`); Website React 19 + Three.js atualizado com a nova Identidade Visual oficial.

## Work in Progress / Known Gaps

- **Validação In-Game da Release `1.82.2.0.0.8c` (`ArcaneMP 1.18.2 / FW 44.4.0`) na VPS:** Pacote cumulativo mais recente compilado e verificado ([`.agent/vps/updates/1.82.2.0.0.8c/`](../vps/updates/1.82.2.0.0.8c/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8c.md), sobre `8a`/`8b`): `server.zip` (`696` arquivos, `60.895.987` bytes, SHA-256 `496d2c9b9942bc8c195ce890b4cc6d31aea39aa4b96ae51dd4a6f1a3f9fd93ff`, `badSlash=0`, `leaked=0`), suíte `217/217`. Entregas `8b`/`8c`: config central `viccs-worldmaps.json`, tiles de radar e blips de NPCs no mapa/bússola/minimapa, projeção 1:1 de Hogsmeade e Beco Diagonal, bússola corrigida, Mapa Mundial `M` sem quebras em `1360x768` e tecla `F5` para empunhar/guardar a varinha. **Deploy na VPS a confirmar pelo Paulo** (sem evidência no repo de que `8b`/`8c` já foram aplicados); o pacote completo `8a` segue como base de instalação nova (`launcher/manifest.json` + `arcanemp-client-1.18.2.zip`).
- **Deploy Automático & Segurança Website:** Webhook URL em `website/src/config/webhooks.json` / `constants.ts` planejado para migração para Supabase Edge Function.
- **Sistemas de Gameplay Fases 3–6 Pendentes:** `viccs-combat`, `viccs-classes`, `viccs-houses`, `viccs-world`, `viccs-npc` (rotinas/IA além do studio), `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social` e anti-cheat heurístico avançado.
- **Testes Automatizados Locais Validados:** `11` suítes `*.test.js` em `server/resources/viccs-*` com **`217/217` testes passando** (`0` falhas, `0` pulados) + validação PowerShell (`-CheckOnly`) + `ALL_JSON_VALID_OK`.

## Next Steps

1. Extrair `.agent/vps/updates/1.82.2.0.0.8c/server.zip` na VPS (apagando `server/.packages/` e preservando os JSONs secretos em `server/data/`), executar a opção `[T]` no `Accio_Server_Manager.bat` caso ainda não executado (reiniciando o MariaDB pela opção `[5]`) e subir o servidor com `Start_Server_VPS_Turbo.bat`.
2. Garantir `.agent/vps/updates/1.82.2.0.0.8a/launcher/manifest.json` e `arcanemp-client-1.18.2.zip` na CDN HTTP `:27080` (`scripts/manifest-server.mjs`) e `accio_settings.launcher_manifest` atualizado no Supabase (se ainda não feito no deploy da `8a`).
3. Validar em jogo na VPS (`1.18.2`): projeção/bússola de Hogsmeade e Beco Diagonal, blips de NPCs no mapa/minimapa, Mapa Mundial `M` sem quebras em `1360x768`, tecla `F5` da varinha, expressões faciais locais, `AvatarPreview` sem vazamento de luz/neblina/drift de câmera e avançar para `viccs-houses` / `viccs-classes` / `viccs-combat`.
