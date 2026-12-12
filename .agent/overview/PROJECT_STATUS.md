# Project Overview

## Project Name

VICCS Accio HL Server

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído em arquitetura modular server-authoritative sobre o **Arcane MP (`1.17.4` · Framework `44.3.0`)** + **HMP Foundations (`v0.12.0`)**, integrado a website de admissão (React/Three.js), Supabase PostgreSQL e desktop launcher Windows em Tauri v2 + Rust.

## Tech Stack

- **Languages:** JavaScript (ES2022+ em Node.js / V8 Client Sandbox), TypeScript, React 19, HTML5/CSS3, Rust (Tauri v2), SQL, PowerShell/Batch, Python/OpenCV.
- **Frameworks & Libs:** Arcane MP (`1.17.4`, FW `44.3.0`), HMP Foundations (`v0.12.0`), Chromium Embedded Framework (`CEF`), Vite 6, Tailwind CSS v4, Three.js, jsPDF, html2canvas, `@supabase/supabase-js`, `node:test`.
- **Tools & Packaging:** `Accio_Server_Manager.bat` (`server-manager.ps1` / `start-server.ps1`), `scripts/manifest-server.mjs` + `scripts/ManifestTray.ps1` (VPS `45.146.81.41:27080`), `node --check`, `node --test`, `cargo test` / `tauri build`, pacotes cumulativos em `.agent/vps/updates/` (atual: `1.17.4.0.0.7h`).
- **Services & Databases:** MariaDB / MySQL (`hogwartsmp`, **57 tabelas** e **38 migrations** via `hmp-mysql`), Supabase (`ACCIO_Rp` — PostgreSQL 17.12, Auth, Storage `character_sheets`, Realtime), Discord OAuth2 + Webhooks, CurseForge ModSync (`#1520949`).

## Folder Structure

```text
c:/Games/VICCS_Accio_HL_Server
├── .agent/                      # Cortex: context, overview, memory (incl. past_bugs.md), plans, skills, vps/updates/ (até 1.17.4.0.0.7h)
├── client/                      # Binários ArcaneMP Client + files/paks (1.17.4)
├── launcher/                    # Accio RP Launcher v0.0.4.a (Tauri v2 + Rust + React 19) e manifest.json (1.17.4, 41 resources)
├── scripts/                     # manifest-server.mjs, ManifestTray.ps1, migration_accio_rp.sql
├── server/
│   ├── .agent/                  # Logs 0..41, scripting GDD/coordenadas, SQLs consolidados e referências visuais
│   ├── data/                    # 59 arquivos JSON de configuração (hmp-* e viccs-*, incluindo viccs-inventory)
│   ├── resources/               # 41 resources ativos (30 hmp-* + 11 viccs-*) e 11 suítes *.test.js (200/200 testes)
│   ├── ArcaneMPServer.exe       # Executável do servidor ArcaneMP
│   ├── server.json              # Configuração local do servidor (porta 27016)
│   └── start-server.ps1 / Accio_Server_Manager.bat
├── supabase/                    # Estrutura reservada Supabase CLI
└── website/                     # Plataforma Web ACCIO RP (React 19, Three.js, jsPDF, Supabase, Discord Webhooks)
```

## Current Features Implemented

