# TODO List — VICCS Accio HL Server

## Leva Atual — Waves `14h` → `14s` & Launcher `v0.0.11.a`/`v0.0.12.a` (`2027-01-02`)

- [x] **Housing Sala Precisa (`14o`, `9d06313`):** `Sanctuary` (`13` locks nativos, `viccs_house_sanctuary_{layouts,history}`, `viccs_house_expansion_ops`, debounce `2s`), expansões/viveiros negociáveis em Galeões e `97/97` + `34/34` pass
- [x] **Peso, Drops `190s`, Morte Drop, HUD Casa, Polyzone Cor/Hogwarts, Anel de Voz & PvP HUD (`14p`, `323b50c`):** `162/162` + `34/34` pass
- [x] **Inventário & Equipamentos Server-Authoritative + UI/UX Premium (`14q`, `02b3833`):** pós-condição obrigatória `GEAR_APPLY_NOT_CONFIRMED`, cancelamento de checkpoints `restoringGeneration`, `8` PNGs raw `UI_T_Empty_*.png`, DnD/comparação/chimes/60fps (`75/75` pass)
- [x] **Pilar Visível, Anel `F3`, Lock Polyzone, Retorno/Portas/Blips Housing & Dashboard `Moradias` (`14r`, `daa3099`):** `158/158` + `36/36` pass
- [x] **Aba `Atualizar ArcaneMP` + 6 Mods & `mod_sync.rs` (`14s`, `58cf4cd`):** `arcanempEngine.mjs`, `mods-registry` `16/16`, `Stand Up Straight`, `ForgeFx` (`15` VFX) + `ImperioCurseColors`, `Director Cam`, `First Person`, chips `Vanilla`/`Mods`, `latestUpdatedFile` + prioridade (`44/44` Dashboard, `54/54` Core/Spells, `5/5` Rust)
- [x] **Launcher `v0.0.11.a` Rework Visual (`d7c4c2f`):** Frentes A–D, QA fixes, verificação visual `1360×768` e `1920×1080`, `22/22` Rust + `4/4` TS
- [x] **Launcher `v0.0.12.a` (`bcdefa1`, LIVE):** `LAUNCHER_DISPLAY_VERSION` derivado de `Cargo.toml`, fix `os error 32` (`sync_all` + `drop(out)` + retry), logos SVG oficiais (`Manual de Marca e Logos`), toast bordô/ouro (`23/23` Rust + `4/4` TS, LIVE em Supabase `latest.json` e VPS `:27080`)
- [ ] Confirmar cliente `0.0.11 → 0.0.12.a` sem novo prompt de atualização após reiniciar
- [ ] Aceite em jogo (`1360×768` e `1920×1080`) da wave `14s` (`ArcaneMP` tab, `Director Cam`, `First Person`, `Vanilla`/`Mods`, `ForgeFx`, `ImperioCurseColors`)
- [ ] Capturar portas/lotes reais das `7` vilas em `viccs-housing-villages.json` via `/housingpin` ou Dashboard `Moradias`

## Leva Anterior — Waves `14d` → `14g` (Housing, ArcaneMP `1.21.0`/`1.21.1`, 7 Vilas, NPC Creator & Blips — `2027-01-01`)

- [x] **Housing Instanciado (`14d`, `3ba9621d`):** `viccs-housing` (`VW = 30000 + houseId`, 3 tiers `60/120/220`, `388` props + `4` Marcenaria `ls_*`, `16` PNGs raw HL, loja NPC Hogsmeade, anti-P2W, `7` tabelas `viccs_house*`, `4` referências Nano Banana)
- [x] **ArcaneMP `v1.21.0` (`14e`, `0a38e71` + `7fe7a77`):** `download-origin-secret`, `viccs-voice` `1.21.0`, `0/32` billboards, `/test1210`, fix `requiredFiles[].sha256` & `48` resources no manifest do launcher
- [x] **ArcaneMP `v1.21.1` (`14f`, `563b88e`):** compatibilidade Epic Games, migration **`v9`** (`wand_look_json`), `wand-look.js` (guarda Elder Wand), fix `player.wand.equipped()` em `viccs-lifeskills`, `/testwand1211`, e `viccs-housing/config/balance.manifest.json` (`13º` manifesto no Dashboard, hot-reload `5s`)
- [x] **7 Vilas, NPC Creator & Blips Mapa/Minimapa (`14g`, `1c71512`):** `villages.default.json` + `data/viccs-housing-villages.json` (`hogsmeade_hub` verificado, `7` vilas/`27` lotes `pending_capture`), fix merge por `id` de `housing_shop`/`housing_broker`, `map-blips.js` + `worldmap-bridge.js` + `8` chaves `map.*` no Dashboard, correções críticas de QA (`readHubNpcs`, `normalizeHub`, `behaviorId`, `commands.js` em `hmp-lib.command.createRouter` + `isStaff` assíncrono), **`54/54`** testes + **`18/18`** Dashboard + `START_SERVER_OK`
- [ ] Subir `arcanemp-client-1.21.1.zip` e `server_1.21.1.0.0.14g.zip` na VPS (`45.146.81.41`), preservando `server/server.json` (`16` IDs CurseForge, `server-token`), segredos, `overrides/` e eventuais capturas de `viccs-housing-villages.json`
- [ ] Trocar `:27080/manifest.json` por `manifest.v1.21.1.prepared.json` **sem BOM** e virar `public.accio_settings.launcher_manifest` no Supabase somente após HTTP `200` + SHA-256 (`90150bfb…` / `9c50a860…`)
- [ ] Aceite em jogo (`1360x768` e `1920x1080`): Epic Games, `/test1210`, `/testwand1211`, Housing (comprar/decorar/salvar/relogar/visita), `2` blips do Hub Hogsmeade (`0` vilas falsas), `housing_shop`/`housing_broker` no Criador de NPC, `/moradia`/`/decorar`/`/lojamoveis`, hot-reload `map.*` e captura das `7` vilas + `27` lotes via **`/housingpin <villageId> [lotId]`**

## Leva Anterior — Waves `12q` → `14c` (Gringottes, Mercado Global, Criador, Radial `F6`, `412` Props & HUD — `2027-01-01`)

- [x] Life Skills & HUD (`12q`–`12t`): árvores na base `Alt+F` até `10,5 m`, `Shapes from/to`, relógio vivo, mana na coleta com estorno, PT-BR `Corte de Madeira`, sinergia talentos/XP/economia, spawn Overland no criador, drops atômicos e guarda de Transformation (`bfc04c7`, `9c07cd0`, `097af9f`, `834a0fb`)
- [x] Chronix-Accio HUD (`12u`–`12v`): barra de XP, remoção do `F10` nativo, mapa medieval + blips em papel, ícones HL no Builder, `ESC` Gringottes/HUD, aba Launcher no admin do site + `LauncherSection.tsx` / `launcherEngine.mjs` no dashboard (`bfcf239`, `2500ae3`, `fe86555`)
- [x] **Gringottes (`12w`–`12y`):** cofre vinculado ao personagem (Ragnok, `viccs_gringottes_{accounts,items,ops}`), transferência atômica 2 fases, degraus `20`/`40`/`60` + expansão por Cristais, listener CEF + watchdog, chave `soulbound` `gringottes_vault_key` (`UI_T_Quest_KeyOfAdmittance.png`), ações `gringottes_vault`/`gringottes_issue_key`, `backpackItems` reais e brasão `ACCIO_4Colors_RBG.svg` (`6e00fe6`, `7b7eef2`, `5773b49`)
- [x] **Mercado Global (`12z`):** escrow, order book, price discovery, taxa `5%` em Galeões, Cristais bloqueados, `viccs_market_{listings,deliveries,trades,ops}`, ação NPC `market_open` e enriquecimento visual no cofre (`5b0908e`)
- [x] **Criador, Mods & Director Cam (`13a`–`13f`):** `mods-registry.default.json` (`16` mods ativos no `server.json`), taxonomia nativa, swatches honestos (`.is-indexed`), interior iluminado `FT_HW_HospitalWing`, colisão sempre ativa (fim `MOVE_Falling`), Director Cam `F4` (`ESC` + `hideHud`) e normalização cross-map em `hmp-spawn` (`29fa499` → `2d356bb`)
- [x] **Menu Radial Admin `F6` & `412` Props (`14a`–`14b`):** `13` ações alinhadas servidor⇄UI, RBAC (`open-polyzone` só `super_admin`), invisível a jogadores (`admin.radial.denied`), `ESC` 1 nível por vez, favoritos por `characterId`, `13` ícones raw HL, catálogo completo `412` props (`145` ícones), hardening `builderAccess` (`scrypt` + `timingSafeEqual` + `VICCS_BUILDER_PASSCODES`), mod `#12` (`1868403` `unresolved`), `diagon-alley` alinhado e `hogsmeade-station` `z: -84839.85` (`a222d79`, `d439c5e`)
- [x] **Anchor `enabled: false` & HUD Overlap (`14c` + `1740e0d`):** `exitCreatorBackdrop()` desligando `creatorAnchorTimer` (zero rubberband), `#hud-compass-marker-pill` fora dos graus, `.hud-minimap-region` sem overflow, pacote `server_1.20.3.0.0.14c.zip` auditado (`CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`), rollback `pre_14c` e docs Gringottes (`85a126b`, `1740e0d`)
- [x] Sincronização completa do Cortex/memória (`98` tabelas MariaDB, `123` `*.test.js`, `2.107` arquivos `viccs-ui/ui/`, `18/18` dashboard `npm test`, `7/7` `sync-news-content.mjs --check`)
- [ ] Subir `server_1.20.3.0.0.14c.zip` na VPS (`45.146.81.41`), preservando `server/server.json` (`16` IDs CurseForge), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json` e `overrides/`, e trocar `:27080/manifest.json` por `manifest.v1.20.3.prepared.json` **sem BOM**
- [ ] Configurar `builderAccess.passcodeHashes` (`scrypt`) ou `VICCS_BUILDER_PASSCODES` na VPS se desejar PIN global do Build Mode
- [ ] Virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.14c` somente após boot limpo, tabelas `viccs_gringottes_*`/`viccs_market_*` criadas, HTTP `200` e SHA-256 (`088fb9aa…`) conferido
- [ ] Aceite em jogo (`1360x768` e `1920x1080`): sair do criador sem rubberband, bússola/minimapa sem overlap, radial `F6`, `412` props no Build Editor, Gringottes + Mercado Global (`market_open`), `diagon-alley` e `hogsmeade-station` (streaming timeout `20005 ms`)
- [ ] Opcional: obter `fileId`/`sha256` do mod `#12` (`1868403`), revisar potencial conflito `F6` vs `viccs-quests.reopenTermsKey`, incluir `launcher-upload.test.mjs` / `lifeskills-12s-balance.test.mjs` no `npm test` do dashboard e avaliar novo zip do `web_accio_adminDashboard` pós-`12m`

