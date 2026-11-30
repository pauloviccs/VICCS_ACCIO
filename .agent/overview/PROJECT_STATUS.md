# Project Overview

## Project Name
VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)

## Description
Ecossistema completo de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy nos anos 2000 (pós-Batalha de Hogwarts, sob a diretoria de Aurelian Vale Diggory), composto pelo **Servidor Dedicado ArcaneMP `1.15.1`** (`Framework 44.1.1`) com **HMP Foundations `v0.12.0`** (`30` módulos `hmp-*`), `5` resources autorais **VICCS** (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`), banco **MariaDB** (`hogwartsmp`), o **Accio RP Launcher (`launcher/` — `v0.0.1.a`)** em **Tauri v2 + Rust + React 19** com sincronia automática de mods/runtime e conexão 1-clique, a plataforma web em **React 19 + Vite 6 + TypeScript + Three.js** (`website/`) conectada ao **Supabase (`ACCIO_Rp`)** e **4 webhooks oficiais no Discord**.

## Tech Stack
- Languages: JavaScript (Node.js server, V8 client e WebViews CEF), TypeScript (`~5.7.2` no `website/` e `launcher/`), Rust (`2021` em `launcher/src-tauri/`), HTML5, CSS3, SQL (PostgreSQL 17 / MariaDB `10.4.32`), PowerShell / Batch, Python (`generate-icons.py`)
- Frameworks: ArcaneMP `1.15.1` (`b8ce055`, MafiaHub Framework `44.1.1`), HMP Foundations `v0.12.0` (`30` módulos `hmp-*`), Ecossistema VICCS (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`), Tauri v2 (`~2.12.0`), React 19, Vite 6, Tailwind CSS v4, Three.js, CurseForge Mod `#1520949` (`Sil_LondonDungeon`)
- Tools: `Accio_Server_Manager.bat` (`server-manager.ps1` / `start-server.ps1`), `node --test` (`56` testes unitários/DOM/VM em `viccs-*/test/service.test.js`), `cargo test` (`6` testes Rust em `launcher/src-tauri`), `npm run tauri:build` (instalador Windows NSIS x64), `npm run manifest` (`launcher/scripts/generate-manifest.mjs`), `scripts/manifest-server.mjs`, `tsc --noEmit` (`website/`) e `tsc -b && vite build` (`launcher/` + `website/`), Git / GitHub (`VICCS_ACCIO.git` + `accio_rp_website.git`)
- Services: XAMPP **MariaDB `10.4.32`** (`127.0.0.1:3306`, schema `hogwartsmp` com `37` tabelas HMP + `5` tabelas `viccs_*`), **Supabase Cloud** (`ACCIO_Rp`, ref `siwjyavftankitbdagzo`, PostgreSQL 17.12, Auth Discord OAuth2, Storage `character_sheets`, tabela `accio_settings` incluindo `countdown_timer` e `launcher_manifest`, `server_join_tickets` / `server_link_codes`, Realtime WebSockets e RPCs `issue_server_link_code`, `issue_server_join_ticket`, `claim_application_webhook_dispatch`, `release_application_webhook_dispatch`, `list_pending_status_webhooks`), **Discord API** (OAuth2 + 4 Webhooks temáticos)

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
├── client/                               # (Local / .gitignore) Launcher, DLL e logs do cliente ArcaneMP 1.15.1
├── launcher/                             # Accio RP Launcher v0.0.1.a (Tauri v2 + Rust + React 19 + Tailwind v4)
│   ├── .agent/updating/                  # GUIA_ATUALIZACAO_E_SINCRONIA.md (tutorial de atualização launcher/server/ArcaneMP)
│   ├── public/                           # Assets estáticos (favicon.png, emblemas, logohigh_4x.jpg)
│   ├── scripts/                          # generate-icons.py e generate-manifest.mjs
│   ├── src/                              # App.tsx, 7 componentes (OpeningSplash, TitleBar, SidebarAuthPanel, HomeStage, ModsSyncStage, SettingsStage, ArcaneOrnaments), 4 libs (supabase, tauriBridge, theme, sound) e types/
│   ├── src-tauri/                        # Backend Rust (lib.rs, main.rs, config.rs, manifest.rs, mod_sync.rs, updater.rs, game_detect.rs, game_launcher.rs, auth_loopback.rs) + bundle NSIS
│   ├── manifest.json / manifest.example.json / PLAN.md / README.md
├── scripts/
│   ├── manifest-server.mjs               # Servidor HTTP leve (porta 27080) para /manifest.json, /mods e /client na VPS
│   └── migration_accio_rp.sql            # Script DDL/DML oficial do Supabase ACCIO_Rp (tabelas, RLS, Realtime, RPCs e seed launcher_manifest)
├── server/                               # Servidor dedicado ArcaneMP 1.15.1 + 35 resources JS ativos
│   ├── .agent/                           # GDD, spec do Chapéu Seletor, regras imersivas, referências, banco-de-dados/ (.sql VPS) e logs
│   ├── .packages/                        # Pacotes compilados .fwpak/.chunks gerados no boot
│   ├── data/                             # Configs (.json/.example.json): hmp-*, viccs-*.example.json e configs ativas locais
│   ├── logs/                             # Logs de execução (hogwarts-mp.log)
│   ├── resources/
│   │   ├── hmp-*                         # 30 resources HMP Foundations v0.12.0 (traduzidos PT-BR + WebViews unificadas)
│   │   ├── viccs-core/                   # Fundação, EraGate, audit, ticketBridge, safeImport, ecosystemBridge e Book snapshot
│   │   ├── viccs-ui/                     # Tokens CSS, ornaments.js, avatar-hole.js, HUD minimalista, Olho Mágico (Alt), Livro (Esc) com Diamond Cards, Inventário Tarkov + Equipamento 3D, Toggle F10, notifyClient seguro e Audio Guard
│   │   ├── viccs-characters/             # Perfis, 11 varinhas, ponte Supabase/MariaDB, auto-claim por server_join_ticket, webhooks, /fichastatus e Ficha CEF
│   │   ├── viccs-sorting/                # Teleporte ao Salão Principal (FT_HW_GreatHall) e Chapéu Seletor com escolha canônica do portal
│   │   └── viccs-admin/                  # Painel Admin & Moderação F4 (God, NoClip, Wall Lines, Coords, Teleportes 56 locais /tpworld, Inspec, Revive e notifyClient seguro)
│   ├── Accio_Server_Manager.bat          # Painel interativo com modo Super Admin, logs e manutenção SQL
│   ├── ArcaneMPServer.exe                # Executável dedicado Windows
│   └── server-manager.ps1 / start-server.ps1 / server.json / server.example.json / README.md
├── supabase/                             # (Reservado para Edge Functions futuras)
├── website/                              # Plataforma Web de Pré-Registro e Admissão (React 19 + Vite 6 + Three.js)
│   ├── .agent/assets/                    # Amostra de ficha PDF, pottermore-assets e referências visuais de varinhas
│   ├── public/                           # assets/ (emblemas, logohigh_4x.jpg), audio/ (6 MP3s), wands/ (83 .webp + 11 cutouts PNG)
│   └── src/                              # 16 componentes React em components/, config/webhooks.json, 7 módulos em lib/ e index.css
├── .gitignore
├── server.zip                            # (Local / não versionado no Git) Arquivo compacto de backup/empacotamento do servidor
└── README.md
```

## Current Features Implemented
1. **Accio RP Launcher (`launcher/` — `v0.0.1.a`, Tauri v2 + Rust + React 19):**
   - Instalador Windows x64 (`Accio RP Launcher_0.0.1_x64-setup.exe`), identidade visual inspirada no Riot Client integrada às 4 Casas (`[data-house-theme]`), splash de abertura animada (`OpeningSplash`), sons mágicos Web Audio (`sound.ts`), ícones oficiais gerados de `.agent/assets/IDV_Logo/logohigh_4x.jpg` e tutorial de manutenção em `launcher/.agent/updating/GUIA_ATUALIZACAO_E_SINCRONIA.md`.
   - Login unificado via Discord OAuth2 (PKCE + loopback local `auth_loopback.rs`), carregamento da ficha e geração automática de ticket único via `issue_server_join_ticket` para conexão 1-clique sem digitar IP.
   - **Sincronização automática (`mod_sync.rs`):** inspeciona e instala mods CurseForge (`#1520949` em `Documents\Hogwarts Legacy\Mods\87986\1520949_9012969` + registro com preservação UTF-8 BOM em `library.json`), `customPaks`, runtime `ArcaneMP 1.15.1` via SHA-256 e limpeza segura do cache `.fwpak`.
   - **Manifesto em nuvem & Gate de Prontidão:** busca paralela em `manifestUrl` da VPS e fallback instantâneo no Supabase (`accio_settings.launcher_manifest`), `check_backend_health`, bloqueio completo de botões de ação (`Jogar`, `Sincronizar`, `Entrar com Discord`, `Atualizar`, `Limpar Cache`) até todos os sistemas estarem online, e polling contínuo sem flashes de console (`CREATE_NO_WINDOW`) para atualizar em ~2s quando `HogwartsLegacy.exe` é fechado.
   - **Auto-updater (`updater.rs`):** comparação semântica + canal (`a`/`b`/`rc`), consulta ao manifesto e GitHub Releases (`launcher-v...`) e download/execução do instalador com verificação opcional SHA-256.
