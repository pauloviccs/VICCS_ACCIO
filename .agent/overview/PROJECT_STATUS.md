# Project Overview

## Project Name
VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)

## Description
Servidor de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy nos anos 2000 (pós-Batalha de Hogwarts, sob a diretoria de Aurelian Vale Diggory), operando sobre o framework **ArcaneMP `1.15.1`** (`Framework 44.1.1`) com **HMP Foundations `v0.12.0`** (30 módulos `hmp-*`), 4 resources autorais **VICCS** da Fase 2 (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`) e banco **MariaDB** (`hogwartsmp`), integrado em tempo real à plataforma web em **React 19 + Vite 6 + TypeScript** (`website/`) conectada ao **Supabase (`ACCIO_Rp`)** e aos **4 webhooks oficiais no Discord**.

## Tech Stack
- Languages: JavaScript (Node.js server, V8 client e WebViews CEF), TypeScript (`~5.7.2` no `website/`), HTML5, CSS3, SQL (PostgreSQL 17 / MariaDB `10.4.32`), PowerShell / Batch
- Frameworks: ArcaneMP `1.15.1` (`b8ce055`, MafiaHub Framework `44.1.1`), HMP Foundations `v0.12.0` (30 módulos `hmp-*`), Ecossistema VICCS (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`), React 19, Vite 6, Tailwind CSS v4, Three.js
- Tools: `Accio_Server_Manager.bat` (`server-manager.ps1` / `start-server.ps1`), `node --test` (`42` testes unitários/DOM/VM em `viccs-*/test/service.test.js`), `node --check` (`34` arquivos `.js` em `viccs-*`), validação JSON (`42` arquivos entre `viccs-*` e `server/data/`), `tsc --noEmit` / Vite build (`website/`), Git / GitHub (`VICCS_ACCIO.git` + subtree `accio_rp_website.git` via `git push-website`)
- Services: XAMPP **MariaDB `10.4.32`** (`127.0.0.1:3306`, schema `hogwartsmp` com 37 tabelas HMP + 5 tabelas `viccs_*`), **Supabase Cloud** (`ACCIO_Rp`, ref `siwjyavftankitbdagzo`, PostgreSQL 17.12, Auth Discord OAuth2, Storage `character_sheets`, Realtime WebSockets, `server_join_tickets` / `server_link_codes` + RPCs `issue_server_link_code`, `claim_application_webhook_dispatch`, `release_application_webhook_dispatch`, `list_pending_status_webhooks`), **Discord API** (OAuth2 + 4 Webhooks temáticos via `hmp-webhooks` e `website/src/config/webhooks.json`)

## Folder Structure
```text
VICCS_Accio_HL_Server/
├── .agent/                               # Cortex do Projeto (Contexto, Memória, Diretrizes, Planos e Skills)
│   ├── assets/                           # Referências de UI, emblemas, IDV_Logo, PSD e websites_ref
│   ├── context/                          # architecture.md, stack.md, database_schema.md, arcanemp-scripting-foundations.md
│   ├── global-rules/                     # rules.md
│   ├── guidelines/                       # code_style.md, resource_conventions.md, ui_ux.md
│   ├── implementation-plans/             # master-plan.md, phase-2-core-resources-plan.md, hogwarts-letter-and-clean-discord-plan.md, website-preregistration-plan.md
│   ├── memory/                           # active_task.md, changelog.md, todos.md
│   ├── overview/                         # PROJECT_STATUS.md
│   └── skills/                           # 20 skills permanentes (SOPs ArcaneMP, GDD, Sorting Hat, UI/Motion e Varinhas)
├── client/                               # (Local / .gitignore) Launcher, DLL e logs do cliente ArcaneMP 1.15.1
├── scripts/
│   └── migration_accio_rp.sql            # Script DDL/DML oficial do Supabase ACCIO_Rp (tabelas, RLS, Realtime, RPCs)
├── server/                               # Servidor dedicado ArcaneMP 1.15.1 + 34 resources JS ativos
│   ├── .agent/                           # GDD, spec do Chapéu Seletor, regras imersivas, referências e logs locais
│   ├── .packages/                        # Pacotes compilados .fwpak/.chunks gerados no boot
│   ├── data/                             # 34 arquivos (.json/.example.json): hmp-*, viccs-*.example.json e configs ativas locais
│   ├── logs/                             # Logs de execução (hogwarts-mp.log)
│   ├── resources/
│   │   ├── hmp-*                         # 30 resources HMP Foundations v0.12.0 (traduzidos PT-BR + WebViews unificadas)
│   │   ├── viccs-core/                   # Fundação, EraGate, audit, ticketBridge, safeImport, ecosystemBridge e Book snapshot
│   │   ├── viccs-ui/                     # Tokens CSS, ornaments.js, Olho Mágico (Alt), Livro do Jogador (Esc), Pergaminho, Fade e Audio Guard
│   │   ├── viccs-characters/             # Perfis, 11 varinhas, ponte Supabase/MariaDB, webhooks status/sorting, /fichastatus e Ficha CEF
│   │   └── viccs-sorting/                # Teleporte ao Salão Principal (FT_HW_GreatHall) e Chapéu Seletor com escolha canônica do portal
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
1. **Servidor Local ArcaneMP `1.15.1` + 34 Resources JS (`server/` + `client/`):**
   - Operacional em `0.0.0.0:27016` com `30` módulos `hmp-*` + `4` módulos `viccs-*`, banco `hogwartsmp` (MariaDB `10.4.32`) e configs ativas locais em `server/data/viccs-core.json`, `server/data/viccs-characters.json` e `server/data/hmp-webhooks.json`.
2. **Ecossistema VICCS — Fase 2 (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`):**
   - **`viccs-core`:** Config em camadas, `EraGate` (anos 2000), `viccs_audit`, `ticketBridge` (códigos únicos `ACCIO-XXXXXXXX` válidos por 30 min sem colisões com `#ACCIO-000X`), **Ponte Universal (`ecosystemBridge.js`)** com `sendWebhookSafe` corrigido para 2 argumentos, `getPlayerBookSnapshot`, `summarizeRobesInventory` e serviço `'reapply-robes'`.
   - **`viccs-ui`:** Kit visual (`tokens.css`, `ornaments.js`), Pergaminho, Fade, Audio Guard anti-loop, **Olho Mágico (`Alt`)** não-bloqueante com revalidação server-side e **Livro do Jogador (`Esc`, bypass `F10`)**.
   - **`viccs-characters`:** Perfis (`viccs_character_profiles` migrations `v1`–`v5`, incluindo `application_status`, `reviewed_by`, `reviewer_notes`), 11 varinhas, gate obrigatório por código de personagem com preservação em cancelamento, sincronia bidirecional de Casas (`viccs:sorting:completed` e `hmp:houses:changed` <-> Supabase `sorted_house`), monitor periódico de status Supabase <-> MariaDB (`syncApplicationStatusesAndWebhooks`), notificações ao jogador online, comando admin `/fichastatus` e **4 Webhooks temáticos** (`hmp-webhooks` + fallback HTTP direto).
   - **`viccs-sorting`:** Motor *Fail-Proof* em `viccs_sorting_sessions` (migrations `v1` e `v2` íntegras), teleporte ao Salão Principal (`FT_HW_GreatHall`), integração com `preferred_house` do portal web (`AWAITING_CHOICE` permitindo aceitar o resultado do teste ou manter a escolha prévia do portal), Hatstall (`< 1.6`) e disparo oficial do webhook do **Chapéu Seletor** em `viccs:sorting:completed`.
