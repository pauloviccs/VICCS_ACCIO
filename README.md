# 🏰 VICCS Accio — Hogwarts Legacy Roleplay Server

> Servidor de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy nos anos 2000 (pós-Batalha de Hogwarts, sob a diretoria de Aurelian Vale Diggory), rodando sobre o framework [ArcaneMP](https://arcane.mp/) (`1.64.1`) + **HMP Foundations (`v0.12.0`)**, expandido pelos módulos autorais **`viccs-*`** e integrado à plataforma web de pré-registro em **React + Supabase + Discord**.

---

## ⚡ Status Atual do Projeto

* **🚀 Accio RP Launcher (`launcher/` — `v0.0.4.a`):** Cliente desktop instalável em **Tauri v2 + Rust + React 19 + Tailwind v4** com Splash Screen dinâmica mostrando a versão atual, login unificado via Discord (`issue_server_join_ticket`), conexão 1-clique sem digitar IP, lista de personagens filtrada **apenas para fichas aprovadas e não deletadas** (`Realtime` + foco + pós-jogo + polling `20s`), verificação SHA-256 de 64 caracteres para o runtime **ArcaneMP `1.16.2` (`FW 44.2.0`)** e mods CurseForge (`#1520949` em `Documents/Hogwarts Legacy/Mods/87986` + `library.json`) direto pela **VPS (`45.146.81.41:27080`)**, manifesto espelhado no Supabase (`accio_settings.launcher_manifest`), auto-updater e logs diagnósticos (`9/9` testes Rust em `cargo test` + `tsc --noEmit` limpo + instalador NSIS Windows x64 `Accio.RP.Launcher_0.0.4_x64-setup.exe`).
* **🌐 Plataforma Web (`website/`):** Sincronizada com [`accio_rp_website.git`](https://github.com/pauloviccs/accio_rp_website.git) (subtree `4f1703d`), com 16 componentes React responsivos, Three.js, PDF, áudio, Realtime, exclusão de personagens no modal do jogador (`ValidationModal`) e Painel Ministerial (`AdminPanelModal`), resolução dinâmica de Casa e webhooks temáticos via [`website/src/config/webhooks.json`](website/src/config/webhooks.json).
* **🧙 Servidor de Jogo (`server/` — `40` Resources Ativos · Pacote `1.64.1.0.0.6n`):** Operacional em `27016` com **`40` resources JS** (`30` módulos **HMP Foundations v0.12.0** `hmp-*` + **`10` resources autorais**: `viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`, `viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`, `viccs-zones`), mod CurseForge `#1520949` (`"mods": ["1520949"]` e senha `"159159"` em [`server/server.json`](server/server.json)), **`53` arquivos de dados/config** em [`server/data/`](server/data/) (`viccs-locations.json`, `viccs-creator-wardrobe.json`, `viccs-economy.json`, `viccs-notifications.json`, `viccs-spells-balance.json`, `viccs-seating.json`, `viccs-ui.json`, `viccs-zones.json`, etc.) e **`168/168` testes aprovados** em `node --test` (pacote cumulativo atual em [`.agent/vps/updates/1.64.1.0.0.6n/`](.agent/vps/updates/1.64.1.0.0.6n/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6n.md)).
* **🎙️ Voice Chat por Proximidade, Painel `F4` (`user_roles` & Feitiços) e Controles Imersivos:** Sincronia real Supabase `user_roles` ↔ `hmp-core` (`roleBridge`), gestão de **cargos em tempo real** e **modal de ensino/remoção de feitiços** (outros jogadores ou self) no Painel Staff `F4`, **Voice Chat integrado à HUD** (`F3` alterna `Sussurro 6m` / `Normal 25m` / `Grito 60m`, `V` push-to-talk, `F8` mute, medalhão reativo ao microfone e indicador em `Nametags`), `F10` exclusivo Staff, **Olho Mágico (`Alt` hold) + Sentar/Deitar direcional em móveis HL** (`Alt+F` com camas centradas no colchão, cadeiras no piso + `AnimStart` e saída imediata com `Espaço`), `Esc` Livro + Editor Visual de HUD, ritual centralizado **"Sair e Fechar o Jogo"** (`ui/logout`), `M` Mapa com ocultamento total da HUD, `K` Grimório completo dos **39 feitiços com 41 ícones PNG** + VFX/SFX de falha sem mana, `I` Inventário e `F6` Termos.
* **🔔 Webhooks Temáticos, Spawn Resiliente & Persistência Exata (`MariaDB` ↔ `Supabase`):** 4 canais Discord configuráveis (**Pendente**, **Reprovado**, **Aprovado** e **Chapéu Seletor**) com deduplicação atômica (`claim_application_webhook_dispatch`), proteção contra erro `DestinationTeleport status 4` no login (`MapCapture` pausado durante transição + retry em `hmp-spawn`), Criador **Vestes** modular + roda HSV `#RRGGBB`, persistência explícita de gear/slots vazios (`playerGearChanged`, `allowAllEmpty`, limpeza de `Overcoat`/`Coat`/`Back` fantasma + recuperação pós-spawn), MariaDB (`hogwartsmp`, **`48` tabelas em `31` migrations**) gerenciado por **`Accio_Server_Manager.bat`** e dumps SQL em `server/.agent/banco-de-dados/`.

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

## 🧱 Resources Autorais VICCS (`10` Ativos + Roadmap)

| Resource | Status | Responsabilidade |
| :--- | :--- | :--- |
| **`viccs-core`** | 🟢 **Implementado (v1.0.0)** | Identidade, `EraGate`, **`roleBridge` (`user_roles` Supabase ↔ `hmp-core`)**, auditoria (`viccs_audit`), `safeImport`, `ticketBridge`, snapshot do Livro do Jogador (`getPlayerBookSnapshot`), análise de vestes e **Ponte Universal (`ecosystemBridge.js`)**. |
| **`viccs-ui`** | 🟢 **Implementado (v1.0.0)** | Design System compartilhado (`tokens.css`, `ornaments.js`, `avatar-hole.js`, 41 ícones de feitiços PNG + SVG HL), HUD 60fps + **Voice Chat por proximidade integrado (`voice.js`, `F3`/`V`/`F8`, `Nametags`)** + **Editor Visual (`viccs_hud_layouts`)**, minimapa ilustrado estilo HL (`minimapStyle: "illustrated"` + pausa durante `hmp-spawn:transition`), **Ritual centralizado "Sair e Fechar o Jogo" (`ui/logout`)**, Pergaminho, Fade, **Olho Mágico (`Alt`) + Sentar/Deitar 3D corrigido (`seating.js` + `viccs-seating.json` + saída `Espaço`)**, **Livro (`Esc`)**, ocultamento completo no Mapa (`M`), Inventário 3D e **`F10` Staff**. |
| **`viccs-characters`** | 🟢 **Implementado (v1.0.0)** | Perfis e varinhas (`viccs_character_profiles` v6, `viccs_character_wands` v7 canônica vs. in-game), **Vestes** modular (`viccs-creator-wardrobe.json`), roda HSV `#RRGGBB`, **persistência explícita dos 6 slots (incluindo slots vazios via `playerGearChanged` / `allowAllEmpty`), filtro contra `Overcoat`/`Coat`/`Back` fantasma e recuperação pós-spawn / `hmp:spawn:failed`**, vínculo `ACCIO-*`, sync Supabase ↔ MariaDB, webhooks e `/fichastatus`. |
| **`viccs-sorting`** | 🟢 **Implementado (v1.0.0)** | Teleporte ao Salão Principal (`FT_HW_GreatHall`), Chapéu Seletor (`viccs_sorting_sessions` v2, 12 dilemas, Hatstall `< 1.6`, `autoStartOnOnboarding: false` opt-in), opção canônica mantendo preferência do portal (`AWAITING_CHOICE`) e sync bidirecional com `hmp-houses`. |
| **`viccs-admin`** | 🟢 **Implementado (v1.0.0)** | Painel Staff (`F4` / `/painel`): **gestão de cargos em tempo real + re-sync Supabase**, **modal de ensinar/revogar feitiços (outros/self)**, botão exclusivo **Menu Nativo (`F10`)**, God Powers, NoClip 3D, Wall Lines, Coords + **Copiar Todas**, Tab **Teleportes** com **56 localidades especiais/isoladas** (`/tpworld`), botão **Testar Varinha**, Inspec e Reviver (`<id | all>`). |
| **`viccs-economy`** | 🟢 **Implementado (v1.0.0)** | Política econômica central (`viccs-economy.json`), ajuste realista de Galeões iniciais e sincronia em tempo real Gringotts ↔ Lojas. |
| **`viccs-needs`** | 🟢 **Implementado (v1.0.0)** | Vitais de fome, sede, mana (`tryDrainMana`, pausa de regeneração durante channeling e `manaExact`) persistidos (`viccs_character_needs`), consumo e atualização com ícones na HUD. |
| **`viccs-quests`** | 🟢 **Implementado (v1.0.0)** | Termos de Uso em tela cheia (`viccs_character_terms`, `F6`), Carta de instruções, jornada inicial Q1→Q3 (palco isolado no Olivaras + minigame numerado HL `ui/wand` + cutscene 2 estágios `16:9` + Gringotts + Chave de Portal → Hogsmeade + vassoura *Aparadora da Lua*), card de recompensa clicável, banners épicos + VFX/SFX configurados em `viccs-notifications.json`. |
| **`viccs-spells`** | 🟢 **Implementado (v1.0.0)** | **Catálogo completo dos 39 feitiços** (`hmp-spells.json` + [`viccs-spells-balance.json`](server/data/viccs-spells-balance.json)) com ícones, dano/cura/dissipação, **Grimório (`K`) + slots `1..5`**, **falha/fizzle animada (`VFX`+`SFX`) ao conjurar sem mana**, dreno contínuo (`Lumos`), política `nonverbal` (`hmp-audio`) e API de ensino/revogação via `F4` persistida em `viccs_character_spells` / `viccs_character_spell_slots`. |
| **`viccs-zones`** | 🟢 **Implementado (v1.0.0)** | **PolyZone Studio (`/poly`, `/polynodes` e botão exclusivo `super_admin` no `F4`)**: zonas `PolyZone`/`BoxZone`/`SphereZone`, `SpatialHashGrid`, **Voo Noclip 3D** sem painel cobrindo a área, **Preview 3D** near-plane, **Inspetor de Nodes Procedurais In-Game**, catálogo das **39 entidades HL (`hmp-npcs`)** + **Blueprints oficiais de recursos (`BP_Moonstone_*`, `BP_Horklump`, etc.)**, trace real de terreno com filtro anti-copa e banner cinematográfico centralizado. |
| `viccs-inventory`, `viccs-classes`, `viccs-combat` | ⏳ **Fase 3+ (Planejado)** | Expansão de inventário além da ponte `hmp-inventory`, aulas acadêmicas, Taça das Casas e duelos avançados. |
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
│  React 19 + Vite 6    │  Tauri v2 + Rust + React │  ArcaneMP 1.64.1  │
│  Three.js + Tailwind  │  Sync Mods + Auto-Update │  40 Resources JS  │
├───────────────────────┴──────────────────────────┼───────────────────┤
│  Supabase Cloud (ACCIO_Rp)                       │  MariaDB (Jogo)   │
│  PostgreSQL + Auth + Storage + Realtime + Roles  │  49 tabelas       │
│  + launcher_manifest + server_join_tickets       │  via hmp-mysql    │
└──────────────────────────────────────────────────┴───────────────────┘
```

---

## 📁 Estrutura de Diretórios

```text
VICCS_Accio_HL_Server/
├── .agent/              # Cortex do Projeto (Contexto, Memória, Diretrizes, Planos, Deploy e Skills)
├── client/              # (Local / .gitignore) Launcher base e cliente ArcaneMP 1.64.1
├── launcher/            # Accio RP Launcher v0.0.4.a (Tauri v2 + Rust + React 19 + NSIS)
├── scripts/             # Scripts SQL (migration_accio_rp.sql), CDN VPS 27080 (manifest-server.mjs) e bandeja (ManifestTray.ps1 / IniciarTray.vbs)
├── server/              # Servidor ArcaneMP 1.64.1 + 30 hmp-* + 10 viccs-* + 53 configs/dados + Accio_Server_Manager.bat
├── supabase/            # (Reservado) Configurações locais da CLI do Supabase
└── website/             # Plataforma Web de Pré-Registro e Admissão (React + Vite + Three.js)
```

---

## 📖 Documentação & Governança

Toda a documentação técnica, memória operacional, regras de arquitetura e procedimentos residem em [`.agent/`](.agent/), [`server/README.md`](server/README.md) e [`website/README.md`](website/README.md):

* [Visão Geral & Status Atual](.agent/overview/PROJECT_STATUS.md)
* [Deploy Cumulativo Atual (`1.64.1.0.0.6h`)](.agent/vps/updates/1.64.1.0.0.6h/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6h.md)
* [Guia Completo de Configurações, Comandos e Atalhos](.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md)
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