- **Fundação & Ponte Ecossistema (`viccs-core`):** `EraGate`, `roleBridge` (`user_roles` ↔ `hmp-core`), `viccs_audit`, `ticketBridge`, `noclipBridge` (`ViccsCore.noclip` com contagem de fontes entre `viccs-admin`, `viccs-zones` e `viccs-builder`), `ecosystemBridge.js` e snapshot do Livro.
- **Interface, Inventário Grid Tarkov/DayZ, HUD 60fps & Voice Chat (`viccs-ui` + `hmp-inventory`):** Design System CEF (`tokens.css` / `ornaments.js` com dropdowns escuros), **Inventário Espacial 2D Tarkov/DayZ** (`ui/inventory/grid-engine.js`, `server/inventory-grid-service.js`, `viccs_inventory_layouts`, tamanhos W×H, drag & drop, rotação `R`, auto-pack **✦ Organizar**, compartimento Seguro, filtro por categorias, peso usado/livre em `server/data/viccs-inventory.json`, consumo em tempo real com rollback de falha e **Expansor de Mochila Mágica** `magic_bag_expander` com ícone PNG oficial HL), **Livro `Esc`** com menu expansível simétrico (`.book-menu-drawer`), **Mapa `M`** com fade suave de HUD (`280 ms` + `viccs:ui:hud:fadeIn`) e fechamento por `ESC` sem abrir o Livro, bloqueio da tecla `I` contra abertura do `Equipamento` nativo (`setInventoryKeySwallowed` + barramento `viccs:ui:overlayClosed`), 41 ícones PNG de feitiços, HUD a 60fps (com **Escudo Mágico** azul-ciano e badge `Regen XX%`), minimapa ilustrado (`minimapStyle: "illustrated"`, `willReadFrequently: true`), Voice Chat por proximidade (`F3`/`V`/`F8` + `Nametags`), camada `#hud-npc-nametags` sem overlap (`viccs:ui:menuState`), ritual de logout diegético, Olho Mágico (`Alt`) com Sentar/Deitar 3D e Menu Nativo (`F10` restrito à Staff).
- **Identidade, Criador & Sync Supabase (`viccs-characters`):** Perfis RP (`v6`), 11 famílias de varinha (`v7`), criador de Vestes sem presets (`viccs-creator-wardrobe.json`), color wheel HSV `#RRGGBB`, persistência explícita dos 6 slots (`playerGearChanged`, `allowAllEmpty`, proteção contra `Coat`/`Back` fantasma), captura e restauração exata de roupas pós-noclip (`captureStealthAppearance` / `restoreStealthAppearance`), ponte Supabase ↔ MariaDB, portão de whitelist endurecido (`requireWhitelistVerification: true`, `allowAssertedDiscordInDev: false`, migration `harden_rls_and_join_ticket_gate`) e Ficha 3D.
- **Admissão (`viccs-sorting`):** Cerimônia do Chapéu Seletor em `FT_HW_GreatHall` com 12 dilemas, regra Hatstall `< 1.6`, modo opt-in pós-spawn e sync com `hmp-houses`.
- **Moderação, Cargos, Feitiços & Gringotes (`viccs-admin`):** Painel `F4` / `/painel` com **aba Gringotes** (`admin.gringotts.manage` — consulta de saldo `hmp-banking` por lista de personagens ativos excluindo deletados + dar/retirar Galeões), cargos em tempo real + re-sync Supabase, modal de feitiços (self/outros), gate PIN 4 dígitos + lista de requerimentos Super Admin para Build Mode (`viccs_builder_access_requests`), botão `Polyzone` (`super_admin`), Menu Nativo (`F10`), God, NoClip 3D, Wall Lines, Coords (`56` teleportes + Beco Diagonal), Testar Varinha Staff, Inspec e Revive.
- **Jornada Inicial, Economia, Necessidades & Magias (`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`):** Política econômica centralizada; **debuff de regeneração de mana** por fome/sede (`manaRegenPenaltyThreshold`), **Escudo Mágico ("sobrevida")** por saciedade plena (`>= 98%`, `viccs_character_needs.shield` v2) com absorção em feitiços/PvP (`hmp-pvp` prioridade 10), **dano progressivo letal** em fome/sede zeradas (`starvationEnabled`), re-registro resiliente de consumíveis ao reiniciar `hmp-inventory`, Jornada Q1→Q3 e catálogo completo de 39 feitiços no Grimório `K` + slots `1..5` com fizzle VFX/SFX sem mana.
- **PolyZone Studio (`viccs-zones`):** Zonas `PolyZone`/`BoxZone`/`SphereZone` com `SpatialHashGrid`, Voo Noclip 3D, Preview 3D near-plane, fechamento via `ESC` com `viccs:ui:overlayClosed`, catálogo das 39 entidades HL + Blueprints e Banner cinematográfico (`viccs_zones`).
- **Build Mode 3D, NPC Studio, Diálogos & Create a Shop (`viccs-builder`):**
  - Catálogo visual com **412 assets verificados do HL** + 18 placeholders SVG por categoria;
  - Mira Universal + Gizmo 3D (`1/2/3` Mover/Rotacionar/Escalar via `Quaternion.fromEuler`) sobre props colocados, props nativos (`viccs_world_level_overrides`) e NPCs/Feras + Voo Livre `RMB` 360° + colisores físicos (`server/colliders.js`);
  - **Modais orientados por Listas & Create a Shop (`viccs_npc_shops` v3):** diálogos com seletores de itens/feitiços/flags/condições/oradores/animações/VFX/SFX (`CURATED_SFX_CUES` categorizado), criação intuitiva de lojas (`ui/shop/` + `client/shop-view.js` + `hmp-shops` + `magic_bag_expander`), áudio server-authoritative (`preferServerAudio: true` + `hmp-audio` + `ViccsUi.audioCue`) com pré-carregamento de soundbanks e mitigação anti-loop de `Nurturing_Brewing_CompleteBrewing_Play`.
