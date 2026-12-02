# Project Overview

## Project Name
VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)

## Description
Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy nos anos 2000 (pós-Batalha de Hogwarts, sob a diretoria de Aurelian Vale Diggory), composto pelo **Servidor Dedicado ArcaneMP `1.16.1`** (`Framework 44.1.6`) com **HMP Foundations `v0.12.0`** (`30` módulos `hmp-*`), `5` resources autorais **VICCS** (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`), banco **MariaDB** (`hogwartsmp`), o **Accio RP Launcher (`launcher/` — `v0.0.4.a`)** em **Tauri v2 + Rust + React 19** servido 100% via **VPS (`45.146.81.41:27080`) + Supabase backup**, a plataforma web em **React 19 + Vite 6 + TypeScript + Three.js** (`website/` sincronizada em `accio_rp_website.git`) conectada ao **Supabase (`ACCIO_Rp`)** com **sincronização bidirecional de criação e exclusão de personagens** e **4 webhooks oficiais no Discord**.

## Tech Stack
- Languages: JavaScript (Node.js server, V8 client e WebViews CEF), TypeScript (`~5.7.2` no `website/` e `launcher/`), Rust (`2021` em `launcher/src-tauri/`), HTML5, CSS3, SQL (PostgreSQL 17 / MariaDB `10.4.32`), PowerShell / Batch, Python (`generate-icons.py`)
- Frameworks: ArcaneMP `1.16.1` (MafiaHub Framework `44.1.6`), HMP Foundations `v0.12.0` (`30` módulos `hmp-*`), Ecossistema VICCS (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`), Tauri v2 (`~2.12.0`), React 19, Vite 6, Tailwind CSS v4, Three.js, CurseForge Mod `#1520949` (`Sil_LondonDungeon`)
- Tools: `Accio_Server_Manager.bat` (`server-manager.ps1` / `start-server.ps1`), `node --test` (`73` testes unitários/DOM/VM em `viccs-*/test/service.test.js`), `cargo test` (`9` testes Rust em `launcher/src-tauri`), `npm run tauri:build` (instalador Windows NSIS x64 `0.0.4`), `npm run manifest` (`launcher/scripts/generate-manifest.mjs`), `scripts/manifest-server.mjs` (porta `27080`), `tsc --noEmit` (`website/`), `tsc -b && vite build` (`launcher/` + `website/`), Git / GitHub (`VICCS_ACCIO.git` + subtree `accio_rp_website.git`)
- Services: XAMPP **MariaDB `10.4.32`** (`127.0.0.1:3306`, schema `hogwartsmp` com `37` tabelas HMP + `5` tabelas `viccs_*`), **VPS HTTP CDN (`45.146.81.41:27080`)** servindo `/health`, `/manifest.json`, `/launcher/*.exe`, `/client/*.zip` e `/mods/*.zip`, **Supabase Cloud** (`ACCIO_Rp`, ref `siwjyavftankitbdagzo`, PostgreSQL 17.12, Auth Discord OAuth2, Storage `character_sheets`, tabela `accio_settings` com `countdown_timer` e `launcher_manifest`, `server_join_tickets` / `server_link_codes`, Realtime WebSockets e RPCs), **Discord API** (OAuth2 + 4 Webhooks temáticos)

