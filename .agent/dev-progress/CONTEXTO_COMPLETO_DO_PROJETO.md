# Contexto Completo do Projeto — VICCS Accio (Hogwarts Legacy Roleplay / ArcaneMP)

> **Propósito deste documento:** Este arquivo serve como **memória mestra e mapa técnico completo** para onboarding de qualquer agente de IA ou engenheiro que assuma o projeto a partir de **2026-12-02**. Ele descreve o escopo, o estágio exato de progresso, todos os subsistemas envolvidos, como cada um funciona internamente e como eles se comunicam ponta a ponta.

---

## 1. Visão Geral & Identidade do Projeto

O **VICCS Accio** é um ecossistema completo de Roleplay MMO-RPG ambientado no universo de *Hogwarts Legacy* nos **anos 2000 (pós-Batalha de Hogwarts)**, sob a diretoria de **Aurelian Vale Diggory** (`EraGate`: `eraId: "post-war-2000s"`, `academicYear: 2000`, `term: "autumn"`).

O projeto combina **quatro frentes integradas**:
1. **Portal Web de Pré-Registro, Lore & Admissão Ministerial (`website/`):** Aplicação React 19 + Three.js + Tailwind CSS v4 (repositório subtree `accio_rp_website.git`).
2. **Accio RP Launcher (`launcher/` — `v0.0.4.a`):** Cliente desktop Windows em Tauri v2 + Rust + React 19 com login unificado Discord, sincronia automática de mods/runtime, auto-updater e entrada 1-clique (`arcanemp://`).
3. **Servidor Dedicado de Jogo (`server/`):** Framework **ArcaneMP `1.16.2` (`MafiaHub Framework 44.2.0`)** + **30 módulos HMP Foundations `v0.12.0`** (`hmp-*`) + **5 resources autorais VICCS (`viccs-*`)** + mod CurseForge `#1520949` (*Diagon Alley London & Knockturn Alley*).
4. **Camada de Dados, CDN e Comunidade:** **Supabase Cloud (`ACCIO_Rp`)** (PostgreSQL 17.12, Auth Discord OAuth2, Storage, Realtime, RPCs), **MariaDB `10.4.32`** (`hogwartsmp`, `42` tabelas), **Servidor HTTP de Manifesto/Assets na VPS (`45.146.81.41:27080`)** e **Discord** (OAuth2 + 4 Webhooks temáticos deduplicados).

---

## 2. Onde Estamos no Progresso do Projeto (`2026-12-02`)

### 2.1 Linha do Tempo por Fases

| Fase | Escopo | Status | Observações Verificadas |
| :--- | :--- | :---: | :--- |
| **Fase 0 — Governança & Cortex `.agent/`** | `context/`, `guidelines/`, `skills/` (`21` SOPs), `implementation-plans/` (`6` planos), `memory/`, `overview/` | ✅ **Concluída** | Padrão completo documentado e sincronizado com o código real. |
| **Plataforma Web (`website/`)** | Carta 3D, Estandartes 3D, Whitelist 4 etapas, 11 varinhas, PDF pergaminho, Apple Timer, Áudio, Painel Ministerial RBAC, Exclusão sincronizada | ✅ **Concluída** | Subtree `accio_rp_website.git` em `4f1703d`; `tsc --noEmit` limpo. |
| **Accio RP Launcher (`launcher/`)** | Tauri v2 + Rust + React 19, `v0.0.4.a`, Splash dinâmica, OAuth2 loopback, `arcanemp://`, Sync `#1520949` + runtime `1.16.2`, logs datados, filtro estrito de fichas aprovadas ativas | ✅ **Concluída (Local)** | `9/9` testes `cargo test`; instalador `Accio.RP.Launcher_0.0.4_x64-setup.exe` gerado (`8.087.882` bytes); aguardando upload na VPS. |
| **Fase 1 — Infraestrutura do Servidor** | `ArcaneMP 1.16.2`, `HMP Foundations v0.12.0` (`30` `hmp-*`), MariaDB `hogwartsmp`, `Accio_Server_Manager.bat`, Supabase `ACCIO_Rp` | ✅ **Local Operacional** / ⏳ **Hardening Produção** | Local em `127.0.0.1:27016`. Falta hardening de produção (RLS estrita, MySQL 8.x/MariaDB 10.6+, Edge Functions para webhooks). |
| **Fase 2 — Core Resources & Rework UI/UX** | `viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin` (`F4` + `56` TPs `/tpworld`), tradução PT-BR dos 30 `hmp-*`, UI 3D `AvatarPreview`, `Esc` Livro, `Alt` Olho Mágico, `F10` Menu Nativo, Sync bidirecional de criação e exclusão | ✅ **Concluída (Local)** / ⏳ **Deploy VPS** | `73/73` testes `node --test` passando. Falta aplicar delta na VPS (`45.146.81.41`). |
| **Fase 3 — Sistemas de Gameplay** | `viccs-spells`, `viccs-inventory`, `viccs-economy`, `viccs-combat`, `viccs-classes`, `viccs-quests`, `viccs-houses` expandido | ⏳ **Planejada** | A iniciar após deploy da Fase 2/`0.0.4.a` e correção dos avisos de startup da VPS. |
| **Fase 4 — Mundo & Imersão** | `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social` | ⏳ **Planejada** | Arquitetura e skills já definidas em `.agent/skills/`. |
| **Fase 5 — Admin & Plataforma** | `viccs-admin` (antecipado na Fase 2 ✅), Website ✅, Launcher ✅; heurísticas anti-cheat server-side + Edge Functions seguras para webhooks | 🟡 **Parcial** | Painéis web/desktop/in-game entregues; falta anti-cheat avançado e migração de webhooks para Edge Functions. |
| **Fase 6 — Polish & Launch** | Testes de carga, balanceamento econômico/feitiços, Beta fechado, lançamento público | ⏳ **Planejada** | — |

