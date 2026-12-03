# Project Overview

## Project Name
VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)

## Description
Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy nos anos 2000 (pós-Batalha de Hogwarts, sob a diretoria de Aurelian Vale Diggory), composto pelo **Servidor Dedicado ArcaneMP `1.16.2`** (`Framework 44.2.0`) com **HMP Foundations `v0.12.0`** (`30` módulos `hmp-*`), `9` resources autorais **VICCS** (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`, `viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`), banco **MariaDB** (`hogwartsmp`, `48` tabelas), o **Accio RP Launcher (`launcher/` — `v0.0.4.a`)** em **Tauri v2 + Rust + React 19** servido 100% via **VPS (`45.146.81.41:27080`) + Supabase backup**, e a plataforma web em **React 19 + Vite 6 + TypeScript + Three.js** (`website/` sincronizada em `accio_rp_website.git`) conectada ao **Supabase (`ACCIO_Rp`)** com **sincronização bidirecional de criação e exclusão de personagens** e **4 webhooks oficiais no Discord**.

## Tech Stack
- Languages: JavaScript (Node.js server, V8 client e WebViews CEF), TypeScript (`~5.7.2` no `website/` e `launcher/`), Rust (`2021` em `launcher/src-tauri/`), HTML5, CSS3, SQL (PostgreSQL 17 / MariaDB `10.4.32`), PowerShell / Batch, Python (`generate-icons.py`)
- Frameworks: ArcaneMP `1.16.2` (MafiaHub Framework `44.2.0`), HMP Foundations `v0.12.0` (`30` módulos `hmp-*`), Ecossistema VICCS (`9` resources `viccs-*`), Tauri v2 (`~2.12.0`), React 19, Vite 6, Tailwind CSS v4, Three.js, CurseForge Mod `#1520949` (`Sil_LondonDungeon`)
- Tools: `Accio_Server_Manager.bat` (`server-manager.ps1` / `start-server.ps1`), `node --test` (`120` testes unitários/DOM/VM aprovados nos `9` `viccs-*`), `cargo test` (`9` testes Rust em `launcher/src-tauri`), `npm run tauri:build` (instalador Windows NSIS x64 `0.0.4`), `npm run manifest` (`launcher/scripts/generate-manifest.mjs`), `scripts/manifest-server.mjs` (porta `27080`), `tsc --noEmit` (`website/` + `launcher/`), Git / GitHub (`VICCS_ACCIO.git` + subtree `accio_rp_website.git`)
- Services: XAMPP **MariaDB `10.4.32`** (`127.0.0.1:3306`, schema `hogwartsmp` com `37` tabelas HMP + `11` tabelas `viccs_*` = `48` tabelas em `31` migrations), **VPS HTTP CDN (`45.146.81.41:27080`)** servindo `/health`, `/manifest.json`, `/launcher/*.exe`, `/client/*.zip` e `/mods/*.zip` (com gerenciador de bandeja `scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`), **Supabase Cloud** (`ACCIO_Rp`, ref `siwjyavftankitbdagzo`, PostgreSQL 17.12, Auth Discord OAuth2, Storage `character_sheets`, `accio_settings`, `server_join_tickets` / `server_link_codes`, Realtime WebSockets e RPCs), **Discord API** (OAuth2 + 4 Webhooks temáticos)

## Folder Structure
```text
VICCS_Accio_HL_Server/
├── .agent/                               # Cortex do Projeto (Contexto, Memória, Diretrizes, Planos, Deploy e Skills)
│   ├── assets/                           # Referências de UI, emblemas, IDV_Logo, PSD e websites_ref
│   ├── context/                          # architecture.md, stack.md, database_schema.md, arcanemp-scripting-foundations.md
│   ├── dev-progress/                     # Guias operacionais (CONTEXTO_COMPLETO_DO_PROJETO, mapas e ArcaneMP/VPS)
│   ├── global-rules/                     # rules.md (inclui invariantes CEF/Camera/Input 1.16.2 e configs data/)
│   ├── guidelines/                       # code_style.md, resource_conventions.md, ui_ux.md
│   ├── implementation-plans/             # 8 planos (master, launcher, letter, phase-2-core, ui-ux-rework, phase-3/3.1, website)
│   ├── memory/                           # active_task.md, changelog.md, todos.md
│   ├── overview/                         # PROJECT_STATUS.md
│   ├── skills/                           # 21 skills permanentes
│   └── vps/updates/                      # Guias e pacotes locais de deploy VPS (1.62.1 e 1.62.1.0.0.5a → 1.62.1.0.0.5m)
├── client/                               # (Local / .gitignore) Launcher base e cliente ArcaneMP 1.16.2
├── launcher/                             # Accio RP Launcher v0.0.4.a (Tauri v2 + Rust + React 19 + Tailwind v4)
├── scripts/                              # manifest-server.mjs (27080), ManifestTray.ps1, IniciarTray.vbs e migration_accio_rp.sql
├── server/                               # Servidor dedicado ArcaneMP 1.16.2 + 39 resources JS ativos
│   ├── .agent/                           # Dumps SQL, coordenadas beco_diagonal, logs numerados (1..17) e specs
│   ├── .packages/                        # Pacotes compilados .fwpak/.chunks gerados no boot
│   ├── data/                             # Configs (.json/.example.json): hmp-*, viccs-locations, viccs-economy, viccs-creator-wardrobe, viccs-notifications, etc.
│   ├── logs/                             # Logs de execução (hogwarts-mp.log)
│   ├── resources/
│   │   ├── hmp-*                         # 30 resources HMP Foundations v0.12.0 (PT-BR, toasts sutis + SFX em hmp-ui, auto-spawn em hmp-spawn)
│   │   ├── viccs-core/                   # Fundação, EraGate, audit, ticketBridge, ecosystemBridge e Book snapshot
│   │   ├── viccs-ui/                     # Design System CEF, ícones HL PNG/SVG, HUD + Editor Visual (5 slots DB), Olho Mágico (Alt hold), Livro (Esc), Mapa (M), Inventário 3D e F10
│   │   ├── viccs-characters/             # Perfis (v6), 11 varinhas (v7 separação canônica vs in-game), Vestes modular, sync Supabase/MariaDB, webhooks e Ficha 3D
│   │   ├── viccs-sorting/                # Salão Principal (FT_HW_GreatHall) e Chapéu Seletor sincronizado
│   │   ├── viccs-admin/                  # Painel F4 (God, NoClip, Wall Lines, Coords + Copiar Todas, Teleportes 56 locais /tpworld, Inspec, Revive, Testar Varinha Staff)
│   │   ├── viccs-economy/                # Política econômica inicial e sincronização Gringotts <-> Lojas
│   │   ├── viccs-needs/                  # Fome, sede, energia e decaimento persistidos em viccs_character_needs
│   │   ├── viccs-quests/                 # Termos fullscreen, Carta, Jornada Q1→Q3, Minigame Olivaras (ui/wand numerada) + cutscene 2 estágios isolada, Banner Épico, Recompensa, Vassoura, VFX & SFX
│   │   └── viccs-spells/                 # Barra de 5 slots (K), magias básicas e persistência DB
│   ├── Accio_Server_Manager.bat          # Painel Windows com Super Admin, logs e manutenção SQL
│   └── ArcaneMPServer.exe / server.json / server.example.json / README.md
├── supabase/                             # (Reservado para Edge Functions futuras)
├── website/                              # Plataforma Web de Pré-Registro e Admissão (React 19 + Vite 6 + Three.js)
├── .gitignore
└── README.md
```

## Current Features Implemented
1. **Servidor ArcaneMP `1.16.2` com `39` Resources JS & Sistemas Iniciais (`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells` + `5` Core):**
   - **Jornada Inicial & Olivaras HL (`viccs-quests` + `viccs-characters` + `viccs-admin`):** Termos de Uso em tela cheia, abertura da Carta pelo inventário, jornada **Q1 → Q3** no Beco Diagonal e Gringotts com marcações centralizadas (`viccs-locations.json`), palco isolado no Olivaras (`interactions.ollivandersStage`, Virtual World `20000 + id`, `setVisibleFor`), **minigame 3 etapas estilo Hogwarts Legacy** (`ui/wand/*` com grade numerada estilo Criador `.tile-grid` cobrindo os `1.034` modelos nativos, pré-preenchimento canônico e botões **Corpo Inteiro / Foco na Varinha / Erguer Varinha**), **cutscene em 2 estágios** calibrada para Horizontal FOV `16:9` (peito + clímax azul-dourado de baixo para cima + legendas diegéticas + `World.lineTrace` + `[ESC]`), separação de persistência **canônica vs. in-game (`viccs_character_wands` v7)**, gatilho Staff **Testar Varinha** no F4, Chave de Portal → Hogsmeade + vassoura *Aparadora da Lua*, banners épicos, recompensa clicável, Niagara VFX e Wwise SFX.
   - **HUD, UI CEF, Ícones Hogwarts Legacy & Customização (`viccs-ui` + `hmp-ui`):** `11` ícones `256x256` PNG estilo HL para itens (`viccs-ui/ui/assets/hl/items/`), ícones SVG para vitais e barra de atalhos, minimapa clareado com ganho adaptativo noturno, ocultamento confiável da HUD durante o Mapa (`M`), Editor Visual de HUD arrastável salvo em até `5` slots nomeados (`viccs_hud_layouts`) liberando foco via `Web.focusView(hudView, false)`, Olho Mágico por `ALT` segurado sem ocultar HUD e toasts `hmp-ui` discretos no canto superior esquerdo (`viccs-notifications.json`) com SFX por gravidade.
   - **Criação de Personagem, Spawn, Economia & Admin (`viccs-characters`, `viccs-economy`, `hmp-spawn`, `viccs-admin`):** etapa de **Vestes** modular peça a peça sem presets e bloqueio de fardas/status extras via `viccs-creator-wardrobe.json`, spawn inicial no Beco Diagonal com ocultamento de terceiros, retorno automático na última coordenada de logout (`hmp-spawn`), economia inicial ajustada em `viccs-economy.json` e aba Coords do painel `F4` com botão **Copiar Todas**.
   - **Validação Automatizada:** `120/120` testes aprovados em `node --test` (`0` falhas, `0` pulados) e pacote cumulativo pronto em [`.agent/vps/updates/1.62.1.0.0.5m/`](.agent/vps/updates/1.62.1.0.0.5m/INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5m.md) (`server.zip` com `348` arquivos, `12.859.527` bytes, `0` divergências SHA-256).
2. **Accio RP Launcher (`launcher/` — `v0.0.4.a`):**
   - Instalador Windows x64, login Discord, filtro de personagens aprovados ativos, verificação SHA-256 (`1.16.2`), mod `#1520949`, manifesto VPS (`27080`) + Supabase backup e `9/9` testes Rust.
3. **Plataforma Web (`website/` — `accio_rp_website.git`) & Sincronia Bidirecional:**
   - Carta 3D, estandartes Three.js, formulário 4 etapas, 11 varinhas, PDF pergaminho, exclusão bidirecional de personagens (`MariaDB` ↔ `Supabase` ↔ `Launcher` ↔ `Website`) e 4 webhooks Discord deduplicados.

## Work in Progress / Known Gaps
- **Deploy na VPS do pacote `1.62.1.0.0.5m`:** extrair [`server.zip`](.agent/vps/updates/1.62.1.0.0.5m/server.zip) local sobre a raiz da VPS (`ArcaneMPServer.exe` parado) e validar in-game o minigame numerado + foco na varinha + cutscene em 2 estágios pelo botão **F4 > Poderes > Testar Varinha**.
- **Próximos Resources (Fases 3–6):** `viccs-combat`, `viccs-classes`, `viccs-inventory` expandido, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`, Edge Functions (`supabase/`) e endurecimento anti-cheat.

## Next Steps
1. Extrair na VPS o pacote local `.agent/vps/updates/1.62.1.0.0.5m/server.zip` seguindo [INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5m.md](.agent/vps/updates/1.62.1.0.0.5m/INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5m.md) e validar in-game.
2. Avançar para os próximos módulos de gameplay da Fase 3/4 (`viccs-classes` e `viccs-combat`).