## Folder Structure
```text
VICCS_Accio_HL_Server/
├── .agent/                               # Cortex do Projeto (Contexto, Memória, Diretrizes, Planos e Skills)
│   ├── assets/                           # Referências de UI, emblemas, IDV_Logo, PSD e websites_ref
│   ├── context/                          # architecture.md, stack.md, database_schema.md, arcanemp-scripting-foundations.md
│   ├── global-rules/                     # rules.md
│   ├── guidelines/                       # code_style.md, resource_conventions.md, ui_ux.md
│   ├── implementation-plans/             # 6 planos (master, phase-2-core, phase-2-ui-ux-rework, hogwarts-letter, website-preregistration, accio-rp-launcher)
│   ├── memory/                           # active_task.md, changelog.md, todos.md
│   ├── overview/                         # PROJECT_STATUS.md
│   └── skills/                           # 21 skills permanentes (SOPs ArcaneMP, AvatarPreview/3D UI, GDD, Sorting Hat, UI/Motion e Varinhas)
├── client/                               # (Local / .gitignore) Launcher base e cliente ArcaneMP 1.16.1
├── launcher/                             # Accio RP Launcher v0.0.4.a (Tauri v2 + Rust + React 19 + Tailwind v4)
│   ├── .agent/updating/                  # GUIA_ATUALIZACAO_E_SINCRONIA.md + user-logs de diagnóstico
│   ├── dist-assets/                      # (.gitignore) client/arcanemp-client-1.15.1|1.16.1.zip + launcher/Accio.RP.Launcher_0.0.2|0.0.3|0.0.4_x64-setup.exe
│   ├── public/                           # Assets estáticos (favicon.png, emblemas, logohigh_4x.jpg)
│   ├── scripts/                          # generate-icons.py e generate-manifest.mjs
│   ├── src/                              # App.tsx, OpeningSplash (versão dinâmica), SidebarAuthPanel (apenas aprovados ativos), 5 outros componentes, 4 libs e types/
│   ├── src-tauri/                        # Backend Rust (lib.rs, main.rs, config.rs, logger.rs, manifest.rs, mod_sync.rs, updater.rs, game_detect.rs, game_launcher.rs, auth_loopback.rs) + bundle NSIS
│   └── manifest.json / manifest.example.json / PLAN.md / README.md
├── scripts/
│   ├── manifest-server.mjs               # Servidor HTTP leve na VPS (45.146.81.41:27080): /manifest.json, /launcher, /mods, /client e /health
│   └── migration_accio_rp.sql            # Script DDL/DML oficial do Supabase ACCIO_Rp (tabelas, RLS, Realtime, RPCs de exclusão/ticket/vínculo e seed launcher_manifest)
├── server/                               # Servidor dedicado ArcaneMP 1.16.1 + 35 resources JS ativos
│   ├── .agent/
│   │   ├── banco-de-dados/               # Dump geral (viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql) + incremental (viccs_accio_hogwartsmp_character_delete_sync_20261201.sql)
│   │   └── ...                           # GDD, spec do Chapéu Seletor, regras imersivas, referências CAS/UI e image-logs
│   ├── .packages/                        # Pacotes compilados .fwpak/.chunks gerados no boot
│   ├── data/                             # Configs (.json/.example.json): hmp-*, viccs-*.example.json e configs ativas locais
│   ├── logs/                             # Logs de execução (hogwarts-mp.log)
│   ├── resources/
│   │   ├── hmp-*                         # 30 resources HMP Foundations v0.12.0 (traduzidos PT-BR + CAC Dual-Wing CAS & Hero Selection em hmp-characters)
│   │   ├── viccs-core/                   # Fundação, EraGate, audit, ticketBridge, safeImport, ecosystemBridge e Book snapshot
│   │   ├── viccs-ui/                     # Tokens CSS, ornaments.js, avatar-hole.js (AvatarPreview mascarado + anchorZoom), HUD, Olho Mágico (Alt), Livro (Esc), Inventário 3D + 8 ícones PNG e Toggle F10
│   │   ├── viccs-characters/             # Perfis (migration v6 com rastreio de exclusão), 11 varinhas, CAC backdrop isolado, sync bidirecional Supabase/MariaDB, webhooks e Ficha CEF + Oficina Ollivanders
│   │   ├── viccs-sorting/                # Teleporte ao Salão Principal (FT_HW_GreatHall), limpeza automática ao deletar personagem e Chapéu Seletor com escolha canônica do portal
│   │   └── viccs-admin/                  # Painel Admin & Moderação F4 (God, NoClip, Wall Lines, Coords, Teleportes 56 locais /tpworld, Inspec, Revive e notifyClient seguro)
│   ├── Accio_Server_Manager.bat          # Painel interativo com modo Super Admin, logs e manutenção SQL
│   ├── ArcaneMPServer.exe                # Executável dedicado Windows
│   └── server-manager.ps1 / start-server.ps1 / server.json / server.example.json / README.md
├── supabase/                             # (Reservado para Edge Functions futuras)
├── website/                              # Plataforma Web de Pré-Registro e Admissão (React 19 + Vite 6 + Three.js)
│   ├── .agent/assets/                    # Amostra de ficha PDF, pottermore-assets e referências visuais de varinhas
│   ├── public/                           # assets/ (emblemas, logohigh_4x.jpg), audio/ (6 MP3s), wands/ (83 .webp + 11 cutouts PNG)
│   └── src/                              # 16 componentes React em components/ (exclusão sincronizada em ValidationModal/AdminPanelModal), config/webhooks.json, 7 módulos em lib/ e index.css
├── .gitignore
└── README.md
```

## Current Features Implemented
1. **Accio RP Launcher (`launcher/` — `v0.0.4.a`, Tauri v2 + Rust + React 19):**
   - Instalador Windows x64 (`Accio.RP.Launcher_0.0.4_x64-setup.exe`, `8.087.882` bytes, SHA-256 `0fb709e96b421595669e431ab520abd6bfd689369a0e5dae081c56598557da1d`), Splash Screen animada dinâmica (`OpeningSplash`) exibindo a versão atual, tema reativo das 4 Casas (`[data-house-theme]`), sons mágicos Web Audio e guia em `launcher/.agent/updating/GUIA_ATUALIZACAO_E_SINCRONIA.md`.
   - Filtro estrito de seleção de personagens (**apenas `status === 'approved'` e `!deleted_at`** aparecem para seleção e liberam o botão **Jogar**), com sincronia automática via **Supabase Realtime**, foco da janela, encerramento do jogo (`gameRunning: true -> false`) e polling de `20s`.
   - Sincronia de runtime atualizada para **ArcaneMP `1.16.1`** (`Framework 44.1.6`), mod CurseForge `#1520949`, manifesto sincronizado em `45.146.81.41:27080/manifest.json` + Supabase (`accio_settings.launcher_manifest`), auto-updater e logger datado/numerado (`9/9` testes Rust).