- **Launcher Desktop & Plataforma Web (`launcher/` + `website/`):** Launcher Tauri v2 (`0.0.4.a`) sincronizado com `launcher/manifest.json` para **ArcaneMP `1.17.4` (`FW 44.3.0`)** e **`41` resources**; Website React 19 + Three.js + responsividade iOS/Android + favicons multi-dispositivo + PDF + Discord Webhooks.
- **Memória Histórica de Bugs (`past_bugs.md`):** Auditoria dos logs `0..35` documentada em [`.agent/memory/past_bugs.md`](../memory/past_bugs.md) + análises até `logs/41`.

## Work in Progress / Known Gaps

- **Validação In-Game do Pacote `1.17.4.0.0.7h` na VPS:** Pacote cumulativo gerado e auditado (`627` arquivos, `15.781.900` bytes, SHA-256 `a37a5385e2c473c26ddc54488af688aacfa6b96f6c956f8164fa8c863c9aaf42`, `0` divergências), consolidando as entregas de `7d` → `7h`. Aguardando extração na VPS e teste ao vivo de consumo em tempo real no Grid (`consumeFx`), bloqueio de `I` no menu nativo e SFX das lojas de NPC.
- **Deploy Automático & Segurança:** Webhook URL em `website/src/config/webhooks.json` / `constants.ts` ainda planejado para migração para Supabase Edge Function.
- **Sistemas de Gameplay Fases 3–6 Pendentes:** `viccs-combat`, `viccs-classes`, `viccs-inventory` expandido, `viccs-world`, `viccs-npc` (IA/schedules além do studio), `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social` e anti-cheat heurístico avançado.
- **Testes Automatizados Locais Validados:** `11` arquivos `*.test.js` em `server/resources/viccs-*` com **`200/200` testes passando** (`0` falhas, `0` pulados) via `node --test`.

## Next Steps

1. Extrair `.agent/vps/updates/1.17.4.0.0.7h/server.zip` na VPS (limpando `.packages/` e preservando os 4 JSONs secretos), validar `viccs_npc_shops` (`v3`), `viccs_character_needs.shield` (`v2`) e `viccs_inventory_layouts` (`v2`) no boot, e testar in-game o Grid Inventory + consumo sem erros, tecla `I` sem abrir `Equipamento` nativo e SFX das lojas de NPCs.
2. Publicar/atualizar `accio_settings.launcher_manifest` no Supabase e `scripts/manifest-server.mjs` na VPS para espelhar `launcher/manifest.json` (`1.17.4`, `41` resources).
3. Iniciar módulos da Fase 3/4 (`viccs-houses`, `viccs-classes`, `viccs-combat`).