3. **Webhooks Temáticos & Comunicação Supabase <-> Servidor (`website/` + `server/` + Supabase):**
   - **Pendente (`Ministério da Magia`)**, **Aprovado (`Expresso de Hogwarts`)**, **Reprovado (`Ministério da Magia`)** e **Chapéu Seletor (`Salão Principal`)**, com configuração centralizada em `website/src/config/webhooks.json`, `server/data/hmp-webhooks.json` e `server/data/viccs-characters.json`, além de deduplicação atômica no Supabase via `claim_application_webhook_dispatch`.
4. **Plataforma Web Responsiva & Realtime (`website/` — `accio_rp_website.git`):**
   - 16 componentes React responsivos (`GameSyncCodeCard.tsx`, scroll interno com cantoneiras SVG fixas em `<ArcaneFrame scrollable>`), Carta 3D, estandartes Three.js, formulário 4 etapas, 11 varinhas, PDF pergaminho, cronômetro Realtime, OAuth2 Discord, subscrições Realtime em `character_applications` e resolução unificada de Casa (`houseResolution.ts`).

## Work in Progress / Known Gaps
- **Sessão Ao Vivo Validada (`server/.agent/logs/9.log` · 28/11/2026 09:41–09:49):**
  - Boot completo com `34/34` resources ativos (zero erros de startup após correção `viccs-sorting:1`/`v2`), `[hmp-webhooks] enabled=true, configured destinations=4`, vínculo via código `ACCIO-EA9B1EDD` (`char #8`), FastTravel para o Salão Principal, seleção final para `Hufflepuff`, sincronização `sorted_house=hufflepuff` no Supabase e disparo via `hmp-webhooks` confirmados em log.
  - Pequeno warning nativo observado no log (`Dropping client event 'hmp-progression:field-guide-save': malformed JSON payload`) sem impacto nos resources `viccs-*`, além de micro-spikes pontuais de tick (`126–135 ms`) em operações iniciais de rede/webhook.
- **Pendências no Repositório Monorepo Raiz (`VICCS_ACCIO.git`):**
  - As alterações do `website/` já foram comitadas (`8cb277c`) e publicadas em `accio_rp_website.git` (`8a7d311`), restando apenas a atualização posterior de `website/README.md`, as alterações de `server/`, `scripts/` e `.agent/`, e o arquivo local não rastreado `server.zip` na raiz.
- **Fases 3 a 6 & Segurança Avançada (Planejadas):**
  - Resources de gameplay e mundo (`viccs-spells`, `viccs-inventory`, `viccs-economy`, `viccs-combat`, `viccs-classes`, `viccs-quests`, `viccs-world`, `viccs-npc`, `viccs-beasts`, `viccs-housing`, `viccs-crafting`, `viccs-social`, `viccs-admin`), eventual migração dos webhooks públicos do frontend para Edge Function (`supabase/`), endurecimento final de RLS, MariaDB `10.6+`/MySQL `8.x` e `server-token`/`package-secret` para abertura pública.

## Next Steps
1. Decidir se deseja comitar as alterações de `server/`, `scripts/` e `.agent/` no monorepo raiz (`VICCS_ACCIO.git`) — mantendo `server.zip` e `server/data/*.json` fora do commit.
2. Publicar a atualização de `website/README.md` em `accio_rp_website.git` caso queira manter o subtree web 100% sincronizado.
3. Avançar para o planejamento e implementação da **Fase 3** (`viccs-houses` expandido e `viccs-spells`) integrados ao Livro do Jogador (`Esc`) e Olho Mágico (`Alt`).
