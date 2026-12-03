# TODO List — VICCS Accio HL Server

## Fase 0 — Biblioteca de Contexto & Governança ✅

- [x] Criar `.agent/context/architecture.md`
- [x] Criar `.agent/context/stack.md`
- [x] Criar `.agent/context/database_schema.md`
- [x] Criar `.agent/guidelines/code_style.md`
- [x] Criar `.agent/guidelines/ui_ux.md`
- [x] Criar `.agent/guidelines/resource_conventions.md`
- [x] Criar skills de desenvolvimento (`wand-asset-artisan.md` + SOPs Arcane MP + 4 skills do GDD/Chapéu Seletor + `visual-consistency-and-magic-motion.md`)
- [x] Atualizar `ui_ux.md` e `create-ui-panel.md` com o padrão visual `website/` + ArcaneMP + HL native assets (`Web.createView`/`callEvent`)
- [x] Mapear APIs reais dos 30 módulos HMP Foundations `v0.12.0` e regras de ecossistema em `.agent/context/arcanemp-scripting-foundations.md`
- [x] Criar planos de implementação (`master-plan.md` e `phase-2-core-resources-plan.md`)
- [x] Criar e sincronizar `.agent/overview/PROJECT_STATUS.md`

## Plataforma Web & Pré-Registro (Entregue Antecipadamente) ✅

- [x] Scaffolding do projeto web com Vite 6, React 19, TypeScript e Tailwind CSS v4 (`website/`)
- [x] Modal interativo da Carta de Hogwarts abrindo em perspectiva 3D na primeira visita (`HogwartsLetterModal`)
- [x] Autenticação OAuth2 via Discord associada ao pré-registro oficial
- [x] Estandartes 3D das Quatro Casas com WebGL Three.js e física de tecido (`CastleBanners3D`)
- [x] Criação de personagem em 4 etapas no padrão de Hogwarts Legacy (`WhitelistFormModal`)
- [x] 11 famílias canônicas de cabos de varinhas recortadas em PNG transparente (`public/wands/cutouts/`)
- [x] Pedestal cinematográfico de inspeção com modos `3D Macro` e `Guia de Campo`
- [x] Seletores canônicos de Garrick Ollivanders (madeira, núcleos, comprimento e flexibilidade)
- [x] Motor universal de cores e temas dinâmicos das 4 Casas (`data-house-theme`)
- [x] Cronômetro Apple responsivo com roleta animada sincronizado via Realtime (`AppleTimerModal`)
- [x] Engine de áudio com SFX procedurais (Web Audio API) e player MP3 de 6 faixas (`MusicPlayerWidget`)
- [x] Gerador de pergaminho oficial de admissão em PDF (`jsPDF` + `html2canvas`) e upload em `character_sheets`
- [x] Webhook Discord com Rich Embed diagramado formatado para cada nova submissão (`discordWebhook.ts`)
- [x] Migração oficial do banco de dados Supabase no projeto `ACCIO_Rp` (`siwjyavftankitbdagzo`) via `scripts/migration_accio_rp.sql`
- [x] Controle de acesso RBAC (`user`, `student`, `mod`, `admin`, `super_admin`) e Painel Ministerial (`AdminPanelModal`)
- [x] Auditoria e sincronização completa de documentação (`README.md`, `website/README.md`, `.agent/`)

## Fase 1 — Setup do Servidor Arcane MP ✅ (Ambiente Local Operacional)