## Leva Anterior — Life Skills, AutoSeason, Colecionáveis & `1.20.3.0.0.12p` (`2026-12-31`)

- [x] Combate/loot/notificações IDV/dano flutuante/escala proporcional e desmaio seguro (`1d02275`, `3ee066e`)
- [x] Catálogo único **`viccs-items`** (`priority 21`), seção Itens no dashboard e proxy `/api/item-assets` para `fw://` (`ed39525`, `ced5c59`)
- [x] **`viccs-lifeskills`** (`priority 32`, 3 cadeias, 13 estações, 12 nós estáticos, 35 receitas, 4 tabelas `viccs_lifeskill_*`), rework `ESC` sem avatar, levelup animado, anti-flicker, SFX suave e PTT `Mouse 4` (`6933aa6`, `9091f3b`, `6e35c5f`, `f7bd3a6`)
- [x] **AutoSeason server-authoritative** (`viccs-core/server/calendarService.js`, 19 exports), relógio estilo Don't Starve (`seasonClock`) e `CalendarSection.tsx` no dashboard (`b837ee0`)
- [x] Gathering real, ritual imediato `Alt+F`, prompts diegéticos, modal `Aguarde` GPU (`hmp-ui/dist/index.html`) e Relógio no Editor de HUD (`0edb22f`)
- [x] **Guia de Colecionáveis** no Livro (`viccs-collectibles`, `priority 54`, 5 categorias incl. `field_guide` Revelio/Accio, 14 desafios, busca anti-spoiler, silhuetas e celebração `variant-collectible`) (`599562f`)
- [x] Scanner procedural vivo (`ensureStarted` idempotente + `[procedural-diag]` imediato + `hmp-audio` declarado), `collectiblesView` em `viccs-ui/server/service.js:660`, Pedra da Lua em rota única `Alt+F` e dedup Olho Mágico (`1be4336` — **`1.20.3.0.0.12p`**, `ALL_12P_CHECKS_PASSED`)
- [x] Virada do Supabase `public.accio_settings.launcher_manifest` para `1.20.3.0.0.12o` (sem BOM, `47` recursos)
- [ ] Extrair `server_1.20.3.0.0.12p.zip` na VPS (`45.146.81.41`), deixando substituir `hmp-loot.json` e `viccs-zones.json` (preservando `server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e `overrides/`), e trocar `:27080/manifest.json` por `manifest.v1.20.3.prepared.json` **sem BOM**
- [ ] Virar `public.accio_settings.launcher_manifest` para `1.20.3.0.0.12p` após servidor online, HTTP 200 e SHA-256 conferido (rollback `pre_12p` salvo)
- [ ] Retestar em jogo e coletar log pós-`12p` (`[procedural-diag]`, coleta `Alt+F`, Guia de Colecionáveis, Pedra da Lua rota única e Olho Mágico sem texto duplicado)
- [ ] Opcional: corrigir a asserção pré-existente `viccs-spells/test/service.test.js:510` (`playedSounds.includes('close')`)

## Leva Anterior — ArcaneMP `1.20.3`, Progressão, Painel Web, Desmaio, PvP, Loadouts, Glifo & Launcher `0.0.10.a` (`2026-12-30`)

- [x] Migração ArcaneMP `v1.20.3` / Framework `46.1.0` com limites explícitos `max-script-*` e `LOCAL_HMP_PATCHES.md` (`30ea10f`)
- [x] `viccs-collectibles`, `viccs-talents` (60 pontos, `T`), `balance.manifest.json` e `web_accio_adminDashboard/` com hot-reload `5s`, RBAC, rate limit, CSP/HSTS, conflitos 3 vias e restart programado (`c6849f9`, `7325431`)
- [x] Desmaio (`downedService.js` + `ui/downed/`), PvP global (`viccs-zones`), `camera-controller.js`, `keybind-service.js` (`F7`), loadouts I–IV persistentes (`v2`/`v3`), `Nox` por voz, glifo diegético de mob (pool `12` nós GPU, `<=25m`) e minigame gerenciável com reativação automática das `18` lições (`fb07b9b`, `b8cea12`, `eeaf5c1`)
- [x] Cargos escolares e profissões no `F4` + export `professions` em `viccs-classes` (`d88a30d`)
- [x] Recompensas de XP configuráveis em diálogos e quests (`49cd8c5`, `viccs-xp.example.json`)
- [x] Brasão neutro de Hogwarts (`seals/hogwarts-crest.png`) para personagens `Sem Casa` + `logs64-fixes.test.js` (`b1b4104`)
- [x] Launcher **`v0.0.10.a` (`0.0.10`)** assinado e LIVE + **Enviar log do cliente** (`client_log.rs`, `submit-client-log` v2 com Vault `0.3.2`) (`2207b87`, `fc79be6`, `79dd48d`)
- [x] Pacote cumulativo **`1.20.3.0.0.12e`** compilado/auditado (`2.592` entradas, `225.892.834` B, SHA-256 `b4de151e…`; rollback: `12d`; `548/548` servidor, `14/14` painel, `14/14` TS)
- [ ] Subir `server_1.20.3.0.0.12e.zip` na VPS (`45.146.81.41`), validar `45/45` resources + `:27090/health` + migration `v3` + `18` lições e só então virar manifesto/latest/Supabase para `1.20.3` / `46.1.0`
- [ ] Reteste em jogo da `12e`: desmaio nos 3 caminhos, loadouts I–IV após relog, glifo em mobs nativos/procedurais e minigame do professor
- [ ] Ajuste opcional de UX no glifo de mob (`+130cm` acima da cabeça e `32–36px`)

## Leva Anterior — Hub, `viccs-classes`, Sorting em Fila, Quests Admin & Crosshair (`2026-12-29`)

- [x] Hub do menu de pausa sobre o Livro do Jogador (`140e799`, `viccs-ui:4`)
- [x] Fixes `logs/62`: Grimório no Livro, overflow modal `K`, badges radial `TAB 4–8`, compartimento seguro PT-BR e imagens/nomes Equipamento 3D (`e5ecc53`)
- [x] Ciclo escolar completo (`viccs-classes` `priority 52`, `xpService.js`, minigame 39 feitiços) + boot fix `Imports.get` (`7f337da`, `0a8027c`)
- [x] Cerimônia do Chapéu Seletor em fila (`viccs-sorting:3`, `b858fbb`)
- [x] Fixes `logs/65`: capability `admin.school.manage` e aba Blips do Mapa (`34dcfaf`)
- [x] Painel de Gestão de Quests da equipe (`viccs-quests:2`, `0a17d05`)
- [x] Painel do Professor abrindo pelo Hub (`490e15f`) + `18` aulas do programa editáveis com `INSERT IGNORE` (`7330e55`)
- [x] Crosshair personalizável (`viccs-ui:5`, `3a0f7db`), visível ao mirar (`7330e55`) e âncora central fixa `#xh-anchor` fora de `#hud-root` (`e3adf04`)
- [x] Pacote cumulativo **`1.20.1.0.0.11i`** compilado/auditado *(superseded por `1.20.3.0.0.12e`)*
- [x] Commit isolado do lote `logs/64` + adendo de XP (`d88a30d`, `49cd8c5`, `b1b4104`)

## Leva Anterior — Voz Aprendida, Radial `TAB`, `logs/61` & ArcaneMP `1.20.1` (`2026-12-27`)

- [x] `10e`: Conjuração/calibração por voz para qualquer dos 18 feitiços aprendidos (`not_learned`, `equipped`/`slot`)
- [x] `10f`: Menu radial no `TAB` integrado por contratos (`viccs_radial_bindings` v3, validado em `logs/61`)
- [x] `10g`: Layout do inventário sem ícone sobre peso/quantidade (`1×1`..`4×1`, `1024×768` sem overflow), radial sem `controls.acquire`, SFX único discreto por categoria com alternância e cooldown `450 ms` (`396/396` testes verdes)
- [x] ArcaneMP `1.20.1`: binários locais confirmados (`client/.mafiahub/build-manifest.json` em `1.20.1` / `c4c93b1`), `arcanemp-client-1.20.1.zip` e `launcher/manifest.json` oficial gerados/auditados e commitados em `origin/main` (`97311ac`; sem rebuild do launcher; `latest.json` preservado em `0.0.9`)
- [x] Regra permanente de assets HL originais registrada em `.agent/global-rules/rules.md`, `.agent/guidelines/ui_ux.md` e `.agent/implementation-plans/assets-hl/contexto-assets-hl.md` (`C:\Ferramentas\FModel\Output\Exports\Phoenix\Content`)
- [ ] Autorizar eventual rebuild do zip `10g` já incluindo `ArcaneMPServer.exe` `1.20.1`, upload CDN (`:27080`) e deploy na VPS (mantendo `10f`/`10a` e `arcanemp-client-1.20.0.zip` para rollback)
- [ ] Reteste dirigido em jogo (`1.20.1`): grade do inventário nas 3 resoluções, `TAB` radial + `WASD` (`Web.focusView`), SFX por categoria (`450 ms`), voz fora dos slots e handshake `1.20.0 ↔ 1.20.1`
- [ ] Reconciliar subtree `website/` (`accio_rp_website.git` vs split local) na próxima alteração web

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
- [x] Endurecer políticas RLS do Supabase (`harden_rls_and_join_ticket_gate` aplicada no `ACCIO_Rp`)
- [ ] Atualizar banco para MySQL 8.x / MariaDB 10.6+ antes da abertura pública em larga escala (se aplicável na VPS)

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

## Fase 3 — PolyZone Studio (`viccs-zones`), Voo Noclip & Polish CEF (`1.64.1.0.0.6i` → `1.64.1.0.0.6n`) ✅

- [x] Implementar `viccs-zones` (`SpatialHashGrid`, `PolyZone`/`BoxZone`/`SphereZone`, banner cinematográfico, modificadores PvP/voo/magias e motor procedural)
- [x] Integrar `/poly` + `/polynodes` + botão exclusivo **`Polyzone`** (`super_admin`) no Painel `F4` (`viccs-admin`) + senha `••••••` em `server.json`
- [x] Substituir popups `<select>` brancos do CEF OSR pelo componente escuro `ViccsOrnaments.enhanceSelects()` em todas as interfaces (`viccs-ui`, `viccs-zones`, `viccs-admin`)
- [x] Implementar **Voo Noclip 3D** no `/poly`, **Preview 3D** crash-safe com near-plane clipping e **Visualizador In-Game de Nodes Procedurais**
- [x] Corrigir Blueprints oficiais de recursos (`BP_Moonstone_*`, `BP_Horklump`, etc.), IDs `<= 64` chars, aterramento real no terreno com filtro anti-copa e centralização do banner + barra de voo
- [x] *(Superseded por `1.82.2.0.0.8f`)* Extrair `.agent/vps/updates/1.64.1.0.0.6n/server.zip` na VPS e validar em jogo (`/poly`, Noclip, Nodes no terreno, banner e dropdowns)
- [x] Atualizar manifestos, seed SQL, pacote `arcanemp-client-1.16.2.zip`, `hmp-loot.json` e montar pacote de deploy VPS em `.agent/vps/updates/1.62.1/` para o ArcaneMP `1.16.2` (`FW 44.2.0`)
- [x] Criar scripts auxiliares de bandeja Windows para o servidor de manifesto (`scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`) e sincronizar documentação/memória completa do projeto
- [x] *(Superseded por `1.82.2.0.0.8f` / `0.0.7.a` e `launcher-updates`)* Subir na VPS os binários/manifesto de `.agent/vps/updates/1.62.1/` (`launcher/` + `ArcaneMP 1.16.2`), `Accio.RP.Launcher_0.0.4_x64-setup.exe`, atualizar `accio_settings.launcher_manifest` no Supabase (com `39` resources) e rodar `viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` se o banco da VPS vier do dump `0.4.0`
- [x] **Corrigir avisos de dependências/manifestos (`hmp-pvp` em `viccs-admin/package.json`, `hmp-interact` em `viccs-ui/package.json`, `locations` em `viccs-core/package.json`) e ajustar `hmp-loot.json`** (`5o`); pendente apenas conferência de `package-secret` em `server.json` e job `pippins` se necessário na VPS
- [x] *(Concluído — `origin/main` sincronizado até `22ab45d`)* Subir alterações locais (`1.62.1.0.0.5n` → `1.64.1.0.0.6h`, `.agent/tutorials/` e documentação sincronizada) com commit + push da branch `main` para `origin` (`VICCS_ACCIO.git`)

## Fase 3 — Sistemas Iniciais de Gameplay (Entregues `viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`) 🔄

- [x] `viccs-economy` (política econômica configurável `server/data/viccs-economy.json`, ajuste inicial de Galeões e sincronia Gringotts ↔ Lojas)
- [x] `viccs-needs` (fome, sede, energia e bem-estar em `viccs_character_needs` + barra HUD com ícones SVG)
- [x] `viccs-quests` (Termos de Uso em tela cheia, Carta no inventário, jornada inicial Q1→Q3 no Beco Diagonal/Gringotts, Olivaras cutscene fixa, Chave de Portal → Hogsmeade, vassoura inicial *Aparadora da Lua*, card de recompensa clicável, banners épicos + VFX/SFX oficiais)
- [x] `viccs-spells` (magias básicas, barra rápida de 5 slots em HUD/atributos `K` e persistência `viccs_character_spells` / `viccs_character_spell_slots`)
- [x] **Patches Cumulativos `1.62.1.0.0.5b` → `1.62.1.0.0.5k`:** criador de Vestes sem presets + bloqueio de casas/status zero (`viccs-creator-wardrobe.json`), coordenadas reais do Beco Diagonal (`viccs-locations.json`) + botão `Copiar Todas` no F4, Olho Mágico hold-`ALT` mantendo HUD sem prompt duplicado, Mapa `M` liberando `ESC` e ocultando HUD, ícones PNG estilo Hogwarts Legacy para itens/ações HUD, minimapa clareado, spawn automático na última posição de logout (`hmp-spawn`), Editor Visual de HUD (`viccs_hud_layouts` + `Web.focusView(hudView, false)` ao salvar), notificações `hmp-ui` sutis `top-left` com SFX por severidade (`viccs-notifications.json`) e `114/114` testes `node --test` aprovados.
- [x] **Patches Cumulativos `1.62.1.0.0.5l` → `1.62.1.0.0.5m` (Rework Olivaras HL, Separação Canônica v7 & Staff Test F4):** palco isolado em `interactions.ollivandersStage` (Virtual World `20000+id` + `setVisibleFor` + retorno suave ao ponto de origem), minigame 3 etapas `ui/wand/*` com grade numerada estilo Criador (`01..N` cobrindo todos os `1.034` modelos nativos), câmera calibrada para Horizontal FOV `16:9` (modos `Corpo Inteiro`, `Foco na Varinha` em mão direita, `Erguer Varinha` e cutscene em 2 estágios sem cortar cabeça/axila), persistência separada canônica vs. in-game (`viccs_character_wands` v7 + spawn auto-apply), botão **Testar Varinha** (`admin.quests.testWand`) no Painel F4 e `120/120` testes `node --test` aprovados.
- [x] **Patches Cumulativos `1.62.1.0.0.5n` → `1.62.1.0.0.5p` (Fine-tunings Fase 2, Color Wheel `#RRGGBB`, Ritual de Logout, Minimapa & Retorno Exato no Relog):** persistência exata dos 6 slots de gear/look no relog (`viccs-characters` + `hmp-characters`), política de fala `nonverbal` nos feitiços (`viccs-spells` + `hmp-audio`), roda de cores HSV `#RRGGBB` no Criador CEF (Cabelo, Olhos, Sobrancelhas, Barba + botão `Cabelo`), proteção do minimapa contra clarões de magia (`minimapSpellSuppressMs` + grade `24x24` + opção `useNativeMinimap`), ocultação individual por widget no Editor de HUD, ritual diegético **"Sair e Fechar o Jogo"** (`viccs-ui/ui/logout/*` com sentar/levantar ao relogar), retorno garantido ao ponto exato de log-off (`hmp-spawn` preservando `areaId`/`map` + `viccs-sorting` `autoStartOnOnboarding: false`), correções gerais de `logs/19`, guia `.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md` e **`130/130` testes `node --test` aprovados**.
- [x] **Patch `1.62.1.0.0.5q` (Correções `logs/20`, Hot-Fix Coat/Capa Fantasma, Dreno Contínuo de Mana, Cooldown Toggle, Config Meta & HUD Mágica HL):** corrigido `player.gear.equipped()` como método em `viccs-characters` e `hmp-characters` + limpeza segura de `Back` fantasma/erro `GEAR_SLOT_EMPTY` e `hmp-loot.json` para ArcaneMP `1.16.0+`; criado `server/data/viccs-spells-balance.json` (`.example.json` + `balance.default.json`); implementados consumo/dreno contínuo de mana (`tryDrainMana`, `setManaRegenPaused`, auto-desativação em `forceStop`), cooldown iniciando ao desativar feitiços toggle (`Lumos`), sincronização nativa (`Spells.loadout`/`cast`/`cooldowns`) e animações mágicas a 60fps na HUD (varredura radial `conic-gradient`, `.draining`, aura arcana, `-X/s`, `.no-mana` e `.cd-ready-burst`) com **`134/134` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6a` (ArcaneMP `1.64.1`, Logs `21` & Hot-Fix Definitivo Coat / "Sobretudo reforçado (Comum)"):** corrigido crash `GEAR_SLOTS is not defined` na importação de `viccs-characters/server/handlers.js`; alinhado `HMP_LOOK_KEY = 'look'` à chave real de aparência do `hmp-characters`; implementada limpeza `sanitizeLookGearWithSnapshot` + filtragem de `look.gear` em `onAppearanceChanged`; adicionados `unequip('Back')` incondicional + timer tardio de confirmação (`1200ms`) + `"unaffiliatedBackItemId": ""`; limpo `lootables: []` em `server/data/hmp-loot.json` e atualizada regra de versionamento `1.64.1.*` em `rules.md` com **`135/135` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6b` (Notificações Cooldown `Lumos` + `F10` Exclusivo Staff & Painel `F4`):** normalizados caminhos Unreal (`/Game/.../Spells/Lumos/...` → `Lumos`) em `viccs-spells/server/service.js`, adicionada deduplicação `1200ms` e quebra de linha `overflow-wrap: anywhere` nos toasts `hmp-ui`; removido `F10`/Menu Nativo do Livro `[ESC]` e ocultado na HUD comum, restringindo `F10`/`viccs:ui:nativeMenu:toggle` à Staff (`viccs-ui/server/main.js` + `client/main.js`) e adicionando botão **Abrir Menu Nativo (`F10`)** no Painel `F4` (`viccs-admin`) com **`138/138` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6c` (HUD: Cooldown Sem Loop, Ocultação Total no Mapa `M` & Minimapa Ilustrado HL):** eliminado loop infinito pós-cooldown em `viccs-ui/ui/hud/app.js` + `viccs-ui/client/main.js` + `viccs-spells`; corrigido reaparecimento prematuro da HUD em `tryOpenNativeWorldMap()` (`2600ms` grace + confirmação `nativeMapConfirmedOpen` + `Minimap.state`); criado renderizador cartográfico ilustrado (`#hud-minimap-art` / `hud.minimapStyle: "illustrated"`) substituindo filtros super saturados com **`142/142` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6d` (Sistema de Sentar & Deitar via Olho Mágico `Alt` + `F`):** criado catálogo central `server/data/viccs-seating.json` (+ `.example.json` + `seating.default.json`) cobrindo `10` categorias, todos os `PropTypeIDs` (`bed`, `studydesk`, `chair1p`, `bench2*`, `couch*`, `stooltall`, `stairssit*`, `wallsit`, `groundsit`) e malhas `SM_*` do jogo com animações `enter`/`loop`/`exit` verificadas em `hmp-emotes`; integrado scanner `LevelObjects.seats()`/`objects()`/`World.lineTrace`, âncoras direcionais (`LocalPlayer.anchor`/`releaseAnchor`) e controle de ocupação `SeatingOccupancyTracker` em `viccs-ui` com **`144/144` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6e` (Voice Chat por Proximidade, Cargos em Tempo Real no `F4` & Sync `user_roles`):** criado [`viccs-core/server/roleBridge.js`](server/resources/viccs-core/server/roleBridge.js) sincronizando `public.user_roles` ↔ `hmp-core`; adicionada troca de cargo ao vivo com hierarquia na aba Jogadores do `F4` (`viccs-admin`); criado controlador [`viccs-ui/server/voice.js`](server/resources/viccs-ui/server/voice.js) conectado ao `Voice` nativo do ArcaneMP (`Sussurro 6m` / `Normal 25m` / `Grito 60m`, `F3`/`V`/`F8`, medalhão animado na HUD, indicador em `Nametags` e mute automático ao cair) com **`148/148` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6f` (Modal F4 de Feitiços, Falha Sem Mana & Contador Mágico no Log-Off):** implementado modal mágico no `F4` para ensinar/revogar feitiços de qualquer jogador (incluindo self) persistindo em `viccs_character_spells`; adicionados `Spells.fizzle()` + VFX/SFX de falha ao tentar conjurar sem mana (`viccs-spells`); redesenhado overlay centralizado com astrolábio SVG em `viccs-ui/ui/logout/*` corrigindo `callEvent('ready')` com **`151/151` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6g` (Expansão Sentar + `Espaço`, Correção Grimório `K` & 39 Feitiços/41 Ícones Completos):** ampliado catálogo `viccs-seating.json` (`70+` `propTypes` / `60+` modelos HL), `LevelObjects.near` + probing direcional e cancelamento imediato com `Espaço`; corrigido `Input.showCursor` e payload único de `Events.emitServer` no Grimório `K` + slots `1..5`; baixados/gerados `41` ícones `.png` (`server/resources/viccs-ui/ui/assets/hl/spells/`) e sincronizados todos os `39` feitiços (VFX, SFX, dano/cura/dissipação) em `hmp-spells.json` + `viccs-spells-balance.json` com **`155/155` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6h` (Hotfix `logs/22`: Teleporte/Spawn, Persistência de Roupas/Sobretudo & Alturas/Posições de Sentar/Deitar):** pausado `MapCapture` e `restorePlayerInput()` durante `hmp-spawn:transition` + adicionadas retentativas e fallback em `hmp-spawn/dist/server.js` contra `DestinationTeleport status 4`; adicionados `playerGearChanged` (`allowAllEmpty`), `appearanceOverrides`, filtro de `Overcoat`/`Coat`/`Back` em `look.gear`, settle em ondas (`1200/3200/6500ms`) e recuperação em `hmp:spawn:failed` em `viccs-characters`; corrigidos piso real (`roomFloorZ`), altura segura de colchão (`mattressZ` em camas centralizadas), cadeiras no piso + `AnimStart`, exclusão de `wall`/`stairs`/`ground`/malhas gigantes e fallback de saída para `preSitFloorPos` com **`157/157` testes `node --test` aprovados**.
- [x] **Patch `1.64.1.0.0.6o` (`viccs-builder`: Build Mode 3D com Gizmo, NPC Studio com Animações em Loop & Diálogos Server-Authoritative + Modal `F4`):** criado resource completo `viccs-builder` (`412` props HL verificados, Gizmo 3D crash-safe em canvas 2D via `Camera.capture()`, Voo Noclip, NPCs `Character.create` + `hmp-npcs`, agendador `500 ms` de animações em loop sobre `10.750+` clipes de `hmp-emotes`, árvore de diálogos com condições/recompensas atômicas + rollback e `once`/`cooldown` em MariaDB, streaming espacial `BuilderSpatialIndex` + `WorldStreamer`, e botão `Build Mode` no Painel `F4` via `admin.builder.manage`) com **`175/175` testes `node --test` aprovados** e pacote `.agent/vps/updates/1.64.1.0.0.6o/server.zip`.
- [x] **Patch `1.64.1.0.0.6p` (Gate de Senha 4 Dígitos `"••••••"` & Lista de Requerimentos Super Admin no `F4`):** liberado card **`Build Mode`** no `F4` para toda a staff (`admin.panel`), adicionado modal mágico solicitando PIN de 4 dígitos (`builderAccess.passcodes`: `["••••••", "••••••", "••••••"]`) + formulário de pedido e cadastro de senha pessoal, criada tabela `viccs_builder_access_requests` + lista exclusiva para `super_admin` aprovar/recusar no `F4` e sessão autorizada via `grantAuthorizedSession` no `viccs-builder`, com **`176/176` testes `node --test` aprovados** e pacote `.agent/vps/updates/1.64.1.0.0.6p/server.zip`.
- [x] **Patch `1.64.1.0.0.6q` (Correção Crítica de Boot Client `viccs-builder`):** corrigido `Events.onServer` → `Events.on`, `Input.isKeyDown` → `Key.isDown`, `Hmp.input.shortcuts.register` e contratos `Web.on(viewId, ...)` / `Web.showView` / `Web.hideView` / `Web.emit` em `viccs-builder/client/main.js` e `dialogue-view.js`, adicionado teste de contrato em `builder.test.js` e pacote `.agent/vps/updates/1.64.1.0.0.6q/server.zip` (**`179/179` testes `node --test` aprovados** após ajuste local `willReadFrequently` em `viccs-ui/ui/hud/app.js`).
- [x] **Patch `1.64.1.0.0.6r` (Correções `logs/29` + NoClip Invisível Unificado com Retorno Exato de Roupas):** criada ponte `ViccsCore.noclip` (`noclipBridge.js`) + snapshot/restauração de aparência e roupas (`captureStealthAppearance` / `restoreStealthAppearance` em `viccs-characters`), ocultamento local e remoto em `viccs-admin` (`hideLocal: true`), `viccs-zones` e `viccs-builder`, supressão de `Nametags` em `viccs-ui`, correção de hover no `/builder` para não derrubar/matar ao abrir Gizmo/Painel, prevenção de duplo spawn no `commitProp`, `{ willReadFrequently: true }` no minimapa e pacote `.agent/vps/updates/1.64.1.0.0.6r/server.zip` (**`184/184` testes `node --test` aprovados**).
- [x] **Patch `1.64.1.0.0.6s` (Correções `logs/30` + Mira Universal do Mundo, Voo/Atalhos no Gizmo & Rework Catálogo/NPCs HL):** corrigido import `extractGhostGearSlotsFromLook` em `viccs-characters`; adicionada seleção universal de props nativos (`LevelObjects.describe` + `viccs_world_level_overrides` v2 → **`55` tabelas / `35` migrations**), atalhos HUD (`1,2,3...`) + Voo Livre ativos no Gizmo, 18 placeholders SVG por categoria e galeria oficial HL de arquétipos/feras (**`186/186` testes `node --test` aprovados**, pacote `1.64.1.0.0.6s`).
- [x] **Upgrade ArcaneMP `1.72.2` + Patches `1.72.2.0.0.7a` → `1.72.2.0.0.7c` (`logs/31`..`logs/32`):** atualizado `launcher/manifest.json` para `1.72.2` após diagnóstico de `2026-12-08_13-55-19_log_068.log`; destravado voo `WASD` no `/builder` (`!isChatTypingActive()` contornando `Chat.isUIVisible() === true` no `1.17.2`), removida sobra de Gizmo na Mira, corrigida arte de categorias dark/curiosidades, otimizado `WorldObject` in-place + log de exclusões `viccs-characters` (`7b`), e implementada detecção raio × cápsula 3D (`raySegmentClosestDistance`) + `transformNpc`/`commitNpc` para selecionar e manipular NPCs no Gizmo (`7c`).
- [x] **Upgrade ArcaneMP `1.17.4` + Pacotes `1.17.4.0.0.7a` → `1.17.4.0.0.7c` (`logs/33`..`logs/36`):** atualizado `launcher/manifest.json` para `1.17.4` (`FW 44.3.0`, **`41` resources**); corrigido alinhamento 3D da bounding box e Gizmo (`Quaternion.fromEuler`, `computeBoxCorners`, `Camera.worldToScreen`/`screenToRay`, respawn sync em `commitNpc`) em `1.17.4.0.0.7a`; eliminada sobreposição de nametags de NPCs em HUDs (`#hud-npc-nametags` + `viccs:ui:menuState`), adicionada colisão física `Collider.create` (`viccs-builder/server/colliders.js`) em NPCs e props com bypass de NoClip e corrigida câmera `RMB` 360° no Voo Livre/Gizmo (`1.17.4.0.0.7b` — **`190/190` testes `node --test` aprovados**, `614` arquivos em `server.zip`); configurado `"server-token"` da masterlist (`128` slots, sem senha fixa), endurecido portão de whitelist (`requireWhitelistVerification: true` / `allowAssertedDiscordInDev: false`) e aplicada migration Supabase `harden_rls_and_join_ticket_gate` (`1.17.4.0.0.7c` — `615` arquivos, `15.604.957` bytes).
- [x] **Pacotes `1.17.4.0.0.7d` → `1.17.4.0.0.7h` (`logs/37`..`logs/41`, Create a Shop, Gringotes, Escudo Mágico, Inventário Grid Tarkov/DayZ & Fixes):** modais por listas no `/builder`, **Create a Shop** (`viccs_npc_shops` v3 + NUI `ui/shop/`), menu expansível no Livro `ESC` e fechamento do Mapa `M` via `ESC` (`7d`); **aba Gringotes** no F4, **debuff de mana + Escudo Mágico (`viccs_character_needs` v2) + dano progressivo letal em fome/sede zeradas**, fade suave da HUD no Mapa `M` e conflito `ESC` no Studio/PolyZone resolvido via `viccs:ui:overlayClosed` (`7e`); **Inventário Espacial Grid Tarkov/DayZ** (`viccs_inventory_layouts` v2, `grid-engine.js`, `viccs-inventory.json`, consumo visual em tempo real, **`magic_bag_expander`** com ícone PNG oficial) + fim do loop de "borbulhar" (`Nurturing_Brewing_CompleteBrewing_Play`) e clipes inválidos em NPCs (`7f`); abertura garantida do Grid em `hmp-inventory`, seletor `#inp-node-speaker` por lista e pré-load de soundbanks (`7g`); correção `safeParse` em `consumeFx`, rollback de tile em `actionError`, re-registro resiliente em `viccs-needs`, bloqueio de tecla `I` contra `Equipamento` nativo (`setInventoryKeySwallowed`) e SFX server-authoritative nas lojas (`7h` — **`200/200` testes `node --test` aprovados**, `627` arquivos em `server.zip`).
- [x] **Website Responsivo Mobile + Favicons Multi-Dispositivo:** ajustada responsividade completa para iOS/Android em `website/` e adicionados favicons/ícones de dispositivo, sincronizados com `accio_rp_website.git` (`ce90822`).
- [x] **Auditoria Completa de Logs (`0..35`) & Memória Histórica:** analisados todos os `36` grupos em `server/.agent/logs/`, documentado histórico completo em [`.agent/memory/past_bugs.md`](past_bugs.md) e sincronizados `PROJECT_STATUS.md`, `README.md` e memória do projeto (`2026-12-09` → `2026-12-10`).
- [x] **Pacotes `1.17.4.0.0.7i` → `1.17.4.0.0.7m` (IDV Website, Sentar+Espaço, Coletáveis HL, Builder Fixes, Atlas Medieval 1:1 & Mapas/Diálogo):**
  - Aplicada nova Identidade Visual no `website/` (`341cf1d`) + deploy no repositório `website`.
  - Corrigido desprendimento universal via `Espaço` no sentar/deitar, adicionados todos os coletáveis do HL no Grid Inventory e corrigido catálogo de NPCs em interiores (`1.17.4.0.0.7i`, `d97f7e1`); corrigido bug de TDZ no Studio Builder (`1.17.4.0.0.7j`, `cec43c8`).
  - Bloqueada tecla `T` nativa do menu de feitiços, expostas `interactions` de `viccs-locations.json` no NPC Creator + opções de diálogo (`locationBehaviorId`), ajustadas nametags (altura/alcance), adicionadas transições suaves entre animações (`buildSmoothTransitionChain`), visibilidade de props corrigida, degradê suave no banner de missão, controle preservado após teleporte para Hogsmeade e removida vassoura gratuita pós-Hogsmeade (`1.17.4.0.0.7k`, `8cf3ed5`, `1.17.4.0.0.7l`).
  - Desativado `useMapCapture: false` e removido `backdrop-filter` eliminando glitches visuais em `Lumos` (`logs/45`), adicionada aba `Blips do Mapa` no `F4` e criado Atlas Cartográfico 2D (`M`) + Radar 2D + correção de handshake CEF (`callEvent`/`CustomEvent`) e nomes das 14 regiões + 4 andares de Hogwarts (`1.17.4.0.0.7l` → `1.17.4.0.0.7m`).
- [x] **Pacote `1.17.4.0.0.7n` (Atlas 4K, Radar Tiles, Medalhões Nano Banana HL, Fix Beco Diagonal, `AvatarPreview` 1:1 & Interação NPC Configurável):**
  - Priorizado `LocalPlayer.location().areaId` via `resolveEffectiveAreaId` e geofence em `projection.js`, corrigindo Beco Diagonal exibindo `"dungeon"` e Estação de Hogsmeade abrindo como Castelo de Hogwarts (e calibrados bounds `hogsmeade` 1:1 + rótulo `· AQUI` exclusivo + clipping fora das bordas + trava completa do `MapPawn` nativo ao fechar `M`/`ESC`).
  - Removidos marcos externos de `hl-world-atlas.json` e desligado `showNativeMapIcons: false`; corrigida migration `viccs-admin-blips` (`statements[]` em `hmp-mysql`), removida categoria `"Blips Admin"` (`custom`) e gerados `8` medalhões PNG estilo HL via Nano Banana para todas as categorias semânticas no `F4` e no Mapa `M`.
  - Elevados todos os `9` mapas para **`4K` real** (`4096x4096` / `2730x4096`) + criados `9` tiles leves de radar (`1536px` / `1024x1536`), refeita a NUI do Mapa `M` no padrão Obsidian/Dourado (`tokens.css` + `ornaments.js`) e adicionado redraw instantâneo no `onload` do Radar da HUD.
  - Alterado `claimAvatarPreview` para escala esquelética `1:1` (`scale: 1.0`) resolvendo explosão Chaos Cloth no `ESC` e criada animação de interação configurável (`interaction.interactAnim` + retorno obrigatório ao idle/neutral sem loop infinito no `F`/`ALT`).
- [x] **Pacote `1.17.4.0.0.7o_specs_update` (Otimização de Hardware VPS `WIN-TVJFV24LUKT`: `4424 MB` RAM / `3 vCPUs`):**
  - Criado módulo compartilhado [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) + atalho [`server/Start_Server_VPS_Turbo.bat`](../../server/Start_Server_VPS_Turbo.bat) e atualizados `start-server.ps1` / `server-manager.ps1` com `NODE_OPTIONS=--max-old-space-size=2524 --max-semi-space-size=16`, `UV_THREADPOOL_SIZE=6`, prioridade `High` (`ArcaneMPServer.exe`) / `AboveNormal` (`mysqld.exe`), Alto Desempenho Windows, rotação de logs `25 MB` e calibrador `[T]` de `my.ini` (`innodb_buffer_pool_size = 384M`, `skip-name-resolve`).
  - Corrigido override ativo `showNativeMapIcons: false` em `server/data/viccs-ui.json`, otimizados intervalos CEF (`pollIntervalMs: 220`, `syncIntervalMs: 500`) e `connectionLimit: 12` em `hmp-mysql.example.json` (**`214/214` testes `node --test` aprovados**, pacote `1.17.4.0.0.7o_specs_update` compilado e verificado).
- [x] **Sincronização Completa Cortex, Overview, Memória (`logs/36..49`) & Skills (`2026-12-14`):** atualizados `stack.md`, `architecture.md`, `database_schema.md` (`21` tabelas VICCS / `58` totais / `40` migrations), `arcanemp-scripting-foundations.md`, `rules.md`, `master-plan.md`, `past_bugs.md` (`0..49`), `launcher/README.md`, `README.md`, `PROJECT_STATUS.md`, `7` skills existentes e criadas `3` novas skills (`worldmap-and-radar-2d.md`, `builder-studio-and-shops.md`, `vps-deploy-and-tuning.md` → `26` skills totais).
- [x] Regenerar `launcher/manifest.json` para incluir os `41` resources (`viccs-zones` e `viccs-builder`) e runtime `1.17.4` (`FW 44.3.0`)
- [x] **Upgrade ArcaneMP `1.18.2` (`FW 44.4.0`) + Pacote VPS `1.82.2.0.0.8a` (`2026-12-14`):** atualizadas skills globais e do projeto (`Billboards`, `Shapes`, `AvatarPreview` sem vazamento de luz/neblina/drift/rebuild de roupas, expressões faciais locais, server `.pak` fix), compilado `arcanemp-client-1.18.2.zip` (`257` arquivos, `320.249.990` bytes) + regenerado `launcher/manifest.json` (`41` resources) e empacotado [`.agent/vps/updates/1.82.2.0.0.8a/`](../vps/updates/1.82.2.0.0.8a/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8a.md) (`server.zip`: `703` arquivos, `113.334.728` bytes).
- [ ] `viccs-combat` (PvP e PvE com duelos formais)
- [ ] `viccs-classes` (aulas acadêmicas, matérias e pontuação das Casas)
- [x] **Pacote VPS `1.82.2.0.0.8b` (`2026-12-16`):** config central `server/data/viccs-worldmaps.json` (+ `.example.json`), remoção da aba vazia `Mapa Local`/`tactical_grid`, resolução do Beco Diagonal por `mapPath`/`matchBounds`, correção dos `9` tiles de radar da HUD e blips de NPCs sincronizados no Mapa Mundial `M` (aba `NPCs`), minimapa/radar e bússola (`216/216` testes); empacotado [`.agent/vps/updates/1.82.2.0.0.8b/`](../vps/updates/1.82.2.0.0.8b/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8b.md) (`server.zip`: `696` arquivos, `60.894.040` bytes).
- [x] **Pacote VPS `1.82.2.0.0.8c` (`2026-12-16`):** projeção afim 1:1 de Hogsmeade e similaridade rígida do Beco Diagonal (`det > 0`), bússola da HUD corrigida (`N = -Y`), Mapa Mundial `M` coeso sem quebras em `1360x768` e tecla `F5` configurável para empunhar/guardar a varinha + badge na HUD (`217/217` testes); empacotado [`.agent/vps/updates/1.82.2.0.0.8c/`](../vps/updates/1.82.2.0.0.8c/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8c.md) (`server.zip`: `696` arquivos, `60.895.987` bytes).
- [x] **Pacote VPS `1.82.2.0.0.8d` + Launcher `0.0.5.a` (`2026-12-17`):** unificação da Nova IDV ACCIO (`Obsidian #0A0808`, `Carmesim #2B080A`, `Ouro Real #D89B35`/`#F5D276`, fontes locais, escala `--space-1..--space-8`, `wall/index.html` no `tokens.css`), central de Notícias sincronizada (`accio_news`) + Cristais globais (`crystal_wallets`/`crystal_ledger` + `viccs-economy/server/crystals.js` sem conversão para Galeões), Auto-Update nativo Tauri 2 assinado (`tauri-plugin-updater` + `latest.json` em HTTPS no Supabase Storage), suíte `218/218` Node + `10/10` Rust, empacotado em [`.agent/vps/updates/1.82.2.0.0.8d/`](../vps/updates/1.82.2.0.0.8d/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8d.md) (`server.zip`: `705` arquivos, `61.140.451` bytes) e aplicado ao vivo no Supabase (`20261217063910` + `20261217064010` + bucket `launcher-updates`).
- [x] **Guias de Assets HL (`assets-hl/`) & Sync Completo de Documentação (`2026-12-17`):** adicionados `5` guias operacionais FModel (`contexto-assets-hl.md`, `estrutura-pastas.md`, `tutorial.md`, `checklist-assets.md`, `prompt-antigravity-assets.md` — `225` assets em `viccs-ui/ui/assets/`, `129` em `hl/`), corrigida paleta em `launcher/README.md`, atualizado `website/README.md` (`NewsSection`, `CrystalsModal`, Nova IDV, tabelas Supabase) e sincronizados `README.md`, `PROJECT_STATUS.md` e `.agent/memory/*` com `218/218` Node + `10/10` Rust re-validados.
- [x] **Notícias ACCIO: Editor Rico Tiptap + Espelhamento Website ⇄ Launcher (`1.82.2.0.0.8e` / Launcher `0.0.6.a` · `2026-12-17`):**
  - Baseline (`0000_baseline.sql`), migration aditiva (`20261217103000_accio_news_rich_body.sql`) e suíte SQL (`supabase/tests/accio_news_rich_body.test.sql`) aplicadas e validadas ao vivo no `ACCIO_Rp`: `body_doc`/`body_version`/`cover_alt`, allowlist recursiva server-side (`validate_accio_news_doc`), escrita `upsert_accio_news` v2 / `delete_accio_news` restrita a `admin`/`super_admin` via `public.is_accio_admin()`, `mod` mantido em leitura de rascunhos (`is_auth_accio_staff()`) e bucket `accio-news-media` (`5 MB`, `webp`/`png`/`jpeg`).
  - Fonte única [`shared/news-content/`](../../shared/news-content/) espelhada por [`scripts/sync-news-content.mjs`](../../scripts/sync-news-content.mjs) (`--check`) em `website/src/news-content/` e `launcher/src/news-content/`: renderer puro `<NewsContent>`, rótulos unificados (`NEWS_CATEGORY_LABELS`), fallback legado `v1` e CSS `.accio-news-content` nos 4 temas de casa (`float` colapsando abaixo de `520px`).
  - Leitura espelhada em `website/src/components/NewsSection.tsx` (`createPortal` `z-[80]` + Esc) e `launcher/src/components/NewsCrystalsModal.tsx` (`window.__TAURI_INTERNALS__` protegido em `TitleBar.tsx`/`App.tsx`), mais editor Tiptap v3 (`NewsAdminPanel.tsx` / `NewsRichEditor.tsx`) em chunk `React.lazy` exclusivo para `admin`/`super_admin`, upload comprimido client-side, rascunho local automático, banner `v1 → v2` e preview Website/Launcher nos 4 temas.
  - QA ao vivo aprovado (zero perda na notícia legada intacta, rascunho/publicação/reabertura/reconstrução e exclusão de post de teste), **`10/10` testes Notícias/Editor** (`node --test`), **`sync --check` OK**, **`10/10` testes Rust**, builds `website` e `launcher` **`v0.0.6.a`** assinado (`Accio_RP_Launcher_0.0.6_x64-setup.exe`) + pacote [`.agent/vps/updates/1.82.2.0.0.8e/`](../vps/updates/1.82.2.0.0.8e/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8e.md).
- [x] **Publicação Auto-Update `0.0.6.a`, Sync `accio_settings` & Monorepo (`2026-12-17`):** `Accio_RP_Launcher_0.0.6_x64-setup.exe` (`8.678.918` bytes), `.sig` (`448` bytes) e `latest.json` (`1.091` bytes) publicados no bucket `launcher-updates` (HTTPS HTTP 200 validado, `0.0.5` preservado); `public.accio_settings.launcher_manifest` atualizado via Supabase MCP (`0.0.6.a`, `ArcaneMP 1.18.2`, `41` resources, URL HTTPS direta); subtree `website/` (`1ac06d1` em `accio_rp_website`) e monorepo (`origin/main`) enviados via fast-forward sem `--force`
- [x] **Correção de URL do Portal (`https://acciorp.vercel.app`) & Launcher `0.0.7.a` (`2026-12-17`):** corrigidos `PORTAL_URL` em `launcher/src/lib/supabase.ts`, `VITE_PORTAL_URL` em `launcher/.env.example`, `${PORTAL_URL}/#news-section` em `NewsCrystalsModal.tsx`, `og:url` em `website/index.html` e placeholder em `NewsAdminPanel.tsx`; gerado e assinado `Accio_RP_Launcher_0.0.7_x64-setup.exe` (`8.688.943` bytes), `.sig`, `latest.json`, `manifest.json` e pacote [`.agent/vps/updates/1.82.2.0.0.8f/`](../vps/updates/1.82.2.0.0.8f/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8f.md) (`10/10` Rust, `tsc -b` e build limpos)
- [x] **Publicação Launcher `0.0.7.a` & Sync `accio_settings` (`2026-12-17`):** `Accio_RP_Launcher_0.0.7_x64-setup.exe` (`8.688.943` bytes), `.sig` (`448` bytes) e `latest.json` (`1.039` bytes) publicados no bucket `launcher-updates` (`HTTP 200`, `0.0.5`/`0.0.6` preservados) e `public.accio_settings.launcher_manifest` sincronizado via MCP (`0.0.7.a`, `1.18.2`, `41` resources, URL HTTPS direta)
- [x] **Fix Build Vercel, Sem Pop-Up Automático de Validação & Deploy Live (`2026-12-18`):** ajustados imports de `website/tests/newsEditorSchema.test.ts` para `../src/news-content/*.ts` (`e8ec4c5` / `7d68cb6`), removido `autoOpen` automático de `ValidationModal` em `website/src/App.tsx` (`0f9789a` / `422d9f2` validado ao vivo em `localhost:3000/` e `#news-section`), e confirmado `https://acciorp.vercel.app/` live na Vercel (`HTTP 200`, `2026-12-18 10:44:51 GMT`) com Notícias v2 e `NewsAdminPanel` lazy
- [x] **Sistema `AccioIcon` (`18` variantes SVG animadas), `Navbar` reorganizada & `MusicPlayerWidget` `360px` (`2026-12-19`, `405178a` / `5e446ad`):** entregue em `website/` com QA visual aprovado em `360x740`, `768x1024`, `1024x768` e `1360x768` (relatório em `.agent/artifacts/navbar_accio_icon_qa.md`).
- [ ] Espelhar `.exe` + `manifest.json` na CDN HTTP `:27080` (`launcher/dist-assets/launcher/`, se usada), extrair `server.zip` na VPS caso ela ainda esteja anterior à `1.82.2.0.0.8d` e manter backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key`
- [ ] Definir pacotes, preços em BRL e gateway de pagamento para Cristais em `website/src/lib/crystalsCatalog.ts` + webhook `credit_crystals_idempotent`

## Upgrade ArcaneMP `1.19.3` (`FW 45.2.0`) & Launcher `v0.0.8.a` (`2026-12-20`) ✅

- [x] Binários locais atualizados em `client/` (`ArcaneMPClient.dll` / `ArcaneMPLauncher.exe` `1.19.3`, canal `stable`) e `server/` (`ArcaneMPServer.exe`, `libnode.dll`, `crashpad_handler.exe`) + changelogs salvos em `.agent/implementation-plans/arcanemp-updates/` (`v1.19.2`, `v1.19.3`)
- [x] **Etapa 1 (`7de4324`):** voice chat atualizado para `3 / 7 / 15 m`, compatibilidade `FW 45.2.0` verificada, contexto/regras/skills/manifesto atualizados (`218/218` servidor, `10/10` Rust, `10/10` Notícias/Editor)
- [x] **Etapa 2 (`eb3d6f0`):** Hero section de notícias em slide inspirado no Riot Client (`NewsHeroCarousel.tsx`) consumindo `public.accio_news` real, QA visual em `1060x660`, `1280x760` e `1600x900`
- [x] **Etapa 3 (`8d74fe3`):** Aviso flutuante de atualização (`FloatingUpdateToast.tsx`) reutilizando `handleApplyUpdate`, estados completos incluindo obrigatória, dispensa por sessão e QA nos 3 tamanhos
- [x] **Etapa 4 (`dffe193`):** Build Tauri assinado `0.0.8.a`, `arcanemp-client-1.19.3.zip` (`257` arq., `321.673.208` B), `manifest.json`, `latest.json` (`[OBRIGATÓRIA]`), pacote VPS `.agent/vps/updates/1.19.3.0.0.9a/` (`0` segredos, cópia do cliente em `client/arcanemp-client-1.19.3.zip`)
- [x] **Publicação Supabase (`2026-12-20`):** `0.0.8` `.exe`/`.sig` e `latest.json` no bucket `launcher-updates` (`0.0.5`–`0.0.7` preservados) e `public.accio_settings.launcher_manifest` atualizado (`0.0.8.a` / `1.19.3` / `45.2.0` / `41` resources)
- [x] **Sync Completo Overview/Memória & Auditoria `logs/53` (`2026-12-21`):** alinhados `stack.md`, `database_schema.md`, `launcher/README.md`, `README.md`, `PROJECT_STATUS.md`, `changelog.md` (`[0.4.52]`), `past_bugs.md` (`0..53`) e `active_task.md`; confirmado boot live `1.19.3 db56011 fw 45.2.0` + voz `300/700/1500 cm` e registrado crash crítico aberto em `viccs-ui/server/main.js:1168` (`218/218` servidor, `10/10` Notícias/Editor, `sync --check` OK)
- [x] **Bug Hunting Swarm Levas 1–3 (`A–K`), Upstream `hmp-loot 0.13.0` & Pacote VPS `1.19.3.0.0.9b` (`2026-12-21`):**
  - Leva 1: `5fb394a` (A: `Bombarda -> Expulso`, slot 5 Opção B, `input buffering`), `20b0075` (B: editor visual loot Polyzone), `5918c75` (C: pouso seguro no-fly + throttle), `fcee90c` (D: drops `itemId` + fallback + falha alta), `bfcc2f4` (E: `interactAnim`/`thanksAnim` padrão `'none'` + migração legado).
  - Leva 2: `9a9245e` (F: Londres `PlayerWorld` + `playerMapTravelComplete` + altura `v8`), `06992c0` (G: inventário responsivo + slot Vassoura somente leitura), `c959534` (H: dono único `Nametags`, mute caldeirão, fix `Core is not defined`).
  - Leva 3: `96d61bb` (I: `acromantula_venom` + `presets.items`), `87cfa56` (J: `nativeAdoptionBridge` via `playerInventoryNativeDelta`), `5e74dbd` (K: `Audio.setMutedEvents`/nametags no servidor + fixes `RESOURCE_NAME` e `activeView`/`setControlsLocked`).
  - Upstream `hmp-loot v0.13.0` isolado (`1bdb15e`, deps fixadas em `0.12.0`, outros 29 `hmp-*` mantidos em `0.12.0`) + pacote `.agent/vps/updates/1.19.3.0.0.9b/server.zip` (`720` arq. / `114.889.834` B / `0` segredos).
  - Bateria completa verde: `280/280` servidor (`21` suítes), `10/10` Notícias/Editor, `sync-news-content --check` OK e `10/10` Rust.
- [x] **Bug Hunting Swarm Leva 4/5 (`L–Q`, `logs/54`), `ActiveBroom`, Trava Varinha Pós-Olivaras & Pacote VPS `1.19.3.0.0.9c` (`2026-12-21`):**
  - `449f97c` (L: venda NPC `amount`/`totalPrice` + atomicidade), `efff554` (M: skin varinha travada, `Accio` → `ABL_WandCast`, single-flight/backoff `F5`), `249c7f4` (N: swap real `ActiveBroom`/`BroomStorage` via `player.inventory.move()` + aba `Wand` somente leitura), `23661c6` (O/P: `setVisible(true)` no `creator exit` + picker `ui/height/*`), `8d60d45` (Q: `AvatarPreview` `resetYaw(-14)`/`slab`/reuso + `ESC` `MenuGate` + `F5` `clientApplied: true`), `70b8196` (`ActiveBroom` em `nativeAdoptionBridge`), `4205852` (seletor varinha oculto no estúdio pós-Olivaras).
  - Confirmado em `logs/54`: `hmp-loot v0.13.0` sem `"no Lootables builtin"` e `nativeAdoptionBridge` adotando `BroomDarkWizard1@BroomStorage` + `Moonstone@ResourceInventory`.
  - Pacote `.agent/vps/updates/1.19.3.0.0.9c/server.zip` (`723` arq. / `114.909.413` B / `0` segredos, SHA-256 `36d31eb714412692b36d76619e5e798c2d4aeeea6bcc81f900a48a278c5be3b5`).
  - Bateria completa verde: `312/312` servidor (`25` suítes), `10/10` Notícias/Editor, `sync-news-content --check` OK e `10/10` Rust.
- [ ] Extrair `.agent/vps/updates/1.19.3.0.0.9c/server.zip` na VPS e executar reteste in-game (checklist em `README-DEPLOY.md`)
- [ ] Avaliar atualização seletiva dos outros `29` `hmp-*` de `0.12.0` para `0.13.0` (somente com aprovação por recurso)
- [ ] Copiar `arcanemp-client-1.19.3.zip` para `C:\launcher\dist-assets\client\` na VPS e confirmar `manifest-server.mjs` + firewall TCP `27080`
- [ ] Testar em jogo com `ArcaneMP 1.19.3` (`FW 45.2.0`): atualização `0.0.7.a → 0.0.8.a`, feitiços acertando pilotos de vassoura, altura real, animações por gênero/disfarce e mod `#1520949` *(voz `300/700/1500 cm` já confirmada em `logs/53`)*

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

## Leva 6 Swarm (`R–U`) & Pacote VPS `1.19.3.0.0.9d` (Concluído em 2026-12-21) ✅

- [x] Frente R (`80b8d86`): slot 5 removido, teto rígido 4 slots nativos + migração preguiçosa idempotente (`slot_5` dormente)
- [x] Frente T (`e0074c6`): `AvatarPreview` instrumentado, checagem `state.backdrop` e fallback honesto `5s` (brasão + `"Tentar novamente"`)
- [x] Frente S (`3acbeb9`): FSM varinha/mana/ataque básico (`mouse1` bufferizado, backoff BT, histerese `>= 10%`, `player.wand.equipped()`) + patch `AvatarPreview`
- [x] Frente U (`c4121ac`): PoC descartável `viccs-voice` nativa `Speech` com `cast: false` e painel `F8` (`/voice`)
- [x] Ajustes finais: `8943db1` (`viccs-characters/server/handlers.js` `equipped()` nas 3 ocorrências) e `1f54a06` (`viccs-needs.refundMana` nativo ligado ao `viccs-voice` com ledger apenas fallback)
- [x] Pacote VPS cumulativo `.agent/vps/updates/1.19.3.0.0.9d/server_1.19.3.0.0.9d.zip` (`731` arq., `114.944.369` B, `0` segredos) + `README-DEPLOY.md` com query `slot_5`
- [ ] Rodar query somente leitura de `slot_5` na VPS, fazer deploy manual de `1.19.3.0.0.9d` e executar reteste (incluindo matriz pt-BR da PoC `viccs-voice`)

## Leva 7 Swarm (`V–AA`), Patch Local `hmp-inventory` & Pacote VPS `1.19.3.0.0.9e` (Concluído em 2026-12-21) ✅

- [x] Frentes V + AA (`a483071`): roteamento cross-resource do `AvatarPreview` (`inventory`), logs de transição e 15 logs `[viccs-ui][wand-fsm]`
- [x] Frente W (`29e419f`): `findOwnedHolders()`, `already_owned` em `info`, guarda `loading -> loaded` e `epochByPlayer` em `viccs-core`
- [x] Frente X (`df3a114`): `Pvp.getVitals`/`hmp-pvp.vitals` + `isInvulnerable()` + aviso/graça `16s` + dreno `-5`/`-6`/`-11` em `viccs-needs`
- [x] Frente Y (`1208286`): `Wiggenweld` (`WoundCleaning`) autoritativa via `potion:use` (`Pvp.getVitals`, rollback `give`, `native.save()`, PT-BR)
- [x] Frente Z (`c2a5bb5` + bridge `a483071`): removido `window.mafiahub` de `viccs-voice`, `createVoicePanelController` seguro e aba `Voz` em Configurações (`cast: false`)
- [x] Ajustes pré-`9e`: `558b86e` (`viccs-spells` `Pvp.getVitals`), `59e9fc9` (`viccs-needs` `isDead` `setHealthRecovery(true)`) e patch local `hmp-inventory/dist/server.js` (documentado em `.agent/context/hmp-inventory-local-patch.md` + `inventory-load-convergence.test.js`)
- [x] Pacote VPS cumulativo `.agent/vps/updates/1.19.3.0.0.9e/server_1.19.3.0.0.9e.zip` (`733` arq., `114.969.370` B, `0` segredos)
- [ ] Deploy manual de `1.19.3.0.0.9e` na VPS e reteste in-game (checklist em `1.19.3.0.0.9e/README-DEPLOY.md`) *(supersedido por `1.20.0.0.0.10a` live e `1.20.0.0.0.10d` pronto)*

## ArcaneMP `1.20.0` (`FW 46.0.0`), Conjuração por Voz Server-Authoritative & Pacotes `10a`–`10d` (`2026-12-25`–`2026-12-27`) 🔄

- [x] Atualizar runtime para `ArcaneMP 1.20.0` (`FW 46.0.0`, `39e455c497f727b49a32fc0f8c0d9f899b1d00dc`), `arcanemp-client-1.20.0.zip` e **Launcher `v0.0.9.a` assinado** — **LIVE** na VPS (`1.20.0.0.0.10a`), CDN `:27080` e Supabase (`launcher-updates` + `accio_settings.launcher_manifest`)
- [x] Auditar upstream `arcane-mp/foundations` `0.15.0` (`44ef561`) e manter patch local `hmp-inventory` + `hmp-loot 0.13.0` + `28` `hmp-* 0.12.0`
- [x] Entregar Frentes A/B/C (`d05d796`, `209a2ed`, `8516e51`): versão dinâmica, persistência mic/calibração, conjuração server-authoritative (`speechCastEnabled: true`, `cast: true`), `wandToggleSeq` anti-`bt_revert`, telemetria inventory e `formatErrorDetail`
- [x] Entregar PTT único configurável (`e6a3adc`) e rework visual bordô/ouro com ícones HL e dicas fonéticas PT-BR (`ffff1c2`)
- [x] Corrigir `logs/60` (`e0749db`, `312e6de`, `0945009`): mana real via `unwrapSpellsApi()`, lista saneada em `18` equipáveis (`nativeCastable: true`), `Calibrar` estável (`lastSlotsKey`), `timeoutMs: 8000`, `[viccs-voice][cal-flow]` e suíte de regressão
- [x] Empacotar `1.20.0.0.0.10b`, `10c` e **`1.20.0.0.0.10d`** (`733` arq. / `115.020.569` B / SHA-256 `038080fcd6aa8a07cccc03318f42bf0ee2f990602227fcd4d36a244675a53fd6`) e validar **`386/386` testes (`33` suítes)** + **`10/10` Notícias/Editor** + `sync --check` OK (`2026-12-27`)
- [ ] Aguardar autorização do Paulo para deploy de **`1.20.0.0.0.10d`** na VPS Windows Server (preservando `10a`/`10b`/`10c` e os 6 arquivos de segredos)
- [ ] Executar reteste dirigido pós-deploy: mana real (`Lumos=3`, `Accio=10`, `Incendio=14`), reembolso integral, `BLOQUEADA_MANA`, lista de `18` equipáveis, `10` cliques em `Calibrar` (`[viccs-voice][cal-flow]`), PTT único/proximity voice, fome/sede e Wiggenweld
- [ ] Reconciliar subtree `website/` (`accio_rp_website.git` em `2063075` vs split local `d5de54c`) na próxima atualização web
- [ ] Decidir sobre commit/limpeza dos arquivos `.agent/` não rastreados e `client/build-manifest.json` legado (`1.16.1`)
