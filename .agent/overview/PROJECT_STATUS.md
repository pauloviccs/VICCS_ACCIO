# Project Overview

## Project Name
VICCS Accio HL Server

## Description
Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído em arquitetura modular server-authoritative sobre o **Arcane MP (`1.17.4` · Framework `44.3.0`)** + **HMP Foundations (`v0.12.0`)**, integrado a website de admissão (React/Three.js), Supabase PostgreSQL e desktop launcher Windows em Tauri v2 + Rust.

## Tech Stack
- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell/Batch, Python/OpenCV.
- **Frameworks & Libs:** Arcane MP (`1.17.4`, FW `44.3.0`), HMP Foundations (`v0.12.0`), Chromium Embedded Framework (`CEF`), Vite 6, Tailwind CSS v4, Three.js, jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` (`server-manager.ps1` / `start-server.ps1`), `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, pacotes cumulativos em `.agent/vps/updates/` (atual: `1.17.4.0.0.7c`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, **55 tabelas** e **35 migrations** via `hmp-mysql`), Supabase (`ACCIO_Rp` — PostgreSQL 17.12, Auth, Storage `character_sheets`, Realtime), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949`).

## Folder Structure
```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context, overview, memory (incl. past_bugs.md), plans, skills, vps/updates/
├── client/                      # Binários ArcaneMP Client + files/paks (1.17.4)
├── launcher/                    # Accio RP Launcher v0.0.4.a (Tauri v2 + Rust + React 19) e manifest.json (1.17.4, 41 resources)
├── scripts/                     # manifest-server.mjs, ManifestTray.ps1, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs 0..35, scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 57 arquivos JSON de configuração (hmp-* e viccs-*)
│   ├── resources/               # 41 resources ativos (30 hmp-* + 11 viccs-*) e 11 suítes *.test.js
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP
│   ├── server.json              # Configuração local do servidor (porta 27016)
│   └── start-server.ps1 / Accio_Server_Manager.bat
├── supabase/                    # Estrutura reservada Supabase CLI
└── website/                     # Plataforma Web ACCIO RP (React 19, Three.js, jsPDF, Supabase, Discord Webhooks)
```

## Current Features Implemented
- **Fundação & Ponte Ecossistema (`viccs-core`):** `EraGate`, `roleBridge` (`user_roles` ↔ `hmp-core`), `viccs_audit`, `ticketBridge`, `noclipBridge` (`ViccsCore.noclip` com contagem de fontes entre `viccs-admin`, `viccs-zones` e `viccs-builder`), `ecosystemBridge.js` e snapshot do Livro.
- **Interface, HUD 60fps & Voice Chat (`viccs-ui`):** Design System CEF (`tokens.css` / `ornaments.js` com dropdowns escuros), 41 ícones PNG de feitiços + catálogo de ícones HL, HUD a 60fps, minimapa ilustrado (`minimapStyle: "illustrated"`, `willReadFrequently: true` e pausa de `MapCapture` em teleportes), Voice Chat por proximidade (`F3`/`V`/`F8` + `Nametags`), camada `#hud-npc-nametags` ocultada automaticamente via `viccs:ui:menuState` sempre que qualquer HUD/painel/menu nativo abrir (zero overlap), ritual de logout diegético, Olho Mágico (`Alt`) com Sentar/Deitar 3D (`viccs-seating.json`), Livro (`Esc`), Mapa (`M`) e Menu Nativo (`F10` restrito à Staff).
- **Identidade, Criador & Sync Supabase (`viccs-characters`):** Perfis RP (`v6`), 11 famílias de varinha (`v7`), criador de Vestes sem presets (`viccs-creator-wardrobe.json`), color wheel HSV `#RRGGBB`, persistência explícita dos 6 slots (`playerGearChanged`, `allowAllEmpty`, proteção contra `Coat`/`Back` fantasma), captura e restauração exata de roupas pós-noclip (`captureStealthAppearance` / `restoreStealthAppearance`), ponte Supabase ↔ MariaDB, portão de whitelist endurecido (`requireWhitelistVerification: true`, `allowAssertedDiscordInDev: false`, migration `harden_rls_and_join_ticket_gate`) e Ficha 3D.
- **Admissão (`viccs-sorting`):** Cerimônia do Chapéu Seletor em `FT_HW_GreatHall` com 12 dilemas, regra Hatstall `< 1.6`, modo opt-in pós-spawn e sync com `hmp-houses`.
- **Moderação & Staff (`viccs-admin`):** Painel `F4` / `/painel` com cargos em tempo real + re-sync Supabase, modal de feitiços (self/outros), gate PIN 4 dígitos + lista de requerimentos Super Admin para Build Mode (`viccs_builder_access_requests`), botão `Polyzone` (`super_admin`), Menu Nativo (`F10`), God, NoClip 3D, Wall Lines, Coords (`56` teleportes + Beco Diagonal), Testar Varinha Staff, Inspec e Revive.
- **Jornada Inicial, Economia, Necessidades & Magias (`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`):** Política econômica centralizada; fome, sede e dreno contínuo de mana (`tryDrainMana` / `setManaRegenPaused`); Jornada Q1→Q3 (Termos, Carta, Olivaras `ui/wand` + cutscene 2 estágios, Gringotts, Hogsmeade, Vassoura); catálogo completo de 39 feitiços no Grimório `K` + slots `1..5` com fizzle VFX/SFX sem mana e política `nonverbal`.
- **PolyZone Studio (`viccs-zones`):** Zonas `PolyZone`/`BoxZone`/`SphereZone` com `SpatialHashGrid`, Voo Noclip 3D, Preview 3D near-plane, catálogo das 39 entidades HL + Blueprints de recursos ancorados no terreno real e Banner cinematográfico (`viccs_zones`).
- **Build Mode 3D, NPC Studio & Diálogos (`viccs-builder`):**
  - Catálogo visual com **412 assets verificados do HL** + 18 placeholders SVG por categoria;
  - Mira Universal + Gizmo 3D (`1/2/3` Mover/Rotacionar/Escalar via `Quaternion.fromEuler`, `O` Espaço, `G` Chão, `B` Superfície, `R`, `Ctrl+D`, Undo/Redo) sobre **props colocados, props nativos do mapa (`viccs_world_level_overrides`) e NPCs/Feras** (`raySegmentClosestDistance` + `hit.entity`);
  - **Voo Livre (Noclip) + Câmera 3D com Botão Direito (`RMB`):** giro 360°/vertical segurando `RMB` (`Camera.activate`/`getLookInput`/`setPose`) + movimentação `WASD/E/Q/Space/C`;
  - **Colisão Física Real (`server/colliders.js`):** cilindros `Collider.create` em NPCs e caixas orientadas em props/assets sólidos (com bypass para jogadores em NoClip);
  - **NPC Studio & Diálogos Server-Authoritative:** 39+ arquétipos + `Character.create` + 25 espécies de Feras, animações em loop (`10.750+` clipes), árvores de diálogo com recompensas atômicas e streaming espacial em MariaDB (`viccs_world_props`, `viccs_world_level_overrides`, `viccs_world_npcs`, `viccs_npc_dialogues`, `viccs_dialogue_claims`).