- [x] Instalar Arcane MP Server (`1.15.1` / Framework `44.1.1`) no diretório `server/` e launcher em `client/`
- [x] Configurar `server.json` (porta `27016` UDP/TCP local para evitar conflito com Apple Devices em `27015`, `maxplayers: 32`)
- [x] Configurar banco MariaDB local (`hogwartsmp` via `hmp-mysql` + usuário dedicado)
- [x] Instalar HMP Foundations `v0.12.0` (30 resources `hmp-*`) e validar carregamento + migrations (37 tabelas)
- [x] Criar painel gerenciador `Accio_Server_Manager.bat` com opções de Super Admin, backup e logs
- [x] Testar inicialização local e conexão do cliente no servidor
- [ ] Configurar Supabase CLI local (`supabase/`) se necessário para edge functions/migrations
- [ ] Endurecer políticas RLS do Supabase e atualizar banco para MySQL 8.x / MariaDB 10.6+ antes da abertura pública em larga escala

## Fase 2 — Core Resources, Ponte Universal, Visual & PT-BR ✅ (Concluída & Validada Ao Vivo)

- [x] Desenvolver `viccs-core` (identidade, `EraGate`, `ticketBridge`, auditoria, `safeImport` e eventos compartilhados)
- [x] Desenvolver `viccs-ui` (kit visual `tokens.css`, `ornaments.js`, Pergaminho, Fade, Olho Mágico `Alt`, Livro do Jogador `Esc` e sincronia de tema por casa)
- [x] Desenvolver `viccs-characters` (perfis, 11 famílias de varinhas, ponte Supabase e pré-preenchimento do criador)
- [x] Desenvolver `viccs-sorting` (motor do Chapéu Seletor com 12 dilemas, Hatstall `< 1.6`, persistência `viccs_sorting_sessions` e integração `hmp-houses`)
- [x] Construir Ponte Universal do Ecossistema (`viccs-core/server/ecosystemBridge.js`) conectando os 30 `hmp-*` e 5 `viccs-*`
- [x] Aplicar design system `viccs-ui` / ArcaneMP nas 7 WebViews CEF do `hmp-*` (`hmp-ui`, `hmp-spawn`, `hmp-characters`, `creator.js`, `hmp-inventory`, `hmp-emotes`, `hmp-business`)
- [x] Localizar 100% das interfaces, scripts `hmp-*` (`server.js` / `client.js`) e dados/catálogos de `server/data/` para PT-BR
- [x] Implementar trava anti-loop de áudio pós-Chapéu Seletor (`resolveAudioCue` one-shot + `stopPlayerAudio` em `viccs-ui`)
- [x] Implementar fluxo automático contínuo pós-spawn (`Fade` → `viccs-sorting` → `Fade` → Ficha/Varinha → Olho Mágico `Alt`)
- [x] Implementar ponte segura anti-spoofing Site ↔ Jogo (`server_join_tickets`, `server_link_codes`, RPC `issue_server_link_code`, `TicketModal.tsx`, `ticketBridge.js`, `idx_viccs_profiles_app_unique` e sync `sorted_*`)
- [x] Configurar `server/data/viccs-core.json`, `server/data/viccs-characters.json` e `server/data/hmp-webhooks.json` + aplicar todas as migrations em `scripts/migration_accio_rp.sql` no `ACCIO_Rp`
- [x] Implementar webhooks temáticos deduplicados (Pendente, Aprovado, Reprovado e Chapéu Seletor) + sincronia Supabase ↔ Servidor (`application_status`, `/fichastatus`)
- [x] Integrar escolha prévia de Casa do portal no Chapéu Seletor (`AWAITING_CHOICE`), sincronia bidirecional de Casas e responsividade/cantoneiras fixas no `website/`
- [x] Validar ao vivo no servidor ArcaneMP (`server/.agent/logs/9.log`): boot `34/34` resources, vínculo `ACCIO-*`, Chapéu Seletor -> `Hufflepuff`, sync Supabase e disparo via `hmp-webhooks`
- [x] Gerar e validar dump SQL da Fase 2 para VPS/HeidiSQL (`server/.agent/banco-de-dados/viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql` — 42 tabelas, 25 migrations) e sincronizar monorepo (`9b319bf`) + subtree web (`f4ad0f5`)
- [x] Desenvolver `viccs-admin` (Painel Admin/Moderação com God Powers, NoClip, Wall Lines, Coords + copiar, Teleport To/Me/Coords/Mapa, Inspecionar Inventário, Reviver Jogador e Reviver Todos + necessidades)
- [x] Executar Rework UI/UX completo da Fase 2 (`v0.4.3`: HUD minimalista, Livro `Esc` com Diamond Cards + `AvatarPreview` 3D, Inventário Tarkov + Equipamento 3D `hmp.inventory.ui/v1`, Criador Vanilla JS, Ficha 3D + Varinhas e Câmera Orbital no Chapéu Seletor)
- [x] Expandir aba **Teleportes** do F4 (`56` localidades com Azkaban, Beco Diagonal, Gringotes, Sala Precisa, Provas/Masmorras e retorno a Hogwarts via `/tpworld`), corrigir `options.yaw` sem `position`, estabilizar subníveis `.utoc`, configurar/instalar mod CurseForge `#1520949` e corrigir toggle global `F10` do Menu Nativo em todas as UIs
- [ ] Validar em teste ao vivo na VPS (`45.146.81.41:27016`) os teleports especiais (`Azkaban`, `Beco Diagonal #1520949`, `Sala Precisa`, `Relíquias`, `Loja Assombrada`) e o toggle `F10` após atualizar `server.json` (`"mods": ["1520949"]`) e os resources na VPS
- [ ] Concluir subida definitiva em produção na VPS (usuário MySQL `hogwartsmp` com `GRANT ALL PRIVILEGES`, importação do dump `.sql`, firewall `27016` TCP+UDP e conferência de `server/server.json`)