2. **Sincronização Bidirecional de Exclusão de Personagens (Jogo ↔ MariaDB ↔ Supabase ↔ Website ↔ Launcher):**
   - **Supabase (`ACCIO_Rp`):** migration `character_delete_sync_20261201` com `deleted_at`, `deleted_by`, `deleted_reason`, `last_game_character_id`, RPC `soft_delete_character_application`, RPC `mark_character_application_deleted_by_server` e bloqueio/revogação automática em `issue_server_link_code`, `issue_server_join_ticket`, `server_link_codes` e `server_join_tickets`.
   - **Servidor (`viccs-characters` + `viccs-sorting` + SQL):** listener `hmp:character:deleted` limpa `viccs_character_profiles` (libera `UNIQUE supabase_application_id` movendo para `deleted_application_id`), `viccs_character_wands` e `viccs_sorting_sessions`, reconcilia exclusões locais anteriores e remove online/offline no MariaDB quando deletado via Portal Web/Admin (`73/73` testes `node --test`).
   - **SQL do Servidor:** arquivo incremental [viccs_accio_hogwartsmp_character_delete_sync_20261201.sql](file:///c:/Games/VICCS_Accio_HL_Server/server/.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql) e dump geral [viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql](file:///c:/Games/VICCS_Accio_HL_Server/server/.agent/banco-de-dados/viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql) atualizados.
3. **Servidor ArcaneMP `1.16.1` + 35 Resources JS & UI/UX Fase 2:**
   - Operacional na porta `27016` com `30` módulos `hmp-*` + `5` módulos `viccs-*`, ModSync `#1520949`, CAC Dual-Wing CAS (`hmp-characters`), Livro `Esc` com Portrait `AvatarPreview`, Inventário Tarkov + Equipamento 3D (`hmp.inventory.ui/v1`), Toggle `F10`, Olho Mágico `Alt`, Chapéu Seletor (`FT_HW_GreatHall`) e Painel Admin `F4` (`56` presets `/tpworld`).
4. **Plataforma Web (`website/` — `accio_rp_website.git` em `4f1703d`):**
   - 16 componentes React responsivos, Three.js, PDF pergaminho (`character_sheets`), webhooks Discord, OAuth2 Discord, exclusão com confirmação no modal do jogador (`ValidationModal`) e Painel Ministerial (`AdminPanelModal`), além do bloqueio de emissão de código para fichas deletadas (`GameSyncCodeCard`).

## Work in Progress / Known Gaps
- **Deploy na VPS (`45.146.81.41`) da entrega `0.0.4.a` e da sincronia de exclusão:**
  - Subir `Accio.RP.Launcher_0.0.4_x64-setup.exe` + `launcher/manifest.json` para o servidor HTTP na porta `27080`.
  - Executar `server/.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` no MariaDB de produção e atualizar `viccs-characters` + `viccs-sorting` na VPS.
- **Alertas observados no log da VPS:**
  - `viccs-admin/package.json` importa `hmp-pvp` sem declarar dependência em `mafiahub.resourceDependencies`.
  - `hmp-loot` falha no startup por ausência do builtin `Lootables` / recusa de `World.suppressLoot` nessa build do servidor, e `hmp-business` aguarda o job `pippins` registrar em `hmp-jobs`.
  - `server.json` da VPS está sem `package-secret` definido (alerta informativo).
- **Fases 3 a 6 & Endurecimento em Produção (Planejadas):**
  - Resources de gameplay (`viccs-spells`, `viccs-inventory`, `viccs-economy`, `viccs-combat`, `viccs-classes`, `viccs-quests`, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`, anti-cheat em `viccs-admin`), Edge Functions (`supabase/`), RLS estrita e MySQL `8.x` / MariaDB `10.6+`.

## Next Steps
1. Subir na VPS (`45.146.81.41`): `Accio.RP.Launcher_0.0.4_x64-setup.exe` + `launcher/manifest.json` (`:27080`), executar `viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` no MariaDB e atualizar os resources `viccs-characters` e `viccs-sorting`.
2. Fazer push do monorepo para `origin` (`VICCS_ACCIO.git`) e corrigir os avisos de `viccs-admin/package.json` (`hmp-pvp`), `hmp-loot.json` / `hmp-jobs` antes de iniciar a **Fase 3** (`viccs-spells` e `viccs-houses` expandido).