### 2.2 Baseline Técnica Verificada
* **Servidor (`node --test server/resources/viccs-*/test/*.test.js`):** `73/73` testes unitários/DOM/VM aprovados.
* **Launcher (`cargo test` em `launcher/src-tauri`):** `9/9` testes Rust aprovados.
* **TypeScript (`tsc --noEmit`):** saída `0` tanto em `website/` quanto em `launcher/`.
* **Git:** Monorepo em `main` (`4caa095` + sincronização documental de `2026-12-02` pendente de `git push` para `origin` `VICCS_ACCIO.git`); `website/` já sincronizado em `accio_rp_website.git` (`4f1703d`).

### 2.3 Pendências Imediatas (Antes de Iniciar a Fase 3)
1. **Deploy na VPS (`45.146.81.41`):**
   * Subir `Accio.RP.Launcher_0.0.4_x64-setup.exe` + `launcher/manifest.json` para a rota HTTP na porta `27080`.
   * Executar `server/.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` no MariaDB de produção.
   * Atualizar os resources `viccs-characters` e `viccs-sorting` (e garantir `"mods": ["1520949"]` no `server.json` da VPS).
   * Validar ao vivo na VPS (`45.146.81.41:27016`) os teleports especiais (`Azkaban`, `Beco Diagonal #1520949`, `Sala Precisa`, `Relíquias`, `Loja Assombrada`) e o toggle `F10`.
2. **Correção de 3 Alertas Observados no Log da VPS:**
   * `viccs-admin/package.json`: usa `hmp-pvp`, mas não o declara em `mafiahub.resourceDependencies`.
   * `hmp-loot` / `hmp-business` / `hmp-jobs`: ajustar política de `hmp-loot.json` (ausência de `Lootables` / recusa de `World.suppressLoot` nessa build) e registro do job `pippins` em `hmp-jobs`.
   * `server.json` da VPS: definir `package-secret` (atualmente vazio).
3. **Git Push:** Enviar `main` para `origin` (`VICCS_ACCIO.git`).

---

## 3. Arquitetura Macro & Topologia de Rede

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                           USUÁRIO FINAL (WINDOWS)                          │
│                                                                            │
│  ┌──────────────────────────┐        ┌──────────────────────────────────┐  │
│  │  Portal Web (Browser)    │        │  Accio RP Launcher (v0.0.4.a)    │  │
│  │  React 19 + Three.js     │        │  Tauri v2 + Rust + React 19      │  │
│  │  (accio_rp_website.git)  │        │  OAuth Loopback + ModSync + Play │  │
│  └────────────┬─────────────┘        └───────────┬────────────┬─────────┘  │
└───────────────┼──────────────────────────────────┼────────────┼────────────┘
                │ HTTPS / WSS                      │ HTTPS/WSS  │ HTTP :27080
                ▼                                  ▼            ▼