2. **Servidor ArcaneMP `1.15.1` + 35 Resources JS + ModSync (`server/` + `client/`):**
   - Operacional na porta `27016` com `30` módulos `hmp-*` + `5` módulos `viccs-*`, mod CurseForge `#1520949` (`Sil_LondonDungeon`) configurado como array de strings em `server/server.json` (`"mods": ["1520949"]`), banco `hogwartsmp` (MariaDB `10.4.32`) e configs em `server/data/`.
3. **Ecossistema VICCS — Fase 2 (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`):**
   - **`viccs-core`:** Config em camadas, `EraGate` (anos 2000), `viccs_audit`, `ticketBridge` (`ACCIO-XXXXXXXX`), **Ponte Universal (`ecosystemBridge.js`)**, `getPlayerBookSnapshot`, `summarizeRobesInventory` e `'reapply-robes'`.
   - **`viccs-ui`:** Design System (`tokens.css`, `ornaments.js`, `avatar-hole.js`), HUD minimalista, Pergaminho, Fade, Audio Guard anti-loop, **Olho Mágico (`Alt`)**, **Livro do Jogador (`Esc`)** com Diamond Cards + `AvatarPreview` 3D, **Inventário Tático Tarkov + Equipamento 3D (`hmp.inventory.ui/v1`)**, **Toggle Global `F10`** e helper cliente `notifyClient` (`Imports.get('hmp-ui')?.notify` + fallback `Game?.notify`).
   - **`viccs-characters`:** Perfis (`viccs_character_profiles` v5), 11 varinhas, gate por código `ACCIO-*` e auto-claim no fluxo Launcher + `server_join_ticket` (`pushCreatorPrefill`, `commitCreatorClaimForCharacter`, `hmp:session:ready`), Ficha 3D, sincronia bidirecional de Casas e 4 Webhooks temáticos.
   - **`viccs-sorting`:** Motor *Fail-Proof* (`viccs_sorting_sessions` v2), teleporte ao Salão Principal (`FT_HW_GreatHall`) com câmera orbital, integração com `preferred_house` (`AWAITING_CHOICE`), Hatstall (`< 1.6`) e webhook oficial.
   - **`viccs-admin`:** Painel Staff (`F4`, `/painel` e Livro do Jogador) com God Powers, NoClip 3D, Wall Lines, Coords (`9` formatos), **Teleportes (`56` localidades `/tpworld` — incluindo Azkaban, Beco Diagonal `#1520949`, Gringotes, Sala Precisa, Provas, Arenas e Hogwarts)**, Inspec, Revive, proteção contra notificação dupla pós-teleporte e `notifyClient` seguro no cliente.
4. **Plataforma Web Responsiva & Realtime (`website/` — `accio_rp_website.git`):**
   - 16 componentes React responsivos, Carta 3D, estandartes Three.js, formulário 4 etapas, 11 varinhas, PDF pergaminho (`character_sheets`), cronômetro Realtime, OAuth2 Discord, subscrições Realtime e webhooks centralizados em `website/src/config/webhooks.json`.

## Work in Progress / Known Gaps
- **Deploy pendente na VPS (`45.146.81.41:27016`) para Beco Diagonal F4 & Recursos Atualizados:**
  - Localmente tudo está compilado e validado (`56/56` testes JS em `node --test`, `6/6` testes Rust em `cargo test`, `npm run build` + `npm run tauri:build` NSIS `8.056.023` bytes, `tsc --noEmit` limpo em `website/` e `launcher_manifest` ativo no Supabase).
  - Na VPS ainda é necessário atualizar `server.json` com `"mods": ["1520949"]` (array de strings), subir `viccs-characters`, `viccs-admin` e `viccs-ui` atualizados e reiniciar o servidor (além de opcionalmente rodar `scripts/manifest-server.mjs` na porta `27080` caso queira espelho HTTP próprio de `.zip`s).
- **Versionamento Git / GitHub Releases:**
  - Consolidação de commit/push das entregas pós-`9b319bf` (`viccs-admin`, rework UI/UX 3D, `F10`, `launcher/` `v0.0.1.a`) e criação da release `launcher-v0.0.1.a` no GitHub quando solicitado.
- **Fases 3 a 6 & Endurecimento em Produção (Planejadas):**
  - Resources de gameplay e mundo (`viccs-spells`, `viccs-inventory`, `viccs-economy`, `viccs-combat`, `viccs-classes`, `viccs-quests`, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`, expansão anti-cheat no `viccs-admin`), migração de webhooks para `supabase/` Edge Functions, endurecimento de RLS, MySQL `8.x`/MariaDB `10.6+` e `server-token`/`package-secret`.

## Next Steps
1. Atualizar `server.json` (`"mods": ["1520949"]`) e os resources `viccs-characters`, `viccs-admin` e `viccs-ui` na VPS (`45.146.81.41:27016`), reiniciar o servidor e retestar o teleporte F4 do **Beco Diagonal** ao vivo conectado pelo **Accio RP Launcher (`v0.0.1.a`)**.
2. Quando solicitado, realizar commit/push consolidado no monorepo (`VICCS_ACCIO.git`) + `accio_rp_website.git`, publicar a Release `launcher-v0.0.1.a` com o instalador NSIS no GitHub e iniciar a **Fase 3** (`viccs-houses` expandido e `viccs-spells`).