## Accio RP Launcher (`v0.0.4.a`), ArcaneMP `1.16.1` & Exclusão Sincronizada ✅

- [x] Planejar arquitetura Tauri v2 + Rust + React 19 (`.agent/implementation-plans/accio-rp-launcher-plan.md`) e estruturar `launcher/`
- [x] Gerar ícones e assets oficiais a partir de `.agent/assets/IDV_Logo/logohigh_4x.jpg` (`launcher/scripts/generate-icons.py`)
- [x] Criar gerador de manifesto `launcher/scripts/generate-manifest.mjs` (`npm run manifest`), `scripts/manifest-server.mjs` (porta `27080`) e publicar `launcher_manifest` em `public.accio_settings` (Supabase + `scripts/migration_accio_rp.sql`)
- [x] Implementar login Discord OAuth2 unificado (`auth_loopback.rs`), RPC `issue_server_join_ticket` no Supabase e auto-claim no `viccs-characters`
- [x] Implementar sincronização automática de mods CurseForge (`#1520949` + `library.json` BOM), `customPaks`, runtime ArcaneMP `1.16.1` (`44.1.6`), limpeza `.fwpak`, auto-updater (`updater.rs`) e logs datados (`logger.rs` -> `9/9` testes Rust)
- [x] Remover dependência de GitHub Releases (`githubRepo: ""`) e centralizar downloads em VPS (`45.146.81.41:27080`) + fallback Supabase + guia `GUIA_ATUALIZACAO_E_SINCRONIA.md`
- [x] Implementar sincronização bidirecional completa de **exclusão de personagens** entre ArcaneMP/MariaDB (`viccs_character_profiles` v6, `viccs-characters`, `viccs-sorting`), Supabase (`character_delete_sync_20261201`), Website (`ValidationModal`/`AdminPanelModal`/`GameSyncCodeCard`, push `4f1703d`) e SQL incremental + geral (`73/73` testes `node --test`)
- [x] Lançar **Accio RP Launcher `v0.0.4.a`** (`Accio.RP.Launcher_0.0.4_x64-setup.exe`), restringindo seleção e Play apenas a personagens **aprovados e não deletados** (Realtime + foco + pós-jogo + polling `20s`), atualizar Splash Screen dinâmica e sincronizar `launcher_manifest` no Supabase + manifestos locais
- [x] Atualizar `stack.md`, `database_schema.md`, `master-plan.md`, `launcher/README.md`, `server/README.md`, `PROJECT_STATUS.md`, `memory/*` e `README.md` com o estado verificado em `2026-12-02`
- [x] Atualizar manifestos, seed SQL, pacote `arcanemp-client-1.16.2.zip`, `hmp-loot.json` e montar pacote de deploy VPS em `.agent/vps/updates/1.62.1/` para o ArcaneMP `1.16.2` (`FW 44.2.0`)
- [x] Criar scripts auxiliares de bandeja Windows para o servidor de manifesto (`scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`) e sincronizar documentação/memória completa do projeto
- [ ] Subir na VPS os binários/manifesto de `.agent/vps/updates/1.62.1/` (`launcher/` + `ArcaneMP 1.16.2`), `Accio.RP.Launcher_0.0.4_x64-setup.exe`, atualizar `accio_settings.launcher_manifest` no Supabase (com `39` resources) e rodar `viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` se o banco da VPS vier do dump `0.4.0`
- [ ] Corrigir avisos do log da VPS (`hmp-pvp` em `viccs-admin/package.json`, `hmp-loot.json` / job `pippins` e `package-secret` em `server.json`)
- [x] Atualizar overview/memória e fazer commit + push da branch `main` para `origin` (`VICCS_ACCIO.git`)

