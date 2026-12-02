# 🏰 VICCS Accio — Hogwarts Legacy Roleplay Server

> Servidor de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy nos anos 2000 (pós-Batalha de Hogwarts, sob a diretoria de Aurelian Vale Diggory), rodando sobre o framework [ArcaneMP](https://arcane.mp/) (`1.16.1`) + **HMP Foundations (`v0.12.0`)**, expandido pelos módulos autorais **`viccs-*`** e integrado à plataforma web de pré-registro em **React + Supabase + Discord**.

---

## ⚡ Status Atual do Projeto

* **🚀 Accio RP Launcher (`launcher/` — `v0.0.4.a`):** Cliente desktop instalável em **Tauri v2 + Rust + React 19 + Tailwind v4** com Splash Screen dinâmica mostrando a versão atual, login unificado via Discord (`issue_server_join_ticket`), conexão 1-clique sem digitar IP, lista de personagens filtrada **apenas para fichas aprovadas e não deletadas** (`Realtime` + foco + pós-jogo + polling `20s`), verificação SHA-256 de 64 caracteres para o runtime **ArcaneMP `1.16.1`** e mods CurseForge (`#1520949` em `Documents/Hogwarts Legacy/Mods/87986` + `library.json`) direto pela **VPS (`45.146.81.41:27080`)**, manifesto espelhado no Supabase (`accio_settings.launcher_manifest`), auto-updater e logs diagnósticos (`9/9` testes Rust em `cargo test` + instalador NSIS Windows x64 `Accio.RP.Launcher_0.0.4_x64-setup.exe`).
* **🌐 Plataforma Web (`website/`):** Sincronizada com [`accio_rp_website.git`](https://github.com/pauloviccs/accio_rp_website.git) (subtree `4f1703d`), com 16 componentes React responsivos, Three.js, PDF, áudio, Realtime, exclusão de personagens no modal do jogador (`ValidationModal`) e Painel Ministerial (`AdminPanelModal`), resolução dinâmica de Casa e webhooks temáticos via [`website/src/config/webhooks.json`](website/src/config/webhooks.json).
* **🧙 Servidor de Jogo (`server/` — Fase 2 Ativa):** Operacional em `27016` com **35 resources JS** (30 módulos **HMP Foundations v0.12.0** `hmp-*` + 5 resources autorais **`viccs-core`**, **`viccs-ui`**, **`viccs-characters`**, **`viccs-sorting`**, **`viccs-admin`**), mod CurseForge `#1520949` (`"mods": ["1520949"]` em [`server/server.json`](server/server.json)), controles imersivos (`Alt` Olho Mágico / `Esc` Livro do Jogador / `F10` Toggle Global de Menu Nativo / `F4` Painel Staff com **56 localidades** de teleporte), HUD diegético mínimo, sincronização bidirecional de vínculo e **exclusão de personagens** (`hmp:character:deleted` ↔ Supabase ↔ Launcher ↔ Site), Chapéu Seletor com câmera cinemática e **`73/73` testes passando** em `node --test`.
* **🔔 Webhooks Temáticos & Sincronia Supabase ↔ Servidor:** 4 canais Discord configuráveis (**Pendente** e **Reprovado** no Ministério da Magia, **Aprovado** no Expresso de Hogwarts e resultado in-game do **Chapéu Seletor**) com deduplicação atômica no Supabase (`claim_application_webhook_dispatch`), polling automático e comando ministerial `/fichastatus`.
* **🎨 Identidade Visual Unificada, CAC Dual-Wing CAS & 3D Ao Vivo (`AvatarPreview`):** Criador de personagem 3D em estilo CAS 3 etapas (`hmp-characters/dist/creator.html`) com isolamento por Virtual World e teleporte diurno, seleção Hero Star responsiva (`720p`/`1080p`), WebViews CEF unificadas (`viccs-ui` Livro Portrait/HUD/Inventário Tarkov + Equipamento 3D `hmp.inventory.ui/v1` com 8 ícones PNG locais, `viccs-characters` Ficha 3D/Oficina Ollivanders rolável, `viccs-sorting`, `hmp-spawn`, `hmp-emotes` e `hmp-business`) usando `tokens.css`, `ornaments.js`, `avatar-hole.js` com máscara sólida anti-vazamento (`allowStageOverflow`) e temas reativos por Casa em Português Brasileiro.
* **🗄️ Persistência Local, Nuvem & Migração VPS:** MariaDB (`hogwartsmp`, 37 tabelas HMP + 5 tabelas `viccs_*` criadas via `MySQL.migrate`) sincronizado com o PostgreSQL do Supabase (`ACCIO_Rp`), gerenciado por **`Accio_Server_Manager.bat`**, com dump geral em [`viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql`](server/.agent/banco-de-dados/viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql) e incremental de exclusão em [`viccs_accio_hogwartsmp_character_delete_sync_20261201.sql`](server/.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql).

---

## 🖥️ Como Iniciar e Jogar Localmente (`server/` + `client/`)

1. Certifique-se de que o **XAMPP** está instalado e o **MySQL/MariaDB** pode subir na porta `3306` (o próprio gerenciador inicia automaticamente caso esteja desligado).
2. Abra o painel do servidor clicando em [`server/Accio_Server_Manager.bat`](server/Accio_Server_Manager.bat) *(terminal normal, sem precisar de Administrador)*:
   * **`[1]` Iniciar Servidor (Modo Padrão)** ou
   * **`[2]` Iniciar Servidor com SUPER ADMIN** *(gera/injeta a chave de `/admin` para liberar `noclip`, `ban`, `spells`, `inventory`, `groups`, `environment`, etc.)*.
   * Também inclui gestão de contas/cargos no banco, backup `mysqldump`, editor de `server.json`, inspeção de logs e checagem de conflito de porta.
3. Abra [`client/ArcaneMPLauncher.exe`](client/ArcaneMPLauncher.exe) (ou opção **`[4]`** no painel), acesse **Play → Direct Connect** e conecte em **`127.0.0.1:27016`**.
   > **Por que porta `27016` localmente?** No Windows, serviços como `AppleMobileDeviceProcess.exe` costumam ocupar `127.0.0.1:27015` e interceptar o download HTTP de pacotes do cliente; usar `27016` resolve o conflito. Veja mais detalhes em [`server/README.md`](server/README.md).

---

## 🧱 Resources Autorais VICCS (Fase 2 Ativa + Roadmap)

| Resource | Status | Responsabilidade |
| :--- | :--- | :--- |
| **`viccs-core`** | 🟢 **Implementado (v1.0.0)** | Identidade, `EraGate`, auditoria (`viccs_audit`), `safeImport`, `ticketBridge`, snapshot do Livro do Jogador (`getPlayerBookSnapshot`), análise de vestes e **Ponte Universal (`ecosystemBridge.js`)**. |
| **`viccs-ui`** | 🟢 **Implementado (v1.0.0)** | Design System compartilhado (`tokens.css`, `ornaments.js`, `avatar-hole.js`, emblemas, varinhas), HUD minimalista, Pergaminho, Fade, **Olho Mágico (`Alt`)**, **Livro do Jogador (`Esc`)** com Diamond Cards, Inventário Tarkov + Equipamento 3D (`hmp.inventory.ui/v1`) e **Toggle Global `F10`** do Menu Nativo. |
| **`viccs-characters`** | 🟢 **Implementado (v1.0.0)** | Perfis e varinhas (`viccs_character_profiles` v6 com rastreio de exclusão, `viccs_character_wands`), vínculo por código `ACCIO-*`, uniforme inicial/Casa via `gear.equip`, sincronia bidirecional Supabase ↔ MariaDB (criação, status e exclusão), webhooks e comando `/fichastatus`. |
| **`viccs-sorting`** | 🟢 **Implementado (v1.0.0)** | Teleporte ao Salão Principal (`FT_HW_GreatHall`), Chapéu Seletor (`viccs_sorting_sessions` v2, 12 dilemas, Hatstall `< 1.6`), opção canônica mantendo preferência do portal (`AWAITING_CHOICE`) e sync bidirecional com `hmp-houses`. |
| **`viccs-admin`** | 🟢 **Implementado (v1.0.0)** | Painel para Admins e Moderadores (`F4`, `/painel`, Livro do Jogador) com God Powers, NoClip 3D, Wall Lines, Coords + cópia, Teleport To/Me/Coords/Waypoint, aba **Teleportes** com **56 localidades especiais/isoladas** (`/tpworld`: Azkaban, Beco Diagonal `#1520949`, Gringotes, Sala Precisa, Provas e retorno a Hogwarts), Inspec e Reviver (`<id|all>`). |
| `viccs-spells`, `viccs-inventory`, `viccs-combat` | ⏳ **Fase 3 (Planejado)** | Feitiços customizados além do pack base, slots/inventário expandido, maestria gradual, cooldowns e duelos. |
| `viccs-classes`, `viccs-housecup`, `viccs-economy`, `viccs-quests` | ⏳ **Fases 3–4 (Planejado)** | Aulas acadêmicas, Taça das Casas, Galeões/Sicles/Knuts e missões narrativas. |
| `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social` | ⏳ **Fases 4–5 (Planejado)** | Clima/estações, NPCs, criaturas, habitações, poções/herbologia, social e expansão anti-cheat no `viccs-admin`. |

---

## 🌐 Plataforma Web de Pré-Registro & Admissão (`website/`)

A pasta [`website/`](website/) contém a aplicação oficial em **React 19 + Vite 6 + TypeScript + Tailwind CSS v4**:

* **Carta de Hogwarts 3D (`HogwartsLetterModal`):** Abertura tridimensional da carta de convocação ambientada nos anos 2000 (Diretor Aurelian Vale Diggory) com lacre de cera e partículas (`canvas-confetti`).
* **Estandartes 3D das Quatro Casas (`CastleBanners3D`):** Renderização WebGL em **Three.js** com simulação de tecido ao vento, mapa de relevo têxtil, recorte real em alfa na cauda em V e os emblemas oficiais das 4 Casas em proporção 1:1.
* **Criação de Personagem Padrão Hogwarts Legacy (`WhitelistFormModal`):**
  * Fluxo em 4 etapas com seletor de dormitórios (`Bruxo / Wizard` vs `Bruxa / Witch`), linhagens arcanas e validação de crônica com mínimo de **3.000 palavras** + auto-save em `localStorage`.
  * Catálogo com **11 famílias de cabos de varinhas** em PNG transparente (`public/wands/cutouts/`) e alternância visual entre **`3D Macro`** e **`Guia de Campo`**.
  * Seletores canônicos de madeira, comprimento, flexibilidade e núcleos com lore de Garrick Ollivanders.
* **Motor Dinâmico de Temas & Identidade ArcaneMP:** Troca visual via `[data-house-theme]`, ornamentos chanfrados (`ArcaneOrnaments`), emblemas oficiais em todos os cards/modais e imagem de fundo hero (`logohigh_4x.jpg`) em tela cheia com efeito sutil de profundidade por ponteiro.
* **Ficha em Pergaminho PDF (`pdfGenerator.ts`):** Renderização A4 via `html2canvas` + `jsPDF`, download local e upload automático para o bucket `character_sheets` no Supabase Storage.
* **Trilha Sonora Orquestral & SFX (`audio.ts` + `MusicPlayerWidget`):** Reprodutor com 6 faixas MP3 em `public/audio/`, crossfade contextual e SFX via Web Audio API.
* **Bilhete & Código de Embarque Anti-Spoofing (`TicketModal` + `GameSyncCodeCard`):** Distinção entre bilhete sequencial único (`#ACCIO-0001` via `ticketFormat.ts`) e geração autenticada de código exclusivo in-game (`ACCIO-XXXXXXXX`, válido por 30 min via RPC `issue_server_link_code`).
* **Cronômetro, Webhooks & Painel Ministerial (`AppleTimerModal` + `AdminPanelModal`):** Contagem regressiva e status de fichas sincronizados via `supabase_realtime`, login Discord OAuth2, configuração centralizada de webhooks em [`website/src/config/webhooks.json`](website/src/config/webhooks.json) (`discordWebhook.ts`) com deduplicação atômica no Supabase e RBAC (`user`, `student`, `mod`, `admin`, `super_admin`).

---

## 🏗️ Arquitetura Técnica

```text
┌──────────────────────────────────────────────────────────────────────┐
│                      VICCS ACCIO HL SERVER                           │
├───────────────────────┬──────────────────────────┬───────────────────┤
│  Plataforma Web       │  Accio RP Launcher       │  Servidor de Jogo │
│  React 19 + Vite 6    │  Tauri v2 + Rust + React │  ArcaneMP 1.16.1  │
│  Three.js + Tailwind  │  Sync Mods + Auto-Update │  35 Resources JS  │
├───────────────────────┴──────────────────────────┼───────────────────┤
│  Supabase Cloud (ACCIO_Rp)                       │  MariaDB (Jogo)   │
│  PostgreSQL + Auth + Storage + Realtime          │  42 tabelas       │
│  + launcher_manifest + server_join_tickets       │  via hmp-mysql    │
└──────────────────────────────────────────────────┴───────────────────┘
```

---

## 📁 Estrutura de Diretórios

```text
VICCS_Accio_HL_Server/
├── .agent/              # Cortex do Projeto (Contexto, Memória, Diretrizes, Planos e Skills)
├── client/              # (Local / .gitignore) Launcher base e cliente ArcaneMP 1.16.1
├── launcher/            # Accio RP Launcher v0.0.4.a (Tauri v2 + Rust + React 19 + NSIS)
├── scripts/             # Scripts SQL (migration_accio_rp.sql) e CDN VPS 27080 (manifest-server.mjs)
├── server/              # Servidor ArcaneMP 1.16.1 + 30 hmp-* + 5 viccs-* + Accio_Server_Manager.bat
├── supabase/            # (Reservado) Configurações locais da CLI do Supabase
└── website/             # Plataforma Web de Pré-Registro e Admissão (React + Vite + Three.js)
```

---

## 📖 Documentação & Governança

Toda a documentação técnica, memória operacional, regras de arquitetura e procedimentos residem em [`.agent/`](.agent/), [`server/README.md`](server/README.md) e [`website/README.md`](website/README.md):

* [Visão Geral & Status Atual](.agent/overview/PROJECT_STATUS.md)
* [Guia de Atualização e Sincronia do Launcher](launcher/.agent/updating/GUIA_ATUALIZACAO_E_SINCRONIA.md)
* [Plano de Arquitetura do Accio RP Launcher](.agent/implementation-plans/accio-rp-launcher-plan.md)
* [Operação do Servidor Local (`server/`)](server/README.md)
* [Arquitetura do Servidor](.agent/context/architecture.md)
* [ArcaneMP Scripting & HMP Foundations](.agent/context/arcanemp-scripting-foundations.md)
* [Stack Tecnológico](.agent/context/stack.md)
* [Schema de Banco de Dados](.agent/context/database_schema.md)
* [Script de Migração Supabase](scripts/migration_accio_rp.sql)
* [Plano da Fase 2 (Core Resources)](.agent/implementation-plans/phase-2-core-resources-plan.md)
* [Plano da Fase 2 (Rework UI/UX 3D)](.agent/implementation-plans/phase-2-ui-ux-rework-plan.md)
* [Guia de Estilo de Código](.agent/guidelines/code_style.md)
* [Diretrizes de UI/UX](.agent/guidelines/ui_ux.md)
* [Convenções de Resources](.agent/guidelines/resource_conventions.md)
* [Plano Mestre de Implementação](.agent/implementation-plans/master-plan.md)
* [Documentação do Website](website/README.md)

---

## 🔗 Repositórios & Referências

* **Monorepo do Servidor:** [https://github.com/pauloviccs/VICCS_ACCIO.git](https://github.com/pauloviccs/VICCS_ACCIO.git)
* **Repositório do Website (Subtree):** [https://github.com/pauloviccs/accio_rp_website.git](https://github.com/pauloviccs/accio_rp_website.git)
* **Framework:** [ArcaneMP](https://arcane.mp/) · [Docs ArcaneMP](https://docs.arcane.mp/) · [HMP Foundations](https://github.com/arcane-mp/foundations)

---

*VICCS Accio — Accio, Aventura!* 🪄
