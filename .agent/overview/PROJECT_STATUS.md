# Project Overview

## Project Name

VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)

## Description

Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy nos anos 2000 (pós-Batalha de Hogwarts, sob a diretoria de Aurelian Vale Diggory), composto pelo **Servidor Dedicado ArcaneMP `1.64.1`** com **HMP Foundations `v0.12.0`** (`30` módulos `hmp-*`), `10` resources autorais **VICCS** (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`, `viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`, `viccs-zones`), banco **MariaDB** (`hogwartsmp`, `49` tabelas), o **Accio RP Launcher (`launcher/` — `v0.0.4.a`)** em **Tauri v2 + Rust + React 19** servido via **VPS (`45.146.81.41:27080`) + Supabase backup**, e a plataforma web em **React 19 + Vite 6 + TypeScript + Three.js** (`website/` sincronizada em `accio_rp_website.git`) conectada ao **Supabase (`ACCIO_Rp`)** com **sincronização bidirecional de criação, cargos (`user_roles`) e exclusão de personagens** e **4 webhooks oficiais no Discord**.

## Tech Stack

- Languages: JavaScript (Node.js server, V8 client e WebViews CEF), TypeScript (`~5.7.2` no `website/` e `launcher/`), Rust (`2021` em `launcher/src-tauri/`), HTML5, CSS3, SQL (PostgreSQL 17 / MariaDB `10.4.32`), PowerShell / Batch, Python (`generate-icons.py` / scripts de empacotamento)
- Frameworks: ArcaneMP `1.64.1`, HMP Foundations `v0.12.0` (`30` módulos `hmp-*`), Ecossistema VICCS (`10` resources `viccs-*`), Tauri v2 (`~2.12.0`), React 19, Vite 6, Tailwind CSS v4, Three.js, CurseForge Mod `#1520949` (`Sil_LondonDungeon`)
- Tools: `Accio_Server_Manager.bat` (`server-manager.ps1` / `start-server.ps1`), `node --test` (`168/168` testes unitários/DOM/VM aprovados em `10` arquivos `viccs-*/test/*.test.js`), `cargo test` (`9` testes Rust em `launcher/src-tauri`), `npm run tauri:build` (instalador Windows NSIS x64 `0.0.4`), `npm run manifest` (`launcher/scripts/generate-manifest.mjs`), `scripts/manifest-server.mjs` (porta `27080`), `tsc --noEmit` (`website/` + `launcher/`), Git / GitHub (`VICCS_ACCIO.git` + subtree `accio_rp_website.git`)
- Services: XAMPP **MariaDB `10.4.32`** (`127.0.0.1:3306`, schema `hogwartsmp` com `37` tabelas HMP + `12` tabelas `viccs_*` = `49` tabelas), **VPS HTTP CDN (`45.146.81.41:27080`)** servindo `/health`, `/manifest.json`, `/launcher/*.exe`, `/client/*.zip` e `/mods/*.zip` (com gerenciador de bandeja `scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`), **Supabase Cloud** (`ACCIO_Rp`, ref `siwjyavftankitbdagzo`, PostgreSQL 17.12, Auth Discord OAuth2, `user_roles`, Storage `character_sheets`, `accio_settings`, `server_join_tickets` / `server_link_codes`, Realtime WebSockets e RPCs), **Discord API** (OAuth2 + 4 Webhooks temáticos)

## Folder Structure

```text
VICCS_Accio_HL_Server/
├── .agent/                               # Cortex do Projeto (Contexto, Memória, Diretrizes, Planos, Deploy e Skills)
│   ├── assets/                           # Referências de UI, emblemas, IDV_Logo, PSD e websites_ref
│   ├── context/                          # architecture.md, stack.md, database_schema.md, arcanemp-scripting-foundations.md
│   ├── dev-progress/                     # Guias operacionais (CONTEXTO_COMPLETO_DO_PROJETO, mapas e ArcaneMP/VPS)
│   ├── global-rules/                     # rules.md (inclui invariantes CEF/Camera/Input e versionamento 1.64.1.*)
│   ├── guidelines/                       # code_style.md, resource_conventions.md, ui_ux.md
│   ├── implementation-plans/             # 8 planos (master, launcher, letter, phase-2-core, ui-ux-rework, phase-3/3.1, website)
│   ├── memory/                           # active_task.md, changelog.md, todos.md
│   ├── overview/                         # PROJECT_STATUS.md
│   ├── skills/                           # 21 skills permanentes
│   ├── tutorials/                        # GUIA_COMPLETO_CONFIGS_E_COMANDOS.md (configs, comandos / e keybinds)
│   └── vps/updates/                      # Guias e pacotes locais cumulativos de deploy VPS (1.62.1 → 1.64.1.0.0.6n)
├── client/                               # (Local / .gitignore) Launcher base e cliente ArcaneMP 1.64.1
├── launcher/                             # Accio RP Launcher v0.0.4.a (Tauri v2 + Rust + React 19 + Tailwind v4)
├── scripts/                              # manifest-server.mjs (27080), ManifestTray.ps1, IniciarTray.vbs e migration_accio_rp.sql
├── server/                               # Servidor dedicado ArcaneMP 1.64.1 + 40 resources JS ativos
│   ├── .agent/                           # Dumps SQL, coordenadas beco_diagonal, logs numerados (1..27) e specs
│   ├── .packages/                        # Pacotes compilados .fwpak/.chunks gerados no boot
│   ├── data/                             # 53 arquivos (.json/.example.json): hmp-*, viccs-locations, viccs-economy, viccs-creator-wardrobe, viccs-notifications, viccs-spells-balance, viccs-seating, viccs-ui, viccs-zones, etc.
│   ├── logs/                             # Logs de execução (hogwarts-mp.log)
│   ├── resources/
│   │   ├── hmp-*                         # 30 resources HMP Foundations v0.12.0 (PT-BR, toasts sutis + SFX em hmp-ui, auto-spawn/retry/fallback em hmp-spawn, roda HSV #RRGGBB e método equipped() em hmp-characters)
│   │   ├── viccs-core/                   # Fundação, EraGate, roleBridge (sync Supabase user_roles ↔ hmp-core), audit, ticketBridge, ecosystemBridge, locations e Book snapshot
│   │   ├── viccs-ui/                     # Design System CEF, 41 ícones de feitiços PNG + ícones HL/SVG, HUD 60fps + Voice Chat por proximidade integrado (`F3`/`V`/`F8` + Nametags), minimapa ilustrado HL (`minimapStyle: "illustrated"` + pausa de `MapCapture` durante teleporte), Editor Visual, ritual `Sair e Fechar o Jogo` centralizado (`ui/logout`), Olho Mágico (`Alt`) + Sentar/Deitar 3D corrigido no piso/colchão com `Espaço` (`seating.js`), Livro (`Esc`), Mapa (`M`) e `F10` Staff
│   │   ├── viccs-characters/             # Perfis (v6), 11 varinhas (v7 separação canônica vs in-game), Vestes modular, persistência explícita de slots vazios (`playerGearChanged` / `allowAllEmpty`), filtro de `Overcoat`/`Coat`/`Back` fantasma, recuperação em `hmp:spawn:failed` + ondas pós-spawn, sync Supabase/MariaDB, webhooks e Ficha 3D
│   │   ├── viccs-sorting/                # Salão Principal (FT_HW_GreatHall) e Chapéu Seletor opt-in (autoStartOnOnboarding: false)
│   │   ├── viccs-admin/                  # Painel F4 (Cargos em tempo real + sync Supabase, Modal de Gestão de Feitiços por jogador/self, Botão Menu Nativo F10, God, NoClip, Wall Lines, Coords + Copiar Todas, Teleportes 56 locais /tpworld, Inspec, Revive, Testar Varinha Staff)
│   │   ├── viccs-economy/                # Política econômica inicial e sincronização Gringotts ↔ Lojas
│   │   ├── viccs-needs/                  # Fome, sede, mana (tryDrainMana + pausa de regen no channeling) e decaimento persistidos em viccs_character_needs
│   │   ├── viccs-quests/                 # Termos fullscreen, Carta, Jornada Q1→Q3, Minigame Olivaras (ui/wand numerada) + cutscene 2 estágios isolada, Banner Épico, Recompensa, Vassoura, VFX & SFX
│   │   ├── viccs-spells/                 # Grimório (`K`) e Barra 5 slots (`1..5` custom + nativos), catálogo completo dos 39 feitiços (`hmp-spells.json` + `viccs-spells-balance.json` + ícones), falha/fizzle VFX+SFX ao acabar mana, dreno contínuo (`Lumos`), política nonverbal (`hmp-audio`) e API para modal F4
│   │   └── viccs-zones/                  # PolyZone Studio (`/poly`, `/polynodes` e botão exclusivo `super_admin` no `F4`): PolyZone/BoxZone/SphereZone, SpatialHashGrid, Voo Noclip 3D sem UI atrapalhando, Preview 3D near-plane, Inspetor In-Game de Nodes Procedurais, catálogo completo das 39 entidades HL (`hmp-npcs`) + Blueprints oficiais de recursos (`BP_Moonstone_*`, `BP_Horklump`, etc.) ancorados no terreno real e Banner cinematográfico centralizado
│   ├── Accio_Server_Manager.bat          # Painel Windows com Super Admin, logs e manutenção SQL
│   └── ArcaneMPServer.exe / server.json / server.example.json / README.md
├── supabase/                             # (Reservado para Edge Functions futuras)
├── website/                              # Plataforma Web de Pré-Registro e Admissão (React 19 + Vite 6 + Three.js)
├── .gitignore
└── README.md
```

## Current Features Implemented

1. **Servidor ArcaneMP `1.64.1` com `40` Resources JS & Sistemas Iniciais (`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`, `viccs-zones` + `5` Core):**
   - **PolyZone Studio, Voo Noclip 3D & Geração Procedural (`viccs-zones`, `viccs-admin` `F4`, `viccs-ui`):** Sistema espacial server-authoritative com `PolyZone`, `BoxZone` rotacionada e `SphereZone`, `SpatialHashGrid`, dashboard `/poly` (também acessível via botão **`Polyzone`** exclusivo `super_admin` no `F4`), **Voo Noclip 3D** sem painel cobrindo o mapa (`WASD` + `Espaço`/`Ctrl` + `Shift`/`Alt`), **Preview 3D** com recorte near-plane e altitude negativa de Overland, **Inspetor de Nodes Procedurais In-Game** (`/polynodes`, marcadores `[REC]`/`[MOB]` com projeção matemática pura via `Camera.capture()`), catálogo completo com **todas as 39 entidades de `hmp-npcs`** + **15 presets nativos com Blueprints oficiais (`BP_Moonstone_*`, `BP_Horklump`, etc.)**, trace real de terreno com filtro anti-copa (`World.lineTrace` multi-canal + salto de folhagem) e **Dropdown Arcano customizado** (`ViccsOrnaments.enhanceSelects` em `ornaments.js` + `tokens.css`) eliminando menus `<select>` brancos em todas as UIs CEF.
   - **Administração `F4`, Cargos Sync Supabase & Voice Chat por Proximidade (`viccs-core`, `viccs-admin`, `viccs-ui`):** Sincronia real entre `public.user_roles` do Supabase e `hmp-core` via [`viccs-core/server/roleBridge.js`](server/resources/viccs-core/server/roleBridge.js); painel `F4` com alteração de cargos em tempo real com hierarquia, **Modal de Gestão de Feitiços** (ensinar/revogar qualquer um dos `39` feitiços para outro jogador ou para o próprio admin), botão `Polyzone` (`super_admin`) e acesso exclusivo Staff ao Menu Nativo (`F10`); **Voice Chat por proximidade** integrado ao `Voice` nativo do ArcaneMP ([`viccs-ui/server/voice.js`](server/resources/viccs-ui/server/voice.js)) com níveis `Sussurro (6m)`, `Normal (25m)` e `Grito (60m)` (`F3`), push-to-talk (`V`), mute (`F8`), medalhão reativo ao microfone na HUD, indicador em `Nametags` e mute automático ao cair.
   - **Catálogo Completo dos `39` Feitiços, Grimório (`K`), Falha Sem Mana & HUD Mágica (`viccs-spells`, `viccs-ui`, `viccs-needs`, `hmp-ui`):** Todos os `39` feitiços completos em PT-BR com `41` ícones `.png` em [`server/resources/viccs-ui/ui/assets/hl/spells/`](server/resources/viccs-ui/ui/assets/hl/spells/), efeitos `VFX`/`SFX`/dano/cura (`Episkey`)/dissipação (`Finite`), dreno contínuo (`Lumos`/`Disillusionment`), `Spells.fizzle()` + animação/VFX/SFX ao conjurar sem mana, Grimório (`K`) corrigido (payload único em `Events.emitServer`, sem `Input.showCursor`, suporte aos slots `1..5` mantendo `Lumos` nativo), cooldown radial a 60fps sem loop residual, ocultamento total da HUD no Mapa (`M`), minimapa cartográfico ilustrado (`minimapStyle: "illustrated"`), Editor Visual por slots e ritual centralizado **"Sair e Fechar o Jogo"** em `ui/logout` com contagem regressiva orbital.
   - **Sistema de Sentar & Deitar Direcional Corrigido (`viccs-ui` + `viccs-seating.json`):** Catálogo expandido com `70+` `propTypes` e `60+` modelos/blueprints de Hogwarts Legacy (`server/data/viccs-seating.json`), detecção via `LevelObjects.seats()` + `LevelObjects.near`/`describe`, exclusão de `wall`/`stairs`/`ground` e malhas arquitetônicas gigantes, rastreamento real do piso (`readRoomFloorInfo` / `roomFloorZ`) e topo de colchão seguro contra dossel (`mattressZ`), ancoragem de camas centralizadas no colchão (`Laying`) e cadeiras/poltronas/bancos no piso + `AnimStart`, ocupação (`SeatingOccupancyTracker`) e cancelamento imediato com **`Espaço`** com fallback para `preSitFloorPos` sem `no room at the exit`.
   - **Spawn Resiliente, Roupas Persistentes & Criação Modular (`hmp-spawn`, `viccs-characters`, `viccs-ui`, `viccs-quests`, `viccs-sorting`):** Pausa de `MapCapture` e `restorePlayerInput()` durante `hmp-spawn:transition` + retentativa automática (`hmp-spawn/dist/server.js`) contra falhas `DestinationTeleport status 4`; persistência explícita dos 6 slots incluindo slots vazios (`playerGearChanged`, `allowAllEmpty`, `appearanceOverrides`), remoção de `Overcoat`/`Coat`/`Back` fantasma de `look.gear`, revalidação em ondas (`1200ms`/`3200ms`/`6500ms`) + recuperação em `hmp:spawn:failed`; Criador modular **Vestes** + roda HSV `#RRGGBB`, Chapéu Seletor opt-in e Olivaras completo (`ui/wand` + cutscene 2 estágios).
   - **Validação Automatizada & Pacote VPS (`1.64.1.0.0.6n`):** **`168/168` testes aprovados** em `node --test` (`10` arquivos `viccs-*/test/*.test.js`, `0` falhas, `0` pulados), JSONs válidos e pacote cumulativo em [`.agent/vps/updates/1.64.1.0.0.6n/`](.agent/vps/updates/1.64.1.0.0.6n/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6n.md) (`server.zip` com `561` arquivos, `15.429.878` bytes, SHA-256 `95550802D00C6E53651BAD25BAFD6FDF2424541B1BB6562DD740D137B086E655`, `0` divergências contra `server/` e `0` segredos vazados).
2. **Accio RP Launcher (`launcher/` — `v0.0.4.a`):**
   - Instalador Windows x64, login Discord, filtro de personagens aprovados ativos, verificação SHA-256 (`1.16.2`), mod `#1520949`, manifesto VPS (`27080`) + Supabase backup e `9/9` testes Rust.
3. **Plataforma Web (`website/` — `accio_rp_website.git`) & Sincronia Bidirecional:**
   - Carta 3D, estandartes Three.js, formulário 4 etapas, 11 varinhas, PDF pergaminho, exclusão bidirecional de personagens (`MariaDB` ↔ `Supabase` ↔ `Launcher` ↔ `Website`) e 4 webhooks Discord deduplicados.

## Work in Progress / Known Gaps

- **Deploy na VPS do pacote `1.64.1.0.0.6n`:** extrair [`server.zip`](.agent/vps/updates/1.64.1.0.0.6n/server.zip) sobre a raiz do servidor na VPS (`ArcaneMPServer.exe` `1.64.1` parado, preservando `server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json`), configurar `"password": "159159"` + `"server-token"` da listagem oficial `ACCIO RP` (`Versão: 1.64.1.0.0.6n`) e validar em jogo.
- **Próximos Resources (Fases 3–6):** `viccs-combat`, `viccs-classes`, `viccs-inventory` expandido, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`, Edge Functions (`supabase/`) e endurecimento anti-cheat.

## Next Steps

1. Extrair na VPS o pacote local `.agent/vps/updates/1.64.1.0.0.6n/server.zip` seguindo [INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6n.md](.agent/vps/updates/1.64.1.0.0.6n/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6n.md) e validar em jogo (`/poly`, Voo Noclip, Nodes procedurais ancorados no terreno, banner centralizado e dropdowns escuros).
2. Avançar para os próximos módulos de gameplay da Fase 3/4 (`viccs-classes` e `viccs-combat`).