- **Launcher Desktop & Plataforma Web (`launcher/` + `website/`):** Launcher Tauri v2 (`0.0.4.a`) sincronizado com `launcher/manifest.json` para **ArcaneMP `1.17.4` (`FW 44.3.0`)** e **`41` resources**; Website React 19 + Three.js + geração de PDF oficial + Discord Webhooks.
- **Memória Histórica de Bugs (`past_bugs.md`):** Auditoria completa dos **36 grupos de logs (`0.log`..`35`)** documentada em [`.agent/memory/past_bugs.md`](../memory/past_bugs.md).

## Work in Progress / Known Gaps
- **Validação In-Game do Pacote `1.17.4.0.0.7c` na VPS:** Pacote gerado e auditado (`615` arquivos, `15.604.957` bytes, SHA-256 `b480be3deda00959c741fe393b83ada404a37df3291b56958eab08835af00036`, `0` divergências), incluindo `server-token` da masterlist (`128` slots, sem senha fixa) e bloqueio estrito de entrada sem ficha aprovada (`viccs-characters.example.json` + RLS endurecida). Aguardando extração na VPS, ajuste manual de `requireWhitelistVerification`/`allowAssertedDiscordInDev` em `viccs-characters.json` da VPS e teste ao vivo (masterlist, whitelist gate, colisão `Collider.create`, nametags e FreeCam `RMB`).
- **Deploy Automático & Segurança:** Webhook URL em `website/src/config/webhooks.json` / `constants.ts` ainda planejado para migração para Supabase Edge Function.
- **Sistemas de Gameplay Fases 3–6 Pendentes:** `viccs-combat`, `viccs-classes`, `viccs-inventory` expandido, `viccs-world`, `viccs-npc` (IA/schedules além do studio), `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social` e anti-cheat heurístico avançado.
- **Testes Automatizados Locais Validados:** `11` arquivos `*.test.js` em `server/resources/viccs-*` com **`190/190` testes passando** (`0` falhas, `0` pulados) via `node --test`.

## Next Steps
1. Extrair `.agent/vps/updates/1.17.4.0.0.7c/server.zip` na VPS, ajustar `requireWhitelistVerification: true` e `allowAssertedDiscordInDev: false` em `server/data/viccs-characters.json` da VPS, liberar portas (`27016/UDP`, `27017/TCP`) e validar masterlist, gate de whitelist, colisão física de NPCs/props, nametags sem overlap e câmera `RMB` no Voo Livre/Gizmo.
2. Publicar/atualizar `accio_settings.launcher_manifest` no Supabase e `scripts/manifest-server.mjs` na VPS para espelhar `launcher/manifest.json` (`1.17.4`, `41` resources).
3. Consolidar commit/push das entregas recentes na branch `main` e iniciar módulos da Fase 3/4 (`viccs-houses`, `viccs-classes`, `viccs-combat`).