## Fase 3 — Sistemas Iniciais de Gameplay (Entregues `viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`) 🔄

- [x] `viccs-economy` (política econômica configurável `server/data/viccs-economy.json`, ajuste inicial de Galeões e sincronia Gringotts ↔ Lojas)
- [x] `viccs-needs` (fome, sede, energia e bem-estar em `viccs_character_needs` + barra HUD com ícones SVG)
- [x] `viccs-quests` (Termos de Uso em tela cheia, Carta no inventário, jornada inicial Q1→Q3 no Beco Diagonal/Gringotts, Olivaras cutscene fixa, Chave de Portal → Hogsmeade, vassoura inicial *Aparadora da Lua*, card de recompensa clicável, banners épicos + VFX/SFX oficiais)
- [x] `viccs-spells` (magias básicas, barra rápida de 5 slots em HUD/atributos `K` e persistência `viccs_character_spells` / `viccs_character_spell_slots`)
- [x] **Patches Cumulativos `1.62.1.0.0.5b` → `1.62.1.0.0.5k`:** criador de Vestes sem presets + bloqueio de casas/status zero (`viccs-creator-wardrobe.json`), coordenadas reais do Beco Diagonal (`viccs-locations.json`) + botão `Copiar Todas` no F4, Olho Mágico hold-`ALT` mantendo HUD sem prompt duplicado, Mapa `M` liberando `ESC` e ocultando HUD, ícones PNG estilo Hogwarts Legacy para itens/ações HUD, minimapa clareado, spawn automático na última posição de logout (`hmp-spawn`), Editor Visual de HUD (`viccs_hud_layouts` + `Web.focusView(hudView, false)` ao salvar), notificações `hmp-ui` sutis `top-left` com SFX por severidade (`viccs-notifications.json`) e `114/114` testes `node --test` aprovados.
- [x] **Patches Cumulativos `1.62.1.0.0.5l` → `1.62.1.0.0.5m` (Rework Olivaras HL, Separação Canônica v7 & Staff Test F4):** palco isolado em `interactions.ollivandersStage` (Virtual World `20000+id` + `setVisibleFor` + retorno suave ao ponto de origem), minigame 3 etapas `ui/wand/*` com grade numerada estilo Criador (`01..N` cobrindo todos os `1.034` modelos nativos), câmera calibrada para Horizontal FOV `16:9` (modos `Corpo Inteiro`, `Foco na Varinha` em mão direita, `Erguer Varinha` e cutscene em 2 estágios sem cortar cabeça/axila), persistência separada canônica vs. in-game (`viccs_character_wands` v7 + spawn auto-apply), botão **Testar Varinha** (`admin.quests.testWand`) no Painel F4 e `120/120` testes `node --test` aprovados.
- [ ] `viccs-combat` (PvP e PvE com duelos formais)
- [ ] `viccs-classes` (aulas acadêmicas, matérias e pontuação das Casas)
- [ ] `viccs-inventory` (inventário expandido além da ponte `hmp-inventory` + `viccs-ui`)
- [ ] Extrair `.agent/vps/updates/1.62.1.0.0.5m/server.zip` na VPS e validar em jogo Olivaras (`F4 > Testar Varinha` + Quest 2), Editor de HUD e botão **Continuar**