┌───────────────────────────────────────┐  ┌─────────────────────────────────┐
│        Supabase Cloud (ACCIO_Rp)      │  │   VPS HTTP CDN (:27080)         │
│  • PostgreSQL 17.12 + RLS + RPCs      │  │   scripts/manifest-server.mjs   │
│  • Auth (Discord OAuth2)              │  │   • /health & /manifest.json    │
│  • Storage (bucket character_sheets)  │  │   • /launcher/*.exe             │
│  • Realtime (WebSockets)              │  │   • /client/*.zip (ArcaneMP)    │
│  • accio_settings (timer & manifest)  │  │   • /mods/*.zip (#1520949)      │
└───────────────┬───────────────────────┘  └─────────────────────────────────┘
                ▲                                       ▲
                │ REST + RPC (service_role)             │ arcanemp://host:port?ticket=...
                │                                       │ (ou Direct Connect ACCIO-*)
┌───────────────┴───────────────────────────────────────┴────────────────────┐
│               SERVIDOR DE JOGO — ArcaneMP 1.16.2 (FW 44.2.0)               │
│               Porta UDP+TCP: 27016 (Local/VPS) | Mod #1520949              │
│                                                                            │
│  ┌─────────────────────────────┐      ┌─────────────────────────────────┐  │
│  │  Client Runtime (V8 + CEF)  │◄────►│  Server Runtime (Node.js)       │  │
│  │  • WebViews sem GPU         │Bus   │  • 30 HMP Foundations (hmp-*)   │  │
│  │  • AvatarPreview (#hole)    │      │  • 5 Resources VICCS (viccs-*)  │  │
│  │  • CreatorPreview / Camera  │      │  • ecosystemBridge.js (ponte)   │  │
│  └─────────────────────────────┘      └────────────────┬────────────────┘  │
│                                                        │ hmp-mysql pool    │
│                                                        ▼                   │
│                                       ┌─────────────────────────────────┐  │
│                                       │  MariaDB 10.4.32 (hogwartsmp)   │  │
│                                       │  42 tabelas (37 HMP + 5 VICCS)  │  │
│                                       └─────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
                │
                ▼ (Webhooks HTTP via website & hmp-webhooks)
       ┌─────────────────┐
       │  Discord Guild  │ (4 canais temáticos deduplicados)
       └─────────────────┘
```

### Portas & Protocolos Críticos
* **Jogo + Download `.fwpak` (`ArcaneMPServer.exe`):** `27016` **UDP + TCP**. Localmente evita-se `27015` porque no Windows o serviço `AppleMobileDeviceProcess.exe` ocupa `127.0.0.1:27015` e intercepta o download HTTP de pacotes do cliente.
* **CDN de Manifesto, Launcher, Runtime e Mods (`scripts/manifest-server.mjs`):** `27080` **TCP/HTTP** na VPS (`45.146.81.41:27080`).
* **MariaDB (`hmp-mysql`):** `3306` **TCP** exclusivamente interno (`127.0.0.1` — nunca expor externamente).
* **OAuth Loopback do Launcher (`auth_loopback.rs`):** Servidor HTTP efêmero local em `127.0.0.1` para capturar o callback PKCE do Discord/Supabase.
* **Dev Servers Locais:** Website Vite na porta `3000` (`website/vite.config.ts`).

---

## 4. Detalhamento dos Subsistemas

### 4.1 Subsistema A: Plataforma Web (`website/`)
Aplicação frontend em **React 19 + Vite 6 + TypeScript (`~5.7.2`) + Tailwind CSS v4**, com deploy separado via subtree em `accio_rp_website.git`.

* **Componentes Principais (`16` arquivos em `website/src/components/`):**
  * `HogwartsLetterModal.tsx`: Carta de convocação em abertura 3D com lacre de cera e `canvas-confetti`, persistida em `localStorage` (`accio_letter_opened_v2`).
  * `CastleBanners3D.tsx`: Estandartes WebGL em **Three.js** das 4 Casas com física de vento em tecido, `bumpMap` têxtil, recorte alfa na cauda em V e emblemas 1:1 (`public/assets/emblemas/`).
  * `WhitelistFormModal.tsx`: Formulário em 4 etapas padrão Hogwarts Legacy:
    1. Identidade, dormitório (`witch`/`wizard`), linhagem (`pure-blood`/`half-blood`/`muggle-born`) e preferência de Casa.
    2. Oficina de Varinhas: `11` famílias canônicas com cutouts PNG transparentes (`public/wands/cutouts/`) e `83` assets `.webp` em `public/wands/`, alternando entre **3D Macro** e **Guia de Campo**, além de madeira, núcleo, comprimento e flexibilidade.
    3. Crônica/Backstory com validador mínimo de **3.000 palavras** (`MIN_WORDS_BACKSTORY = 3000`) e auto-save em `localStorage`.
    4. Revisão e submissão.
  * `TicketModal.tsx` & `GameSyncCodeCard.tsx`: Separa o bilhete decorativo sequencial (`#ACCIO-0001` via `ticketFormat.ts`) da geração autenticada do código temporário in-game (`ACCIO-XXXXXXXX`, válido por `30` min via RPC `issue_server_link_code`). Bloqueia geração se a ficha estiver deletada.
  * `ValidationModal.tsx`: Consulta status das fichas do jogador conectado, resolve a Casa final pós-Chapéu Seletor (`houseResolution.ts`) e permite **soft delete com confirmação inline** (`soft_delete_character_application`).
  * `AdminPanelModal.tsx`: Painel Ministerial (visível para `mod`, `admin`, `super_admin`) com filtros, notas de revisão, alteração de status (`pending`, `approved`, `rejected`, `revision_requested`), exclusão administrativa sincronizada, download de PDF e gestão de cargos RBAC em `user_roles`.
  * `AppleTimerModal.tsx`: Cronômetro estilo iOS sincronizado via Realtime com `accio_settings.countdown_timer`.
  * `MusicPlayerWidget.tsx` + `lib/audio.ts`: Reprodutor de `6` faixas MP3 (`public/audio/`) + SFX procedurais via Web Audio API.
  * `EnchantedSubmissionModal.tsx`, `ArcaneOrnaments.tsx`, `ParticleCanvas.tsx`, `Navbar.tsx`, `Hero.tsx`, `Features.tsx`, `Footer.tsx`.
* **Módulos Auxiliares (`7` arquivos em `website/src/lib/`):** `supabase.ts`, `pdfGenerator.ts` (`html2canvas` + `jsPDF` enviando ao bucket `character_sheets`), `discordWebhook.ts`, `houseResolution.ts`, `ticketFormat.ts`, `audio.ts`, `constants.ts`.
* **Configuração de Webhooks:** `website/src/config/webhooks.json` (canais `pending`, `approved`, `rejected`, sobrescritos opcionalmente por env `VITE_DISCORD_WEBHOOK_*`).

---

### 4.2 Subsistema B: Accio RP Launcher (`launcher/` — `v0.0.4.a`)
Aplicação desktop instalável para Windows em **Tauri v2 (`~2.12.0`) + Rust (Edition 2021) + React 19 + Tailwind CSS v4**. Empacotada em instalador NSIS (`Accio.RP.Launcher_0.0.4_x64-setup.exe`).

* **Backend Rust (`10` módulos em `launcher/src-tauri/src/`):**
  * `lib.rs` & `main.rs`: Registra `15` comandos Tauri (`get_settings`, `update_settings`, `get_environment_diagnostics`, `get_manifest`, `check_backend_health`, `check_server_status`, `inspect_mods_and_runtime`, `run_full_sync`, `clear_resource_cache`, `check_launcher_update`, `install_launcher_update`, `start_discord_oauth_listener`, `launch_accio_client`, `get_logs_overview`, `log_frontend_event`, `export_diagnostic_log`).
  * `auth_loopback.rs`: Servidor HTTP local temporário em `127.0.0.1` que captura o redirecionamento OAuth2 PKCE do Discord/Supabase e devolve a URL ao frontend.
  * `manifest.rs`: Busca o manifesto oficial em paralelo da **VPS (`45.146.81.41:27080/manifest.json`)** e do **Supabase REST (`accio_settings?key=eq.launcher_manifest`)**, com fallback para `manifest.json` embutido. Também implementa `check_backend_health` e `probe_server`.
  * `mod_sync.rs`: Verifica integridade por **SHA-256** do runtime **ArcaneMP `1.16.2`** (`ArcaneMPLauncher.exe`, `ArcaneMPClient.dll`, `RemoteAvatar_P.{pak,ucas,utoc}`), baixa e extrai zips da VPS (`connect_timeout(12s)`), instala mods CurseForge (`#1520949` → `Documents\Hogwarts Legacy\Mods\87986\1520949_9012969`) e registra/ativa automaticamente em `%LOCALAPPDATA%\Hogwarts Legacy\Mods\UserData\87986\library.json` **preservando UTF-8 BOM**. Também limpa caches `.fwpak` corrompidos.
  * `game_detect.rs`: Detecta instalação do Hogwarts Legacy (Steam/Epic) e verifica processos ativos (`HogwartsLegacy.exe` / `ArcaneMPLauncher.exe`) via `tasklist` CSV sem janela (`CREATE_NO_WINDOW = 0x0800_0000`).
  * `game_launcher.rs`: Atualiza `ArcaneMP_launcher.json` com o caminho do jogo e dispara `ArcaneMPLauncher.exe` passando o deep-link `arcanemp://{host}:{port}?ticket={ticket}&nickname={nick}`.
  * `updater.rs`: Compara `displayVersion` (`0.0.4.a`) contra o manifesto remoto (sem depender de GitHub Releases — `githubRepo: ""`), baixa o `.exe` da VPS, valida SHA-256 e executa o instalador fechando o launcher.
  * `logger.rs`: Grava logs datados e numerados em `%LOCALAPPDATA%\AccioRPLauncher\logs\YYYY-MM-DD_HH-MM-SS_log_NNN.log` com **redação automática de segredos** (`ticket=[REDACTED]`).
  * `config.rs`: Persiste preferências do usuário (`LauncherSettings`).

* **Frontend React (`launcher/src/`):**
  * `App.tsx` + `7` componentes (`OpeningSplash.tsx`, `TitleBar.tsx`, `SidebarAuthPanel.tsx`, `HomeStage.tsx`, `ModsSyncStage.tsx`, `SettingsStage.tsx`, `ArcaneOrnaments.tsx`) + `4` libs (`supabase.ts`, `tauriBridge.ts`, `theme.ts`, `sound.ts`).
  * **Gate Estrito de Prontidão (`systemReadiness`):** Mantém botões de ação (**Jogar**, **Sincronizar**, **Entrar com Discord**, **Atualizar**, **Limpar Cache**) desabilitados até os subsistemas responderem online.
  * **Filtro Estrito de Personagens (`v0.0.4.a`):** Apenas fichas com `status === 'approved' && !deleted_at` aparecem para seleção e habilitam **Jogar**. Ressincroniza automaticamente via **Supabase Realtime**, foco da janela, fechamento do jogo (`gameRunning: true -> false`) e polling a cada `20s`.
  * **Tema Dinâmico:** Reage ao `[data-house-theme]` conforme a Casa do personagem selecionado (`resolveApplicationHouse`).

---

### 4.3 Subsistema C: Servidor Dedicado ArcaneMP (`server/`)

* **Binários e Automação:** `ArcaneMPServer.exe` (`1.16.2` / Framework `44.2.0`), `libnode.dll`, `crashpad_handler.exe`, `server.json` (porta `27016`, `maxplayers: 32`, `"mods": ["1520949"]`, `autoRespawn: true`) e painel administrativo local `Accio_Server_Manager.bat` (`server-manager.ps1` / `start-server.ps1`) com modo Super Admin (`HMP_ADMIN_BOOTSTRAP_SECRET`), backup `mysqldump` e inspeção de logs.
* **Camada Base — 30 Resources `hmp-*` (`HMP Foundations v0.12.0`):**
  * Prioridades `-1000` (`hmp-mysql`) até `-250` (`hmp-webhooks`).
  * **100% localizados para PT-BR** (scripts `server.js`/`client.js` e catálogos em `server/data/hmp-*.json`).
  * **7 WebViews CEF** unificadas visualmente com os tokens de `viccs-ui` (`hmp-ui`, `hmp-spawn`, `hmp-characters`, `creator.html`/`creator.js`, `hmp-inventory`, `hmp-emotes`, `hmp-business`).
  * **CAS Dual-Wing & Hero Selection (`hmp-characters`):** Criador de personagem reescrito em Vanilla JS puro (sem React no CEF para performance sem GPU), com isolamento de Virtual World e teleporte para backdrop diurno (`creatorBackdrop` em `Overland`), além de tela de seleção responsiva (`720p`/`1080p`).
  * **Substituição de UI sem Fork:** `server/data/hmp-inventory.json` aponta `hmp.inventory.ui/v1` para a UI customizada em `viccs-ui/ui/inventory/index.html` (`fw://resources/viccs-ui/ui/inventory/index.html`).

* **Camada Autoral — 5 Resources `viccs-*`:**

| Resource | Priority | Exports | Arquivos Principais & Responsabilidade |
| :--- | :---: | :--- | :--- |
| **`viccs-core`** | `20` | `status`, `registry`, `era`, `audit`, `config`, `safeImport`, `auth`, `ecosystem`, `bridge` | Config em camadas (`config/default.json` + override `server/data/viccs-*.json`), `EraGate` (anos 2000), `viccs_audit` + `viccs_era_state`, tick global `viccs:core:serverTick` (`15s`), `ticketBridge.js` (validação SHA-256 de tickets `server_join_tickets` e códigos `server_link_codes`), snapshot do Livro do Jogador (`getPlayerBookSnapshot`), análise de vestes (`summarizeRobesInventory`) e **`ecosystemBridge.js`** (ponte lazy com os 30 `hmp-*` e 5 `viccs-*`, espelhando eventos `hmp:*` → `viccs:ecosystem:*` e `openService`). Comandos: `/viccsstatus`, `/viccsaudit`. |
| **`viccs-ui`** | `25` | `notify`, `parchment`, `fade`, `houseTheme`, `audioCue`, `eye`, `book`, `status` | Design System CEF compartilhado (`tokens.css`, `ornaments.js`, `avatar-hole.js`, fontes locais `Cinzel`/`Spectral`, 4 emblemas, 11 cutouts + 11 sketches de varinhas, 8 ícones PNG de equipamentos/itens). Gerencia: **HUD minimalista** (`ui/hud/`), **Pergaminho** (`ui/parchment/`), **Cortina de Fade** (`ui/fade/`), **Olho Mágico (`Alt`)** (`ui/eye/` — retículo passivo de mundo extensível via `eye.registerTargetProvider`), **Livro do Jogador (`Esc`)** (`ui/book/` — substitui o Field Guide nativo com `Game.setPauseMenuEnabled(false)`, Diamond Cards + `AvatarPreview` 3D ao vivo, extensível via `book.registerPageProvider`), **Inventário Tarkov + Equipamento 3D** (`ui/inventory/`, `hmp.inventory.ui/v1` com compartimento `SEGURO`, inspeção 2.5D e troca de roupas/varinha via `viccs:ui:equipment:apply`), **Trava anti-loop Wwise** (`resolveAudioCue` + `stopPlayerAudio`) e **Toggle Global `F10`** do Menu Nativo (funciona mesmo com `Hmp.input.controls.held()` ativo). |
| **`viccs-characters`** | `30` | `profiles`, `wands`, `sync`, `status` | Perfis RP (`viccs_character_profiles` v6) e varinhas (`viccs_character_wands`). Gerencia: política de criação (`creator:policy` com código `ACCIO-*` obrigatório ou auto-claim por Discord verificado do ticket), pré-preenchimento do criador 3D (`hmp-creator:prefill`) e isolamento em `creatorBackdrop`, uniforme neutro inicial (`applyUnaffiliatedOnJoin` → `Outfit_001_Basic` + `Back_001_Basic` via `inventory.patch` `give` + `gear.equip`), reaplicação de vestes da Casa pós-Seleção (`planHouseRobePatch`), Ficha Diegética 3D + Oficina Ollivanders (`ui/index.html`) e modal de vínculo (`ui/link/index.html`). **`supabaseBridge.js` + `statusWebhookService.js`:** sincronia bidirecional Supabase ↔ MariaDB de status (`/fichastatus`), Casa sorteada, webhooks deduplicados (`application_pending`, `application_approved`, `application_rejected`, `sorting_hat`) e **exclusão bidirecional de personagens**. |
| **`viccs-sorting`** | `35` | `ceremony`, `status` | Teleporte automático pós-criação para o Salão Principal (`FT_HW_GreatHall` via `player.fastTravel` + fallback em coordenadas + Fade), trava anti-troca durante a cerimônia (`hmp:character:may-switch`), motor *Fail-Proof* (`viccs_sorting_sessions` v2: `12` dilemas no banco, `8` sorteados com Fisher-Yates, limiar de Hatstall `< 1.6`, persistência anti-reroll e câmera `Camera.orbit`). Quando `preferred_house` do portal diverge do veredito, entra em estado `AWAITING_CHOICE` permitindo ao jogador manter a preferência do site ou aceitar o Chapéu. Ao concluir, atribui Casa em `hmp-houses`, limpa sessões quando personagem é deletado (`viccs:characters:deleted` / `hmp:character:deleted`) e dispara eventos `viccs:sorting:completed` e `viccs:sorting:closed`. Comandos: `/chapeu` (quando habilitado), `/resorting` (admin). |
| **`viccs-admin`** | `40` | `permissions`, `god`, `noclip`, `wallLines`, `panel`, `revive`, `status` | Painel Admin & Moderação (`F4`, `/painel` e página Staff no Livro `Esc`) para `mod`, `moderator`, `admin`, `super_admin` e bootstrap `hmp-admin`, com registro automático em `viccs_audit`. Recursos: **God Powers** (regra prioritária `hmp-pvp` + `setHealthRecovery`), **NoClip 3D** (voo livre + invisibilidade + `resetFall`), **Wall Lines** (`ui/wall/index.html` passivo `pointer-events: none` com projeção 3D→2D), **Dashboard de Coordenadas** (`9` formatos + copiar), **Teleportes** (`/tpto`, `/tpme`, `/tpcoords`, `/tpmap` + aba **Teleportes** com **56 localidades especiais** via `/tpworld` — Azkaban, Beco Diagonal `#1520949`, Gringotes, Sala Precisa, Provas e retorno a Hogwarts), **Inspecionar Inventário** (`/inspec` — `hmp-inventory` + `hmp_inventory_native` + Galeões + varinha) e **Reviver** (`/reviver <id|all>` + evento `viccs:needs:restoreAll`). |

---

### 4.4 Subsistema D: Bancos de Dados (Supabase + MariaDB)

#### Supabase Cloud (`ACCIO_Rp`, ref `siwjyavftankitbdagzo`, `sa-east-1`, PostgreSQL `17.12`)
Schema oficial definido em `scripts/migration_accio_rp.sql`:
* **`public.character_applications`:** Fichas completas (`id` UUID, `registration_number` sequencial `#ACCIO-000X`, `discord_id`, `first_name`/`last_name`, `birth_date`, `birth_place`, `blood_status`, `dormitory`, `preferred_house`, `wand_*`, `patronus`, `character_backstory`, `word_count`, `status` ∈ `{pending, approved, rejected, revision_requested, deleted}`, `pdf_url`, `sorted_house`, `secondary_house`, `is_hatstall`, `sorted_at`, `game_character_id`, `last_game_character_id`, `deleted_at`, `deleted_by`, `deleted_reason`, `webhook_notified_status`, `webhook_notified_at`).
  * **Índices:** `idx_character_applications_registration_number`, `idx_character_applications_discord_id`, `idx_character_applications_status`, `idx_character_applications_created_at`, `idx_character_applications_deleted_at`.
* **`public.accio_settings`:** Chave/Valor JSONB em Realtime (`countdown_timer`, `launcher_manifest`).
* **`public.user_roles`:** RBAC por `discord_id` (`user`, `student`, `mod`, `admin`, `super_admin`).
* **`public.server_join_tickets`:** Server-only (RLS sem acesso `anon`/`authenticated`). Armazena `token_hash` (SHA-256), `discord_id`, `application_id`, `expires_at` (`5` min), `used_at`.
* **`public.server_link_codes`:** Server-only. Armazena `code` (`ACCIO-XXXXXXXX`), `discord_id`, `application_id`, `expires_at` (`30` min), `used_at`.
* **Bucket Storage:** `character_sheets` (público, PDF até `10 MB`).
* **Realtime (`supabase_realtime`):** Publica `accio_settings`, `user_roles` e `character_applications`.
* **RPCs (`SECURITY DEFINER` / `service_role`):**
  * `issue_server_join_ticket(p_application_id UUID)` → emite ticket SHA-256 para o Launcher (bloqueia fichas não aprovadas ou deletadas).
  * `issue_server_link_code(p_application_id UUID, p_force_new BOOLEAN)` → emite código `ACCIO-XXXXXXXX` para Direct Connect (revoga códigos anteriores daquela ficha; bloqueia se deletada).
  * `soft_delete_character_application(p_application_id UUID, p_reason TEXT)` → soft delete por dono ou staff (`mod`/`admin`/`super_admin`), salvando `last_game_character_id`, revogando tickets/códigos e marcando `status = 'deleted'`.
  * `mark_character_application_deleted_by_server(p_application_id UUID, p_game_character_id BIGINT, p_deleted_by TEXT, p_reason TEXT)` → `service_role` apenas; sincroniza exclusões ocorridas dentro do jogo.
  * `claim_application_webhook_dispatch` / `release_application_webhook_dispatch` / `list_pending_status_webhooks` → coordenação atômica para impedir webhooks duplicados entre Website e Servidor.

#### MariaDB (`hogwartsmp`, XAMPP `10.4.32`, `utf8mb4_unicode_ci`)
* **`37` tabelas HMP Foundations** (`17` migrations em `hmp_schema_migrations`): `hmp_accounts`, `hmp_account_identities`, `hmp_account_groups`, `hmp_characters`, `hmp_house_memberships`, `hmp_inventory_*`, `hmp_bank_*`, `hmp_business*`, `hmp_progression_*`, `hmp_admin_*`, etc.
* **`5` tabelas VICCS** (`9` migrations VICCS = **`26` migrations totais** em runtime):
  1. `viccs_audit` (`viccs-core` v1)
  2. `viccs_era_state` (`viccs-core` v1)
  3. `viccs_character_profiles` (`viccs-characters` v1→v6: `character_id` PK, `supabase_application_id` UNIQUE, `deleted_application_id`, `discord_id`, `full_name`, `dormitory`, `preferred_house`, `character_backstory` `LONGTEXT`, `word_count`, `house`, `secondary_house`, `hatstall`, `sorted_at`, `application_status`, `robes_house`, `robes_applied`, `deleted_at`, `deleted_by`, `deleted_reason`, etc.)
  4. `viccs_character_wands` (`viccs-characters` v1)
  5. `viccs_sorting_sessions` (`viccs-sorting` v1→v2: `preferred_house`, `suggested_house`, `player_choice`, `scores_json`, `is_hatstall`, etc.)
* **Dumps SQL em `server/.agent/banco-de-dados/`:**
  * Geral: `viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql` (`42` tabelas, `25` migrations base).
  * Incremental: `viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` (colunas v6 + reconciliação de órfãos `status = 'deleted'`).

---

## 5. Como os Sistemas Se Comunicam (Fluxos Ponta a Ponta)

### Fluxo 1 — Pré-Registro, PDF & Revisão Ministerial (Site ↔ Supabase ↔ Discord)
```mermaid
sequenceDiagram
    actor Jogador
    participant Site as Website (React)
    participant Supa as Supabase (ACCIO_Rp)
    participant Disc as Discord Webhooks
    actor Staff as Ministério (AdminPanelModal)

    Jogador->>Site: Login Discord OAuth2 + Preenche Ficha (4 etapas, >=3000 palavras)
    Site->>Site: Gera PDF Pergaminho (html2canvas + jsPDF)
    Site->>Supa: Upload PDF (bucket character_sheets) + INSERT character_applications (status='pending')
    Site->>Supa: RPC claim_application_webhook_dispatch(id, 'pending')
    Supa-->>Site: claimed = true
    Site->>Disc: Rich Embed Canal Pendente ("Ministério da Magia")
    Staff->>Site: Aprova ou Reprova no AdminPanelModal
    Site->>Supa: UPDATE status + RPC claim_application_webhook_dispatch
    Site->>Disc: Rich Embed Canal Aprovado ("Expresso de Hogwarts") ou Reprovado
    Supa-->>Site: Realtime push atualiza ValidationModal / TicketModal
```
*Observação:* Se o servidor de jogo estiver rodando, o polling `statusSync` (`15s` em `viccs-characters`) consulta `list_pending_status_webhooks` no Supabase para garantir entrega/notificação in-game mesmo para alterações feitas fora do site, usando a mesma trava atômica `claim_application_webhook_dispatch`.

### Fluxo 2 — Conexão ao Servidor (Launcher Click-n-Play vs Direct Connect Manual)
Existem dois caminhos autenticados sem spoofing, ambos validados por **`viccs-core/server/ticketBridge.js`**:
1. **Via Accio RP Launcher (Recomendado):**
   * Usuário faz login Discord PKCE (`auth_loopback.rs`), seleciona um personagem aprovado e ativo (`status === 'approved' && !deleted_at`) e clica em **Jogar**.
   * Frontend chama RPC `issue_server_join_ticket(applicationId)` → Supabase gera token aleatório, salva apenas o **SHA-256 (`token_hash`)** em `server_join_tickets` (`expires_at = +5 min`) e devolve o token puro ao Launcher.
   * Rust (`game_launcher.rs`) atualiza `ArcaneMP_launcher.json` e abre `ArcaneMPLauncher.exe` com `arcanemp://{host}:{port}?ticket={token}&nickname={nick}`.
   * No boot da sessão no servidor (`hmp:session:ready`), `ticketBridge.redeemJoinTicket({ ticket })` calcula `sha256Hex(ticket)`, busca em `server_join_tickets` (`used_at IS NULL AND expires_at > now`) via `service_role`, marca `used_at` atomicamente e associa `discordId` + `applicationId` verificados à sessão (`verifiedByPlayer`), permitindo **auto-claim** automático no `viccs-characters`.
2. **Via Direct Connect Manual (`ArcaneMPLauncher.exe` direto):**
   * Jogador abre o `TicketModal` / `GameSyncCodeCard` no site e gera um código de 8 caracteres `ACCIO-XXXXXXXX` (RPC `issue_server_link_code`, validade `30 min`).
   * Ao entrar no criador `hmp-characters`, `viccs-characters` envia `viccs:characters:creator:policy` (`requireCode: true`).
   * Jogador digita `ACCIO-XXXXXXXX` na pílula do criador → `ticketBridge.previewLinkCode` valida sem consumir e envia `prefill` (`first_name`, `last_name`, dormitório, varinha, crônica); ao confirmar a criação (`hmp:character:created`), `ticketBridge.redeemLinkCodeForPlayer` consome atomicamente o código (`used_at`) e vincula `supabase_application_id` (índice `UNIQUE` `idx_viccs_profiles_app_unique`).

### Fluxo 3 — Onboarding Contínuo In-Game (Criação → Chapéu Seletor → Ficha → Mundo)
```mermaid
flowchart LR
    A[Criador 3D CAS<br/>Virtual World Isolado + Backdrop] -->|hmp:character:created| B[viccs-characters<br/>Salva perfil v6 + varinha +<br/>aplica Outfit_001_Basic neutro]
    B -->|hmp:spawn:complete| C[viccs:characters:onboardingReady]
    C -->|Fade + Settle| D[viccs-sorting<br/>Teleporte FT_HW_GreatHall<br/>Camera.orbit + 8/12 dilemas]
    D -->|Hatstall < 1.6 ou<br/>preferred_house != veredito| E[AWAITING_CHOICE<br/>Jogador escolhe Casa final]
    D -->|Veredito direto| F[Persistência & Cascata]
    E --> F
    F -->|hmp-houses + gear.equip vestes| G[supabaseBridge.syncSortingOutcome<br/>+ Webhook sorting_hat]
    G -->|viccs:sorting:closed + Fade| H[Ficha Ministerial CEF / Varinha<br/>+ Dica Olho Mágico Alt]
```

### Fluxo 4 — Sincronização Bidirecional de Exclusão de Personagens
Implementada na entrega `0.4.8` / `Launcher 0.0.4.a`:
* **Origem In-Game → Supabase/Site/Launcher:**
  1. Jogador deleta o personagem no seletor → `hmp-core` emite `hmp:character:deleted`.
  2. `viccs-characters/server/handlers.js` (`handleCharacterDeleted`) chama `database.markProfileDeleted`, que move `supabase_application_id` para `deleted_application_id` (liberando a constraint `UNIQUE`), marca `deleted_at`, `deleted_by`, `deleted_reason` e limpa varinha (`viccs_character_wands`).
  3. Emite `viccs:characters:deleted` → `viccs-sorting` limpa a sessão em `viccs_sorting_sessions`.
  4. `supabaseBridge.markApplicationDeleted` chama a RPC `mark_character_application_deleted_by_server` no Supabase, revogando `server_link_codes` e `server_join_tickets` e marcando `character_applications.status = 'deleted'`.
  5. Supabase Realtime notifica `website/` e `launcher/` (que remove o personagem da seleção imediatamente).
  6. Na inicialização/tick, `reconcileUnreconciledLocalDeletions` repara qualquer exclusão local pendente.
* **Origem Portal Web / Ministério → Servidor/MariaDB:**
  1. Jogador (`ValidationModal.tsx`) ou Staff (`AdminPanelModal.tsx`) confirma exclusão → chama RPC `soft_delete_character_application`.
  2. O polling periódico de `viccs-characters` detecta fichas com `status = 'deleted'` / `deleted_at` via `syncRemoteDeletionToLocal`:
     * Se o personagem estiver **online**, notifica o jogador e chama `core.characters.delete(player, characterId)` marcando `remoteDeletionInProgress` para evitar loop de ida e volta.
     * Se estiver **offline** (ou se a exclusão online falhar), marca `status = 'deleted'` em `hmp_characters` (`markHmpCharacterDeleted`) e limpa perfil/varinha/sessão/casa no MariaDB.

### Fluxo 5 — Arquitetura de UI In-Game & Controles (`viccs-ui` ↔ `hmp-*` ↔ `viccs-*`)
* **`viccs-core/server/ecosystemBridge.js`:** Mantém cache lazy (`getApi`) dos `30` `hmp-*` e `5` `viccs-*`, consolida `getPlayerContext(player)` (identidade, casa, saldo, emprego, negócios, inventário, varinha, vestes), despacha `openService(player, target)` e registra páginas/provedores.
* **Contrato de Teclas:**
  * **`Alt` (Olho Mágico):** Captura `(physicalKey, state)` via `Hmp.input.shortcuts.register` (`alt`/`lalt`/`ralt` com debounce `80ms`). Exibe retículo passivo no centro da tela; revalida alvos no servidor (`available` / `unavailable` / `blocked`) sem bloquear câmera/controles. Extensível via `eye.registerTargetProvider`.
  * **`Esc` (Livro do Jogador):** Desabilita o pause menu nativo (`Game.setPauseMenuEnabled(false)`) e centraliza os sistemas do personagem com `AvatarPreview` 3D ao vivo (`avatar-hole.js` + máscara `allowStageOverflow` + `anchorZoom`). Extensível via `book.registerPageProvider` (ex.: `viccs-admin` registra aba Staff no Livro).
  * **`F10` (Modo Menu Nativo):** Alterna persistentemente o acesso ao Field Guide / configurações originais do Hogwarts Legacy mesmo com `Hmp.input.controls.held()` ativo, fechando overlays via `viccs:ui:nativeMenu:closeCustom`.
  * **`F4` (Painel Admin):** Abre/fecha o painel de moderação `viccs-admin` (apenas staff autorizado server-side).

---

## 6. Regras Inegociáveis & Armadilhas Conhecidas (Para Qualquer Agente Futuro)

Ao criar novos resources (`viccs-spells`, `viccs-economy`, `viccs-classes`, etc.) ou editar os existentes, **NUNCA viole estes fatos verificados no runtime real**:

1. **WebViews CEF rodam SEM GPU:** Nunca injetar Three.js ou WebGL pesado dentro de painéis in-game (`server/resources/**/ui/**`). Use `AvatarPreview`, `CreatorPreview`, `Portrait`, CSS 2.5D e ícones locais empacotados em `files` no `package.json`.
2. **Restrições do `AvatarPreview` (`#hole`):** Apenas **1 figura viva por cliente** (criar outro `AvatarPreview` ou `LocalPlayer.emotePreview` substitui o anterior). Não animar posição/escala do `#hole` enquanto visível (manter `visible: false` durante transições); usar `backdrop.match: true` com cor sólida `#rrggbb` e monitorar `amp:hole:cover`.
3. **`PlayerManager.getById` (NÃO existe `PlayerManager.byId`):** Sempre resolver jogadores online com `PlayerManager.getById(id)` ou varrendo `PlayerManager.getAll()`.
4. **`player.inventory.patch` vs `player.gear.equip`:** `inventory.patch` aceita **apenas `give`, `remove` e `move`** — nunca `equip`. Equipamentos/vestes usam `player.gear.equip(itemId, { variation }, cb)`.
5. **`travelToMap` e `options.yaw`:** Nunca passar `yaw` em `options` quando `position` for nulo/ausente em mapas `usePlayerStart`, pois o host rejeita (`options.yaw needs options.position`).
6. **`Hmp.input.shortcuts.register`:** O callback recebe **duas strings** `(physicalKey, state)` (ex.: `'lalt'`, `'down'`), não um objeto `{ state }`.
7. **`library.json` do Hogwarts Legacy (Launcher):** Deve preservar **UTF-8 BOM** ao ser gravado pelo `mod_sync.rs`.
8. **Zero acoplamento entre resources:** Nunca usar `require()` entre resources diferentes; use apenas `Imports.get()` / `safeImport` e `Events` com prefixo `viccs:{resource}:{acao}`, declarando dependências em `package.json` (`mafiahub.resourceDependencies`).
9. **Config-Driven & Segredos:** Nunca colocar URLs de webhook ou `serviceRoleKey` em arquivos versionados; usar `config/default.json` + overrides locais ignorados no `.gitignore` (`server/data/viccs-*.json`, `server/data/hmp-mysql.json`, `website/.env`).
10. **Caminho de Leitura Obrigatória antes de Codar:** Consultar `.agent/global-rules/rules.md`, `.agent/context/arcanemp-scripting-foundations.md`, `.agent/guidelines/ui_ux.md`, `.agent/guidelines/resource_conventions.md` e os SOPs específicos em `.agent/skills/` (ex.: `create-resource.md`, `create-ui-panel.md`, `live-avatar-and-camera-ui.md`, `diegetic-immersion-and-adapter.md`).