## Fase 4 — Mundo e Imersão ⏳

- [ ] `viccs-world` (clima dinâmico, ciclo dia/noite, estações)
- [ ] `viccs-npc` (NPCs com inteligência, schedules e diálogos)
- [ ] `viccs-beasts` (criaturas mágicas e vivários)
- [ ] `viccs-housing` (acomodações comunais e casas de jogadores)
- [ ] `viccs-crafting` (herbologia e caldeirões de poções)
- [ ] `viccs-social` (chat RP por proximidade, emotes e correio coruja)

## Fase 5 — Administração e Integração Plataforma ⏳

- [x] `viccs-admin` — Painel Administrativo e de Moderação in-game (entregue antecipadamente na Fase 2)
- [ ] `viccs-admin` — Heurísticas anti-cheat server-side (anti-speedhack/teleporte não-autorizado) e auditoria econômica
- [ ] Mover Webhook URL do Discord (`constants.ts`) para Supabase Edge Function / variável server-side segura

## Fase 6 — Polish e Launch ⏳

- [ ] Testes de carga e stress testing
- [ ] Balanceamento geral de feitiços e economia
- [ ] Beta fechado para pioneiros pré-registrados
- [ ] Lançamento público oficial

## Imersão, Controles & Fluxo Pós-Spawn Fase 2 (Concluído em 2026-11-27) ✅

- [x] Governança imersiva (`Alt` vs `Esc` e 6 perguntas) propagada para Fases 2 a 6 em `.agent/`
- [x] `viccs-core`: snapshot do Livro do Jogador, análise de vestes (`summarizeRobesInventory`) e serviços `'book'` / `'reapply-robes'`
- [x] `viccs-ui`: `Alt` Olho Mágico (`handler(physicalKey, state)`, `alt`/`lalt`/`ralt` com debounce e revalidação server-side)
- [x] `viccs-ui`: `Esc` Livro do Jogador (`injectFrameCorners` corrigido em `book/app.js`, pré-aquecimento no `worldReady`, `Game.setPauseMenuEnabled(false)` e bypass `F10`)
- [x] `viccs-characters`: `applyUnaffiliatedOnJoin` (`Outfit_001_Basic` + `Back_001_Basic` antes da Seleção), separação `inventory.patch` (`give`) + `gear.equip` (`variation`) e `PlayerManager.getById`
- [x] `viccs-sorting`: correção `PlayerManager.getById`, teleporte automático para o Salão Principal (`FT_HW_GreatHall` via `player.fastTravel` + fallback) e início automático do Chapéu Seletor pós-criação
- [x] Validação automatizada completa pós-edição (`31/31` testes `node --test`, `node --check` em todos os `.js` e JSONs válidos)
- [x] Teste funcional in-game ao vivo no ArcaneMP local (`127.0.0.1:27016`) — validado em `server/.agent/logs/9.log`
- [ ] Fase 3 (`viccs-houses` — Sala Comunal, Quadro de Pontos e Eventos de Casa integrados ao `book.registerPageProvider` e `eye.registerTargetProvider`)
