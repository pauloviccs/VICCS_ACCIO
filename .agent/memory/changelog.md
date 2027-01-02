# Changelog — VICCS Accio HL Server

## [0.4.82] — 2027-01-02

### Sincronização Completa de Overview, Memória e Documentação (`bcdefa1` / `14s` / `v0.0.12.a` LIVE)
- **Live confirmado:** Supabase `launcher-updates/latest.json` em **`0.0.12`** e VPS `:27080/manifest.json` em **`launcher=0.0.12.a`**, **`server=1.21.1.0.0.14s`**, **`49` resources**, **`16` mods** (`launcher/manifest.json` local sincronizado, sem BOM).
- **Documentação atualizada com métricas reais em disco:** [PROJECT_STATUS.md](../overview/PROJECT_STATUS.md), [README.md](../../README.md), [active_task.md](active_task.md), [todos.md](todos.md), [architecture.md](../context/architecture.md), [stack.md](../context/stack.md) e [database_schema.md](../context/database_schema.md) (`49` resources = `30` `hmp-*` + `19` `viccs-*`, `108` tabelas MariaDB, `14` manifests, `11` engines no Dashboard, `156` `*.test.js`, `10` arquivos de teste do Dashboard, `136` pastas em `.agent/vps/updates/` e `97` em `server/.agent/logs/`).

---

## [0.4.81] — 2027-01-02

### Accio RP Launcher `v0.0.12` (`0.0.12.a`): Fix Loop Falso de Update, `os error 32` & Logos SVG Oficiais
- **Loop falso de update (`manifest.rs` + `SettingsStage.tsx` + `App.tsx`):** `LAUNCHER_DISPLAY_VERSION` estava hardcoded em `"0.0.10.a"` mesmo após bump `0.0.11` no `Cargo.toml`; agora `LAUNCHER_SEMVER = env!("CARGO_PKG_VERSION")` e `LAUNCHER_DISPLAY_VERSION = concat!(env!("CARGO_PKG_VERSION"), ".a")` (com teste `display_version_tracks_cargo_pkg_version`).
- **`os error 32` (`updater.rs`):** `out.flush()`, `out.sync_all()` e `drop(out)` explícito antes de SHA-256 e `Command::spawn`, mais retry curto (6×) contra `ERROR_SHARING_VIOLATION` (`32`).
- **Logos SVG oficiais (`Manual de Marca e Logos`):** `ACCIO_4Colors_RBG.svg`, `accio-roleplay-icon-solid-4.svg` e `accio-roleplay-horizontal-solid-4.svg` copiados para `launcher/public/assets/logo/`; `accio-roleplay-icon-solid-4.svg` aplicado em `IconRail.tsx`, `OpeningSplash.tsx`, `HomeStage.tsx`, `NewsHeroCarousel.tsx` e `index.html`.
- **Toast (`FloatingUpdateToast.tsx`):** botão primário alterado de `.btn-bevel-primary` (verde no tema Sonserina) para bordô e ouro.
- **Verificação & Release Assinada (`0.0.12`):** **`23/23` Rust**, **`4/4` TS**, `tsc -b && vite build` (`3,40 s`), `Accio_RP_Launcher_0.0.12_x64-setup.exe` (`9.275.691` B, SHA-256 `5f72f8d8f0ae868b975e4a4f255b1965a6e0b4bedb7cd3b127c03e11a6ff1c92`) + `.sig` (`452` B, SHA-256 `4b968c4c9a803ecab0757f87c46d773ef245184610eec35d92b247aad293c013`) pré-publicados no Supabase (`HTTP 200` + hash conferido); rollback `0.0.11` em [.agent/vps/updates/launcher-0.0.12/](../vps/updates/launcher-0.0.12/README-DEPLOY.md).

---

## [0.4.80] — 2027-01-02

### Accio RP Launcher `v0.0.11` (`0.0.11.a`): Rework Visual do Wireframe (Frentes A–D + QA + Release Assinada)
- **Frente A (`IconRail.tsx`, `TitleBar.tsx`):** trilho esquerdo estreito (`64px`) só com ícones, indicador dourado ativo e `aria-current="page"`; cabeçalho limpo (`h-14`, `overflow-hidden`, zero `backdrop-blur-md`) com slots para abas segmentadas, botão compacto `Jogar`/`Verificar` e pílula de conta.
- **Frente B (`OpeningSplash.tsx`, `HomeSkeleton.tsx`, `HomeStage.tsx`):** abertura minimalista (`850ms`/`180ms`, `duration-0` com `reducedMotion`); skeleton no formato final; hero full-bleed bordô e ouro com máscara suave à esquerda (**costura vertical eliminada**), 2 cards de apoio com chip sem truncamento, grade de novidades e Registro Bruxo compacto.
- **Frente C (`PlayActionPill.tsx`, `SegmentedTabs.tsx`, `PatchNotesView.tsx`):** botão `Jogar` em pílula (cheio e compacto com barra dourada de progresso), abas segmentadas WAI-ARIA (`Visão geral` / `Notas de atualização`, `motion-reduce:transition-none`) e leitura editorial (`max-w-[760px]`) com `fallbackVersion={displayVersion}`.
- **Frente D (`AccountPill.tsx`, `AccountDrawer.tsx`, `App.tsx`):** pílula de conta no topo direito e gaveta lateral direita (`340px`, `trap` de foco `Tab`, `Esc`, `reducedMotion` no spinner) preservando login Discord, seletor de personagem aprovado, Cristais, integridade `mods`/`ArcaneMP`/`servidor`, seletor **Destino Staff**, Ajustes, Enviar Log e Logout; `FloatingUpdateToast` oculto quando a gaveta/modal está aberto (`modalOpen={newsCrystalsOpen || accountDrawerOpen || sendLogModalOpen}`); `handleRailSelect('news')` reseta `selectedNewsPostId`.
- **QA, Testes & Release Assinada (`0.0.11`):**
  - Verificação visual em `1360×768` e `1920×1080` (`Overview`, `Notas de atualização`, `AccountDrawer`): zero rolagem horizontal visual, zero imagens quebradas, zero erros de console da app, zero marcas Riot, zero emojis e zero texto truncado.
  - **`22/22` testes Rust (`cargo test -j 1 --lib`)**, **`4/4` testes TS (`clientLogValidation.test.ts`)** e `tsc -b && vite build` (`3,35 s`).
  - **Instalador NSIS assinado (Minisign `DED6972351D99D15`):** `Accio_RP_Launcher_0.0.11_x64-setup.exe` (`9.265.758` B, SHA-256 `b68330868b78619ae25a686a304ff799daa8afc1797595016b45172191430a5f`) + `.sig` (`452` B, SHA-256 `5885587073a5b936e43c1683b7397ffe97b6af45593fe62b3d3cc7cdf6718beb`) pré-publicados no bucket `launcher-updates` do Supabase Storage (**`HTTP 200` + hash conferido**).
  - **Virada preservada para a janela:** `staged/latest.json` (`1.611` B, sem BOM) e `staged/manifest.json` (`34.520` B, sem BOM) prontos em [.agent/vps/updates/launcher-0.0.11/](../vps/updates/launcher-0.0.11/README-DEPLOY.md); rollback `0.0.10` preservado em `rollback/`.

---

## [0.4.79] — 2027-01-02

### Wave `1.21.1.0.0.14s`: Aba `Atualizar ArcaneMP` no Dashboard + 6 Mods (`Stand Up Straight`, `ForgeFx`, `ImperioCurseColors`, `First Person`, `Director Cam`, `Character` Taxonomy) & `mod_sync.rs`
- **Dashboard — Aba `Atualizar ArcaneMP` (`web_accio_adminDashboard`):** `server/arcanempEngine.mjs`, 5 rotas `/api/arcanemp*` (RBAC `super_admin`/`admin+`/`mod+`, upload `.zip` com magic bytes + SHA-256, probe HTTP `200` anti-SSRF, concorrência otimista `409`, histórico cap `50` + undo, zero exposição de `server.json`, JSON sem BOM), `ArcaneMPSection.tsx` (fluxo em 3 passos) e aba em `App.tsx` (`44/44` pass, `tsc + vite build` OK).
- **`mods-registry.default.json` & `manifest.json`:** adicionado `1520949` (`Diagon Alley`, **16** mods), `groups` alinhados, notas de `WCRP` (`1` preset: `DA_WCRPFaceAdultMale001`) e `#1868403` (API 403); `servers.production.serverVersion` alinhado para `1.21.1.0.0.14s`.
- **`Stand Up Straight` (`viccs-core`):** `posture-service.js` resolve `modId`/`slug`/`pluginName`, conectado em `server/main.js` e `client/posture.js` incluído em `package.json`.
- **`ForgeFx` (`#1833904`) & `ImperioCurseColors` (`#1892481`):** `15` Niagara VFX reais do `ForgeFx` + `NS_Imperio_Curse_Color` (confirmados nos `.utoc` IoStore) ativados em `viccs-spells/config/vfx-packs.default.json` e injetados em `server/main.js` com fallback nativo.
- **`Director Cam`, `First Person`, `Character` Taxonomy & `mod_sync.rs`:** F4 fecha ao ativar Director Cam + espera `180 ms` + rollback no `catch`; fim do toggle otimista em `keybinds/app.js` + avisos claros no `F7`; chips `Vanilla`/`Mods` renderizados em `hmp-characters/dist/creator.js`; `mod_sync.rs` preenche `latestUpdatedFile` e reordena por `priority` (`5/5` testes Rust pass).
- **Verificação & Pacotes:** **`44/44` dashboard**, **`54/54` (`viccs-core` + `viccs-spells`)**, **`5/5` Rust `mod_sync`**, `START_SERVER_OK`. `server_1.21.1.0.0.14s.zip` (`243.469.212` B, `3.195` entradas, `12` overrides, SHA-256 `6432c81db016124d539785ded70531db121dab23b11e34b5f2da1dbb861856cd`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), `dashboard_1.21.1.0.0.14s.zip` (`1.320.172` B, `78` entradas, SHA-256 `9b2659854add194a05b2c4da2185543d5a795d5683c23bd5f713607ad2047c28`, `DASH_CRC=OK DASH_LEAKS=0`), rollback `pre_14s_14r`.

---

## [0.4.78] — 2027-01-02

### Wave `1.21.1.0.0.14r`: Pilar Visível, Anel `F3`, Lock Polyzone, Housing Retorno/Portas/Blips, Dashboard `Moradias` Sala Precisa & Spec `ArcaneMP`
- **Pilar de luz (`world-drops.css`):** ampliado para `22–32×180–290 px` (mira `28–40×210–330 px`), núcleo `5–6 px`, base `42–62×16–24 px` e halo forte.
- **Anel 3D `F3` (`viccs-ui/client/main.js`):** corrigido `color` para `{ r, g, b, a }` (0..1, igual ao `hmp-interact`), espessura `12` e duração `3,5 s`; guarda `if (d?.ok === false) return;` em `house:entered`.
- **Lock de zona (`viccs-zones`):** campo `locked` em `geometry.js`, bloqueio `ZONE_LOCKED` em `zone-manager.js`, ação `lock-zone` em `events.js`, UI `/poly` com checkbox + botão Trancar/Destrancar.
- **Housing (`viccs-housing` + `viccs-quests`):** hub fecha ao entrar e libera `controlsLease`/`viccs:ui:menuState`; `shouldUseSanctuary()` exige `Sanctuary.setDestination`; `enterHouse()` aborta em `setDestination === false`; `exitHouse()` + `/saircasa` garantem retorno a `VW 0`; colunas opcionais `village_id`, `lot_id`, `door_*` (`ALTER TABLE` não-destrutivo); `map-blips.js` aceita `'verified'`/`'captured'` + `buildPlayerHouseBlips`; hot-reload `5s` também relê `viccs-housing-villages.json`; `housing_broker` abre com `brokerOnly: true`.
- **Dashboard `Moradias` (`web_accio_adminDashboard`):** banner **Modo Sala Precisa ativo**, gravação `coordsStatus: 'verified'`, rotas `PUT/DELETE /api/housing/coords/village/:villageId/lot/:lotId` e editor de portas de lotes com histórico/undo (`36/36` pass, `tsc + vite build` OK). Aba **Atualizar ArcaneMP** elaborada em spec antes do código.
- **Verificação & Pacotes:** **`158/158` pass** (servidor), **`36/36` pass** (dashboard), `START_SERVER_OK`. `server_1.21.1.0.0.14r.zip` (`243.442.014` B, `3.189` entradas, `91` overrides, SHA-256 `fd04e35dcba039310c5bab7c94d28c0095b8abbdcc90ca54b578aa204278d70a`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), `dashboard_1.21.1.0.0.14r.zip` (`1.283.080` B, `75` entradas, SHA-256 `314e4cf4320e8c06917011411331b0443b0d62780ce0786e046fecb3d21f3c05`, `DASH_CRC=OK DASH_LEAKS=0`), rollback `pre_14r_14q`.

---

## [0.4.77] — 2027-01-02

### Wave `1.21.1.0.0.14q`: Inventário & Equipamentos Server-Authoritative + UI/UX Premium
- **Causas raízes corrigidas (`gear-link-service.js` + `viccs-ui/server/{service,main}.js`):** removido hack `player.gear.apply.length < 2` (bindings C++/V8 têm `length === 0`); removidos 2 `timer.unref()` que deixavam timeout pendente; verificação pós-condição obrigatória (`readEquippedGear` → `GEAR_APPLY_NOT_CONFIRMED`); fallbacks `gear.equip`/`gear.unequip`; `ensureNativeGearGranted` para custom wearables; `sourceKey` preservado; `equippedCustomByPlayer` sempre enviado em `buildMergedEquipmentSnapshot`; logs `[viccs-ui][equip]` e cues `'equip'`/`'unequip'`/`'equipError'`.
- **Persistência & sync (`viccs-characters/server/{handlers,service}.js` + `hmp-inventory/dist/client.js`):** `allowUnverified: true` em `buildGearSnapshotFromState`; `{ force: true }` cancela checkpoints `[1200, 3200, 6500] ms` via `restoringGeneration` + proteção de `30 s` para slots recém-equipados; merge defensivo de `availableBySlot` e ressincronização em `260 ms` + `800 ms`.
- **UI/UX premium (`ui/inventory/{index.html,styles.css,app.js,equipment-assets.js}` + 8 PNGs raw `UI_T_Empty_*.png` do FModel):** normalização string/objeto, match de `variation`, spinner `is-applying` (`3,5 s`), toast diegético `#inv-toast`, chimes Web Audio distintos, animações 60fps (`eqSlotEquipFlash`, `eqSlotUnequipFade`, `eqErrorShake`), drag-and-drop com highlight de slot compatível, duplo clique, comparação rápida `#eq-compare-bar`, botão **"Equipar"** na aba Inventário (Grade), `#eq-load-more` reativado, `1360x768` ampliado (`192 px`) e **zero `backdrop-filter`**.
- **Verificação & Pacote:** **`75/75` pass** (`fix-14q` + `service` + `inventory-broom` + `14p`), `START_SERVER_OK`. `server_1.21.1.0.0.14q.zip` (`243.415.213` B, `3.187` entradas, `20` overrides, SHA-256 `d711521652c6f83d2a189f9edd71b1d501fb4f89d21f165c464ef6620cb53ec7`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), rollback `pre_14q_14p`.

---

## [0.4.76] — 2027-01-02

### Wave `1.21.1.0.0.14p`: Housing Entrada Real/Imersão/Preços, Peso→Mobilidade, Pilar de Luz `190s`, Morte Drop, Polyzone Cor + Hogwarts, Anel de Voz & PvP HUD Real
- **Housing (`viccs-housing` + `viccs-housing-villages.json`):** `sanctuaryAccess` conectado ao fluxo real (`main.js` → `service.js` → `events.js`); fallback legado real (`Três Vassouras`, `M_FT_OLI_3Broomsticks`); remoção de termos técnicos (`instância`, `VW`, `ACL`, `Dashboard → Moradias`, `/housinganchor`); preços balanceados (`1.500/18.000`, `4.500/55.000`, `12.000/150.000`).
- **Peso, Drops & Morte (`viccs-ui` + `viccs-core`):** `computeMobilityFromWeight` + `viccs:ui:weightState` bloqueando corrida/sprint com mochila cheia; drops em **pilar de luz vertical** (zero `backdrop-filter`) com TTL **`190 s`**; `dropUnsafeItemsToGround` conectado em `viccs-core/server/main.js` e `downedService.js` preservando `safePins` e `virtualWorld`.
- **HUD minimalista & Anel de Voz (`viccs-ui`):** `.hud-root.is-housing-mode` oculta minimapa, bússola, missões e relógio dentro da moradia (layout salvo preservado); `Shapes.create('viccs:voice:range_ring', ...)` mostra anel 3D por `2,5 s` ao trocar alcance (`F3`).
- **Polyzone & Hogwarts (`viccs-zones` + `viccs-zones.json`):** seletor `<input type="color">` + hex + swatches em `/poly` propagado ao mapa (M); adicionada `hogwarts_castle_area` (`#D89B35`, geofence real `332000..380500, -482500..-433000`).
- **PvP HUD real (`hmp-pvp` + `viccs-spells` + `viccs-core` + `viccs-ui`):** `hmp-pvp/dist/server.js` emite `viccs:combat:pvpDamage` em hits permitidos; `viccs-spells` atribui os `10` feitiços nativos de dano; `mobHealthState` recebe `listPlayers`; `mobGlyphs` emitido por viewer (`excludeSelf: true`).
- **Verificação & Pacote:** **`162/162` pass** (servidor), **`34/34` pass** (dashboard), `START_SERVER_OK`. `server_1.21.1.0.0.14p.zip` (`243.154.217` B, `3.170` entradas, `127` overrides, SHA-256 `a8f185852434d83038a22ebf4aa05f2a1793be6828336394d3edd07de3df6579`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), rollback `pre_14p_14o`.

---

## [0.4.75] — 2027-01-01

### Wave `1.21.1.0.0.14o`: Housing — Sala Precisa (`Sanctuary`) — Frentes A–F, QA Read-Only & Pacote Auditado
- **Frente A (`sanctuaryDb.js`, `sanctuaryService.js`):** 13 locks nativos explícitos (`normalizeAllLocks`), `roomId = "house:" + houseId`, tabelas próprias (`viccs_house_sanctuary_layouts`, `viccs_house_sanctuary_history`, `viccs_house_expansion_ops`), debounce `2000 ms`, rollback versionado, `backupLegacyLayout` read-only (`viccs_house_layouts` preservado), `getRoomId`, `updateConfig` e `deleteExpansionOp`.
- **Frente B (`sanctuaryAccess.js`):** ACL `owner`/`decorator`/`visitor`, `returnDoor` real obrigatório, desconexão do dono apenas revoga editor (visitante permanece read-only), `unloadIfEmpty` ao sair o último.
- **Frente C (`config/recipes.default.json`, `sanctuaryRecipes.js`, `client/sanctuary-locks.js`):** starter locks + loja/Marcenaria sincronizados no login via `Doors.setLock`, Moonstone (`maxStack: 999`, `dailyCap: 200`, `15 G`, Galeões), `guardNoCrystalProgression`.
- **Frente D (`config/sanctuary.default.json`, `sanctuaryConfig.js`, `config/balance.manifest.json`):** `interiorMode: 'legacy'|'sanctuary'`, `wallpaperFloorPromised: false`, quotas `120/300/600` (`1/2/3` alas, `1/2/4` viveiros), `25` novos campos (`Sala Precisa` + `Expansões`) com hot-reload `5s`.
- **Frente E (`sanctuaryScore.js`):** prestígio puro (`allowHouseCupPoints: false`), anti-spam (`1..3`=100%, `4..6`=40%, `7+`=0%), validação de escala/bounds e `enforceAntiAbuse`.
- **Frente F (`config/expansions.default.json`, `sanctuaryExpansions.js`):** escrituras sobre os 13 locks (`Ala I→II→III`, `4` viveiros com zero criaturas de brinde, `dressing_01..04`, `lighting_unlock`, `3` presets `6500/14500/22000`), Galeões apenas em progressão, Mercado Global `5%` escrow antes de aplicar, aplicação atômica/idempotente com `refundItem`.
- **Fixes QA Read-Only (`server/main.js`, `sanctuaryExpansions.js`, `sanctuaryDb.js`, `sanctuaryService.js`):** corrigido blocker de boot (`createSanctuaryExpansions` -> import direto do módulo), contrato único `db.recordExpansionOp(opPayload)` + `deleteExpansionOp`, `sanctuaryService.{getRoomId,updateConfig}`, `galleonsCurrencyAdapter` criado antes de `createSanctuaryRecipes` e preços de presets alinhados.
- **Verificação & Pacote:** **`97/97` pass** (`viccs-housing` + `fix-14o-sanctuary-housing.test.js` + `housing-integration.test.js`), **`34/34` pass** (`web_accio_adminDashboard`), `START_SERVER_OK`. `server_1.21.1.0.0.14o.zip` (`242.929.296` B, `3.136` entradas, `82` overrides, SHA-256 `688a368da6df6aa33aa44e9993d2b10845b6bd0ab3868faeabd1e5957f45513b`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), rollback `pre_14o_14n`.

---

## [0.4.74] — 2027-01-01

### Wave `1.21.1.0.0.14n`: PvP HUD Igual aos Mobs, Debuffs Pesados + `Imperius` (`Mente Controlada`), VFX no Alvo para Todos & Layout Ajustável
- **PvP HUD (`mob-glyph-bridge.js` + `mobHealthState.js` + `damageNumberService.js`):** causa raiz — `defaultResolveActorPos()` só consultava NPCs (`player:<id>` virava `NaN`). Corrigido para resolver jogadores remotos ao vivo (+`Z+20`, ocultando `isSelf`), refresh periódico de posição de players `wounded`/`critical` e `damageNumberService` priorizando posição viva da vítima + `sourcePlayer` emitindo `dealt` igual aos mobs (`25/25` pass).
- **Debuffs pesados + Balanceáveis (`viccs-spells`):** coleção `debuffs` (`16` entradas) adicionada em `config/balance.{default,manifest}.json` com hot-reload `5s`; `Imperius` (`control_curse`) → **`Mente Controlada`** (`9000ms`, `12/1500ms`); broadcast `viccs:spells:targetDebuffVfx` (`apply`/`clear`, mesmo VW até `4500 cm`) renderizando VFX periódico (`450ms`) sobre o alvo para todos os observadores.
- **Notificação de debuff ajustável (`viccs-ui` + `viccs-spells/ui/debuffs`):** widget **`Alertas de Debuff`** (`debuffs`) arrastável/escalável/opacidade/ocultável no Editor de Layout da HUD, persistido em `viccs-ui/server/service.js` (`HUD_LAYOUT_WIDGETS` + `opacity`/`scale`) e encaminhado via `viccs:ui:debuffLayout`.
- **Verificação & Pacote:** **`71/71` pass** (servidor `14n` + `14j` + `viccs-spells` + `viccs-core`), **`34/34` pass** (`web_accio_adminDashboard`), `START_SERVER_OK`. `server_1.21.1.0.0.14n.zip` (`241.127.635` B, `3.078` entradas, SHA-256 `8edaf4160e59483eb0d11bd3a9b8258e4ae37e6033c66445bf08f3c6224db715`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), rollback `pre_14n_14m`. *(Housing Sala Precisa: somente Fase 0 lida e provada no disco; zero alteração em `viccs-housing`.)*

---

## [0.4.73] — 2027-01-01

### Wave `1.21.1.0.0.14m` (`logs/94` + `logs/95`): Fila Invisível (`8s`) + Cargos, Fix `CF Error 25`, PvP HUD, Lifeskills `ALT` & Paredes, `ABL_WandCast`
- **Fila indiana invisível pós-loading (`viccs-loading`):** `minDisplayMs: 8000`, `queue.default.json` (`Fundador 100 / Staff 80 / VIP 50 / Padrão 0`, `entryIntervalMs: 1500`, `maxWaitMs: 45000`), `queueService.js` com hot-reload `5s`, FIFO por cargo e zero exposição ao jogador (`23/23` pass).
- **Dashboard — Aba `Fila & Cargos` (`web_accio_adminDashboard`):** `queueEngine.mjs` + `QueueSection.tsx` + `/api/queue/{config,roles,assignments,history}` (CRUD de cargos, player assign, histórico cap 50 e undo) (`34/34` pass, `vite build` OK `3.12s`).
- **Fix `CF Error 25` (`launcher/src-tauri/src/mod_sync.rs`):** causa raiz em `register_mod_in_library()` (atualizava `pathOnDisk` sem sincronizar `installedFile` e `details.mainFileId`). Corrigido + `cleanup_stale_mod_dirs()` para remover pastas órfãs `<modId>_<oldFileId>` (`4/4` testes Rust pass).
- **PvP HUD (`viccs-core` + `viccs-ui` + `viccs-spells`):** `mobHealthState.js` rastreia jogadores (`targetType: 'player'`, `playerDamaged`/`pvpDamage`/`playerDied`/`playerRevived`, dedupe cross-source); `damageNumberService.js` emite `incoming` e `dealt` em PvP; `spell-effects.js` emite `viccs:combat:pvpDamage`; `mob-state-glyph.js` renderiza players ignorando `isSelf` (`5/5` novos pass; `38/39` no conjunto, 1 pré-existente `14h` em `fix-post-deploy-c-combat.test.js`).
- **Lifeskills `ALT` & Paredes (`viccs-lifeskills`):** coleta procedural compartilhada por proximidade (fim do `node_not_discovered`), mensagens PT-BR específicas e bloqueio de superfícies verticais (`normal.z < 0.65`), fachadas/áreas de Hogwarts/Hogsmeade e desnível de telhado (`> 220 cm`) (`20/20` pass).
- **`ABL_WandCast` (`viccs-spells/client/main.js`):** cache `failedCastAbilities` evita spam de warning `UE4Reflection` preservando compatibilidade (`wand-f5` + `viccs-core`: `40/40` pass, `START_SERVER_OK`).
- **Pacotes auditados:** `server_1.21.1.0.0.14m.zip` (`241.085.587` B, `3.072` entradas, SHA-256 `95d54f2d…`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), `dashboard_1.21.1.0.0.14m.zip` (`1.271.141` B, `76` entradas, SHA-256 `2b9a25f8…`, `DASH_CRC=OK DASH_LEAKS=0`), rollback `pre_14m_14l`.

---

## [0.4.72] — 2027-01-01

### Wave `1.21.1.0.0.14l` (`logs/94`): Destravamento Geral `78%` (`server push` + `destroyView`), UI Minimalista & Seletor de Arquivo 1-Clique
- **Causa raiz comprovada em `logs/94`:** `Identity carregada` (`14k`) funcionou (`hogwarts-mp.log:L94257`); todos os jogadores recebiam `WorldReady` e `LoadingFinished` no servidor (`L94671–94693`) e `Teste H` chegou a entrar no mapa (`ArcaneMP3.log:L81733`), mas ficavam presos com `webFocus=true controlsLocked=true` (`L81750`) porque `viccs-loading/server/main.js` não emitia `viccs:loading:close` para o cliente e `client/main.js` não destruía a `WebView 5`.
- **Fix `78%` (`viccs-loading/{server,client}/main.js`):** servidor agora escuta `worldReady` (`85%` + fallback `12s`), `loadingFinished` (`100%` + `viccs:loading:close`) e limpa timers em `playerDisconnect`/`resourceStop`; cliente escuta `viccs:loading:progress`, `viccs:loading:close`, `viccs:characters:sheet:open` e no `finalizeHide()` faz `focusView(false)` + `hideView` + **`destroyView`** + `releaseControls()` com logs `[viccs-loading]`.
- **Barra de mídia minimalista + ícones duplicados (`viccs-loading/ui/styles.css`):** adicionada regra `[hidden] { display: none !important; }` (corrigindo Play+Pause e VolOn+VolOff simultâneos) e rodapé redesenhado para visual sutil/compacto (`.icon-btn` `24px`, `.progress-track` `3px`, `.access-card` enxuta).
- **Seletor universal 1-clique com auto-apply (`web_accio_adminDashboard`):** novo `FilePickerField.tsx` (clique/arraste, progresso XHR e aplicação automática), `POST /api/loading/assets` (`saveUploadedAsset` com magic bytes `.mp4/.webm/.mp3/.ogg/.wav/.png/.jpg/.jpeg/.webp` e `targetField`), aplicado em `LoadingScreenSection.tsx` (`videoUrl`, `posterUrl`, `audioUrl`) e em qualquer campo de arquivo no `FieldControl.tsx`.
- **Verificação & Pacotes:** `15/15` pass (`viccs-loading` + `14k` + `14l`), `29/29` pass (`web_accio_adminDashboard`), `vite build` OK (`4.11s`), `START_SERVER_OK`. `server_1.21.1.0.0.14l.zip` (`241.020.745` B, `3.061` entradas, SHA-256 `cf7b4d81…`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), `dashboard_1.21.1.0.0.14l.zip` (`1.241.530` B, `73` entradas, SHA-256 `b8dce239…`, `DASH_CRC=OK DASH_LEAKS=0`), rollback `pre_14l_14k`.

---

## [0.4.71] — 2027-01-01

### Wave `1.21.1.0.0.14k` (`logs/93`): Fix Entrada/Personagens (`viccs-core`), Destravamento `78%` (`viccs-loading`), YouTube Audio & Upload `.mp4` no Dashboard
- **Causa raiz do bloqueio de entrada (`logs/93`):** `viccs-core/server/main.js` chamava `loadLayeredConfig('viccs-core', defaultConfig)`, que retornava cedo por existir `balance.manifest.json` sem ler `server/data/viccs-core.json` (`isTicketBridgeConfigured() === false` → `hmp-characters` bloqueava entrada/criação com `Sistema de verificação de cadastro indisponível no momento`). Corrigido com `mergeRuntimeCoreSecrets()` (sem mutar `defaultConfig`, log apenas de booleanos, zero segredos).
- **Destravamento da tela de carregamento em `78%` (`viccs-loading/client/main.js`):** adicionado `safetyCloseTimer` (sempre fecha no `loadingFinished` mesmo se `viewReady` nunca disparar), fallback de `25s` no `worldReady`, listener duplo `ready` + `viccs:loading:ui:ready` e reenvio do progresso ao ficar pronto.
- **Áudio do YouTube + vídeo `.mp4`/`.webm` com autoplay automático (`viccs-loading`):** `extractYoutubeVideoId` + `sanitizeAudioUrl` em `server/main.js` (normaliza ID nu de 11 chars e rejeita esquemas inseguros); `autoplay` em `<video>`/`<audio>`, `#yt-audio-host` oculto com `referrerpolicy="strict-origin-when-cross-origin"`, controle via `postMessage`, vídeo mutado quando há áudio YouTube/direto, `autoPlay` aplicado a cada abertura e `destroyYoutubeAudio()` no `viccs:loading:close`.
- **Dashboard — Nova aba `Carregamento` (`web_accio_adminDashboard`):** `server/loadingEngine.mjs`, rotas `/api/loading/{config,videos}` (upload `.mp4`/`.webm` até `250 MB` com magic bytes e escrita atômica, delete seguro, RBAC e auditoria), `src/components/LoadingScreenSection.tsx` (badge `YouTube ID`, barra de progresso XHR, toggles, 3 botões e aviso `.fwpak`), aba em `src/App.tsx` e `tests/loading-section.test.mjs`.
- **Testes alinhados & verificação:** adicionada suíte `server/tests/fix-14k-core-override-loading.test.js`; atualizados `dashboard-sync.test.js` (`14` manifests) e `service.test.js` (mock `character_applications` `approved`); **`52/52` pass** (`node --test`), **`29/29` pass** (`web_accio_adminDashboard`), `vite build` OK (`3.98s`), `START_SERVER_OK`.
- **Pacotes auditados:** `server_1.21.1.0.0.14k.zip` (`241.016.750` B, `3.060` entradas, SHA-256 `963f9079c102deb4ab97852c3781b0eaecbf69fd61f2bc05b5183a7c665f1c9d`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=49 CF_MODS=16`), `dashboard_1.21.1.0.0.14k.zip` (`1.236.388` B, `72` entradas, SHA-256 `85cbf7df00ba7f48397bebdc570504257f3e285ce4e2fedada221ded046b77c2`, `DASH_CRC=OK DASH_LEAKS=0`), rollback `pre_14k_14j`.

---

## [0.4.70] — 2027-01-01

### Wave `1.21.1.0.0.14j` (`logs/92`): Morte no Chão, 20 Feitiços + Debuffs, Slots Rápidos, Tela de Carregamento (`viccs-loading`) & Grimório Gamificado
- **Morte/desmaio derruba no chão (`downedService.js`):** `player.setRagdoll(true)` ao cair em desmaio/`playerDied` (fallback `setCrouching(true)`), `setRagdoll(false)` ao reviver/limpar, listener em `playerDownedEnded`.
- **20 feitiços + Avada letal + Debuffs diegéticos (`viccs-spells/server/spell-effects.js` + `ui/debuffs/`):** eliminados `pvp²` e double shield; efeitos server-side ativos também para nativos (`AvadaKedavra` `9999` letal instantâneo, `Crucio` `75`+`3×25` DoT, `Imperius` `45`, `ExpectoPatronum` auto-cura+escudo sem alvo, `Episkey`, `Incarcerous`, `FiendFyre` AoE, `Oppugno`, `Obliviate`, `Petrificus` ragdoll `3.5s`, `Silencio` `silencedUntil`, `Reducio`/`Engorgio`/`Transformation` `setScale`, `Descendo` ragdoll `1.2s`, `Aguamenti`, `Confundo`, `Depulso` knockback `+420 cm`, `ArrestoMomentum`); `20` `castAbility` quebrados substituídos; overlay `ui/debuffs/` (`zIndex: 185`).
- **Slots rápidos & Cooldown/Mana server-authoritative:** `Expulso`, `Protego`, `Stupefy` e `Revelio` removidos dos 4 slots rápidos e sanitizados no load; cooldown/mana/`silencedUntil`/`manaDepleted` validados no servidor para todos os casts (incl. nativos) com `nativeBlock`/`manaLock`; `Stupefy` CD `0.2s` → `2.5s`.
- **Nova Tela de Carregamento (`viccs-loading`, `49º` resource / `14º` manifesto):** fiel às 2 referências Nano Banana (vídeo/áudio personalizáveis, Play/Pause, Loop, Mute/Volume, logo animada, dica, aviso de cadastro, 3 botões clicáveis, painel `Info`, `zIndex: 250`, hot-reload `5s` no Dashboard).
- **Front-end de feitiços gamificado (`K` + Livro `Grimório`):** 1-clique rápido, micro-botões `1` `2` `3` `4`, drag-and-drop e seção **"Feitiços Nativos · Atalhos Fixos"**.
- **Verificação & Pacote:** `105/105` pass (`node --test`), `23/23` pass (`web_accio_adminDashboard`, `14` manifests), `START_SERVER_OK`, pacote `server_1.21.1.0.0.14j.zip` (`240.995.380` B, `3.056` entradas, `49` resources, SHA-256 `94a1659a…`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `pre_14j_14i`.

---

## [0.4.69] — 2027-01-01

### Wave `1.21.1.0.0.14i` (`logs/91`): Fix TP `(0,0,0)`, Fix `Vector3/Quaternion` & Aba `Moradias` (Coordenadas) no Dashboard
- **Causa raiz comprovada em `logs/91`:** `Casa #1` em `VW=30001` teleportava para `interiorAnchor: (0,0,0)` (`ground snapped: false`) e no disconnect lançava `rotation must be a Vector3 (euler degrees) or Quaternion` (`hogwarts-mp.log:L88801–88803, L88903`; `ArcaneMP.log:L68782–68786`).
- **Guarda server-authoritative (`viccs-housing/server/instances.js`):** `isValidHousingAnchor()` bloqueia origem `< 10 cm`, `NaN`, piso fora de `[-150000, 150000]` e áreas de Hogwarts/dormitórios; `enter()` retorna `interior_not_configured` sem teleportar; `applyPlayerTransform()` usa `player.teleport(x, y, z, { yaw, snapToGround: true, groundSnapDistance: 2000 })`; adicionado `updateAnchors()` para hot-reload.
- **Captura in-game & hot-reload (`commands.js` + `main.js`):** novo comando staff `/housinganchor <default|exterior|cottage_entry|hogsmeade_home|manor_prestige>` e hot-reload `5s` atualizando âncoras ao vivo de `data/overrides/viccs-housing.json`.
- **Dashboard — Nova aba `Moradias` (`web_accio_adminDashboard`):** `server/housingCoordsEngine.mjs` + `src/components/HousingCoordsSection.tsx` (5 âncoras + 7 vilas, parser **Colar `/coords`**, validação server-side, aviso Overland, histórico e undo), `23/23` testes pass e `vite build` verde (`4.37s`).
- **Pacotes auditados:** `server_1.21.1.0.0.14i.zip` (`240.838.740` B, `3.019` entradas, SHA-256 `62ddae58…`), `dashboard_1.21.1.0.0.14i.zip` (`1.208.809` B, `69` entradas, SHA-256 `6b41ef40…`), rollback `pre_14i_14h`, manifest sem BOM.

---

## [0.4.68] — 2027-01-01

### Wave `1.21.1.0.0.14h` (`logs/90`): 9 Correções Críticas (Andar Padrão, Floresta Proibida, Whitelist Fail-Closed, Revive, Housing Real, PvP Skillshot, Blip IDV & HUD Overlay)
- **Movimento RP (`1`):** `LocalPlayerGait.setWalkDefault(true)` em `viccs-ui/client/main.js` — andar padrão, `C` alterna corrida leve, `Shift` corrida rápida.
- **Mapa `M` — Floresta Proibida (`2`):** `viccs-ui/client/main.js` repassa `zones` e escuta `viccs:ui:worldmap:zones`; polígono `forbidden_forest_danger` (`#A62626`) cobrindo toda a Floresta Proibida em `viccs-zones/config/default.json` e `server/data/viccs-zones.json`.
- **Segurança — Cadastro aprovado obrigatório (`3`):** causa de `jefersonmoraes4248` e `cruz1527` entrando sem cadastro: curto-circuito de `ViccsCore.config.load()` quando existe `balance.manifest.json` ignorava `server/data/viccs-characters.json`. Corrigido com merge explícito, `ticketBridge.js` validando `status === 'approved'`, `hmp-characters/dist/server.js` fail-closed em `beginCreate`/`confirmCreate` e `creator.js` com `requireCode: true`.
- **Revive vs Ala Hospitalar (`4`):** `downedService.js` agora tem `clearDownedState()` e escuta `viccs:admin:playerRevived`, `viccs:admin:playerHealed` e `playerDownedEnd`; `viccs-admin` e `hmp-admin` limpam `downed` imediatamente ao reviver/curar.
- **Housing real front ↔ back (`5`):** removidos 100% dos mocks em `ui/hub` e `ui/shop`, corrigido protocolo CEF (`CustomEvent` / objeto), conectados Galeões (`viccs-economy.policy` + `hmp-banking`) e Cristais (`spendForPlayer` / `creditIdempotent`), tiers canônicos, 1ª casa sem `houseId`, botões Alugar/Comprar, `rentExpiresAt` SQL, `mode === 'buy'`, `propId`, `origin: 'crafting'` e `houseInventory` enriquecido.
- **PvP ON sem auto-target (`6`):** `aim: 'skillshot'` e `curses: 'crosshair'` em `downedService.js` e `viccs-zones/server/modifiers.js`.
- **Sem pontos pré-criados do Housing (`7`):** `hub.npcs: []` em `villages.default.json` e `data/viccs-housing-villages.json`, `map.enabled: false`; acesso exclusivo via NPC Creator.
- **Blip de NPC na IDV (`8`):** PNG raw HL `UI_T_MiniMap_RelationshipConversation.png` copiado de FModel; NPCs de `#7dd3fc`/`#7cc4ff` → bordô `#6D1B2A` e ouro `#D89B35` no mapa, minimapa e bússola.
- **HUD sob Housing (`9`):** `zIndex: 218` (`210` decorate), `Hmp.input.controls.acquire/release`, `viccs:ui:menuState` e `activeExternalOverlays.size > 0` em `shouldShowHud()`.
- **Verificação & Pacote:** `141/141` pass (`node --test`), `18/18` pass (`web_accio_adminDashboard`), `START_SERVER_OK`, pacote `server_1.21.1.0.0.14h.zip` (`240.830.600` B, `3.017` entradas, `40` arquivos, SHA-256 `3317b2a3b732c55f21a098d4bbf4bdf18d7c0bcd906bb0bb85ce0599cef121dc`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `pre_14h_14g`.

---

## [0.4.67] — 2027-01-01

### Housing Wave `1.21.1.0.0.14g`: Catálogo de 7 Vilas (`pending_capture`), Fix NPC Creator & Blips Mapa/Minimapa
- **Catálogo de vilas honesto (zero coordenadas inventadas):** criados `viccs-housing/config/villages.default.json`, `server/data/viccs-housing-villages.json` (incluído no ZIP apesar do `.gitignore`) e `viccs-housing/server/villages.js` (`1` Hub verificado em `FT_CentralHogsmeade` `385297, -521734, -81896.8` com `2` NPCs; `7` vilas e `27` lotes `pending_capture` com `position: null`).
- **Fix NPC Creator (`housing_shop` / `housing_broker`):** adicionados em `viccs-quests/server/service.js` (`buildLocationInteractionsCatalog`) e corrigido merge por `id` em `viccs-builder/server/catalogs.js` (`mergeLocationInteractionsById`) para impedir que a lista remota oculte ações locais.
- **Blips no mapa mundial e minimapa configuráveis:** criado `viccs-housing/server/map-blips.js` (`viccs_housing_*`, nunca sobrescreve `admin_blip_*`, ignora não verificados, emite `viccs:map:housingBlipsUpdated`), integrado a `viccs-ui/server/worldmap-bridge.js`, mais categoria **`Mapa & Minimapa`** (`8` chaves `map.*`, hot-reload `5s`) em `viccs-housing/config/balance.manifest.json`.
- **Correções críticas do QA somente leitura:** `readHubNpcs()` agora lê `getHub()?.npcs`, `normalizeHub()` preserva `areaId`/`regionId`/`coordsStatus`, classificação de NPCs aceita `behaviorId`, `viccs-housing/server/commands.js` migrado para `hmp-lib.command.createRouter` + `events.on('chatCommand')` com `isStaff()` assíncrono (`viccsAdmin` / `viccsCore.roles.getPlayerRoleInfo` / `hmpAdmin` / `hmpCore`), e `worldmap-bridge.js` prioriza `housingApi?.mapBlips?.get?.()?.getBlips`.
- **Verificação & Pacote:** `54/54` pass (`node --test`), `18/18` pass (`web_accio_adminDashboard`), `START_SERVER_OK` (`-CheckOnly`), pacote `server_1.21.1.0.0.14g.zip` (`240.483.419` B, `2.986` entradas, SHA-256 `90150bfb35ffac5227d45c6bead0b29c410764299539e98e5bf511a376c8ba24`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_GITIGNORED_VILLAGES=True CF_MODS=16 RES_COUNT=48`), rollback `pre_14g_14f`.

---

## [0.4.66] — 2027-01-01

### Migração ArcaneMP `v1.21.1` (`1.21.1.0.0.14f`): Epic Games, Wand Look (`v9`), Fix `isEquipped` & Housing no Dashboard
- **OBRIGATÓRIO PARA JOGADORES E SERVIDOR:** atualização conjunta para **`ArcaneMP v1.21.1`** (corrige boot na Epic Games, troca de estilo visível para terceiros e Elder Wand/varinha padrão invisíveis).
- **Wand Look (server-authoritative appearance):** migration **`v9`** (`viccs_character_wands.wand_look_json`), helper `viccs-characters/server/wand-look.js` (cor/textura `shaft`/`handle`, `scale`/`length` `0.5..2.0`, guarda Elder Wand), reapply no spawn/relog e fix `player.wand.isEquipped()` → `equipped()` em `viccs-lifeskills/server/main.js:536`.
- **Smoke Test Staff (`/testwand1211`):** `viccs-admin/server/smoke-wand-1211.js` (`status`, `color`, `scale`, `length`, `texture`, `reset`, `elder`, `transmog`).
- **Housing no Dashboard de Balanceamento:** criado `viccs-housing/config/balance.manifest.json` (`13º` manifesto descoberto automaticamente por `manifestEngine.mjs`: tiers, tetos `60/120/220`, preços, vantagens com teto, baú `40/70/100`, score/anti-spam, ranking sazonal, RBAC, histórico e undo) + **hot-reload `5s`** em `viccs-housing/server/main.js`.
- **Pacotes & Manifest sem BOM:** `arcanemp-client-1.21.1.zip` (`9c50a860…`, `325.728.215` B, `CRC=OK`), `server_1.21.1.0.0.14f.zip` (`ff6ee9c4…`, `240.430.724` B, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=48 CF_MODS=16`), rollback `pre_14f_14e`.

---

## [0.4.65] — 2027-01-01

### Migração ArcaneMP `v1.21.0` (`1.21.0.0.0.14e`) & Sistema de Housing Instanciado (`1.20.3.0.0.14d`)
- **OBRIGATÓRIO PARA JOGADORES E SERVIDOR:** ArcaneMP atualizado para **`v1.21.0`**. Players e servidor devem atualizar juntos!
  - **Voice normalization:** microfones baixos e altos nivelados (grito continua mais alto; mic muito baixo pode levar alguns segundos de fala para estabilizar). `viccs-voice` continua usando APIs nativas V8 (`Speech.*`/`Voice.*`), zero `getUserMedia` em CEF.
  - **CEF & Billboards:** páginas desenhadas na CPU em drivers AMD anteriores ao Adrenalin `26.1.1` (ou após 2 crashes de GPU); 1 processo por resource (`viccs-ui`: `14` views — atenção a recuperação/estabilidade); **billboard budget `0/32`** (zero uso de billboards no Accio).
  - **Mods:** correção nativa de `Error_ModStageFailed` (arquivos travados/read-only).
  - **Pacotes & CDN:** nomes `.fwpak` passam a incluir hash; adicionado `"download-origin-secret": ""` em `server/server.example.json`.
  - **Telemetria MafiaHub:** servidores com `server-token` ativo (`<SET>` em `server.json`) enviam performance, contagem de players e crashes 1×/min para a MafiaHub.
  - **Smoke Test Staff (`/test1210`):** criado `server/resources/viccs-admin/server/smoke-1210.js` cobrindo `status`, `squid` (`World.startEvent`), `broom` (`Broom.setDismountEnabled`), `frames` (`Frames.getStats`), `region`, `nightwear`, `blink`, `eyes`.
  - **Cliente empacotado:** `launcher/dist-assets/client/arcanemp-client-1.21.0.zip` e `launcher/manifest.example.json` atualizados para `v1.21.0` (sem BOM).
- **Sistema de Housing Instanciado (`viccs-housing`, wave `1.20.3.0.0.14d`, commit `3ba9621d`):**
  - `4` referências visuais Nano Banana estilo *The Sims 4* + bordô/ouro.
  - `48` resources (`30` `hmp-*` + `18` `viccs-*`), **`105` tabelas MariaDB** (`37` `hmp-*` + `68` `viccs-*`, `+7` `viccs_house*`).
  - `virtualWorld = 30000 + houseId`, 3 tiers fora de Hogwarts (`60/120/220`), `388` props reais + `4` Marcenaria `ls_*` + `16` PNGs raw HL, loja NPC Hogsmeade, anti-P2W (Cristais só cosméticos), score só prestígio (sem Taça das Casas), QA somente leitura com 5 bugs críticos corrigidos (`31/31` + `21/21`).

---

## [0.4.64] — 2027-01-01

### Waves `12q`–`14c`: Gringottes, Mercado Global, Criador (`FT_HW_HospitalWing`), Radial Admin `F6`, `412` Props, HUD Overlap & Sync Completo do Cortex
- **Entregas consolidadas em `main` (`bfc04c7` → `1740e0d`):**
  - `bfc04c7`, `9c07cd0`, `097af9f`, `834a0fb` (`12q`–`12t`) — árvores na base (`Alt+F` até `10,5 m`), `Shapes from/to`, relógio vivo, tooltip `Alt`, VFX Niagara/varinha, mana na coleta com estorno, PT-BR `Corte de Madeira`, sinergia talentos/XP/economia, spawn Overland no criador, drops atômicos, notificações à esquerda e guarda de Transformation.
  - `bfcf239`, `2500ae3`, `fe86555` (`12u`–`12v`) — HUD Chronix-Accio + barra de XP, remoção do `F10` nativo, mapa medieval de zonas + blips em papel, ícones reais HL no Builder, `ESC` Gringottes/HUD, aba Launcher no admin do site, `launcherEngine.mjs`/`LauncherSection.tsx` no dashboard, clip circular de blip e filtro de sentinela stuck `500ms` de Transformation.
  - `6e00fe6`, `7b7eef2`, `5773b49` (`12w`–`12y`) — **Cofre/Baú de Gringottes** vinculado ao personagem (Ragnok, `viccs_gringottes_{accounts,items,ops}`, transferência atômica 2 fases, degraus `20`/`40`/`60` + expansão por Cristais, listener CEF + watchdog, chave `soulbound` `gringottes_vault_key` com `UI_T_Quest_KeyOfAdmittance.png`, ações `gringottes_vault`/`gringottes_issue_key`, `backpackItems` reais), spawn pós-criação no Beco Diagonal e brasão `ACCIO_4Colors_RBG.svg` em cross-fade.
  - `5b0908e` (`12z`) — **Mercado Global** (`viccs_market_{listings,deliveries,trades,ops}`, escrow, order book, price discovery, taxa `5%` em Galeões, Cristais bloqueados, entregas atômicas, ação NPC `market_open`) e enriquecimento visual de itens no cofre de Gringottes.
  - `29fa499`, `60bb239`, `f5e7449`, `28c3e82`, `e699ab5`, `2d356bb` (`13a`–`13f`) — `mods-registry.default.json` determinístico (`16` mods ativos em `server/server.json`), taxonomia nativa no criador, Director Cam `F4` (`ESC` + `hideHud`), swatches honestos (`.is-indexed` sem reciclagem módulo 32), interior iluminado `FT_HW_HospitalWing`, colisão sempre ativa (fim `MOVE_Falling`) e normalização cross-map em `hmp-spawn`.
  - `a222d79`, `d439c5e` (`14a`–`14b`) — **Menu Radial Admin `F6`** (`mod`+, invisível a jogadores, auditoria `admin.radial.denied`, `13` ações alinhadas servidor⇄UI, RBAC `open-polyzone` só `super_admin`, `ESC` 1 nível por vez, favoritos por `characterId`, `13` ícones raw HL), **catálogo completo de `412` props reais** no Build Editor (`15` categorias, `145` ícones raw HL), hardening de `builderAccess.passcodes` (`scrypt` + `timingSafeEqual` + `VICCS_BUILDER_PASSCODES`), mod `#12` (`1868403` `unresolved`), `diagon-alley` alinhado e `hogsmeade-station` `z: -84839.85`.
  - `85a126b`, `1740e0d` (`14c` + docs) — `exitCreatorBackdrop()` sempre emitindo `enabled: false` (elimina rubberband), `#hud-compass-marker-pill` fora dos graus, `.hud-minimap-region` sem overflow, pacote `server_1.20.3.0.0.14c.zip` auditado (`2.913` entradas, `239.921.912` B, SHA-256 `088fb9aa…`, rollback `pre_14c`), notas de deploy `12v`–`14c`, specs Gringottes e atualização de `PROJECT_STATUS.md`/`README.md`.
- **Sincronização Completa do Cortex & Memória (`2027-01-01`):**
  - Corrigida contagem real de tabelas MariaDB no código de `91` (`54` `viccs_*`) para **`98` tabelas** (`37` `hmp_*` + **`61` `viccs_*`**, sendo `+7` novas em `viccs-economy`: `viccs_gringottes_{accounts,items,ops}` e `viccs_market_{listings,deliveries,trades,ops}`).
  - Atualizados `.agent/context/{architecture,stack,database_schema}.md`, `.agent/memory/{active_task,todos,changelog}.md`, `.agent/overview/PROJECT_STATUS.md` e `README.md` para HEAD `1740e0d` (código `14c`: `85a126b`), `123` arquivos `*.test.js`, `2.107` arquivos em `viccs-ui/ui/` (`2.020` assets, `427` em `hl/`), `145` ícones em `viccs-builder/ui/assets/hl-props/`, `13` em `viccs-admin/ui/assets/hl/` e `118` pastas em `.agent/vps/updates/`.
- **Verificação re-executada (`2027-01-01`):**
  - `node scripts/sync-news-content.mjs --check`: **OK (`7` arquivos sincronizados)**.
  - `npm --prefix web_accio_adminDashboard test`: **`18/18` aprovados** (`4` de `6` arquivos em `tests/`, `446ms`).
  - Registros `14b`/`14c`: `76/76` (`14b`), `73/73` (`14c`), `CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`.

---

## [0.4.63] — 2026-12-31

### Waves `12f`–`12p`: `viccs-items`, `viccs-lifeskills`, AutoSeason, Guia de Colecionáveis, Pedra da Lua Rota Única `Alt+F` & Sync Cortex
- **Entregas consolidadas em `main` (`1d02275` → `1be4336`):**
  - `1d02275`, `3ee066e` — dano flutuante, notificações IDV, desmaio seguro, XP Guia, `playerDamaged` real, escala/crítico proporcional e toast reward PT-BR.
  - `ed39525`, `ced5c59` — **`viccs-items`** (`priority 21`), seção Itens no `web_accio_adminDashboard` (`itemsEngine.mjs`, `ItemsSection.tsx`) e proxy seguro `/api/item-assets` (`fw://`).
  - `6933aa6`, `9091f3b`, `6e35c5f`, `f7bd3a6` (`12i`–`12l`) — **`viccs-lifeskills`** (`priority 32`, 3 cadeias, 13 estações, 12 nós estáticos, 35 receitas, 4 tabelas `viccs_lifeskill_*`), `StationsSection.tsx`, rework `ESC` sem avatar, levelup animado, anti-flicker, coleta com varinha/foco, SFX suave e PTT `Mouse 4`.
  - `b837ee0` (`12m`) — **AutoSeason server-authoritative** (`viccs-core/server/calendarService.js`, `19` exports), relógio circular estilo Don't Starve (`season-clock.{js,css}`) e `CalendarSection.tsx` (`dashboard_1.20.3.0.0.12m.zip`).
  - `0edb22f` (`12n`) — gathering real, ritual imediato `Alt+F`, prompts diegéticos, modal `Aguarde` GPU (`hmp-ui/dist/index.html`) e Relógio no Editor de HUD (`seasonClock`).
  - `599562f` (`12o`) — **Guia de Colecionáveis** no Livro (`viccs-collectibles`, `priority 54`, 5 categorias incl. `field_guide` Revelio/Accio, 14 desafios, busca anti-spoiler, silhuetas e celebração `variant-collectible`). Supabase `launcher_manifest` virado em `1.20.3.0.0.12o` sem BOM.
  - `1be4336` (`12p`) — scanner procedural vivo (`ensureStarted` idempotente + `[procedural-diag]` imediato + `hmp-audio` declarado), `collectiblesView` na whitelist (`viccs-ui/server/service.js:660`), Pedra da Lua em rota única `Alt+F` (`hmp-loot.json` `suppressGameLoot.moonstones: true`, `handleSpellCastOnNodes` bloqueado para `moonstone`) e dedup no Olho Mágico (`ui/eye/app.js`). Pacote `server_1.20.3.0.0.12p.zip` auditado (`ALL_12P_CHECKS_PASSED`, rollback `pre_12p`).
- **Sincronização Completa do Cortex (`sync full project overview`):**
  - Corrigida contagem real de tabelas MariaDB no código de `90` para **`91` tabelas** (`37` `hmp_*` incl. `hmp_schema_migrations` + **`54` `viccs_*`**, incluindo **`viccs_economy_daily_mint`** em `viccs-economy/server/service.js:418`), `16` streams `MySQL.migrate` VICCS (`40` versões) + `17` HMP = **`57` versões** + `2` tabelas via `CREATE TABLE IF NOT EXISTS`, e `viccs-ui` DB `v6` (`system_prefs_json`).
  - Atualizados `.agent/context/{architecture,stack,database_schema}.md`, `.agent/memory/{active_task,todos,changelog}.md`, `.agent/overview/PROJECT_STATUS.md` e `README.md` (`17` `viccs-*`, `2.092` arquivos em `viccs-ui/ui/` / `2.013` assets / `425` em `hl/`, `web_accio_adminDashboard` com `ItemsSection`/`StationsSection`/`CalendarSection`).
- **Verificação re-executada (`2026-12-31`):**
  - `node scripts/sync-news-content.mjs --check`: **OK (`7` arquivos)**.
  - `npm --prefix web_accio_adminDashboard test`: **`18/18` aprovados** (`4` suítes, `390ms`).
  - Registros da wave `12p`: `node --check` `10/10`, suítes alvo `234/234` (`29` arq.), `QA PASS` (`0 BLOCKER`), `start-server.ps1 -CheckOnly` OK.

---

## [0.4.62] — 2026-12-30

### ArcaneMP `1.20.3`, Progressão, Painel Web, Desmaio/PvP/Loadouts/Glifo (`12a`–`12e`), Launcher `v0.0.10.a` & Sync Completo do Cortex
- **Entregas consolidadas em `main` (`2207b87` → `0589490`):**
  - `2207b87`, `fc79be6`, `79dd48d` — **Launcher `v0.0.10.a` (`0.0.10`) LIVE + Envio de Log do Cliente:** `client_log.rs`, `SendClientLogModal.tsx`, redação `[REDACTED]`, `.zip` `8 MiB`, rate limit `1/5 min` e Edge Function `submit-client-log` v2 (`ACTIVE`, `verify_jwt: true`, Supabase Vault `0.3.2`).
  - `e82fd90`, `9eb399d` — Mapa mundial em alta resolução com pirâmide de tiles e fechamento do HUD com alertas diegéticos e feedback de XP.
  - `30ea10f` — **Migração ArcaneMP `v1.20.3` · `Framework-46.1.0`** com limites explícitos (`max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`) e `LOCAL_HMP_PATCHES.md`.
  - `c6849f9`, `7325431` — **Progressão, `viccs-collectibles`, `viccs-talents` & `web_accio_adminDashboard/`:** `balance.manifest.json`, hot-reload `5s`, RBAC, cache JWT SHA-256 `20s`, rate limit, CSP/HSTS, conflitos 3 vias, órfãos e `/api/server/*` restart programado.
  - `fb07b9b`, `b8cea12`, `eeaf5c1` — **Desmaio (`downedService.js` + `ui/downed/`), PvP global (`viccs-zones`), atalhos remapeáveis (`F7`), loadouts I–IV persistentes (`v2`/`v3`), `Nox` por voz, glifo diegético de mob (pool `12` nós GPU, `<=25m`) e minigame gerenciável com reativação automática das `18` lições (`viccs-classes` v3).**
  - `d88a30d`, `49cd8c5`, `b1b4104` — Cargos escolares e profissões no `F4` + export `professions`, recompensas de XP configuráveis em diálogos/quests (`viccs-xp.example.json`) e brasão neutro de Hogwarts (`seals/hogwarts-crest.png`) para personagens `Sem Casa`.
- **Sincronização do Cortex (`sync full project overview`):**
  - Corrigida deriva documental em `.agent/context/{architecture,stack,database_schema}.md` (`13` → **`15` resources**, `41` → **`49` tabelas VICCS / `86` totais / `55` versões**, `submit-client-log` v2 ativo, `web_accio_adminDashboard/`), `.agent/overview/PROJECT_STATUS.md`, `README.md` (caminho exato `.agent/vps/updates/1.20.3.0.0.12e/launcher/manifest.v1.20.3.prepared.json` e referência dual `LOCAL_HMP_PATCHES.md` + `hmp-inventory-local-patch.md`) e `.agent/memory/todos.md`.
- **Verificação re-executada (`2026-12-30`):**
  - `server/resources/**/*.test.js` + `server/tests/*.test.js` (`63` arquivos): **`548/548` aprovados** (`0` falhas, `13.51s`).
  - `web_accio_adminDashboard` (`npm test`, `3` suítes): **`14/14` aprovados** (`0` falhas, `0.36s`).
  - `shared/news-content` + `website/tests` + `launcher/tests` TS: **`14/14` aprovados** (`0` falhas, `0.34s`).
  - `node scripts/sync-news-content.mjs --check`: **OK (`7` arquivos)**.

---

## [0.4.61] — 2026-12-29

### Hub do Menu de Pausa, `viccs-classes`, Cerimônia do Chapéu Seletor, Gestão de Quests, Crosshair (`11a`–`11i`) & Sync Geral
- **Entregas commitadas em `main` (`140e799` → `e3adf04`):**
  - `140e799` — **Hub do menu de pausa (`viccs-ui:4`):** evolução do Livro do Jogador (`ESC`) com perfil à esquerda, destinos em 2 colunas, `viccs_hub_preferences`, `viccs_problem_reports` e snapshot server-side (`server/hub-snapshot.js`).
  - `e5ecc53` — **Correções `logs/62` (`viccs-ui`, `viccs-spells`):** Grimório real no Livro (fonte única), scroll interno do modal `K`, badges `TAB 4–8` sincronizados ao vivo na grade, compartimento seguro com motivos reais PT-BR e imagens originais HL + nomes legíveis no Equipamento 3D.
  - `7f337da` — **Ciclo escolar completo (`viccs-classes`, `priority 52`, `viccs-core` XP):** Painel do Aluno, Painel do Professor (`viccs_class_teachers`), Minigame de aprendizado em canvas CEF (39 feitiços, validado no servidor) e `xpService.js` (`viccs_character_xp`, `viccs_xp_ledger`, `server/data/viccs-xp.json`).
  - `0a8027c` — **Boot fix `viccs-classes`:** alinhamento para `Imports.get` e APIs reais do host (fim de `Exports.import is not a function`).
  - `b858fbb` — **Cerimônia do Chapéu Seletor em fila (`viccs-sorting:3`):** `ceremony-queue.js`, `viccs_sorting_ceremonies`, `viccs_sorting_ceremony_queue`, método Pottermore existente (`12` dilemas + `1` Hatstall), desempate determinístico `["G","R","H","S"]`, escolha final minigame vs `preferred_house`, cachecol `Neck_001_Basic`, envio aos Salões Comunais e XP `milestone_completed`.
  - `34dcfaf` — **Correções `logs/65` (`viccs-admin`):** capability `admin.school.manage` registrada em `ALL_CAPABILITIES` e contenção/scroll da aba **Blips do Mapa**.
  - `0a17d05` — **Painel de Gestão de Quests (`viccs-quests:2`):** `ui/editor/`, `admin.quests.manage`, `/questsadmin` + botão no `F4`, `viccs_quests`, `viccs_character_quest_steps`, seed idempotente `onboarding_diagon` e recompensas de XP por etapa/total.
  - `490e15f` — **Fix abertura Painel do Professor (`viccs-classes`, `viccs-ui`):** `Events.onClient` + log estruturado `[teacher:open]` e aviso visível em recusa.
  - `3a0f7db` — **Crosshair personalizável (`viccs-ui:5`, `/mira`):** editor estilo Valorant/CS2 (`ui/crosshair/`), até `12` presets (`viccs_crosshair_presets`), código `ACCIO-XH1:...`, PNGs raw `UI_T_Map_Reticle.png` e `UI_T_TUT_AimMode.png`.
  - `7330e55` — **Fixes `logs/67` (`viccs-ui`, `viccs-classes`):** detecção dupla `mouse2` + poll `33ms` + `[crosshair:diag]` + `z-index: 9999`, `INSERT IGNORE INTO viccs_class_lessons`, catálogo completo das `18` aulas no Painel do Professor e `updateLesson` auditado.
  - `e3adf04` — **Endurecimento da âncora da crosshair (`viccs-ui`):** `#hud-crosshair` fora de `#hud-root` com `#xh-anchor` (`left: 50%; top: 50%; width: 0; height: 0;`) e offsets inteiros `Math.round` (`0.00px` de desvio em `1360x768` e `1920x1080`).
- **Pacotes VPS gerados:** `1.20.1.0.0.11a` até **`1.20.1.0.0.11i`** (`944` arquivos, `131.576.315` B, SHA-256 `fa1f7a3fb86d64a16160278e9a797b9ca3c15b011f5085336de05b81f92a0b44`; rollback `11h`; deploy remoto pendente por ausência de SSH/RDP).
- **Verificação (`2026-12-29`):**
  - `server/resources/**/*.test.js` (`41` arquivos): **`431/431` aprovados** no working tree (**`428/428` isolado em `e3adf04`**).
  - `shared/news-content/news-content.test.ts` + `website/tests/newsEditorSchema.test.ts`: **`10/10` aprovados**.
  - `node scripts/sync-news-content.mjs --check`: **OK (`7` arquivos)**.

---

## [0.4.60] — 2026-12-28

### Sync Completo de Overview/Cortex, Re-Validação de Testes & Regra Permanente FModel
- **Regra permanente registrada:** `C:\Ferramentas\FModel\Output\Exports\Phoenix\Content` (PNGs originais HL com nome raw) adicionada em `.agent/global-rules/rules.md` (Regra 12), `.agent/guidelines/ui_ux.md` (Regra 8) e `.agent/implementation-plans/assets-hl/contexto-assets-hl.md`.
- **Correções de deriva documental encontradas na auditoria do disco e do git:**
  - `origin/main` atualizado de `efa9c30` para **`97311ac`** (`b0015cd`, `18466bb` e `97311ac` já estão commitados e enviados) em `README.md`, `PROJECT_STATUS.md`, `active_task.md`, `stack.md` e `todos.md`.
  - `client/.mafiahub/build-manifest.json` confirmado em **`1.20.1`** (`channel=stable`, `framework=v46.0.0`, `commit=c4c93b1fd88f5822b45737c54269dc1961f59eea`); apenas `client/build-manifest.json` na raiz permanece em `1.16.1`.
  - `.agent/context/database_schema.md`: contagem exata atualizada para **`59` tabelas / `42` migrations** (`37` HMP / `17` migrations + `22` VICCS / `25` versões em `11` streams, incluindo `viccs_radial_bindings` v3 em `viccs-ui` e `v8` em `viccs-characters`).
  - `.agent/overview/PROJECT_STATUS.md`: corrigido `implementation-plans/` raiz de `18` para **`17` `.md`** (removida menção a `plano-implementacao-menu-radial-tab.md` inexistente) e detalhados os untracked reais em `.agent/`.
  - `server/README.md`, `launcher/README.md`, `.agent/context/arcanemp-scripting-foundations.md` e `.agent/memory/past_bugs.md`: alinhados para `ArcaneMP 1.20.1` local / `1.20.0` live e `viccs-voice@0.1.0` server-authoritative (`cast: true`).
- **Verificação re-executada (`2026-12-28`):**
  - `server/resources/**/*.test.js`: **`396/396` aprovados** (`34` suítes, `0` falhas, `13.2s`).
  - `shared/news-content/news-content.test.ts` + `website/tests/newsEditorSchema.test.ts`: **`10/10` aprovados** (`0` falhas, `0.7s`).
  - `node scripts/sync-news-content.mjs --check`: **OK** (`7` arquivos sincronizados).

---

## [0.4.59] — 2026-12-27

### Voz Aprendida (`10e`), Menu Radial no `TAB` (`10f`), Correções `logs/61` (`10g`) & ArcaneMP `1.20.1` Local
- **Pacote `1.20.0.0.0.10e` — Critério `"calibrável/conjurável por voz = aprendido"`:**
  - `viccs-voice/server/main.js` e `client/main.js`: removido gate dos 4 slots em `resolveIncantationMatch` (recusa `not_learned` se não aprendido; calibração preservada se desaprendido); `voiceSpells` expõe os `18` públicos `nativeCastable: true`; `Spells.cast(slotIndex)` para equipados e `Spells.castRecord(nativeSpellId, 0)` para aprendidos fora dos slots; logs `[viccs-voice][cast]`/`[calibration]` incluem `equipped=true|false` e `slot=1..4|-`; corrigido coercion `Number(null) === 0`.
  - `viccs-ui/ui/book/voice-tab.*` e `viccs-voice/ui/*`: lista os `18` feitiços (aprendidos primeiro; não aprendidos bloqueados com `"Ainda não aprendido"`).
  - Gerado `server_1.20.0.0.0.10e.zip` (`733` arq., `115.024.500` B, SHA-256 `d2cda585d7a821705c2db0a28a0433fddd87d9c9a3c834dae3d9b51dc3f215be`).
- **Pacote `1.20.0.0.0.10f` — Menu Radial no `TAB` (integrado por contratos):**
  - `viccs-ui/server/database.js`: migration v3 `viccs_radial_bindings` (`character_id`, `slot_index 4..8`, `item_key`, `item_id`, `item_source`, `variation`).
  - `viccs-ui/server/inventory-grid-service.js`: exports `resolveRadialItem` e `useConsumableForRadial` no contrato `inventoryGrid`.
  - `viccs-ui/server/radial-service.js`, `client/radial-controller.js` e `ui/radial/*`: 8 slots (`1=Varinha`, `2=Vassoura`, `3=Montaria`, `4–8=consumíveis/itens`), zero estado duplicado, `[viccs-radial][use]`, `TAB` prioridade `30` (abaixo de `viccs-builder: 80` e `viccs-zones: 66/67`), `ESC`/centro cancela, `1–8` seleciona, UI bordô/ouro HBO sem truncar centro, zero emojis/`backdrop-filter`, integração `Equipar no Radial (TAB)` no inventário.
  - Validado em jogo em `logs/61` (`slot=1..5` + `slot=7 empty_slot`). Gerado `server_1.20.0.0.0.10f.zip` (`738` arq., `115.043.326` B, SHA-256 `9dbb3e39230a88dbc48a1ca7836de901ba5cf501a8b8a88b7cf9345eba9cecb1`, rollback preservado).
- **Pacote `1.20.0.0.0.10g` — Correções `logs/61` (NÃO publicado):**
  - Inventário (`ui/inventory/app.js`, `styles.css`): layout de tile em coluna flex (`.tile-head`, `.tile-icon-wrap`, `.tile-foot`, `.is-narrow`/`.is-compact-tile`), zero sobreposição de ícone sobre peso/quantidade em `1×1`..`4×1` e correção do painel direito em `1024×768` (`minmax(0, 1fr)`). Validado em Edge headless nas 3 resoluções (`1920x1080`, `1360x768`, `1024x768`).
  - Radial (`client/main.js`): `openRadialMenu()` não adquire mais `Hmp.input.controls.acquire()` (`Game.lockControls(true)`). Documentado limite real do binário `1.20.0`/`1.20.1`: `Web.focusView(view, true)` mantém captura de teclado e mouse (sem `setInputMode('GameAndUI')`/`showCursor`).
  - SFX (`config/inventory-grid.default.json`, `grid-engine.js`, `inventory-grid-service.js`, `client/main.js`, `ui/inventory/app.js`): removidos stingers (`COM_38_Chest_Appearing_Stinger`, `fgb_magic_item_pickup_Play`, `UI_Location_Discover_Safe`), removidos `audioCue('uiConfirm')` no consumo de Wiggenweld e `playUiMicroChime()` no consumo; `CONSUME_SFX_POOLS` por categoria (`comer`, `beber`, `pocao`, `planta`, `expansor`) com alternância anti-repetição, cap `900 ms` e cooldown `450 ms`.
  - Gerado `server_1.20.0.0.0.10g.zip` (`738` arq., `115.045.130` B, SHA-256 `d8c4ead8ceb077c1add51214a987c97e57e6201487cd77a29c0ba5da677e4166`).
- **ArcaneMP `1.20.1` (binários locais + zip + `manifest.json` oficial, NÃO publicado):**
  - Confirmados em disco: `client/ArcaneMPClient.dll` (`49.123.184` B, `ed4469a1…`), `client/ArcaneMPLauncher.exe` (`6.678.384` B, `6fc7f3d1…`), `server/ArcaneMPServer.exe` (`22.401.904` B, `ca87f9f3…`), Framework `46.0.0`.
  - Gerado `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` (`258` entradas, `321.710.906` B, SHA-256 `4dc1d8280c7ad1cf43a219a7e9e9dfdb113e4d9bce592c65280d9f0cc68492df`; `1.20.0` preservado).
  - Atualizado `launcher/manifest.example.json` (`1.20.1`, `releaseNotes` sem `cast: false`/teto antigo de 4 slots) e regenerado `launcher/manifest.json` (`42` resources, `5` `requiredFiles` conferidos, SHA-256 `4c240e15…`). `launcher/latest.json` preservado em `0.0.9` sem rebuild do launcher.
- **Verificação (`2026-12-27`):** `server/resources/**/*.test.js` **`396/396` (`34` suítes, `0` falhas)**.

---

## [0.4.58] — 2026-12-26 / Sync 2026-12-27

### Conjuração por Voz Server-Authoritative (`logs/57`–`logs/60`), PTT Único, Rework Visual & Pacotes `10b`–`10d`
- **Frentes A/B/C (`d05d796`, `209a2ed`, `8516e51`):**
  - `viccs-voice` + `viccs-ui`: versão dinâmica em `/voice` e Livro (zero `1.19.3`), aviso de fallback de microfone, medidor `0%` em silêncio/fechamento, estado `"Ouvindo…"` distinto de `"Não foi ouvido"`, botão `"Registrar falha"`, métricas de latência/reembolso e rodapé sem corte.
  - Persistência de microfone (`viccs.voice.device`) e calibração (`viccs.voice.calibration`), ativação server-authoritative (`speechCastEnabled: true`, `cast: true`, rollback lógico p/ `false`), `minPttHoldMs: 120`, trava anti-corrida `inFlightCastByPlayer`, reembolso integral (`forgetPlayer`/`stop`), `targetSpeechId` estrito e `tryPlayCastClip` seguro.
  - `wandToggleSeq` monotônico anti-`bt_revert` no `F5` rápido, telemetria `owner=inventory` + throttle `avatar-hole.js`, `formatErrorDetail` (fim de `[object Object]`) e exports/deps declarados em `viccs-ui`, `viccs-economy`, `viccs-builder` e `viccs-quests`.
- **PTT Único Configurável & Rework Visual (`e6a3adc`, `ffff1c2`):**
  - `viccs.voice.pttKey` (padrão `v`) alinhando `Voice.setPushToTalkKey()` para proximidade e conjuração, proteção `userVoicePttOverride`, detecção de conflitos (`f5`/`f8`/`escape`/`mouse1`/`mouse2`/`k`/`m`/`i`/`alt`/`tab`) e log `[viccs-voice][cast]`.
  - Aba Voz (`viccs-ui/ui/book/voice-tab.*`) e painel `/voice` com rework bordô/ouro, ícones oficiais HL, dicas fonéticas PT-BR (`LU-mus`, `Á-cio`, `bom-BAR-da`), fluxo guiado 1→2→3 e barras animadas `0/3 → 3/3` (Edge headless em `1920x1080`, `1360x768`, `1024x768`).
- **Correções `logs/60` (`e0749db`, `312e6de`, `0945009`):**
  - `unwrapSpellsApi()` com débito único real do catálogo (`Lumos=3`, `Accio=10`, `Incendio=14`, `Bombarda=22`) + `viccs-needs.refundMana` integral em recusas.
  - Lista calibrável saneada para **`18` feitiços equipáveis (`nativeCastable: true`)** (exclui `Expulso`/`Protego`/`Revelio`/`Oppugno`; `Bombarda` público com transporte interno `{ id: 'Expulso' }` isolado; `Glacius` incluído).
  - Estabilização do botão `Calibrar` contra re-render (`lastSlotsKey` + dedup de poll), `timeoutMs: 8000`, instrumentação `[viccs-voice][cal-flow]` e suíte de regressão (mana real, lista equipável e 10 cliques seguidos).
- **Pacotes cumulativos gerados (NÃO publicados na VPS; `10a` segue live):**
  - `1.20.0.0.0.10b` (`115.007.843` B, SHA-256 `ae8fcf3fd9e8aeeac174ce93dc9c9502bfe04ade4c28c18f882d06209986b3d1`)
  - `1.20.0.0.0.10c` (`115.017.202` B, SHA-256 `d5b182386ac3a463050462d3bf60795021da52f38a012f7ea8bafa8c16d15e69`)
  - **`1.20.0.0.0.10d` (mais recente pronto):** `733` arq., `115.020.569` B, SHA-256 `038080fcd6aa8a07cccc03318f42bf0ee2f990602227fcd4d36a244675a53fd6`.
- **Verificação (`2026-12-27`):** `server/resources/**/*.test.js` **`386/386` (`33` suítes)**, Notícias/Editor **`10/10`**, `sync-news-content.mjs --check` **OK (`7` arquivos)**.

---

## [0.4.57] — 2026-12-25

### Preparação Completa `ArcaneMP 1.20.0` (`Framework-46.0.0`), `Launcher v0.0.9.a` & Pacote VPS `1.20.0.0.0.10a`
- **Binários `ArcaneMP 1.20.0` confirmados em disco (`2026-12-22 14:26`):** `server/ArcaneMPServer.exe` (`22.402.776` B) e `client/ArcaneMPClient.dll` (`49.102.544` B) reportam **`1.20.0`**, **`Framework-46.0.0`**, commit **`39e455c497f727b49a32fc0f8c0d9f899b1d00dc`**, mais `client/speech/` (ONNX `zipformer2` + `whisper/tiny.en`).
- **Auditoria upstream `arcane-mp/foundations` (`44ef561` · `v0.15.0`):** `COMPATIBILITY.md` oficial cobre até `1.18` (zero requisito `1.20.0`). `hmp-inventory 0.15.0` continua sem convergência pós-`NATIVE_APPLY_FAILED` e sem `return` explícito em `hmp:character:loading`; mantidos `29` `hmp-*` em `0.12.0` (com patch local `hmp-inventory` intacto) + `hmp-loot` em `0.13.0`.
- **Servidor (diff mínimo):**
  - `server/resources/viccs-voice/package.json`: declarada dependência `viccs-core@1.0.0` (elimina warning de boot visto em `logs/57`) e label `1.20.0`.
  - `server/resources/viccs-voice/config/default.json` e `README.md`: labels atualizados para `1.20.0`, mantendo `speechCastEnabled: false`, `cast: false` e `maxSlots: 4`.
  - `server/resources/viccs-ui/ui/book/app.js`, `voice-tab.js` e `test/voice-settings-ui.test.js`: labels de texto `1.19.3` → `1.20.0`.
- **Cliente limpo no Launcher (`launcher/dist-assets/client/`):** gerado `arcanemp-client-1.20.0.zip` (`258` arq., `321.703.136` B, SHA-256 `ad5faae24feddfe113bc9af780cfa17fe09cc31bb7ae4d17547fece43e60283a`, `BAD_CRC=None`, `BAD_SLASH=0`, `speech/` + `whisper/` + `files/paks/` incluídos) e **removidos todos os `6` zips antigos** (`1.15.1`..`1.19.3`).
- **Launcher `v0.0.9.a` (`0.0.9`) assinado & Manifestos:** bump em `package.json`, `Cargo.toml`, `Cargo.lock`, `tauri.conf.json`, `manifest.rs`, `App.tsx`, `SettingsStage.tsx`, `HomeStage.tsx` (corrigido fallback `'1.16.1'` → `'1.20.0'`), `manifest.example.json` (`42` resources incl. `viccs-voice`), `updater.rs` (asserção `0.0.8.a → 0.0.9.a`). Gerados `Accio RP Launcher_0.0.9_x64-setup.exe` (`8.680.549` B, SHA-256 `c25914d0740bc0c16405de788d61ad3dfb00bb6ca600843fda68e15bb348ef25`), `.sig` (`448` B), `manifest.json` (`42` resources) e `latest.json` (`[OBRIGATÓRIA]`).
- **Pacote VPS Cumulativo `1.20.0.0.0.10a`:** `server_1.20.0.0.0.10a.zip` (`733` arq., `114.993.220` B, SHA-256 `d19fa7639f12a7ed27d7ad4e8868fd4009e16726145997a39c0efd76495e7c4d`, `BAD_CRC=None`, `BAD_SLASH=0`, `LEAKED_COUNT=0`, `DATA_FILES=57`, `RESOURCE_COUNT=42`, `HMP_INV_PATCH=True`, `HMP_LOOT_VER=0.13.0`, `VOICE_CORE_DEP=True`).
- **Publicação LIVE (`2026-12-25`, autorizado pelo Paulo):** VPS atualizada (`:27080` HTTP `200` em `manifest.json`, `arcanemp-client-1.20.0.zip`, `Accio_RP_Launcher_0.0.9_x64-setup.exe` e mod `#1520949`), `launcher-updates` atualizado (`0.0.9` `.exe`/`.sig` + `latest.json`, SHA-256 conferido via HTTPS, `0.0.5`–`0.0.8` preservados) e `public.accio_settings.launcher_manifest` sincronizado via MCP (`0.0.9.a` / `1.20.0` / `46.0.0` / `42` resources).

---

## [0.4.56] — 2026-12-21

### Leva 7 Swarm (`V–AA`, `logs/56`), `Pvp.getVitals` (`spells`), `isDead` recovery, Patch Local `hmp-inventory` & Pacote VPS `1.19.3.0.0.9e`
- **Leva 7 (`V–AA`, QA `APROVADA`):**
  - `a483071` (V + AA + bridge Z — `viccs-ui/client/main.js`, `avatar-hole.js`): roteamento separado por posse de view (`localAvatarViews`/`resolveAvatarStateRoute`) devolvendo `viccs:ui:avatar:state:inventory` ao `hmp-inventory`, logs de transição em `avatar-hole.js`, 15 pontos `[viccs-ui][wand-fsm]` com dedupe sem spam e bridge `voice:*` da aba Voz.
  - `29e419f` (W — `viccs-core`): `findOwnedHolders()`, logs `already_owned` em `info`, guarda `loading -> loaded -> unloading` e isolamento por `epochByPlayer`.
  - `df3a114` (X — `viccs-needs`): leitura real `1.19.3` via `Pvp.getVitals`/`hmp-pvp.vitals` + `isInvulnerable()`, aviso diegético PT-BR com graça `16s`, pausa `setHealthRecovery(false)` e dreno `-5`/`-6`/`-11`.
  - `1208286` (Y — `viccs-ui` inventário): Poção Wiggenweld (`WoundCleaning`) via `potion:use` autoritativo (`Pvp.getVitals` + `isDead()` função, vida cheia sem consumo, remove 1 + `waitForRevision` estrito, rollback `give`, `native.save()`, PT-BR sem `-1` otimista).
  - `c2a5bb5` (Z — `viccs-voice` + `viccs-ui/ui/book`): removido `window.mafiahub` (causa raiz do travamento `/voice`), `createVoicePanelController` seguro e nova aba **Voz** (bordô/ouro, zero emojis, microfone + nível honesto, 4 slots com calibração 3x binária, privacidade local + proximity, `cast: false`).
- **Ajustes finais pré-`9e`:**
  - `558b86e` (`viccs-spells`): 3 leituras fantasma `player.health`/`getHealth` (`heal`, dano e `patronus_ward`) trocadas por `readServerHealthSnapshot` (`Pvp.getVitals`/`hmp-pvp.vitals`) + teste estrito `1.19.3`.
  - `59e9fc9` (`viccs-needs`): `isDead()` agora chama `restoreStarvationStateForChar(charId, player)` para restaurar `setHealthRecovery(true)` no respawn.
  - **Patch local `hmp-inventory/dist/server.js` (gitignored; documentado em `.agent/context/hmp-inventory-local-patch.md`):** upstream `foundations` (`887da8f`, `v0.13.0`) não corrige convergência pós-`NATIVE_APPLY_FAILED` e sobrescreveria PT-BR/ícones HL/`ui.url`. Aplicado patch mínimo (retorno explícito da Promise em `hmp:character:loading` + convergência estrita em `rev + 1` p/ `ROW_MISMATCH`/`UNEXPECTED_ROW` de itens já esperados) + teste permanente `inventory-load-convergence.test.js`.
- **Pacote VPS Cumulativo `1.19.3.0.0.9e`:** `server_1.19.3.0.0.9e.zip` (`733` arquivos, `114.969.370` bytes, SHA-256 `b9b5e1418cd8e1059d26e8827768c7cf1d494cc0eb39c773184ee36a4b5791f0`, `BAD_SLASH=0`, `BAD_CRC=None`, `0` segredos).
- **Bateria Completa (`2026-12-21`):** **`365/365` testes servidor (`32` suítes)**, **`10/10` Notícias/Editor**, **`sync-news-content.mjs --check` OK** e **`10/10` Rust (`cargo test`)**.

---

## [0.4.55] — 2026-12-21

### Leva 6 Swarm (`R–U`), `player.wand.equipped()`, `viccs-needs.refundMana` & Pacote VPS `1.19.3.0.0.9d`
- **Leva 6 (`R–U`, QA `APROVADA`):**
  - `80b8d86` (R — `viccs-spells` + `viccs-ui/ui/hud`): slot 5 removido com teto rígido `MAX_SPELL_SLOTS = 4` (ignora `panel.slotCount: 5`), migração preguiçosa idempotente antes de cache/sync (`slot_5` dormente como `NULL`), Grimório/HUD em 4 colunas e custom preservado em `1–4` (`HUD_LAYOUT_MAX_SLOTS = 5` e `editorMaxSlots = 5` intocados).
  - `e0074c6` (T — `viccs-ui/ui`): `AvatarPreview` instrumentado (`avatar-hole.js`, `book/app.js`, `inventory/app.js`), checagem real de `state.backdrop` (booleano no `1.19.3`), re-emissão `avatar:bounds` (`450ms`), log throttled (`1500ms`), `setRetryVisible` defensivo e fallback honesto de `5000ms` (brasão + `"Tentar novamente"`, `#hole` opaco).
  - `3acbeb9` (S — `viccs-ui` + `viccs-needs` + `viccs-quests`): FSM varinha/mana/ataque básico (`GUARDADA`, `SACANDO`, `NA_MAO`, `GUARDANDO`, `BLOQUEADA_MANA` + `btCombatOwned`), `readServerWandEquipped` priorizando `player.wand.equipped()`, `mouse1` bufferizado (`Spells._castBasic()` 1x), mana zerada com auto-guarda + backoff BT + histerese `>= 10%`, equip do Olivaras absorvido sem alterar skin e patch `AvatarPreview` integrado (`backdrop.match: false`, `world.depth: 120`, cooldown `280ms`, sem dupla emissão).
  - `c4121ac` (U — `viccs-voice`): PoC descartável usando **apenas** `Speech` nativo local (`sherpa-onnx`, zero CEF Web Speech, zero áudio na rede), default `speechCastEnabled: false` / `cast: false`, `21/21` incantations cruzadas com Accio (`Bombarda → Expulso`), listen restrito aos 4 slots aprendidos, PTT + varinha sacada, GCD e painel `F8` (`/voice`) com prática binária.
- **Ajustes finais autorizados (`8943db1`, `1f54a06`):**
  - `8943db1` (`viccs-characters`): 3 ocorrências de `player.wand?.isEquipped()` em `server/handlers.js` (`1116`, `1217`, `1219`) trocadas para `player.wand?.equipped()`, com teste estrito em `creator-exit-height.test.js`.
  - `1f54a06` (`viccs-needs` + `viccs-voice`): `refundMana` nativo adicionado em `viccs-needs` (`tryRefundMana` + `needsApi.refundMana` + sync/histerese) e ligado ao `viccs-voice` (com unwrap de `viccsNeeds.needs`); `voice_credit_ledger_fallback` aposentado apenas como fallback se `viccs-needs` falhar/estiver offline.
- **Pacote VPS Cumulativo `1.19.3.0.0.9d`:** `server_1.19.3.0.0.9d.zip` (`731` arquivos, `114.944.369` bytes, SHA-256 `62215618235f260b436fcf3900e33318b533dfe436579e117df98e0207d28159`, `BAD_SLASH=0`, `BAD_CRC=None`, `0` segredos) + `README-DEPLOY.md` com query somente leitura de `slot_5`.
- **Bateria Completa (`2026-12-21`):** **`332/332` testes servidor (`28` suítes)**, **`10/10` Notícias/Editor**, **`sync-news-content.mjs --check` OK** e **`10/10` Rust (`cargo test`)**.

---

## [0.4.54] — 2026-12-21

### Leva 4/5 Swarm (`L–Q`, `logs/54`), `ActiveBroom` Adoption, Trava Varinha Pós-Olivaras & Pacote VPS `1.19.3.0.0.9c`
- **Confirmado ao vivo em `server/.agent/logs/54`:** `hmp-loot v0.13.0` iniciou limpo sem `"no Lootables builtin"`, e `nativeAdoptionBridge` adotou `BroomDarkWizard1@BroomStorage` e `Moonstone@ResourceInventory` sem `Dropping unadopted native addition(s)`.
- **Leva 4 (`L–Q`, QA `APROVADO`):**
  - `449f97c` (L — `viccs-builder` venda NPC): corrigidos `entry.count` → `entry.amount` e `tx.total` → `tx.totalPrice`, atomicidade (`tradeInFlight` + `inFlightTrades`), estoque ao vivo e erros PT-BR (incl. rate-limit).
  - `efff554` (M — `viccs-spells` + `viccs-ui/server`): aparência da varinha travada pós-Olivaras (`WAND_APPEARANCE_LOCKED`, zero `player.wand.setStyle` em `viccs-ui/server/main.js`), `Accio.castAbility` → `ABL_WandCast.ABL_WandCast` (sem `ABL_WandCast_Casual_AccioPage`) e single-flight/buffer/backoff `1800ms` no `F5`.
  - `249c7f4` (N — `viccs-ui/ui/inventory` + `inventory-grid-service.js`): swap real e autoritativo `BroomStorage ↔ ActiveBroom` via `player.inventory.move()` no inventário (`EM USO`, duplo clique, `Equipar`/`Guardar Vassoura`) + aba `Wand` somente leitura.
  - `23661c6` (O/P — `viccs-characters`): `exitCreatorBackdrop` corrigido de `player.setVisible(null)` → `player.setVisible(true)` com log por etapa (`step` + `message`); etapa pós-criação de altura (`ui/height/*`, `Aluno 0.85x` / `Adulto 1.00x`, adiamento em viagem para Londres, DB `v8` + guarda `player.setScale`, achado `Player.setScale(scale, mode?)` em `ArcaneMPServer.exe @0xc94020`).
  - `8d60d45` (Q — `viccs-ui`): `AvatarPreview` (`resetYaw(-14)`, `Rosto` frente, sem duplo `update()`, reuso no mesmo `(owner, viewId)`, fallback opaco com `slab === false`), `Game.setPauseMenuEnabled(false)` com Mapa 2D customizado ativo + guarda em `ensureNativeMapUnlocked()` (elimina `ESC refused: PauseMenu=true`) e `F5` `clientApplied: true` + backoff.
- **Ajustes finais autorizados (`70b8196`, `4205852`):**
  - `70b8196` (`viccs-core`): `BroomDarkWizard1@ActiveBroom` incluído na allowlist do `nativeAdoptionBridge` (`uniqueOnly: true`, sem duplicar com `BroomStorage`).
  - `4205852` (`viccs-characters`): seletor de modelo de varinha ocultado na UI (`#wand-styles-box` + nota `#wand-styles-locked-note`) e bloqueado em `client/main.js` (`sheetWandLocked`) após concluir o Olivaras.
- **Pacote VPS Cumulativo `1.19.3.0.0.9c`:** `server.zip` (`723` arquivos, `114.909.413` bytes, SHA-256 `36d31eb714412692b36d76619e5e798c2d4aeeea6bcc81f900a48a278c5be3b5`, `BAD_SLASH=0`, `BAD_CRC=None`, `0` segredos).
- **Bateria Completa (`2026-12-21`):** **`312/312` testes servidor (`25` suítes)**, **`10/10` Notícias/Editor**, **`sync-news-content.mjs --check` OK** e **`10/10` Rust (`cargo test`)**.

---

## [0.4.53] — 2026-12-21

### Bug Hunting Swarm (Levas 1–3, Frentes A–K), Upstream `hmp-loot v0.13.0` & Pacote VPS `1.19.3.0.0.9b`
- **Leva 1 (A–E, QA `APROVADO`):**
  - `5fb394a` (A — `viccs-spells`): alias `Bombarda -> Expulso`, fim de `policy.sync` duplicado, Opção B no slot 5 + recusa de toggles nativos (`native_slot_required`), `input buffering` e badges `information scent`.
  - `20b0075` (B — `viccs-zones/ui`): editores visuais de loot/variantes (`item-catalog.js`, `loot-editor.js`, `progressive disclosure`, preservação de `weight > 200`).
  - `5918c75` (C — `viccs-zones` no-fly): pouso suave protegido sem dano de queda + allowlist/throttle em `onNoFlyReport`.
  - `fcee90c` (D — `viccs-zones` drops): `itemId` correto, callback real, fallback `hmp-inventory`, falha alta em `unknown_item` e proteção contra dupe em timeout.
  - `bfcc2f4` (E — `viccs-builder`): `interactAnim`/`thanksAnim` padrão `'none'`, migração automática de legado `'gesture_greet_ronen'` sem `interactAnimOptIn: true` e remoção do fallback `'gesture_greet_wave'`.
- **Leva 2 (F–H, QA `APROVADO`):**
  - `9a9245e` (F — `viccs-characters`): convergência Londres (`0x8020cbbd`) / `creatorBackdrop` (`10000..19999 -> 0`), fix `playerMapTravelComplete`, epoch async, migration `v8` de presets de altura (`aluno 0.85` / `adulto 1.0`, guarda `player.setScale`) e `parseOptionalFiniteScale`.
  - `06992c0` (G — `viccs-ui/ui/inventory`): layout responsivo validado em Edge headless (`1920x1080`, `1360x768`, `1024x768`, `800x600`, `9` PNGs) + slot de Vassoura somente leitura honesto.
  - `c959534` (H — `viccs-ui` + cirúrgico `viccs-builder`): dono único de `Nametags.setVisible` (`viccs-ui`), política RP desligando nome/barra/voz OOC sobre a cabeça (`#hud-npc-nametags` mantido), blacklist/cleanup de brewing e fix do crash `ReferenceError: Core is not defined` (`viccs-ui/server/main.js`).
- **Leva 3 (I–K, QA `APROVADO`):**
  - `96d61bb` (I): `acromantula_venom` registrado em `hl-collectibles.js` + `item-catalog.js`, varredura de `19` `itemId`s e `presets.items` sem `require` cross-resource.
  - `87cfa56` (J): `viccs-core/server/nativeAdoptionBridge.js` escutando `playerInventoryNativeDelta` (encontrado no `ArcaneMPServer.exe` `1.19.3`) com allowlist (`BroomDarkWizard1`, `Wolf_Byproduct`, `Moonstone`), `delta.change` (`int32`) e rate-limit/cota.
  - `5e74dbd` (K): `closure-expulso.test.js` (chars 20/24/28), `Audio.setMutedEvents` e `player.setNametagVisible`/`setNametagHealthVisible` movidos para o **servidor** (`1.19.3`), fixes `RESOURCE_NAME` (`viccs-ui/client/main.js:1878`) e `activeView`/`setControlsLocked` (`viccs-quests/client/main.js:1127-1129`).
- **Upstream `arcane-mp/foundations` (`0.12.0` → `0.13.0`) & `hmp-loot` (`1bdb15e`, QA `APROVADO`):**
  - Confirmado que `v0.13.0` já corrigiu `hmp-loot` para `ArcaneMP 1.16+`/`1.19.3` (sem exigir `World.suppressLoot`, com `World.setLootPolicy` + `dist/client.js` `worldLootRequest`).
  - Atualizado **apenas** `server/resources/hmp-loot/` (os outros 29 `hmp-*` seguem em `0.12.0`, com `resourceDependencies` fixadas em `0.12.0` e `server/data/hmp-loot.json` intacto) + teste permanente `viccs-zones/test/hmp-loot-compat.test.js`.
- **Pacote VPS Cumulativo `1.19.3.0.0.9b`:** `server.zip` (`720` arquivos, `114.889.834` bytes, SHA-256 `f3e75e34af5b54b6d187c56581d59673825c6769b56de260084486ab2abccd8b`, `BAD_SLASH=0`, `BAD_CRC=None`, `0` segredos).
- **Bateria Completa (`2026-12-21`):** **`280/280` testes servidor (`21` suítes)**, **`10/10` Notícias/Editor**, **`sync-news-content.mjs --check` OK** e **`10/10` Rust (`cargo test`)**.

---

## [0.4.52] — 2026-12-21

### Sync Completo Overview/Memória, Consolidação Release `0.0.8.a` & Achado Crítico em `logs/53`
- **Publicação `Launcher v0.0.8.a` & Etapas 2–3 registradas no changelog:**
  - `eb3d6f0` (Etapa 2): `NewsHeroCarousel.tsx` (Hero de notícias em slide inspirado no Riot Client consumindo `public.accio_news` real, `initialPostId` no `NewsCrystalsModal`).
  - `8d74fe3` (Etapa 3): `FloatingUpdateToast.tsx` (reaproveita `handleApplyUpdate` / `plugin-updater`, estados completos incl. `[OBRIGATÓRIA]`, dispensa por sessão e `z-index` abaixo do modal de notícias).
  - `fc61cbf` (Publicação Supabase): `Accio_RP_Launcher_0.0.8_x64-setup.exe` (`8.683.470` B), `.sig` (`448` B) e `latest.json` (`1.197` B, `[OBRIGATÓRIA]`) publicados no bucket `launcher-updates` (preservando `0.0.5`–`0.0.7` para rollback) e `public.accio_settings.launcher_manifest` sincronizado (`0.0.8.a` / `1.19.3` / `FW 45.2.0` / `41` resources).
- **Auditoria `server/.agent/logs/53` (`54` grupos `0..53`):**
  - Confirmado ao vivo `45.146.81.41:27016` rodando **`ArcaneMP 1.19.3` (`db56011`, `FW 45.2.0`)** com voice chat **`Sussurro 300cm, Normal 700cm, Grito 1500cm`**.
  - **BUG CRÍTICO ABERTO registrado:** `ReferenceError: Core is not defined` em `persistAppliedGear` (`server/resources/viccs-ui/server/main.js:1168:26`) derruba `viccs-ui` e `9` resources dependentes ao aplicar vestimenta (`2026-12-20 17:53:30`). Hotfix pendente (não alterado nesta rodada de sync).
- **Alinhamento de Documentação Defasada:**
  - Atualizados [`stack.md`](../context/stack.md) (`v0.0.8.a`, `1.19.3` live, `supabase/migrations/` & `tests/`, `AccioIcon`, `NewsHeroCarousel`, `FloatingUpdateToast`), [`database_schema.md`](../context/database_schema.md) (`launcher_manifest` e `launcher-updates` em `0.0.8.a` / `1.19.3` / `FW 45.2.0`), [`launcher/README.md`](../../launcher/README.md) (`ArcaneMP 1.19.3` / `FW 45.2.0` + Hero/Toast), [`README.md`](../../README.md), [`PROJECT_STATUS.md`](../overview/PROJECT_STATUS.md), [`past_bugs.md`](past_bugs.md) (`0..53`), [`active_task.md`](active_task.md) e [`todos.md`](todos.md).
- **Verificação Re-executada (`2026-12-21`):**
  - `node --test` (`11` suítes `server/resources/**/*.test.js`): **`218/218` aprovados** (`0` falhas).
  - `node --experimental-strip-types --test shared/news-content/news-content.test.ts website/tests/newsEditorSchema.test.ts`: **`10/10` aprovados** (`0` falhas).
  - `node scripts/sync-news-content.mjs --check`: **OK** (`7` arquivos espelhados).

---

## [0.4.51] — 2026-12-20

### Etapa 4 — `Launcher v0.0.8.a` Assinado, `arcanemp-client-1.19.3.zip` & Pacote VPS `1.19.3.0.0.9a`
- **Versão do Launcher (`0.0.7.a` → `0.0.8.a` / `0.0.8`):** atualizados `launcher/package.json`, `launcher/src-tauri/tauri.conf.json`, `launcher/src-tauri/Cargo.toml`, `launcher/src-tauri/src/manifest.rs`, `launcher/manifest.example.json` (`[OBRIGATÓRIA]` nas `releaseNotes`), `launcher/src/App.tsx`, `launcher/src/components/SettingsStage.tsx`, `launcher/README.md` e `server/README.md`.
- **Artefatos Gerados Localmente (sem upload/deploy):**
  - Instalador assinado: `Accio_RP_Launcher_0.0.8_x64-setup.exe` (`8.683.470` bytes, SHA-256 `2bd963a3ce103e9e65e1e781e8766418b2dc57779fb4ef19244fe07445644a35`) + `.sig` (`448` bytes).
  - Cliente limpo: `launcher/dist-assets/client/arcanemp-client-1.19.3.zip` (`257` arquivos, `321.673.208` bytes, SHA-256 `d7b3dbae977d0e8643b5f8bdc6685861da11e91893695ba813987c4a4b22ffe3`, `bad_crc=None`).
  - Manifesto & updater: `launcher/manifest.json` (`1.19.3` / `45.2.0` / `0.0.8.a` / `41` resources) e `launcher/latest.json` (`v0.0.8`, UTF-8 `[OBRIGATÓRIA]`).
  - Pacote VPS: `.agent/vps/updates/1.19.3.0.0.9a/` (`server.zip` com `715` arquivos, `114.836.407` bytes, SHA-256 `8c50525771356539a1699c84227f21e0c392cf230567462231f2e98a8da4341f`, `bad_slash=0`, `bad_crc=None`, **`0` segredos na varredura**, `server.json` substituído por `server.json.template` com placeholders) + `README-DEPLOY.md`.

---

## [0.4.50] — 2026-12-20

### Etapa 1 — Adoção do `ArcaneMP 1.19.3` (`FW 45.2.0`, inclui `1.19.2`) & Voice Chat `3/7/15 m`
- **Voice Chat (`viccs-ui`):** atualizados alcances padrão de `600 / 2500 / 6000 cm` (`6 / 25 / 60 m`) para **`300 / 700 / 1500 cm` (`3 / 7 / 15 m`)** em `server/voice.js`, `client/main.js`, `config/default.json`, `server/data/viccs-ui.json`, `server/data/viccs-ui.example.json` e `test/service.test.js`.
- **Manifesto do Launcher (`launcher/manifest.example.json` → `launcher/manifest.json`):** atualizado `clientRuntime` para `arcanempVersion: "1.19.3"`, `frameworkVersion: "45.2.0"`, `archiveUrl` `arcanemp-client-1.19.3.zip` (`archiveSha256: ""` até a Etapa 4) e regenerado `manifest.json` com hashes/tamanhos reais dos binários `1.19.3` locais (`41` resources).
- **Compatibilidade `Framework 45.2.0` verificada:** nenhum script `viccs-*` assume save síncrono em `resourceStop`; `hmp-core`, `hmp-houses`, `hmp-inventory` e `hmp-npcs` executam `stop()` assíncrono com `.catch(...)` (o repo não possui `hmp-roles`, `hmp-housing` nem `rp-inventory`). Nenhuma chamada pré-existente a `Game.setCursorPosition` ou `Herbology.place`.
- **Contexto, Regras & Skills Atualizados:** `arcanemp-scripting-foundations.md` (seção 8), `rules.md`, `arcanemp-hogwarts-modding.md`, `social-roleplay.md` e `stack.md` documentando obrigatoriedade `1.19.2+` (pré-`1.19.0` não conecta), feitiços acertando pilotos de vassoura (`-83 cm`), animações por gênero/disfarce, jitter buffer de voz e novas APIs (`Game.setCursorPosition`, `Herbology.place` `hideReadyIcon`).

---

## [0.4.49] — 2026-12-20

### Sync Completo de Overview & Memória + Detecção de Binários Locais `ArcaneMP 1.19.3` (`FW 45.2.0`)
- **Auditoria do Filesystem & Contagens Reais (`2026-12-20`):**
  - Confirmados `41` resources (`30` `hmp-*` + `11` `viccs-*`), `61` JSONs em `server/data/` (`33` `viccs-*` + `28` `hmp-*`), `27` skills, `61` pacotes em `.agent/vps/updates/` (último: `1.82.2.0.0.8f`), `53` grupos de logs (`0..52`), `17` specs em `sistemas-futuros/`, `5` guias em `assets-hl/`, `2` docs em `arcanemp-updates/`, `2` migrations em `supabase/migrations/`, `8` arquivos em `shared/news-content/` (`7` espelhados), `225` assets em `viccs-ui/ui/assets/` (`129` em `hl/`) e `.agent/keys/` ignorado em `.gitignore:13`.
  - Registrados arquivos untracked no working tree: `.agent/artifacts/navbar_accio_icon_qa.md`, `.agent/assets/mp4/0.mp4`, `.agent/assets/pottermore-assets/assets-images/`, `.agent/implementation-plans/arcanemp-updates/` (`v1.19.2`, `v1.19.3`), `icones-animados-menu-website.md` e `icones-etapa-final-commit-deploy.md`.
- **Drift Detectado (`ArcaneMP 1.19.3` / `FW 45.2.0` vs. Manifesto/Pacote `1.18.2`):**
  - Binários locais atualizados em `2026-12-20 15:48`: `client/ArcaneMPClient.dll` (`1.19.3`, `49.045.872` bytes), `client/ArcaneMPLauncher.exe` (`1.19.3`, `6.678.384` bytes, canal `stable`) e `server/ArcaneMPServer.exe` / `libnode.dll` / `crashpad_handler.exe`.
  - `launcher/manifest.json` e o pacote VPS `1.82.2.0.0.8f` permanecem em `1.18.2` (`FW 44.4.0`), e `server/resources/viccs-ui/server/voice.js` ainda define alcances `6m / 25m / 60m` (vs. novo padrão `3m / 7m / 15m` da `1.19.2`).
- **Verificação Automatizada Re-executada (`2026-12-20`):**
  - `node --test` nas `11` suítes `server/resources/**/*.test.js`: **`218/218` aprovados** (`0` falhas, `0` skipped).
  - `node --experimental-strip-types --test shared/news-content/news-content.test.ts website/tests/newsEditorSchema.test.ts`: **`10/10` aprovados** (`0` falhas).
  - `node scripts/sync-news-content.mjs --check`: **OK** (`7` arquivos espelhados).

---

## [0.4.48] — 2026-12-19

### Sistema `AccioIcon` (18 Variantes SVG Animadas), Navbar Reorganizada & Ajuste `MusicPlayerWidget` em `360px`
- **Sistema `AccioIcon` ([`AccioIcon.tsx`](../../website/src/components/AccioIcon.tsx) + [`AccioIcon.README.md`](../../website/src/components/AccioIcon.README.md)):**
  - `18` variantes inline (`24×24`, `stroke 1.5`, `currentColor`, `aria-hidden="true"`): `inicio`, `estandartes`, `noticias`, `sistemas`, `carta`, `validacao`, `painel-adm`, `bilhete`, `cristais`, `casa`, `perfil`, `discord`, `entrar`, `sair`, `som`, `mudo`, `menu`, `ficha`.
  - Microanimações temáticas próprias em CSS (`180–320ms`, `--ease-arcane`, somente `transform`/`opacity`/`stroke-dashoffset`, sem loop em repouso) com suporte completo a `@media (prefers-reduced-motion: reduce)`.
- **Navbar Reorganizada & Consistência Visual ([`Navbar.tsx`](../../website/src/components/Navbar.tsx), [`index.css`](../../website/src/index.css), [`Hero.tsx`](../../website/src/components/Hero.tsx), [`Features.tsx`](../../website/src/components/Features.tsx), [`Footer.tsx`](../../website/src/components/Footer.tsx)):**
  - Logo horizontal com `shrink-0` (e `AccioEmblem` circular `< 420px` evitando overflow em `360px`), remoção da duplicação de `Validação`, `Painel ADM` sem quebra de linha (`ADM` em `xl`, `Painel ADM` em `2xl`), separador vertical entre navegação e ações da conta, estado ativo dinâmico por scroll (`IntersectionObserver` + `aria-current="page"` + `.nav-chapter::after` centralizado via `left/right: 16%`), modo só-ícone com tooltips obsidian/ouro em `lg` (`1024px`) e menu hambúrguer animado (`menu` → `X`) em `< lg`.
- **Correção Mobile `MusicPlayerWidget` ([`MusicPlayerWidget.tsx`](../../website/src/components/MusicPlayerWidget.tsx) + [`Hero.tsx`](../../website/src/components/Hero.tsx)):**
  - Botão direto de **Play/Pause** em `< sm` (`min-h: 2.25rem`, safe-area preservada) e ajuste `mt-24 sm:mt-7` no card `Livro da Admissão · 1º Lote` para eliminar sobreposição no topo de `360x740`.
- **Validação (`2026-12-19`):** `tsc -b && vite build` verde, **`10/10` testes Notícias/Editor**, **`sync-news-content.mjs --check` OK** e QA visual ao vivo aprovado em `360x740` (topo + scroll), `768x1024`, `1024x768` e `1360x768`.

---

## [0.4.47] — 2026-12-19

### Auditoria Completa Cortex (`.agent/`), Correção de Versões Defasadas & Re-Validação de Testes
- **Alinhamento de Versões e Fatos em Documentação:**
  - Atualizados [`.agent/context/database_schema.md`](../context/database_schema.md) (`launcher_manifest` e bucket `launcher-updates` de `0.0.5.a`/`0.0.6` para **`0.0.7.a`**, preservando `0.0.5`/`0.0.6`), [`.agent/context/arcanemp-scripting-foundations.md`](../context/arcanemp-scripting-foundations.md) (cabeçalho e seção 1 de `1.17.4 / FW 44.3.0` para **`1.18.2 / FW 44.4.0`**), [`server/README.md`](../../server/README.md) (`Launcher v0.0.7.a`), [`website/README.md`](../../website/README.md) (URL Vercel live, sem pop-up automático de `Validação`, testes standalone em `src/news-content/*.ts`) e [`todos.md`](todos.md) (itens legados de `1.62.1`/`1.64.1.0.0.6n`/push marcados como superseded).
  - Detalhadas contagens reais verificadas no filesystem: `41` resources (`30` `hmp-*` + `11` `viccs-*`), `61` arquivos JSON em `server/data/` (`33` `viccs-*` + `28` `hmp-*`), `27` skills, `61` pacotes em `.agent/vps/updates/` (último: `1.82.2.0.0.8f`), `53` grupos de logs (`0..52`), `17` specs em `sistemas-futuros/`, `5` guias em `assets-hl/`, `2` migrations em `supabase/migrations/`, `8` arquivos em `shared/news-content/` (`7` espelhados via `sync-news-content.mjs`) e `225` assets em `viccs-ui/ui/assets/` (`129` em `hl/`).
- **Verificação Automatizada Re-executada (`2026-12-19`):**
  - `node --test` nas `11` suítes `server/resources/**/*.test.js`: **`218/218` aprovados** (`0` falhas).
  - `node --experimental-strip-types --test shared/news-content/news-content.test.ts website/tests/newsEditorSchema.test.ts`: **`10/10` aprovados** (`0` falhas).
  - `node scripts/sync-news-content.mjs --check`: **OK** (`7` arquivos espelhados).

---

## [0.4.46] — 2026-12-18

### Build Standalone na Vercel (`7d68cb6`), Remoção do Pop-Up Automático de Validação (`422d9f2`) & Portal Live
- **Build Standalone Vercel (`e8ec4c5` / subtree `7d68cb6`):**
  - Reproduzida a falha `exit code 2` da Vercel (`TS2307` em `../../shared/news-content/*.ts` por ausência da pasta `shared/` fora do root `website/`).
  - Atualizados os `3` imports de [`website/tests/newsEditorSchema.test.ts`](../../website/tests/newsEditorSchema.test.ts#L4-L6) para a cópia sincronizada interna (`../src/news-content/{allowlist,legacy,validator}.ts`), mantendo `npm run build` isolado e monorepo verdes (`tsc -b`, `vite build`, `10/10` testes unitários e `sync --check`).
- **Correção UX no Carregamento do Portal (`0f9789a` / subtree `422d9f2`):**
  - Removido o parâmetro `autoOpen = true` e a chamada automática `setIsValidationOpen(true)` dentro de `loadUserApplication` em [`website/src/App.tsx`](../../website/src/App.tsx#L207-L221) durante `getSession()` e `onAuthStateChange()`.
  - O modal **Validação de Pré-Registro** agora abre apenas por interação explícita (botões **Validação** na Navbar, **Minhas Fichas & Código** na Hero ou **Dossiê** pós-envio), validado ao vivo em `http://localhost:3000/` (`/` e `/#news-section`) com sessão Discord logada.
- **Produção Ao Vivo (`https://acciorp.vercel.app/`):**
  - Confirmado deploy automático ativo na Vercel (`HTTP/1.1 200 OK`, `Last-Modified: 2026-12-18 10:44:51 GMT`) servindo `assets/index-B1gsTPse.js` (`1.677.116` bytes) e `assets/index-4Qe5wm_g.css` (`107.982` bytes) com `.accio-news-content`, `body_doc` e chunk lazy `NewsAdminPanel`.

---

## [0.4.45 / Pacote 1.82.2.0.0.8f · Launcher 0.0.7.a] — 2026-12-17

### Correção da URL Oficial do Portal (`https://acciorp.vercel.app`) & Launcher `0.0.7.a`
- **Launcher (`launcher/`):**
  - Corrigido fallback de `PORTAL_URL` em [`launcher/src/lib/supabase.ts`](../../launcher/src/lib/supabase.ts) e `VITE_PORTAL_URL` em [`launcher/.env.example`](../../launcher/.env.example) de `https://acciorp.com.br` para `https://acciorp.vercel.app` (sem barra final).
  - Ajustado botão `"Ver no Portal"` em [`launcher/src/components/NewsCrystalsModal.tsx`](../../launcher/src/components/NewsCrystalsModal.tsx) para abrir `${PORTAL_URL}/#news-section` (`https://acciorp.vercel.app/#news-section`), garantindo redirecionamento externo correto no Portal, `#news-section` e CTAs HTTPS válidos.
  - Compilado e assinado **`Accio_RP_Launcher_0.0.7_x64-setup.exe`** (`8.688.943` bytes · SHA-256 `d2dc4803ced9cec18eaafa3568074db44e39563fb7a9f074a04cf43e3b3d94ae`), `.sig` (`448` bytes), `latest.json` (`1.039` bytes) e `manifest.json` com `10/10` testes Rust (`cargo test`), `tsc -b` e `vite build` aprovados (`0.0.7.a` empacotada em [`.agent/vps/updates/1.82.2.0.0.8f/`](../vps/updates/1.82.2.0.0.8f/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8f.md)).
- **Website (`website/`):**
  - Atualizado `<meta property="og:url">` em [`website/index.html`](../../website/index.html) (`https://acciorp.vercel.app/`) e placeholder da URL CTA em [`website/src/components/NewsAdminPanel.tsx`](../../website/src/components/NewsAdminPanel.tsx) (`https://acciorp.vercel.app/...`).

---

## [0.4.44 / Pacote 1.82.2.0.0.8e · Launcher 0.0.6.a] — 2026-12-17

### Notícias ACCIO: Editor Rico Tiptap + Espelhamento Website ⇄ Launcher (`v2`)
- **Supabase (`ACCIO_Rp` — aplicado ao vivo, sem quebrar legados):**
  - Baseline somente leitura gravado em [`supabase/migrations/0000_baseline.sql`](../../supabase/migrations/0000_baseline.sql) + migration aditiva [`20261217103000_accio_news_rich_body.sql`](../../supabase/migrations/20261217103000_accio_news_rich_body.sql) + suíte transacional [`supabase/tests/accio_news_rich_body.test.sql`](../../supabase/tests/accio_news_rich_body.test.sql).
  - Adicionadas `body_doc` (`jsonb`, `<= 262.144` bytes), `body_version` (`1` ou `2`) e `cover_alt` em `public.accio_news`, preservando `body` textual derivado no servidor para launchers antigos, fallback e busca.
  - Validador recursivo server-side `validate_accio_news_doc` com allowlist fechada (recusa HTML cru, `iframe`, `script`, URL `javascript:`/`http:`, atributos extras, excesso de nós/profundidade/imagens/texto e URLs fora do bucket `accio-news-media`).
  - Restrição estrita via `public.is_accio_admin()`: `upsert_accio_news` (`14` params) e `delete_accio_news` passam a exigir `admin`/`super_admin`; `mod` mantém leitura de rascunhos via `is_auth_accio_staff()` apenas no `SELECT`; bucket `accio-news-media` criado (`public: true`, `5 MB`, `image/webp`/`image/png`/`image/jpeg`) com escrita somente via `is_accio_admin()`.
- **Fonte Única Compartilhada (`shared/news-content/` + `scripts/sync-news-content.mjs`):**
  - Criados [`types.ts`](../../shared/news-content/types.ts), [`allowlist.ts`](../../shared/news-content/allowlist.ts), [`validator.ts`](../../shared/news-content/validator.ts), [`legacy.ts`](../../shared/news-content/legacy.ts), [`NewsContent.tsx`](../../shared/news-content/NewsContent.tsx), [`news-content.css`](../../shared/news-content/news-content.css) e [`news-content.test.ts`](../../shared/news-content/news-content.test.ts).
  - [`scripts/sync-news-content.mjs`](../../scripts/sync-news-content.mjs) espelha os `7` arquivos em `website/src/news-content/` e `launcher/src/news-content/` e valida SHA-256 com `--check`.
- **Leitura Espelhada Website & Launcher:**
  - [`website/src/components/NewsSection.tsx`](../../website/src/components/NewsSection.tsx) e [`launcher/src/components/NewsCrystalsModal.tsx`](../../launcher/src/components/NewsCrystalsModal.tsx) passaram a consultar `body_doc`, `body_version` e `cover_alt`, renderizar com `<NewsContent>` (com fallback automático para legado `v1` ou texto puro em erro), unificar rótulos (`NEWS_CATEGORY_LABELS`/`NEWS_CATEGORY_FILTER_LABELS`) e abrir links externos com segurança.
  - No `NewsSection.tsx`, modal movido para `createPortal(..., document.body)` (`z-[80]` + `Escape`) eliminando sobreposição pela Navbar fixa. No Launcher, adicionada guarda `window.__TAURI_INTERNALS__` em `TitleBar.tsx` e `App.tsx` e corrigidos assertions de versão em `launcher/src-tauri/src/manifest.rs` (`0.0.6.a`).
- **Editor Rico Tiptap Lazy (`website/` exclusivo para `admin`/`super_admin`):**
  - Criados [`NewsAdminPanel.tsx`](../../website/src/components/NewsAdminPanel.tsx), [`NewsRichEditor.tsx`](../../website/src/components/NewsRichEditor.tsx), [`newsEditorSchema.ts`](../../website/src/components/newsEditorSchema.ts), [`newsMediaUpload.ts`](../../website/src/lib/newsMediaUpload.ts) e [`newsEditorSchema.test.ts`](../../website/tests/newsEditorSchema.test.ts), carregados sob demanda por `React.lazy` em [`AdminPanelModal.tsx`](../../website/src/components/AdminPanelModal.tsx) (`mod` não visualiza a aba Notícias; zero Tiptap no chunk inicial público ou no Launcher).
  - Suporta blocos da allowlist (`paragraph`, `heading` 2/3, listas, `blockquote`, `horizontalRule`, `codeBlock`, `callout` em 3 tons e `imageFigure` com layouts `full`/`wide`/`center`/`left`/`right` e `widthPct` `40`/`50`/`60`), compressão/upload client-side (`1600px` WebP/PNG), rascunho automático em `localStorage` (`Restaurar`/`Descartar`), banner `v1 → v2` e preview Website (`672px`) / Launcher (`590px`) nos 4 temas de casa.
- **Validação & Pacote Cumulativo [`1.82.2.0.0.8e`](../vps/updates/1.82.2.0.0.8e/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8e.md):**
  - Validação ao vivo em sessão real admin aprovada (criação de rascunho, recuperação local sem sobrescrever salvo, preview nos 4 temas, publicação espelhada Website/Launcher, banner `v1 → v2` sem alterar notícia legada e limpeza do post de teste).
  - Compilado e assinado **`Accio_RP_Launcher_0.0.6_x64-setup.exe`** (`8.678.918` bytes · SHA-256 `f5eb16bab4ccb94c9c1204b9aa9e859fd9ef6a540653548c52de6e72289b7506`, `.sig` `448` bytes, `manifest.json`, `latest.json`) e empacotado `server.zip` (`711` arquivos, `61.163.556` bytes, SHA-256 `919066a734b47834cf2cb08f8e09cb71588a3271d094483d532a9fe2d1c63616`, `BAD_SLASH=0`, `LEAKED=0`, `MISMATCH=0`).

---

## [0.4.43] — 2026-12-17

### Sync Completo de Overview, Memória, READMEs & Guias `assets-hl/`
- **Documentação & READMEs Sincronizados:**
  - Corrigida paleta legada em [`launcher/README.md`](launcher/README.md) para a Nova IDV ACCIO (`#0A0808` Obsidian, `#141010`, `#2B080A` Carmesim, `#D89B35`/`#F5D276` Ouro Real, `#F3EDE2` e tipografia local).
  - Atualizado [`website/README.md`](website/README.md) com `NewsSection.tsx` (`O Profeta Diário` / `accio_news`), `CrystalsModal.tsx` + `crystalsCatalog.ts` (`crystal_wallets` / `crystal_ledger`), aba Notícias no `AdminPanelModal.tsx`, `server_join_tickets` / `server_link_codes` e bucket `launcher-updates`.
  - Registrados os `5` guias operacionais de extração e integração de assets nativos do Hogwarts Legacy via FModel em [`.agent/implementation-plans/assets-hl/`](.agent/implementation-plans/assets-hl/) (`checklist-assets.md`, `contexto-assets-hl.md`, `estrutura-pastas.md`, `prompt-antigravity-assets.md`, `tutorial.md`) em [`README.md`](README.md), [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`active_task.md`](.agent/memory/active_task.md) e [`todos.md`](.agent/memory/todos.md).
- **Verificação Local:** Re-executada a suíte completa do servidor (**`218/218` testes aprovados** em `11` arquivos `*.test.js`, `0` falhas) e do Launcher Rust (**`10/10` testes aprovados** via `cargo test`).

---

## [0.4.42 / Pacote 1.82.2.0.0.8d · Launcher 0.0.5.a] — 2026-12-17

### Nova IDV ACCIO Unificada, Central de Notícias & Cristais, Auto-Update Tauri 2 Assinado & Sync Supabase
- **Identidade Visual Unificada (`Obsidian #0A0808`, `Carmesim #2B080A`, `Ouro Real #D89B35`/`#F5D276`, `Cinzel` + `Plus Jakarta Sans` + `EB Garamond`):**
  - Sincronizados [`tokens.css`](server/resources/viccs-ui/ui/tokens.css) e [`launcher/src/index.css`](launcher/src/index.css) (Fases 1–5 IDV: remoção de `backdrop-filter` / transparência limpa no `AvatarPreview`, empacotamento local das 10 fontes `.ttf`, substituição integral da paleta Midnight Blue nas telas CEF e no Launcher, conexão de `viccs-admin/ui/wall/index.html` ao `tokens.css` e escala `--space-1..--space-8` / `--hit-target-*` / `--radius-*`).
- **Central de Notícias (`accio_news`) & Moeda Global Cristais (`crystal_wallets` / `crystal_ledger`):**
  - Implementadas seções/modais sincronizados em tempo real no Website (`NewsSection`, `CrystalsModal`, aba Notícias no `AdminPanelModal`, catálogo isolado `website/src/lib/crystalsCatalog.ts`), Launcher (`NewsCrystalsModal` com `[data-house-theme]` e contenção em `1060x660`) e servidor [`viccs-economy/server/crystals.js`](server/resources/viccs-economy/server/crystals.js) (`Exports['viccs-economy'].crystals`, bloqueando explicitamente qualquer conversão para Galeões).
- **Auto-Update Nativo Tauri 2 (`0.0.4.a` → `0.0.5.a` / `0.0.5`):**
  - Integrados `tauri-plugin-updater` + `tauri-plugin-process` (`relaunch`), `createUpdaterArtifacts: true`, `installMode: "passive"`, chave pública Minisign em `tauri.conf.json`, progresso em [`updaterClient.ts`](launcher/src/lib/updaterClient.ts) + `TitleBar`/`SettingsStage` e compatibilidade ponte em `manifest.json` para clientes `0.0.4.a`.
  - Compilado `Accio_RP_Launcher_0.0.5_x64-setup.exe` (`8.674.337` bytes, SHA-256 `ee34f6b2dc7a9b3a32a09c5dddd441210c03bb41ccce1bf6aae21eb8cb5c7815`), `.sig` (`448` bytes) e `latest.json` (`987` bytes).
- **Supabase Ao Vivo (`ACCIO_Rp` · `siwjyavftankitbdagzo`):**
  - Aplicadas de forma idempotente as migrations `20261217063910_accio_news_crystals_and_launcher_updates` e `20261217064010_harden_crystals_rpc_privileges` (tabelas `accio_news`, `crystal_wallets`, `crystal_ledger` com RLS, Realtime, RPCs e revogação de `EXECUTE` de `anon`/`authenticated` nas RPCs de crédito e gasto autoritativo).
  - Criado o bucket público `launcher-updates` e publicados os 3 artefatos da `0.0.5.a` validados via HTTPS HTTP 200.
- **Qualidade & Empacotamento Cumulativo [`1.82.2.0.0.8d`](.agent/vps/updates/1.82.2.0.0.8d/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8d.md):**
  - Suíte Node `218/218` + Cargo `10/10` + builds `website` e `launcher` aprovados; `server.zip` (`705` arquivos, `61.140.451` bytes, SHA-256 `a8d82a170909ce22e5936a95ec0e2f1f01f82cf228e200174ebb74bfa293a4b3`, `BAD_SLASH=0`, `LEAKED=0`, `MISMATCH=0`).
  - **Segurança & Consolidação (`224b6dc` → `e05608b`):** `.agent/keys/` integralmente bloqueado no `.gitignore` global do projeto e consolidados descritor público `launcher/latest.json`, planos da entrega e `17` specs de referência futura em `.agent/implementation-plans/sistemas-futuros/`.
  - **Pendências operacionais restantes (Paulo):** definição comercial de pacotes/gateway de Cristais, extração do `server.zip` na VPS (`server/.packages/` removido) + CDN `:27080`, e backup offline de `%USERPROFILE%\.tauri\accio-rp-launcher.key`.

---

## [0.4.41 / Pacotes 1.82.2.0.0.8b → 1.82.2.0.0.8c] — 2026-12-16

### Atlas/Projeção 1:1, Blips de NPCs, Bússola & Tecla `F5` da Varinha (pacotes cumulativos sobre a `8a`)
- **Pacote `1.82.2.0.0.8b`:** criada a configuração central `server/data/viccs-worldmaps.json` (+ `.example.json` e `viccs-ui/config/worldmaps.default.json`) vinculando `mapPaths`, `areaIds`, `matchBounds` e tiles 4K/radar do Atlas (`M`), Radar e Bússola; removida a aba vazia `Mapa Local`/`tactical_grid` (`hideTacticalGrid: true`); resolução do Beco Diagonal por `mapPath`/`matchBounds` quando o jogo reporta categoria genérica `"Dungeon"`; corrigidos os `9` caminhos de tiles leves de radar da HUD e sincronizados os blips de NPCs ativos no Mapa Mundial `M` (aba `NPCs`), minimapa/radar e bússola (`compassNpcRangeCm: 30000`). Suíte `216/216`; `server.zip` com `696` arquivos (`60.894.040` bytes, SHA-256 `2f7fc98b9dd653e0b8d9b976a45e95dc3efc4e1d8351531e8254f1d8c893b3e5`).
- **Pacote `1.82.2.0.0.8c`:** projeção afim calibrada 1:1 de Hogsmeade e similaridade rígida conformal do Beco Diagonal (`det > 0`, sem inversão esquerda/direita); offset da bússola da HUD corrigido (`N = -Y (0°)`, `L = +X (90°)`, `S = +Y (180°)`, `O = -X (270°)`); Mapa Mundial `M` coeso ao selecionar pontos/marcar rotas (pílula de waypoint compacta, rodapé de dicas próprio, inspetor `286px`, sem quebras em `1360x768`); tecla `F5` configurável (`hud.wandToggleKey`) para empunhar/guardar a varinha com badge na HUD. Suíte `217/217`; `server.zip` com `696` arquivos (`60.895.987` bytes, SHA-256 `496d2c9b9942bc8c195ce890b4cc6d31aea39aa4b96ae51dd4a6f1a3f9fd93ff`).
- **Deploy:** pacotes compilados e verificados localmente; aplicação na VPS **a confirmar pelo Paulo** (extrair `server.zip`, apagar `server/.packages/`, subir via `Start_Server_VPS_Turbo.bat`).

---

## [0.4.40 / Pacote 1.82.2.0.0.8a] — 2026-12-14

### Upgrade ArcaneMP `1.18.2` (`FW 44.4.0`), Atualização de Skills & Pacote Completo VPS `1.82.2.0.0.8a`
- **Skills & Contexto `ArcaneMP 1.18.2`:** Atualizadas a skill global `arcanemp-hogwarts-modding` (`SKILL.md` + `arcanemp-api-and-changelog.md`) e as skills/contextos do projeto (`arcanemp-hogwarts-modding.md`, `live-avatar-and-camera-ui.md`, `create-ui-panel.md`, `social-roleplay.md`, `world-management.md`, `npc-beast-system.md`, `admin-anticheat.md`, `arcanemp-scripting-foundations.md`, `stack.md`, `rules.md`, `master-plan.md`, `server/README.md`, `launcher/README.md`) com as mudanças `1.18.1` → `1.18.2`:
  - Expressões faciais aplicadas pelo servidor (`/face`) exibidas também no rosto do próprio jogador local;
  - `AvatarPreview` sem vazamento de luz para personagem/NPCs/neblina, sem drift de 1 frame ao mover a câmera e sem reconstrução de roupas a cada `500 ms` em escala `1.0`;
  - Correção do carregamento de `.pak` enviados pelo servidor;
  - Nova API client **`Billboards`** (`create`/`update`/`get`/`destroy`/`destroyAll`/`keys`) e API client **`Shapes`** (`ring`/`sphere`/`box`/`cylinder`/`polygon`/`line`).
- **Pacote VPS & CDN Launcher (`1.82.2.0.0.8a`):**
  - Empacotado [`arcanemp-client-1.18.2.zip`](launcher/dist-assets/client/arcanemp-client-1.18.2.zip) (`257` arquivos, `320.249.990` bytes, SHA-256 `f3ec7fee8e80c0b8a1b32d5394f50b7880d623bfa30017afc5894492fbbf4352`) e regenerado [`launcher/manifest.json`](launcher/manifest.json) (`41` resources, `1.18.2` / `FW 44.4.0`).
  - Gerado pacote completo [`.agent/vps/updates/1.82.2.0.0.8a/`](.agent/vps/updates/1.82.2.0.0.8a/INSTRUCOES_DEPLOY_VPS_1_82_2_0_0_8a.md) com `server.zip` (`703` arquivos incluindo binários `1.18.2` e scripts de tuning, `113.334.728` bytes, SHA-256 `766879372ae02ad9fe70bee49cd450db6fd9b438c283d9e8f3bc0906c5ae09b6`, `badSlash=0`, `leaked=0`), `launcher/manifest.json` e `arcanemp-client-1.18.2.zip`.

---

## [0.4.39] — 2026-12-14

### Sincronização Completa de Overview, Memória (`logs/36..49`), Schema & Skills (`.agent/` + READMEs)
- **Contexto & Governança:** Atualizados [`.agent/context/stack.md`](.agent/context/stack.md) (`214/214` testes + features `1.17.4.0.0.7o_specs_update`), [`.agent/context/architecture.md`](.agent/context/architecture.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md) (corrigido inventário real para **`21` tabelas VICCS / `58` tabelas totais / `40` migrations** incluindo `viccs_inventory_layouts`, `viccs_map_blips`, `viccs_npc_shops` e `viccs_character_needs.shield`), [`.agent/context/arcanemp-scripting-foundations.md`](.agent/context/arcanemp-scripting-foundations.md) (`1.17.4`), [`.agent/global-rules/rules.md`](.agent/global-rules/rules.md) e [`.agent/implementation-plans/master-plan.md`](.agent/implementation-plans/master-plan.md).
- **Memória & Histórico de Bugs:** Expandido [`.agent/memory/past_bugs.md`](.agent/memory/past_bugs.md) de `0..35` para **`0..49`** cobrindo todos os `50` grupos em `server/.agent/logs/`, além de sincronizados [`active_task.md`](.agent/memory/active_task.md) e [`todos.md`](.agent/memory/todos.md).
- **Skills (`.agent/skills/` → `26` skills):** Atualizadas `7` skills principais para os contratos `ArcaneMP 1.17.4` (`arcanemp-hogwarts-modding.md`, `create-ui-panel.md`, `live-avatar-and-camera-ui.md`, `database-persistence.md`, `npc-beast-system.md`, `world-management.md`, `admin-anticheat.md`) e criadas `3` novas skills cobrindo os sistemas entregues: [`worldmap-and-radar-2d.md`](.agent/skills/worldmap-and-radar-2d.md), [`builder-studio-and-shops.md`](.agent/skills/builder-studio-and-shops.md) e [`vps-deploy-and-tuning.md`](.agent/skills/vps-deploy-and-tuning.md).
- **Overview & READMEs:** Atualizados [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`README.md`](README.md) e [`launcher/README.md`](launcher/README.md) (alinhado para `ArcaneMP 1.17.4 / FW 44.3.0` e manifesto já regenerado com `41` resources).

---

## [0.4.38 / Pacotes 1.17.4.0.0.7i → 1.17.4.0.0.7o_specs_update] — 2026-12-12

### Atlas Cartográfico 4K & Radar 1:1, Ícones Nano Banana HL, `AvatarPreview` 1:1, Interação NPC Configurável & Tuning VPS (`logs/42..48`)
- **Pacote `1.17.4.0.0.7o_specs_update` (Otimização de Hardware, Memória & Inicialização VPS `logs/48` — `WIN-TVJFV24LUKT`: `3 vCPUs Ryzen 9 7900X @ 4.69 GHz`, `4.424 MB` RAM):**
  - Criados [`server/runtime-tuning.ps1`](server/runtime-tuning.ps1) e [`server/Start_Server_VPS_Turbo.bat`](server/Start_Server_VPS_Turbo.bat) + atualizados [`start-server.ps1`](server/start-server.ps1) e [`server-manager.ps1`](server/server-manager.ps1): cálculo automático de orçamento V8 em `NODE_OPTIONS` (`--max-old-space-size=2524 --max-semi-space-size=16` para VPS de `4424 MB` evitando swap VirtIO), `UV_THREADPOOL_SIZE=6`, prioridade `High` (`ArcaneMPServer.exe`) e `AboveNormal` (`mysqld.exe`), plano Alto Desempenho Windows, rotação de logs `25 MB` e opção **`[T]`** de otimização do `my.ini` (`innodb_buffer_pool_size = 384M`, `innodb_flush_log_at_trx_commit = 2`, `skip-name-resolve = 1`, `max_connections = 64`).
  - Atualizados [`server/data/viccs-ui.json`](server/data/viccs-ui.json), [`server/data/viccs-ui.example.json`](server/data/viccs-ui.example.json) (`showNativeMapIcons: false` no override ativo, `pollIntervalMs: 220`, `syncIntervalMs: 500`), [`viccs-ui/config/default.json`](server/resources/viccs-ui/config/default.json) e [`hmp-mysql.example.json`](server/data/hmp-mysql.example.json) (`connectionLimit: 12`).
- **Pacote `1.17.4.0.0.7n` (Correções `logs/47` + vídeos `naxdrAslt3Q`, `H0zAso0D1K8` & `3eZRilPJvGM`):**
  - **Mapa Global `M`, Radar em Tempo Real & Beco Diagonal:** Priorizado `LocalPlayer.location().areaId` em `resolveEffectiveAreaId` ([`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js)), validada geofence antes de resolver Hogwarts vs Hogsmeade, recalibrados limites `hogsmeade` (`minX: 373500..405700`, `minY: -536500..-471500`), corrigido indicador exclusivo `· AQUI`, bloqueado transbordamento de pinos fora do pergaminho, adicionado redraw automático no `onload` do Radar da HUD e trancado `MapPawn` nativo ao fechar `M`/`ESC`.
  - **Remoção de Blips Externos, Migration `viccs-admin-blips` & Medalhões HL:** Removido uso de `hl-world-atlas.json` e `showNativeMapIcons: false`; corrigida migration em [`blips-store.js`](server/resources/viccs-admin/server/blips-store.js) (`statements: [...]` para `hmp-mysql`), eliminada categoria `"Blips Admin"` (`custom`) e integrados `8` medalhões PNG estilo HL gerados via **Nano Banana** ([`ui/assets/maps/blips/`](server/resources/viccs-ui/ui/assets/maps/blips/)).
  - **Mapas `4K` + Radar Leve + Rework NUI `M`:** Todos os `9` mapas elevados para `4K` (`4096x4096` / `2730x4096`) + `9` tiles leves dedicados de radar (`1536px` / `1024x1536`), e interface [`worldmap/`](server/resources/viccs-ui/ui/worldmap/index.html) redesenhada com Design System (`tokens.css`, `ornaments.js`, `data-house-theme`, `Cinzel`/`Spectral`, zero `backdrop-filter`).
  - **`AvatarPreview` `1:1` & Interação NPC Configurável:** `claimAvatarPreview` ajustado para `world: { scale: 1.0, depth: 120, margin: 16, isolate: true }` corrigindo explosão Chaos Cloth no `ESC`; adicionada lista `interaction.interactAnim` (`CURATED_NPC_INTERACT_ANIMATIONS`) no Studio Builder + retorno obrigatório ao idle/neutral sem loop infinito ao interagir com `F`/`ALT`.
- **Pacotes `1.17.4.0.0.7i` → `1.17.4.0.0.7m` (`logs/42..46` + Website IDV):**
  - Rework visual do [`website/`](website/) para a nova Identidade Visual (`341cf1d`).
  - Desprendimento universal por `Espaço` ao sentar/deitar, todos os coletáveis HL no inventário Grid e catálogo completo de NPCs em interiores (`1.17.4.0.0.7i`); correção TDZ no Studio (`1.17.4.0.0.7j`).
  - Bloqueio da tecla `T` nativa, experiências `viccs-locations.json` no NPC Creator e diálogos (`locationBehaviorId`), nametags ajustadas, transições suaves de animação entre poses, props invisíveis corrigidos, degradê suave de missão concluída, controle preservado após teleporte para Hogsmeade, remoção da vassoura automática, `useMapCapture: false` (fim dos glitches de `Lumos`), aba de Blips no `F4` e Atlas Topográfico Medieval (`1.17.4.0.0.7k` → `1.17.4.0.0.7m`).
- **Verificação & Pacote Atual:** **`214/214` testes aprovados** (`11` suítes `*.test.js`, `0` falhas, `0` ignorados) via `node --test`, verificação PowerShell `-CheckOnly` + perfil `4424MB/3vCPU`, `ALL_JSON_VALID_OK`, e pacote cumulativo [`.agent/vps/updates/1.17.4.0.0.7o_specs_update/server.zip`](.agent/vps/updates/1.17.4.0.0.7o_specs_update/INSTRUCOES_DEPLOY_VPS_1_17_4_0_0_7o_SPECS_UPDATE.md) (`698` arquivos, `60.894.839` bytes, SHA-256 `89b085ec24c695f300473058d28ac922976d87c033713e9e157ff2c04e33f387`).

---

## [0.4.37 / Pacotes 1.17.4.0.0.7e → 1.17.4.0.0.7h] — 2026-12-10

### Inventário Grid Tarkov/DayZ, Gringotes F4, Escudo Mágico, Bloqueio de `I` Nativo & Correções `logs/37`..`logs/41`
- **Pacote `1.17.4.0.0.7h` (Correções `logs/41` — consumíveis, tecla `I` nativa & SFX de lojas):**
  - **Consumo e `consumeFx` (`viccs-ui` + `viccs-needs`):** Corrigido `ReferenceError: safeParse is not defined` em [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js) (`parseJsonSafe(raw, {})` + pré-load/retry em `playClientSfx`); adicionado re-registro de consumíveis no `resourceStart` de `'hmp-inventory'` em [`viccs-needs/server/main.js`](server/resources/viccs-needs/server/main.js); adicionado `clearPendingConsumeState()` em `actionError` de [`viccs-ui/ui/inventory/app.js`](server/resources/viccs-ui/ui/inventory/app.js) evitando slot fantasma.
  - **Bloqueio de Menu Nativo em `I` (`viccs-ui/client/main.js`):** Adicionado `setInventoryKeySwallowed(swallow)` (`Game.setKeySwallowed('i', next)`) em `setNativePauseSuppressed`, impedindo que abrir a `Mochila Arcanum` abra também o Field Guide nativo `Equipamento`.
  - **SFX de Comércio e Diálogos (`viccs-builder`):** Declarada dependência `hmp-audio` (`0.12.0`) em [`viccs-builder/package.json`](server/resources/viccs-builder/package.json); ativado `preferServerAudio: true` em [`shops.js`](server/resources/viccs-builder/server/shops.js) e [`viccs-builder/server/main.js`](server/resources/viccs-builder/server/main.js), removido `opts.bank` redundante + adicionado fallback `ViccsUi.audioCue` em [`validation.js`](server/resources/viccs-builder/shared/validation.js) e reforçado fallback cliente em [`shop-view.js`](server/resources/viccs-builder/client/shop-view.js).
- **Pacote `1.17.4.0.0.7g` (`logs/40` — Grid UI ativo no `I`, Orador em Lista & Preload SFX):**
  - Atualizado `hmp-inventory` (`DEFAULT_VIEW_URL` e `defaults.ui.url`) para abrir diretamente `fw://resources/viccs-ui/ui/inventory/index.html`, adicionado seletor `<select id="inp-node-speaker">` em `viccs-builder/ui/studio/` e pré-carregamento de soundbanks curados.
- **Pacote `1.17.4.0.0.7f` (`logs/38` + vídeo `L8Ur9ZyXQNw` — Inventário Tarkov/DayZ & Fim do Loop de Borbulhar):**
  - Criados skill/contexto `.agent/skills/tarkov-dayz-grid-inventory.md` e `.agent/context/inventory-grid-system.md`, motor UMD [`grid-engine.js`](server/resources/viccs-ui/ui/inventory/grid-engine.js), serviço autoritativo [`inventory-grid-service.js`](server/resources/viccs-ui/server/inventory-grid-service.js) (migration `v2` `viccs_inventory_layouts`), config [`viccs-inventory.example.json`](server/data/viccs-inventory.example.json), **Expansor de Mochila Mágica** (`magic_bag_expander` com ícone PNG oficial [`magic-bag-expander.png`](server/resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png)) e animação real-time de consumo.
  - Eliminado loop eterno de `Nurturing_Brewing_CompleteBrewing_Play` e corrigidos clipes inválidos em NPCs/VFX (`Hu_AM_CONV_Ronen_Greet_v01_anm`, `Sit_HndsLap`, `VFX_NS_DustMotes_Local`).
- **Pacote `1.17.4.0.0.7e` (`logs/37` — Gringotes F4, Escudo Mágico, Dano Letal & Mapa `M`/`ESC`):**
  - Adicionada aba **Gringotes** no F4 (`viccs-admin`: saldo `hmp-banking` + dar/retirar Galeões em personagens ativos), **debuff de regeneração de mana**, **Escudo Mágico** por saciedade plena (migration `v2` `viccs_character_needs.shield`, integrado a `viccs-spells` e `hmp-pvp`) e dano letal em fome/sede zeradas (`viccs-needs`).
  - Fade suave de HUD no Mapa `M`, resolução de `ESC` no Studio/PolyZone via `viccs:ui:overlayClosed` e seleção categorizada de SFX/vozes HL em NPCs.
- **Verificação & Pacote Atual:** **`200/200` testes aprovados** (`11` arquivos `*.test.js`, `0` falhas, `0` ignorados) via `node --test`, `node --check` `ALL_SYNTAX_OK`, e pacote cumulativo [`.agent/vps/updates/1.17.4.0.0.7h/server.zip`](.agent/vps/updates/1.17.4.0.0.7h/INSTRUCOES_DEPLOY_VPS_1_17_4_0_0_7h.md) (`627` arquivos, `15.781.900` bytes, SHA-256 `a37a5385e2c473c26ddc54488af688aacfa6b96f6c956f8164fa8c863c9aaf42`).

---

## [0.4.36 / Pacote 1.17.4.0.0.7c] — 2026-12-10

### Masterlist Oficial `1.17.4`, Endurecimento do Portão de Whitelist & RLS Supabase (`server.json` + `viccs-characters` + Supabase)
- **Publicação na Masterlist ArcaneMP `1.17.4` (`server/server.json`):**
  - Configurado `"server-token"` oficial (`••••••`), removida senha fixa (`"password": ""`) e elevado `"maxplayers"` para `128`.
- **Endurecimento do Portão de Entrada (`viccs-characters` + Supabase `ACCIO_Rp`):**
  - Atualizado [`server/data/viccs-characters.example.json`](server/data/viccs-characters.example.json) com `"requireWhitelistVerification": true` e `"allowAssertedDiscordInDev": false` para bloquear entrada pela lista pública sem ficha aprovada (`ACCIO-XXXXXXXX`).
  - Aplicada migration `harden_rls_and_join_ticket_gate` no Supabase fechando escrita pública RLS em `character_applications`, `user_roles` e `accio_settings`, adicionando `get_total_applications_count()` e exigindo ficha `approved` não deletada em `issue_server_join_ticket`.
- **Pacote & Verificação:** **`190/190` testes aprovados** (`11` arquivos `*.test.js`, `0` falhas, `0` pulados) via `node --test`, e pacote cumulativo [`.agent/vps/updates/1.17.4.0.0.7c/server.zip`](.agent/vps/updates/1.17.4.0.0.7c/INSTRUCOES_DEPLOY_VPS_1_17_4_0_0_7c.md) (`615` entradas, `15.604.957` bytes, SHA-256 `b480be3deda00959c741fe393b83ada404a37df3291b56958eab08835af00036`).

---

## [0.4.35 / Pacote 1.17.4.0.0.7b + Auditoria Logs 0..35] — 2026-12-09

### Colisões Reais, Fim do Overlap de Nametags em HUDs, Câmera `RMB` 3D & Memória de Logs `0..35` (`viccs-builder` + `viccs-ui` + `.agent`)
- **Colisões Físicas Reais para NPCs & Props (`server/resources/viccs-builder/server/colliders.js`):**
  - Criado `createColliderSyncManager` via `Collider.create` (`blocks: ['characters', 'spells']`) com cilindros físicos proporcionais para NPCs/Feras (`vb_npc:<npcId>`) e caixas orientadas para props sólidos colocados/modificados (`vb_prop:<propId>`), além de bypass automático (`setCollisionFor(player, false)`) durante Voo Livre (NoClip).
- **Fim da Sobreposição de Nametags em Qualquer HUD (`viccs-ui`, `viccs-builder`, painéis `viccs-*`):**
  - Removidos `opts.label`/`opts.name` nativos (`Post::CharacterOverlays`) de `npcs.js`; nametags de NPCs migrados para `#hud-npc-nametags` em [`viccs-ui/ui/hud/`](server/resources/viccs-ui/ui/hud/app.js) sincronizados pelo barramento `viccs:ui:menuState` + `syncMenuNametags` nos resources de interface.
- **Câmera Livre 360° Segurando `RMB` no Voo Livre/Gizmo (`viccs-builder`):**
  - Removido cancelamento prematuro de `cameraHold` no `blur` em [`overlay.js`](server/resources/viccs-builder/ui/overlay.js) e adicionada `FreeCam` em [`client/main.js`](server/resources/viccs-builder/client/main.js) com `Camera.activate`, `Camera.getLookInput`, `Camera.setPose` e `Game.setKeySwallowed('mouse2', ...)`.
- **Auditoria Completa de Logs `0..35` & Sincronização do Projeto:**
  - Analisados todos os **`36` grupos numerados** de [`server/.agent/logs/`](server/.agent/logs) (`0.log`..`12.log` e pastas `13`..`35`) e criado [`.agent/memory/past_bugs.md`](.agent/memory/past_bugs.md).
  - Atualizados [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`README.md`](README.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md), [`active_task.md`](.agent/memory/active_task.md) e [`todos.md`](.agent/memory/todos.md).
- **Validação & Pacote:** **`190/190` testes aprovados** (`11` arquivos `*.test.js`, `0` falhas, `0` pulados), `node --check` sem erros e pacote [`.agent/vps/updates/1.17.4.0.0.7b/server.zip`](.agent/vps/updates/1.17.4.0.0.7b/INSTRUCOES_DEPLOY_VPS_1_17_4_0_0_7b.md) (`614` entradas, `15.604.649` bytes).

---

## [0.4.34 / Pacote 1.17.4.0.0.7a] — 2026-12-09

### Upgrade ArcaneMP `1.17.4`, Alinhamento 3D de Gizmo/Bounding Box & Rotação `Quaternion.fromEuler` (`viccs-builder` + `launcher/manifest.json`)
- **Alinhamento 3D & Raycasting Dual (`shared/gizmo-math.js`, `client/gizmo-renderer.js`):**
  - Corrigida base ortogonal da câmera (`cross(forward, right)` com `+Z` para cima), adicionado `computeBoxCorners` + `signedAngleScreen2D`, integração com `Camera.worldToScreen` e `Camera.screenToRay` (`ray.dir`), separação de `rootPosition` vs `bounds.center` ao clonar objetos nativos e OBB alinhada tanto para Props quanto NPCs (`logs/34`).
- **Rotação `Quaternion.fromEuler`, Respawn Sincronizado de NPCs & Ergonomia 3D (`server/props.js`, `server/npcs.js`, `ui/overlay.html`):**
  - Conversão para `Quaternion.fromEuler(pitchRad, yawRad, rollRad)` compatível com `Entity.rotation` no `1.17.4`, respawn sincronizado de NPCs humanos no `commitNpc`, bloqueio limpo de movimento em `11ms`, scroll para velocidade/Z, snap de superfície (`B`), rotação rápida (`R`) e duplicação (`Ctrl+D`), além de [`.agent/vps/updates/1.17.4.0.0.7a/server.zip`](.agent/vps/updates/1.17.4.0.0.7a/INSTRUCOES_DEPLOY_VPS_1_17_4_0_0_7a.md) (`613` arquivos, `15.596.572` bytes) e [`launcher/manifest.json`](launcher/manifest.json) atualizado para **`1.17.4`** (`FW 44.3.0`, **`41` resources**).

---

## [0.4.33 / Pacotes 1.72.2.0.0.7a → 1.72.2.0.0.7c] — 2026-12-08

### Upgrade `1.72.2`, Destravamento do NoClip no Builder & Mira/Gizmo 3D para NPCs (`logs/31`..`logs/32` + `launcher`)
- **Launcher Manifest & Erro SHA-256 (`log_068`):** corrigido manifesto desatualizado após atualização para `1.72.2` (evitando divergência SHA-256 `b006f474...` vs `51f4f54b...`).
- **Destravamento do NoClip (`1.72.2.0.0.7b` — `logs/31`):** substituído `Chat.isUIVisible()` (sempre `true` no `1.17.2+`) por `!isChatTypingActive()`, removido Gizmo residual na Mira, ajustado mapeamento de ícones do catálogo e deduplicado loop de log de exclusões em `viccs-characters` (`15.585.949` bytes em `.agent/vps/updates/1.72.2.0.0.7b/server.zip`).
- **Seleção & Gizmo 3D em NPCs (`1.72.2.0.0.7c` — `logs/32`):** implementada interseção raio × cápsula 3D (`raySegmentClosestDistance`) + `hit.entity`, `transformNpc`/`commitNpc` em `viccs-builder/server/npcs.js` e seta `FRENTE` de `yaw` no overlay (`15.590.524` bytes em `.agent/vps/updates/1.72.2.0.0.7c/server.zip`).

---

## [0.4.32 / Pacote 1.64.1.0.0.6s] — 2026-12-08

### Correções `logs/30`, Mira Universal de Props do Mundo, Voo/Atalhos no Gizmo & Rework Visual UI (`viccs-characters` + `viccs-builder`)
- **Correção `logs/30` (`viccs-characters/server/handlers.js`):**
  - Adicionada importação de `extractGhostGearSlotsFromLook` de `./service` corrigindo `[viccs-core] Falha ao restaurar aparência pós-noclip (#4): extractGhostGearSlotsFromLook is not defined` em personagens com `Back: null`, com teste de regressão em [`service.test.js`](server/resources/viccs-characters/test/service.test.js).
- **Mira Universal & Sync Otimizado de Qualquer Prop do Mundo (`viccs-builder`):**
  - [`gizmo-renderer.js`](server/resources/viccs-builder/client/gizmo-renderer.js): raycast detecta tanto props colocados (`entityId` / proximidade) quanto qualquer objeto nativo do mapa (`hit.levelObject` + `LevelObjects.describe` + `bounds`), desenhando caixa 3D real ao redor do alvo.
  - [`props.js`](server/resources/viccs-builder/server/props.js) + [`database.js`](server/resources/viccs-builder/server/database.js) (Migration v2: `viccs_world_level_overrides` + `viccs_world_props.source_level_key`) + [`events.js`](server/resources/viccs-builder/server/events.js): `claimLevelObject`, `hideLevelObject` (`LevelObjects.hide` + clone `WorldObject`), `restoreLevelObject` (`LevelObjects.show`), suporte em Undo/Redo e sincronização delta em tempo real (`world:syncProp`) entre múltiplos builders.
- **Voo Livre (NoClip), Câmera Livre & Atalhos da HUD no Modo Gizmo:**
  - [`overlay.js`](server/resources/viccs-builder/ui/overlay.js) + [`client/main.js`](server/resources/viccs-builder/client/main.js): ponte completa de atalhos DOM (`1`, `2`, `3`, `O`, `G`, `N`, `DEL`, `ENTER`, `TAB`, `ESC`, `Ctrl+Z/Y`) e teclas de voo (`WASD`, `Space`/`E`, `Ctrl`/`Q`, `Shift`) nos modos `aim` e `gizmo`; segurar **Botão Direito (`mouse2`)** no Gizmo libera câmera livre/órbita mantendo o Gizmo visível (com auto-release seguro). Remoção automática de marcadores fora da Mira e saída automática do Gizmo quando nenhum prop está selecionado.
- **Rework Visual do Catálogo de Assets & Lista Oficial HL de NPCs/Feras:**
  - Adicionada grade visual em cards com 18 placeholders SVG exclusivos por categoria em [`ui/assets/categories/`](server/resources/viccs-builder/ui/assets/categories/) e mapeamento de texturas originais HL via [`catalog-art.js`](server/resources/viccs-builder/ui/studio/catalog-art.js).
  - Expandida criação de NPCs com galeria visual oficial HL para os 3 engines (`Character.create` validado por `Character.isAllowed`, todos os **39+ arquétipos** de `hmp-npcs` e **25 espécies de `Beast.create`** com seleção de pelagem/gênero).
- **Validação & Pacote:** **`186/186` testes aprovados** em `node --test`, `111/111` JS válidos (`JS_ERRORS=0`), `81/81` JSONs válidos, pacote [`.agent/vps/updates/1.64.1.0.0.6s/server.zip`](.agent/vps/updates/1.64.1.0.0.6s/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6s.md) (`613` arquivos, `15.585.174` bytes, SHA-256 `1B692E88DA597E91C1A0EF1E3D03BC91433EA656E49ADB53BCC7D21024B24254`, `CRC_BAD=None`, `MISMATCHES=0`, `LEAKED=[]`).

---

## [0.4.31 / Pacote 1.64.1.0.0.6r] — 2026-12-08

### Correções `logs/29`, NoClip Invisível Unificado & Preservação Exata de Roupas/Aparência
- **Ponte Unificada de NoClip (`viccs-core/server/noclipBridge.js`) & Preservação de Roupas (`viccs-characters`):**
  - Criado `ViccsCore.noclip` com contagem de fontes ativas (`viccs-admin`, `viccs-zones`, `viccs-builder`), aplicando `player.setVisible(false)` + `player.setInvulnerable(true)` no servidor, `viccs:core:noclipVisibility` + `viccs:core:noclipPeer` no cliente e supressão de `Nametags` de voz em `viccs-ui/client/main.js`.
  - Implementados `captureStealthAppearance` e `restoreStealthAppearance` em [`viccs-characters/server/handlers.js`](server/resources/viccs-characters/server/handlers.js): congelam a persistência transitória durante a invisibilidade e revalidam em ondas (`0ms`, `250ms`, `900ms`) os **6 slots de roupas** (inclusive `null` vazios e `variation`), **`hoodUp`**, **`look`** e **`wand.style`** ao reaparecer (`player.setVisible(null)` + `LocalPlayer.setVisibility(true)`).
  - Ativado `hideLocal: true` por padrão em `viccs-admin` e integrado ocultamento local/remoto também em `viccs-zones` (`/poly`) e `viccs-builder` (`/builder`).
- **Correções `logs/29` (`viccs-builder`, `viccs-zones`, `viccs-ui`):**
  - Corrigida morte/queda no Voo Noclip do `viccs-builder` (`ArcaneMP.log` `21:28:35` / `hogwarts-mp.log` `16:28:36`): trocar para **Gizmo** (`ENTER`) ou **Painel** (`TAB`) mantém o personagem em hover seguro no ar sem desligar colisão; corrigida chamada inexistente `player.stateInfo` no servidor de `viccs-builder` e `viccs-zones` para `player.setInvulnerable` + `ViccsCore.noclip` e reforçado `LocalPlayer.stateInfo.setGodMode` + `watchFlyLanding` (`12s`) no cliente.
  - Eliminado duplo spawn de `WorldObject` no `commitProp` em [`viccs-builder/server/props.js`](server/resources/viccs-builder/server/props.js) via assinatura espacial (`handleSignatures`) e atualização in-place; empacotado `{ willReadFrequently: true }` em [`viccs-ui/ui/hud/app.js`](server/resources/viccs-ui/ui/hud/app.js).
- **Validação & Pacote:** **`184/184` testes aprovados** em `node --test`, `JS_ERRORS=0`, `79/79` JSONs válidos, e pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6r/server.zip`](.agent/vps/updates/1.64.1.0.0.6r/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6r.md) (`594` arquivos, `15.559.877` bytes, SHA-256 `8D85B4A90DDB93F103DBD7C8417CFA60257B86CFB3C078DC7400C0F39FF10220`, `CRC_BAD=None`, `MISMATCHES=0`, `LEAKED=[]`).

---

## [0.4.30] — 2026-12-08

### Sincronização Completa do Projeto (`sync full project overview`)
- **Alinhamento Completo do Cortex `.agent/` & READMEs:**
  - Atualizados [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`README.md`](README.md), [`server/README.md`](server/README.md), [`launcher/README.md`](launcher/README.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md), [`.agent/context/architecture.md`](.agent/context/architecture.md), [`.agent/implementation-plans/master-plan.md`](.agent/implementation-plans/master-plan.md), [`.agent/memory/active_task.md`](.agent/memory/active_task.md) e [`.agent/memory/todos.md`](.agent/memory/todos.md).
  - Contagens e estado real consolidados: **`41` resources ativos** (`30` `hmp-*` + `11` `viccs-*`), **`57` arquivos** em `server/data/`, **`54` tabelas em `34` migrations** no `hogwartsmp` (`37` HMP + `17` VICCS), **`179/179` testes aprovados** em `node --test server/resources/viccs-*/test/*.test.js` (`0` falhas, `0` pulados), pacote VPS atual **`1.64.1.0.0.6q`**, ajuste local em `viccs-ui/ui/hud/app.js` (`willReadFrequently: true`) e pendência registrada de regenerar `launcher/manifest.json` (`39` → `41` resources).

---

## [0.4.29 / Pacote 1.64.1.0.0.6q] — 2026-12-07

### Correção Crítica de Login/Boot Client no ArcaneMP (`viccs-builder`)
- **Desbloqueio do Boot Client (`server/resources/viccs-builder/client/main.js`, `dialogue-view.js`):**
  - Analisado [`logs/28/ArcaneMP.log`](server/.agent/logs/28/ArcaneMP.log) e corrigido `TypeError: Events.onServer is not a function` no boot do `viccs-builder`, que impedia o cliente de entrar no servidor (`1 of 34 resources failed to start: viccs-builder`).
  - Substituído `Events.onServer(...)` por `Events.on(...)`, `Input.isKeyDown(...)` por `Key.isDown(...)` e ajustado `Hmp.input.shortcuts.register` (`id`, `state: 'down'`, `handler`).
  - Corrigidos todos os contratos de WebView CEF no cliente: `Web.createView(url, { visible: false, focus: false, zIndex })`, `Web.on(viewId, ...)` com `viewId` como 1º argumento vinculado após a criação, `Web.showView(id)` / `Web.hideView(id)` / `Web.focusView(id)` e `Web.emit(id, ev, payloadObj)`.
- **Teste Preventivo & Pacote:** Adicionado teste de contrato client ArcaneMP em [`builder.test.js`](server/resources/viccs-builder/test/builder.test.js) (**`177/177` testes aprovados**) e gerado pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6q/server.zip`](.agent/vps/updates/1.64.1.0.0.6q/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6q.md) (`593` arquivos, `15.551.984` bytes, SHA-256 `B298A7FF860154A4B611C96E9FCD79ABBC5730FC574C4F986D8DE5E71E95CDC2`, `CRC_BAD=None`, `MISMATCHES=0`, `LEAKED=[]`).

---

## [0.4.28 / Pacote 1.64.1.0.0.6p] — 2026-12-07

### Acesso Restrito por Senha de 4 Dígitos & Fluxo de Requerimentos no Painel F4 (`viccs-admin` + `viccs-builder`)
- **Modal Mágico de Senha & Pedido no `F4` (`viccs-admin`):**
  - Card **`Build Mode · Mundo, NPCs & Diálogos`** exibido na aba **Poderes** para qualquer cargo da staff (`mod`, `moderator`, `admin`, `super_admin`, bootstrap); ao clicar, abre modal estilizado com animação mágica solicitando senha numérica de **4 dígitos** configurável em `builderAccess.passcodes` (padrão inicial com 3 senhas: `"••••••"`, `"••••••"`, `"••••••"`).
  - Na mesma tela, o staff sem senha mestra pode preencher uma explicação breve e cadastrar uma senha pessoal de 4 dígitos para solicitar acesso (`viccs_builder_access_requests` em MariaDB + fallback JSON).
- **Lista de Requerimentos Exclusiva `super_admin` & Sessão Server-Side (`viccs-admin` + `viccs-builder`):**
  - Card **`Requerimentos de Acesso · Build Mode`** exibido apenas para `super_admin` / bootstrap mostrando Nome, Conta ID, Sessão, Nome/ID do Personagem, Cargo, Casa, motivo e a senha solicitada, com aprovação/recusa imediata em tempo real.
  - Export `grantAuthorizedSession(player)` adicionado ao `viccs-builder` para autorizar no servidor o staff que desbloqueou o PIN no `F4` com limpeza no fechamento/desconexão.
- **Validação & Pacote:** **`176/176` testes aprovados**, pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6p/server.zip`](.agent/vps/updates/1.64.1.0.0.6p/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6p.md) (`593` arquivos, `15.551.594` bytes, SHA-256 `A01EFED7E2616139629044083B3CDAD8844ED4E556038A1DB2553B8317B93F70`, `MISMATCHES=0`, `LEAKED=[]`).

---

## [0.4.27 / Pacote 1.64.1.0.0.6o] — 2026-12-07

### Build Mode 3D (`viccs-builder`), NPC Studio com Animações em Loop & Diálogos Server-Authoritative + Botão F4
- **Novo Resource `viccs-builder` (`server/resources/viccs-builder/` + `viccs-builder.json` + `viccs-builder-catalog.json`):**
  - **Build Mode & Gizmo 3D (`shared/gizmo-math.js` + `client/gizmo-renderer.js` + `ui/overlay.html`):** Catálogo pesquisável com **412 assets/blueprints verificados** do Hogwarts Legacy, visualização fantasma na mira, Voo Noclip (`N`), arrasto 3D por eixos X/Y/Z, planos XY/XZ/YZ, anéis de rotação e escala, snap (`Ctrl`), aterramento (`G` via `World.lineTrace` anti-folhagem),Undo/Redo por sessão, trava (`locked`) e `/builder probe`.
  - **NPC Studio & Animações em Loop (`server/npcs.js`):** Criação completa de NPCs interativos (`Character.create` para 60+ humanos HL e `hmp-npcs` para 15+ arquétipos/criaturas), captura de aparência (`Copiar Minha Aparência`), comportamento (`idle`, `wander`, `patrol`), interação via `hmp-interact` (`F` / Olho Mágico `Alt`), e agendador único agrupado (`500 ms`) executando animações em loop/sequência/aleatório (`10.750+` clipes indexados de `hmp-emotes`) apenas perto de jogadores.
  - **Árvores de Diálogo & Recompensas Atômicas (`server/dialogues.js` + `server/rewards.js` + `ui/dialogue/`):** Sessão server-authoritative com validação de nó atual, placeholders (`{player.name}`, `{player.house}`, `{npc.name}`), condições (`notClaimed`, `house`, `group`, `hasItem`, `hasSpell`, `minGalleons`, `flag`, `era`), recompensas atômicas com rollback (`item`, `galleons`, `spell`, `housePoints`, `flag`, `notify`) e controle `once`/`cooldownMs` em `viccs_dialogue_claims`.
  - **Persistência Otimizada & Integração `F4` (`server/database.js` + `shared/spatial-index.js` + `server/world-streamer.js` + `viccs-admin`):** 4 novas tabelas MariaDB (`viccs_world_props`, `viccs_world_npcs`, `viccs_npc_dialogues`, `viccs_dialogue_claims`), grade espacial por células + hidratação em lote + hibernação com histerese, backup atômico `/builder export` e card **`Build Mode`** (`admin.builder.manage`) no painel `F4`.
- **Validação & Pacote:** **`175/175` testes aprovados** (`11` arquivos `viccs-*/test/*.test.js`), `node --check` em todos os `.js`, e pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6o/server.zip`](.agent/vps/updates/1.64.1.0.0.6o/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6o.md) (`592` arquivos, `15.542.854` bytes, SHA-256 `1C0752F88D7799AD6B858DA6FD8F175CD06A792EBEBCB13D17886E27A65E86E9`, `MISMATCHES=0`, `LEAKED=[]`).

---

## [0.4.26 / Pacotes 1.64.1.0.0.6i → 1.64.1.0.0.6n] — 2026-12-07

### PolyZone Studio (`viccs-zones`), Voo Noclip 3D, Nodes In-Game, Dropdowns Escuros CEF & Aterramento Real
- **Novo Resource `viccs-zones` (`server/resources/viccs-zones/` + `viccs-zones.json` + tabela `viccs_zones`):**
  - Motor espacial server-authoritative (`SpatialHashGrid`, `PolyZone` Ray-Casting côncavo, `BoxZone` rotacionada, `SphereZone` 3D/cilindro, `floorId` e `virtualWorld`) + regras de área (`pvpAllowed`, `allowBroomFlight`, `blockedSpellCategories`, `manaRegenMultiplier`, `allowedHouses`) + hibernação procedural por proximidade.
  - Integração ao chat (`/poly`, `/polynodes`, `/poly nodes`) via `chatCommand` e botão exclusivo **`Polyzone`** para `super_admin` no Painel `F4` (`viccs-admin`).
- **UI Studio, Dropdowns Customizados & Alinhamento (`viccs-ui` + `viccs-zones` + `viccs-admin`):**
  - Criado `ViccsOrnaments.enhanceSelects()` em [`ornaments.js`](server/resources/viccs-ui/ui/ornaments.js) + [`tokens.css`](server/resources/viccs-ui/ui/tokens.css) substituindo os popups nativos brancos do CEF OSR por menus flutuantes escuros em todas as interfaces.
  - Corrigido degradê radial suave sem corte quadrado no ritual de logout ([`ui/logout/styles.css`](server/resources/viccs-ui/ui/logout/styles.css)), centralização ótica de `.banner-title` / `.divider` / `#banner-divider` abaixo da top bar, e `#fly-hud-bar` em linha única sem quebra de texto.
- **Voo Noclip 3D, Inspetor de Nodes Procedurais & Estabilidade (`logs/24`..`logs/27`):**
  - Botão **`✈ Voar (Noclip)`** ocultando o painel principal para inspecionar zonas em 3D sem UI atrapalhando, com invulnerabilidade contra quedas (`setInvulnerableToDamage` + `watchFlyLanding`).
  - Catálogo completo das **39 entidades HL** (`hmp-npcs`) + **15 presets de recursos com Blueprints oficiais** (`BP_Moonstone_*`, `BP_Horklump`, `BP_LacewingFly`, `BP_AshwinderEgg_Nest`, `BP_LeechForagable`, `SM_HW_PC_PotionsIngredient_*`, `BP_Container_HW_Chest_A`) e IDs `hmp-interact` `<= 64` caracteres.
  - Removidas chamadas nativas `Camera.worldToScreen` do loop contínuo (projeção matemática pura crash-safe via `Camera.capture()` + recorte near-plane) e corrigido `traceGroundZAt` para usar canais válidos do ArcaneMP atravessando copas de árvores (`SM_Tree_*` / `Foliage`) até o terreno real (`tracedZ - 4` cm para recursos, `tracedZ + 2` cm para mobs).
- **Validação & Pacote:** **`168/168` testes aprovados** (`10` arquivos `viccs-*/test/*.test.js`), pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6n/server.zip`](.agent/vps/updates/1.64.1.0.0.6n/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6n.md) (`561` arquivos, `15.429.878` bytes, SHA-256 `95550802D00C6E53651BAD25BAFD6FDF2424541B1BB6562DD740D137B086E655`, `MISMATCHES=0`, `0` segredos) e sincronia completa de [`PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`README.md`](README.md), [`database_schema.md`](.agent/context/database_schema.md), [`active_task.md`](.agent/memory/active_task.md) e [`todos.md`](.agent/memory/todos.md).

---

## [0.4.25 / Pacote 1.64.1.0.0.6h] — 2026-12-06

### Hotfix `logs/22` — Teleporte/Spawn, Persistência de Vestimentas & Posição/Altura 3D de Sentar/Deitar + Sincronia Completa
- **Teleporte de Login & Proteção contra `DestinationTeleport status 4` ([`hmp-spawn/dist/server.js`](server/resources/hmp-spawn/dist/server.js) + [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js)):**
  - Pausada captura do minimapa (`MapCapture.capture`) e `LocalPlayer.restorePlayerInput()` entre `hmp-spawn:transition` e `hmp-spawn:complete`/`hmp-spawn:failed` (com timeout de segurança `16s`) para não competir com streaming do destino; adicionadas até 2 retentativas automáticas em códigos transitórios `2`/`4`/`5` e fallback de spawn quando `"last"` falha.
- **Persistência Completa de Gear & Eliminação de Coat/Sobretudo Fantasma ([`viccs-characters/server/service.js`](server/resources/viccs-characters/server/service.js) + [`handlers.js`](server/resources/viccs-characters/server/handlers.js)):**
  - `buildGearSnapshotFromState` e `planGearRestorePatch` agora rastreiam `appearanceOverrides` e `hasExplicitState` com slots desequipados (`null`); `sanitizeLookGearWithSnapshot` e `extractGhostGearSlotsFromLook` filtram também prefixos `Overcoat`/`Coat`/`Cloak`/`Mantle`/`Robe` de `look.gear`.
  - Adicionados listener debounced (`180ms`) em `playerGearChanged` com `allowAllEmpty: true`, revalidação pós-spawn em ondas (`1200ms`, `3200ms`, `6500ms`) + `hmp-inventory.native.save`, e fallback de recuperação em `hmp:spawn:failed`.
- **Alturas (`Z`), Direções e Saída Segura ao Sentar / Deitar ([`viccs-ui/server/seating.js`](server/resources/viccs-ui/server/seating.js) + [`client/main.js`](server/resources/viccs-ui/client/main.js) + [`viccs-seating.json`](server/data/viccs-seating.json)):**
  - Excluídos `wall`, `stairs`, `ground`, malhas arquitetônicas gigantes e presets problemáticos (`SM_HighLedge_2s`, `SM_FreeSitting_4s`); `chair.loop` alterado para clipes puros de estação (`STUM_STN_SIT_ArmChair_Proper_ANM` / `HU_STN_SIT_Bench_Idle_ANM`).
  - Adicionado rastreamento real do piso (`readRoomFloorInfo` / `roomFloorZ`), altura do colchão protegida contra dossel (`mattressZ` em `probeFallbackFurnitureOrientation`), camas centralizadas no colchão com `Laying`, cadeiras/bancos ancorados no `roomFloorZ` + offset frontal `AnimStart`, e fallback de saída para `preSitFloorPos` eliminando `[Anchor] release: no room at the exit`.
- **Validação & Pacote:** **`157/157` testes aprovados** (`9` arquivos `viccs-*/test/*.test.js`), **`104/104` JSONs válidos**, pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6h/server.zip`](.agent/vps/updates/1.64.1.0.0.6h/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6h.md) (`379` arquivos, `14.425.086` bytes, SHA-256 `52BCDCD57F5884F47C77FF8F5E67C05638D97161F35313CF9940768F69D5C0E8`, `MISMATCHES=0`, `0` segredos) e sincronia completa de [`PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`README.md`](README.md), [`stack.md`](.agent/context/stack.md), [`active_task.md`](.agent/memory/active_task.md), [`todos.md`](.agent/memory/todos.md) e `changelog.md`.

---

## [0.4.24 / Pacote 1.64.1.0.0.6g] — 2026-12-06

### Expansão Sentar/Deitar + Tecla `Espaço`, Correção Grimório (`K`) & Catálogo Completo dos `39` Feitiços + `41` Ícones
- **Sentar/Deitar & `Espaço` (`viccs-ui` + `viccs-seating.json`):** Catálogo ampliado (`70+` `propTypes` e `60+` modelos HL), consulta via `LevelObjects.near` + probing de eixo/direção e liberação imediata ao pressionar `Espaço` (`Hmp.input.shortcuts` prioridade `120` + `Key.bind` + polling `30ms`).
- **Grimório (`K`) & `39` Feitiços (`viccs-spells` + `viccs-admin` + `viccs-ui/ui/assets/hl/spells/`):** Removido `Input.showCursor`, corrigido payload único JSON em `Events.emitServer`, suporte a slots `1..5` (mantendo `Lumos` nativo), download/geração de `41` ícones `.png` em estilo Hogwarts Legacy e configuração completa de `VFX`/`SFX`/dano/cura (`Episkey`)/dissipação (`Finite`) para todos os `39` feitiços em `hmp-spells.json` + `viccs-spells-balance.json`.
- **Validação & Pacote:** **`155/155` testes aprovados**, pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6g/server.zip`](.agent/vps/updates/1.64.1.0.0.6g/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6g.md) (`388` arquivos, `14.516.208` bytes, SHA-256 `612C481A3A764CDCED8AEB3DC839F7664168A97C02FDC3593E67668B6F76D849`).

---

## [0.4.23 / Pacote 1.64.1.0.0.6f] — 2026-12-06

### Modal `F4` de Gestão de Feitiços, Falha Animada Sem Mana & Contador Mágico no Log-Off
- **Modal de Feitiços no Painel `F4` (`viccs-admin` + `viccs-spells`):** Interface rápida para a staff selecionar qualquer jogador online (ou o próprio administrador) e ensinar/revogar feitiços em 1 clique com persistência no MariaDB (`viccs_character_spells` sem re-conceder iniciais revogados no relog) e auditoria.
- **Falha Sem Mana (`viccs-spells`) & Ritual de Log-Off Centralizado (`viccs-ui`):** Acionamento de `Spells.fizzle()` / fallback `ABL_WandCastFail` + `UI_Menu_Close` + `VFX_P_BasicCast_Fizzle` ao conjurar sem mana; overlay `#logout-card` centralizado com astrolábio orbital SVG e `callEvent('ready')`.
- **Validação & Pacote:** **`151/151` testes aprovados**, pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6f/server.zip`](.agent/vps/updates/1.64.1.0.0.6f/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6f.md) (`362` arquivos, `12.968.542` bytes, SHA-256 `7027F34FCC31327D56A044C512536E0133CEECF3A0061CABA5C12220B1C65677`).

---

## [0.4.22 / Pacote 1.64.1.0.0.6e] — 2026-12-06

### Voice Chat por Proximidade na HUD, Cargos em Tempo Real (`F4`) & Sync Real `user_roles` (`viccs-core`)
- **Ponte Supabase `user_roles` (`viccs-core/server/roleBridge.js`) & Cargos no `F4` (`viccs-admin`):** Corrigido bug em que contas promovidas no site (`mod`/`admin`/`super_admin`) não recebiam acesso automático a `F4`/`F10` in-game; adicionada troca de cargo ao vivo com hierarquia na aba Jogadores e espelho no Supabase.
- **Voice Chat por Proximidade (`viccs-ui/server/voice.js` + HUD):** Integração à API `Voice` do ArcaneMP (`Sussurro 6m` / `Normal 25m` / `Grito 60m`), atalho `F3`, `V` push-to-talk, `F8` mute, medalhão animado por `Voice.getInputLevel()`, indicador em `Nametags` e mute automático ao cair.
- **Validação & Pacote:** **`148/148` testes aprovados**, pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6e/server.zip`](.agent/vps/updates/1.64.1.0.0.6e/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6e.md) (`362` arquivos, `12.958.697` bytes, SHA-256 `3ce7a3f9a3c2d73f12e23d6cda5aec250f5836971a1c679f9ecfa1b7a3458dbc`).

---

## [0.4.21 / Pacote 1.64.1.0.0.6d] — 2026-12-05

### Sistema de Sentar & Deitar via Olho Mágico (`Alt` + `F`) + Sincronia Completa de Visão Geral & Memória
- **Catálogo Configurável de Móveis, Modelos & Animações (`viccs-seating.json`):**
  - Criados [`server/data/viccs-seating.json`](server/data/viccs-seating.json), [`server/data/viccs-seating.example.json`](server/data/viccs-seating.example.json) e [`viccs-ui/config/seating.default.json`](server/resources/viccs-ui/config/seating.default.json) com `10` categorias (`bed`, `desk`, `chair`, `armchair`, `bench`, `couch`, `stool`, `stairs`, `wall`, `ground`), todos os `PropTypeIDs` de assentos/camas do Hogwarts Legacy, exclusão de pontos apenas em pé (`stand*`, `vendor`, `patrol`), todas as malhas `SM_*` e animações `enter` / `loop` / `exit` por gênero (`male`/`female`/`neutral`) validadas contra `emote_assets.json`.
- **Motor Direcional, Detecção `LevelObjects.seats()` & Ocupação (`viccs-ui`):**
  - Criado [`viccs-ui/server/seating.js`](server/resources/viccs-ui/server/seating.js) (`normalizeYawDeg`, `rotateLocalOffset`, `resolveSeatProfile`, `buildSeatingEyeCandidates`, `SeatingOccupancyTracker`) e integrado em [`viccs-ui/server/main.js`](server/resources/viccs-ui/server/main.js) + [`viccs-ui/server/service.js`](server/resources/viccs-ui/server/service.js).
  - Atualizado [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js) com `collectLocalSeatCandidates()` (`LevelObjects.seats()` + fallback `World.lineTrace`/`LevelObjects.describe`/`LevelObjects.objects()`), `startSeatingSequence()` (`LocalPlayer.anchor` com `yaw` exato e `seated: true`), `standUpFromSeat()` (`Espaço` / `W` / `Alt`+`F` → `exitClip` → `LocalPlayer.stopEmote()` → `LocalPlayer.releaseAnchor(exitPos)`), limpeza em `anchorReleased` e indicador diegético na HUD ([`ui/hud/`](server/resources/viccs-ui/ui/hud/index.html)).
  - Validados **`144/144` testes aprovados** em `node --test`, `102/102` JSONs válidos e gerado pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6d/server.zip`](.agent/vps/updates/1.64.1.0.0.6d/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6d.md) (`359` arquivos, `12.938.527` bytes, `0` divergências SHA-256).
  - Atualizados [`PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`README.md`](README.md), [`server/README.md`](server/README.md), [`stack.md`](.agent/context/stack.md), [`active_task.md`](.agent/memory/active_task.md), [`todos.md`](.agent/memory/todos.md) e [`GUIA_COMPLETO_CONFIGS_E_COMANDOS.md`](.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md).

---

## [0.4.20 / Pacote 1.64.1.0.0.6c] — 2026-12-05

### Correções na HUD (`Lumos` sem loop de cooldown, ocultação no Mapa `M` e Minimapa Ilustrado HL)
- **Fim do Loop Infinito de Cooldown (`viccs-ui` + `viccs-spells`):**
  - Corrigido fallback em [`viccs-ui/ui/hud/app.js`](server/resources/viccs-ui/ui/hud/app.js) que reiniciava cooldowns encerrados em polls de `180ms` (`slotCompletedCooldownEnds` / `slotCompletedLegacyKey`), adicionado `sanitizeHudSpells()` em [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js), refresh ao expirar (`scheduleCooldownExpirySync`) em [`viccs-spells/server/main.js`](server/resources/viccs-spells/server/main.js) e limpeza em `syncHudWithNativeCooldowns()` ([`viccs-spells/client/main.js`](server/resources/viccs-spells/client/main.js)).
- **Ocultação Total da HUD no Mapa Nativo (`M`):**
  - Atualizados `tryOpenNativeWorldMap()`, `startNativeMenuWatcher()`, `isNativeMapOpen()` e `hideHudViewNow()` em [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js) para tolerar transições lentas do *Field Guide* (`2600ms` grace + confirmação `nativeMapConfirmedOpen`), cruzar `Minimap.state()?.map === 'none'` e restaurar a HUD imediatamente ao fechar.
- **Minimapa Cartográfico Ilustrado Estilo Hogwarts Legacy:**
  - Substituídos filtros super saturados por renderização cartográfica em `<canvas id="hud-minimap-art">` (`renderIllustratedMinimap()` com paleta pergaminho/ardósia e contornos arquitetônicos Sobel) controlada por `hud.minimapStyle` (`"illustrated"` padrão em `viccs-ui.json`).
  - Validados **`142/142` testes aprovados** e gerado pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6c/server.zip`](.agent/vps/updates/1.64.1.0.0.6c/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6c.md) (`355` arquivos, `12.917.071` bytes).

---

## [0.4.19] — 2026-12-05

### Sincronização Completa do Projeto (`sync full project overview`)
- **Alinhamento Final do Cortex `.agent/`:** Atualizados [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md) (`ArcaneMP 1.64.1`, `logs/1..21`) e [`.agent/implementation-plans/master-plan.md`](.agent/implementation-plans/master-plan.md) (`1.64.1.0.0.6b`, `F10` exclusivo Staff/`F4`), mantendo sincronizados `README.md`, `server/README.md`, `stack.md`, `active_task.md`, `todos.md` e os **`138/138` testes aprovados** em `node --test`.

---

## [0.4.18 / Pacote 1.64.1.0.0.6b] — 2026-12-04

### Notificações de Cooldown `Lumos` & Menu Nativo (`F10`) Exclusivo Staff / Painel `F4`
- **Normalização de Caminhos Unreal & Toasts Limpos (`viccs-spells` + `hmp-ui`):**
  - Atualizada `normalizeSpellId` (`extractSpellSlug`) em [`viccs-spells/server/service.js`](server/resources/viccs-spells/server/service.js) para extrair nomes limpos de caminhos `/Game/.../Spells/<Nome>/DA_<Nome>SpellTool` (reabilitando o balanceamento de `Lumos` e exibindo títulos/mensagens legíveis), adicionado throttle de `1200ms` por feitiço em [`viccs-spells/server/main.js`](server/resources/viccs-spells/server/main.js) e aplicada quebra `overflow-wrap: anywhere; word-break: break-word` nos toasts de [`hmp-ui/dist/index.html`](server/resources/hmp-ui/dist/index.html).
- **Menu Nativo (`F10`) Exclusivo Staff & `F4` (`viccs-ui` + `viccs-admin`):**
  - Removido o acesso e botões de `F10` / Menu Nativo do Livro `[ESC]` ([`viccs-ui/ui/book/index.html`](server/resources/viccs-ui/ui/book/index.html), [`book/app.js`](server/resources/viccs-ui/ui/book/app.js), [`viccs-ui/server/service.js`](server/resources/viccs-ui/server/service.js)) e ocultado `#hud-native-hint` na HUD de jogadores comuns ([`viccs-ui/ui/hud/`](server/resources/viccs-ui/ui/hud/index.html)).
  - Gate server-side Staff via `viccs-admin.permissions.getAccess` / `hmp:groups:changed` (`viccs:ui:nativeMenu:auth`) em [`viccs-ui/server/main.js`](server/resources/viccs-ui/server/main.js) + [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js), e adicionado botão **Abrir Menu Nativo (`F10`)** na aba Poderes de [`viccs-admin/ui/panel/`](server/resources/viccs-admin/ui/panel/index.html).
  - Validados **`138/138` testes aprovados** em `node --test`, `99/99` JSONs válidos e gerado pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6b/server.zip`](.agent/vps/updates/1.64.1.0.0.6b/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6b.md) (`355` arquivos, `12.897.555` bytes, `0` divergências SHA-256).

---

## [0.4.17 / Pacote 1.64.1.0.0.6a] — 2026-12-04

### Série ArcaneMP `1.64.1`, Correções `logs/21` & Hot-Fix Definitivo Coat / `"Sobretudo reforçado (Comum)"`
- **Correção `GEAR_SLOTS is not defined` & Chave Real `"look"` (`viccs-characters` + `hmp-characters`):**
  - Corrigida importação faltante de `GEAR_SLOTS` e `sanitizeLookGearWithSnapshot` em [`viccs-characters/server/handlers.js`](server/resources/viccs-characters/server/handlers.js), eliminando a exceção `Falha no onboarding pós-spawn #23: GEAR_SLOTS is not defined` registrada nos logs `logs/21`.
  - Corrigida a chave `HMP_LOOK_KEY` de `'hmp-characters:look'` para **`'look'`** (chave oficial de [`hmp-characters/dist/server.js`](server/resources/hmp-characters/dist/server.js)), passando a sanitizar entradas `GA_Back_*`/`Back_*` e `hoodUp` tanto na criação do personagem (`onAppearanceChanged` + `startingGear.loaded` -> `gear.unequip('Back')`) quanto no spawn/relog (`restoreSavedCharacterGearOnSpawn` + revalidação tardia em `1200ms`) e em `unaffiliatedBackItemId: ""`.
- **Inicialização Limpa `[hmp-loot]` & Versionamento `1.64.1.*`:**
  - Removidos os 2 `lootables` de exemplo (`courtyard-chest`, `courtyard-eggs`) de [`server/data/hmp-loot.json`](server/data/hmp-loot.json) (`"lootables": []`) por ausência do builtin `Lootables` no runtime `1.64.1`.
  - Atualizada a Regra 11 em [`.agent/global-rules/rules.md`](.agent/global-rules/rules.md) para a sequência `1.64.1.0.0.6a`, validados **`135/135` testes aprovados** em `node --test server/resources/viccs-*/test/*.test.js` (`0` falhas, `0` pulados), `99/99` JSONs válidos e gerado pacote cumulativo [`.agent/vps/updates/1.64.1.0.0.6a/server.zip`](.agent/vps/updates/1.64.1.0.0.6a/INSTRUCOES_DEPLOY_VPS_1_64_1_0_0_6a.md) (`355` arquivos, `12.895.382` bytes, `0` divergências SHA-256).

---

## [0.4.16 / Pacote 1.62.1.0.0.5q] — 2026-12-04

### Correções `logs/20`, Hot-Fix Coat/Capa Fantasma, Dreno Contínuo de Mana, Cooldown Toggle, Balanceamento & HUD Mágica
- **Hot-fix Coat/Capa Fantasma & `GEAR_SLOT_EMPTY` (`viccs-characters` + `hmp-characters` + `hmp-loot`):**
  - Corrigida leitura de `player.gear.equipped()` como **método** (não objeto plano) em [`viccs-characters/server/handlers.js`](server/resources/viccs-characters/server/handlers.js) (`readPlayerEquippedGear`) e [`hmp-characters/dist/server.js`](server/resources/hmp-characters/dist/server.js).
  - Implementadas limpeza de slots fantasma em `look.gear` (`extractGhostGearSlotsFromLook`, `buildGearSnapshotFromState`, `planGearRestorePatch`), remoção segura `unequip('Back')` e envio seletivo de `null` apenas para slots realmente ocupados (eliminando `GEAR_SLOT_EMPTY` e o coat marrom padrão em personagens já criados *Sem Casa* como `"Teste E"`).
  - Atualizado [`server/data/hmp-loot.json`](server/data/hmp-loot.json) (`suppressGameLoot.moonstones/foragables: false`, `gameLoot: "native"`) para compatibilidade com ArcaneMP `1.16.0+` sem erro `World.suppressLoot`.
- **Dreno Contínuo de Mana, Cooldown ao Desativar & Config de Balanceamento (`viccs-needs` + `viccs-spells`):**
  - Criado arquivo central do meta [`server/data/viccs-spells-balance.json`](server/data/viccs-spells-balance.json) (com modelo [`viccs-spells-balance.example.json`](server/data/viccs-spells-balance.example.json) e padrão [`balance.default.json`](server/resources/viccs-spells/config/balance.default.json)) controlando `manaCost`, `manaDrainPerSecond`, `cooldownSeconds`, `cooldownOnDeactivate`, `damage`, `objectDamage`, `rangeMeters`, `durationSeconds`, `pvpDamageMultiplier` e multiplicadores globais.
  - Adicionados `tryDrainMana`, `needsApi.drainMana`, `needsApi.setManaRegenPaused` e `manaExact` em [`viccs-needs`](server/resources/viccs-needs/server/service.js); feitiços sustentados como `Lumos` consomem mana ao ativar, drenam continuamente em ticks de `500ms`, pausam a regeneração passiva enquanto ligados, apagam automaticamente via `viccs:spells:forceStop` quando a mana zera e iniciam cooldown apenas ao desativar.
  - Integrado [`viccs-spells/client/main.js`](server/resources/viccs-spells/client/main.js) aos eventos nativos `localSpellCast`, `localSpellStopped`, `spellCooldownChanged` e `Spells.loadout()`/`Spells.cast()`/`Spells.cooldowns()`.
- **HUD Mágica a 60fps & Documentação (`viccs-ui`):**
  - Atualizados [`viccs-ui/ui/hud/app.js`](server/resources/viccs-ui/ui/hud/app.js) (`setBar` fracionário com `manaExact` + loop `requestAnimationFrame`) e [`viccs-ui/ui/hud/styles.css`](server/resources/viccs-ui/ui/hud/styles.css) com `.hud-stat-row.draining`, `.hud-spell-active-aura`, selo `-X/s`, varredura radial `conic-gradient` (`.hud-spell-cd-sweep`), cronômetro regressivo, `.hud-spell-cd-bar`, `.no-mana` e `.cd-ready-burst`.
  - Documentado em [`.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md`](.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md), validados **`134/134` testes aprovados** em `node --test server/resources/viccs-*/test/*.test.js` (`0` falhas, `0` pulados), `99/99` JSONs válidos e gerado pacote cumulativo [`.agent/vps/updates/1.62.1.0.0.5q/server.zip`](.agent/vps/updates/1.62.1.0.0.5q/INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5q.md) (`355` arquivos, `12.892.752` bytes, `0` divergências SHA-256).

---

## [0.4.15] — 2026-12-04

### Sincronização Completa do Projeto (`sync full project overview`)
- **Alinhamento do Cortex `.agent/` & `README.md`:**
  - Atualizados [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/memory/active_task.md`](.agent/memory/active_task.md), [`.agent/memory/todos.md`](.agent/memory/todos.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/implementation-plans/master-plan.md`](.agent/implementation-plans/master-plan.md), [`README.md`](README.md) e [`server/README.md`](server/README.md) para refletir o ciclo cumulativo **`1.62.1.0.0.5n` → `1.62.1.0.0.5p`**, os **`130/130` testes aprovados** em `node --test server/resources/viccs-*/test/*.test.js` (`0` falhas, `0` pulados) e o guia [`.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md`](.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md).

---

## [0.4.14 / Pacotes 1.62.1.0.0.5n → 1.62.1.0.0.5p] — 2026-12-03

### Fine-Tunings Fase 2, Color Wheel `#RRGGBB`, Ritual de Logout, Minimapa, Correções `logs/19` & Retorno Exato no Relog
- **Persistência Exata de Roupas e Cores Livres (`viccs-characters` + `hmp-characters` + `viccs-ui`):**
  - Salva e reconcilia os 6 slots equipados (`Outfit`, `Back`, `Head`, `Neck`, `Hand`, `Face`) em relogs/trocas (`GEAR_SLOTS`, `planGearRestorePatch`, limpeza explícita `null`, persistência imediata em `hmp-inventory` e preservação ao pular `applyHouseRobesForPlayer` quando já existe roupa salva).
  - Substituído `<input type="color">` (em branco no CEF offscreen) por roda de cores HSV customizada em DOM/Canvas (`#hex-wheel-popover`) no Criador (`hmp-characters/dist/creator.html` / `creator.js`), expandida para **Cabelo**, **Olhos**, **Sobrancelhas** e **Barba** (+ botão `"Cabelo"`) com persistência real de `customColors` e `#RRGGBB` em `look`.
- **Áudio Não-Verbal de Feitiços & Proteção do Minimapa (`viccs-spells` + `hmp-audio` + `viccs-ui`):**
  - Configurado `dialoguePolicy` (`"player": "nonverbal"`, `"players": "nonverbal"`) em `viccs-spells` e `server/data/hmp-audio.json`, silenciando apenas falas verbais de magias sem afetar grunhidos/esforço ou VFX/SFX.
  - Adicionados `minimapSpellSuppressMs` (`2800`) e `useNativeMinimap` (`false`) em `viccs-ui`, além de validação em grade `24x24` (`validateAndApplyMinimapImage`) para descartar quadros saturados por clarões de feitiço.
- **Editor de HUD com Visibilidade por Módulo & Ritual "Sair e Fechar o Jogo" (`viccs-ui/ui/logout/*`):**
  - `normalizeHudLayout` passou a preservar `hidden: true` em cada módulo (`compass`, `quests`, `vitals`, `spells`) salvo em `viccs_hud_layouts`, com botões de visibilidade no Editor de HUD.
  - Criada interface diegética `viccs-ui/ui/logout/*` com sigilo giratório de `10s`, cancelamento ao mover/pressionar `WASD`/`Space`/`Esc`, salvamento imediato (`viccs:spawn:savePlayer`) e despertar sentado ao relogar antes de liberar controles e fade-in da HUD.
- **Correções de `logs/19` & Retorno Garantido ao Ponto Exato de Log-Off (`hmp-spawn` + `viccs-sorting` + `viccs-quests`):**
  - Corrigidos `ender()` → `render()` em `hmp-inventory/dist/index.html`, caminho Niagara `Dust/VFX_NS_DustMotes_Local`, ícones `UI_T_MiniMap_Waypoint` em `viccs-quests`, manifests `package.json` (`hmp-pvp` em `viccs-admin`, `hmp-interact` em `viccs-ui`, export `locations` em `viccs-core`) e `isFirstArrival` em `viccs-quests/server/main.js`.
  - Alterado `"autoStartOnOnboarding": false` (estritamente *opt-in*) em `viccs-sorting`, preservado `areaId`/`map` e roteamento cross-map em `hmp-spawn/dist/server.js`, garantindo que jogadores (com ou sem Casa) retornem ao ponto exato de log-off sem teleporte forçado para Hogwarts.
- **Tutorial & Verificação:**
  - Criado [`.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md`](.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md), validados **`130/130` testes aprovados** em `node --test server/resources/viccs-*/test/*.test.js` (`0` falhas, `0` pulados), `95/95` JSONs válidos e gerado pacote cumulativo [`.agent/vps/updates/1.62.1.0.0.5p/server.zip`](.agent/vps/updates/1.62.1.0.0.5p/INSTRUCOES_DEPLOY_VPS_1_62_1_0_0_5p.md) (`352` arquivos, `12.883.073` bytes, `0` divergências SHA-256).

---

## [0.4.13 / Pacotes 1.62.1.0.0.5l → 1.62.1.0.0.5m] — 2026-12-03

### Rework Completo do Olivaras (Minigame HL Numerado, Cutscene em 2 Estágios 16:9, Varinha Canônica vs. In-Game & Teste Staff F4)
- **Palco Isolado & Retorno Suave ([`viccs-locations.json`](server/data/viccs-locations.json), [`viccs-quests/server/`](server/resources/viccs-quests/server/main.js)):**
  - Configurado palco `interactions.ollivandersStage` (`x: 4196.0, y: 6993.0, z: 189.12`, `yaw: -39.0`) com fade curto, isolamento em `Virtual World` temporário (`20000 + player.id`), ocultamento mútuo de terceiros (`setVisibleFor`) e retorno ao ponto/mapa/`Virtual World` originais.
- **Minigame CEF Estilo Hogwarts Legacy + Criador Numerado ([`viccs-quests/ui/wand/`](server/resources/viccs-quests/ui/wand/index.html)):**
  - Interface 3 etapas pré-preenchida pela ficha ministerial (`Modelo 3D`, `Madeira & Medida`, `Núcleo`), migrada na `5m` para grade `.tile-grid` de 5 colunas com botões numerados `01..N` (estilo Criador de Personagem `hmp-characters`), controles `‹ contador ›`, paginação cobrindo os `1.034` estilos nativos sem textos crus `T000 M01`, filtros por **Haste I–VIII** / **Clássicas** e busca por número.
- **Câmera Calibrada para Horizontal FOV `16:9` & Cutscene em 2 Estágios ([`viccs-quests/client/main.js`](server/resources/viccs-quests/client/main.js)):**
  - Corrigida altura de alvo baseada no centro real da cápsula (`pz`) e FOV horizontal `16:9`: modo `Corpo Inteiro` (`fov: 58`, `dist: 225`, `targetZOffset: 16`), modo `Foco na Varinha` mirando diretamente a mão direita e haste (`targetForwardCm: 18`, `targetRightCm: 20`, `targetZOffset: -12`, `dist: 98`, `fov: 48`), além do botão `✦ Erguer Varinha`.
  - Cutscene em 2 momentos (`Momento 1`: plano médio peito/rosto/varinha `fov: 56 -> 54`, `dist: 180 -> 164`; `Momento 2`: push-in heroico de baixo para cima `camZOffset: 10`, `targetZOffset: 34`, `dist: 160`, `fov: 55` preservando cabeça, braço e aura azul-dourada `VFX_NS_Accio_AOE` / `VFX_NS_Lumos_LensFlare_Muzzle` + `COM_38_Chest_Appearing_Stinger`) com legendas diegéticas sutis de `Gerbold Olivaras` e skip por `[ESC]`.
- **Separação Canônica vs. In-Game & Gatilho Staff F4 ([`viccs-characters`](server/resources/viccs-characters/server/database.js), [`viccs-admin`](server/resources/viccs-admin/server/main.js)):**
  - Adicionada migration `version: 7` em `viccs_character_wands` (`ingame_style_id`, `ingame_wood`, `ingame_core`, `ingame_length`, `ingame_flexibility`, `ollivanders_completed_at` via `saveIngameWandModel`), preservando os campos canônicos do site intactos e reaplicando `ingame_style_id` no spawn. Total: `31` migrations no MariaDB (`14` VICCS + `17` HMP).
  - Adicionada permissão `'admin.quests.testWand'` e botão auditado **Testar Varinha** (com opção **Pular minigame**) na aba Poderes do Painel F4 (`viccs-admin`).
- **Governança de Releases & Verificação:**
  - Registrada a Regra 11 em [`.agent/global-rules/rules.md`](.agent/global-rules/rules.md) (`1.62.1.0.0.5l` → `1.62.1.0.0.5m` em `.agent/vps/updates/`), atualizados overview, memória e READMEs, excluídos binários/ZIPs de `.agent/vps/updates/` do Git no [`.gitignore`](.gitignore) e validados **`120/120` testes aprovados** em `node --test server/resources/viccs-*/test/*.test.js` (`0` falhas, `0` pulados).

---

## [0.4.12] — 2026-12-03

### Sincronização Completa de Overview, Memória, Contexto & READMEs (Pós-`1.62.1.0.0.5k`)
- **Auditoria & Alinhamento do Cortex (`.agent/`):**
  - Atualizados [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/memory/active_task.md`](.agent/memory/active_task.md), [`.agent/memory/todos.md`](.agent/memory/todos.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md) e [`.agent/implementation-plans/master-plan.md`](.agent/implementation-plans/master-plan.md) refletindo exatamente `39` resources ativos (`30` `hmp-*` + `9` `viccs-*`), `48` tabelas (`37` HMP + `11` VICCS) em `30` migrations (`17` HMP + `13` VICCS), Fase 3 em andamento (`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells` entregues) e os utilitários `scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`.
- **READMEs Alinhados (`README.md`, `server/README.md`, `launcher/README.md`):**
  - Corrigidas divergências residuais de contagem em [`server/README.md`](server/README.md) (de `38` para `39` resources incluindo `viccs-economy`; `48` tabelas e `30` migrations em runtime) e [`launcher/README.md`](launcher/README.md) (de `5 viccs-*` para `9 viccs-*` = `39` resources + referência a `ManifestTray.ps1`), além de inclusão de `scripts/ManifestTray.ps1` e `scripts/IniciarTray.vbs` em [`README.md`](README.md).
- **Verificação:** `114/114` testes aprovados em `node --test server/resources/viccs-*/test/*.test.js` (`0` falhas, `0` pulados).

---

## [0.4.11 / Pacotes 1.62.1.0.0.5b → 1.62.1.0.0.5k] — 2026-12-03

### Jornada Inicial, Vestes Sem Presets, Economias, Ícones HL, HUD Customizável & Correções Críticas
- **Novos Resources & Bancos (`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`, `viccs_hud_layouts`):**
  - Servidor expandido para **`39` resources ativos** (`30` `hmp-*` + `9` `viccs-*`) e **`48` tabelas** no MariaDB (`37` HMP + `11` VICCS criadas via `MySQL.migrate`, incluindo `viccs_character_needs`, `viccs_character_terms`, `viccs_character_quests`, `viccs_character_spells`, `viccs_character_spell_slots` e `viccs_hud_layouts`).
  - Centralizadas configurações editáveis em [`server/data/`](server/data/): `viccs-economy.json`, `viccs-creator-wardrobe.json`, `viccs-locations.json` (Beco Diagonal & Gringotts) e `viccs-notifications.json` (+ `.example.json`).
- **Patches `5b`–`5i` (UX, Mapa, Minimapa, Vestes, Spawn, Ícones HL & Recompensas):**
  - Criador de personagem expandido com etapa **Vestes** modular por peças sem presets, bloqueio de vestes das Casas/professores e bônus zero; backdrop e spawn alinhados ao Beco Diagonal; auto-spawn na última posição exata de logout (`hmp-spawn` sem seletor + gravação imediata no `playerDisconnect`).
  - Substituídos textos `VID/MAN/FOM/SED` e atalhos da HUD por ícones SVG; gerados ícones `256x256` PNG no padrão Hogwarts Legacy em `viccs-ui/ui/assets/hl/items/` (`apprentice-wand`, `pewter-cauldron`, `school-robe`, `spellbook-y1`, `portkey-hogsmeade`, `pumpkin-juice`, `cornish-pasty`, `cauldron-cake`, `spring-water-flask`, `galleons`, `item-generic`); minimapa clareado com compensação adaptativa noturna; HUD oculta durante Mapa Mundial `M` sem travar `ESC`; Olho Mágico alterado para modo hold-`ALT` discreto sem esconder HUD nem duplicar prompt de interação; botão `Copiar Todas` na aba Coords do painel `F4`.
  - Adicionado Editor Visual de HUD arrastável (`ESC > Sistema`) salvando em até `5` slots nomeados no MariaDB e entrega automática da vassoura *Aparadora da Lua* (`native:broommoontrimmer`, `140 G`) na chegada à Estação de Hogsmeade.
- **Patches `5j`–`5k` (Olivaras Cutscene Fixa, Banners Épicos + VFX/SFX, Notificações Sutis, Focus HUD & Botão Continuar):**
  - **Notificações & Feedback de Quest (`viccs-notifications.json`, `hmp-ui/dist/*`, `viccs-quests`):** toasts `hmp-ui` reposicionados para `top: 20px; left: 24px` (`310 px`, `opacity: 0.84`), correção da fila antes do `ready` e SFX Wwise por severidade (`inform`, `success`, `warning`, `error`); criados banners épicos centralizados (`viccs-quests/ui/banner/*`) e gatilhos de Niagara VFX (`Fx.spawn`) + Wwise SFX na aceitação, progresso de materiais, conclusões e Chave de Portal.
  - **Correções Críticas pós-`logs/17` (`ArcaneMPClient.dll` `1.16.2`):** corrigida cutscene do Olivaras em [`viccs-quests/client/main.js`](server/resources/viccs-quests/client/main.js) para **câmera fixa interna** validada via `World.lineTrace(..., { channel: 'camera', ignoreSelf: true })` + `Camera.activate` e liberação garantida via `Camera.restore({ duration: 0.28, curve: 'easeInOut' })` + fallback sem argumentos (objetos `CameraTransition` no lugar de números soltos); corrigido travamento ao salvar Editor de HUD (`viccs-ui/client/main.js` chamando `Web.focusView(hudView, false)` + fechando editor em `hud:layout:save`); corrigido botão **Continuar** em `viccs-quests/ui/reward/*` (`Web.focusView(rewardView, true)` + lease temporário).
- **Verificação:** `114/114` testes aprovados em `node --test`, `node --check` sem erros e pacote cumulativo [`.agent/vps/updates/1.62.1.0.0.5k/server.zip`](.agent/vps/updates/1.62.1.0.0.5k/server.zip) (`322` arquivos, `12.621.323` bytes, `0` divergências SHA-256 contra o `server/` local).

---

## [0.4.10] — 2026-12-02

### Atualização do Runtime para ArcaneMP `v1.16.2` (`Framework 44.2.0`) & Pacote VPS `1.62.1`
- **Análise dos Patch Notes (`v1.16.0` – `v1.16.2`):**
  - Verificados binários atualizados: `server/ArcaneMPServer.exe` (`19.418.112` bytes, `FW 44.2.0`), `client/ArcaneMPLauncher.exe` (`6.665.216` bytes, `1.16.2`) e `client/ArcaneMPClient.dll` (`45.277.184` bytes, `1.16.2`).
  - Identificada *breaking change* da `v1.16.0` (`World.suppressLoot` e `World.lootSuppressed` removidos em favor de `worldLootRequest`) afetando [`server/data/hmp-loot.json`](server/data/hmp-loot.json); ajustado `suppressGameLoot.chests` e `suppressGameLoot.pouches` para `false` evitando erro de startup em `hmp-loot`. Confirmado zero uso de chamadas debug antigas (`Blips._setHud`, etc.) nos resources `viccs-*`.
- **Empacotamento & Manifestos (`launcher/` + `scripts/`):**
  - Gerado pacote limpo `launcher/dist-assets/client/arcanemp-client-1.16.2.zip` (`405.698.456` bytes, SHA-256 `b006f474a5bd63d332b9df7fdfeac5e377e0689b0c8e676279a0647883bf69b4`), excluindo caches locais e `ArcaneMP_launcher.json`.
  - Atualizados [`launcher/manifest.example.json`](launcher/manifest.example.json), [`launcher/manifest.json`](launcher/manifest.json) (via `npm --prefix launcher run manifest`) e o seed de [`scripts/migration_accio_rp.sql`](scripts/migration_accio_rp.sql) com os novos hashes SHA-256 e tamanhos exatos de `1.16.2` / `44.2.0`.
- **Staging VPS (`.agent/vps/updates/1.62.1/`):**
  - Preparada hierarquia pronta para copiar e colar na VPS contendo `server/` (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll`, `data/hmp-loot.json`), `launcher/` (`manifest.json`, `dist-assets/client/arcanemp-client-1.16.2.zip`) e [`INSTRUCOES_DEPLOY_VPS_1_62_1.md`](.agent/vps/updates/1.62.1/INSTRUCOES_DEPLOY_VPS_1_62_1.md).
- **Documentação & Contexto (`dev-progress/`):**
  - Criados guias práticos em `.agent/dev-progress/`: `CONTEXTO_COMPLETO_DO_PROJETO.md`, `GUIA_EDICAO_E_CRIACAO_DE_MAPAS.md` e `GUIA_ATUALIZACAO_ARCANEMP_E_VPS.md`, além da sincronização de `README.md`, `launcher/README.md`, `server/README.md`, `stack.md`, `database_schema.md`, `PROJECT_STATUS.md`, `active_task.md` e `todos.md`.

---

## [0.4.9] — 2026-12-02

### Sincronização Completa de Overview, Memória, Contexto & READMEs
- **Alinhamento do Cortex `.agent/`:**
  - Atualizados [`.agent/context/stack.md`](.agent/context/stack.md) (`ArcaneMP 1.16.1 / FW 44.1.6`, `73` testes `viccs-*`, `Accio.RP.Launcher_0.0.4_x64-setup.exe`), [`.agent/context/database_schema.md`](.agent/context/database_schema.md) (`LONGTEXT v2` em `character_backstory`, índice `idx_character_applications_deleted_at` e `launcher_manifest` `v0.0.4.a` / `1.16.1`) e [`.agent/implementation-plans/master-plan.md`](.agent/implementation-plans/master-plan.md) (`viccs_character_profiles` v6, `73/73` testes e entrega do Launcher `v0.0.4.a`).
  - Atualizados [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/memory/active_task.md`](.agent/memory/active_task.md) e [`.agent/memory/todos.md`](.agent/memory/todos.md) incluindo pendência explícita de `git push` para `origin/main` (`4caa095`+).
- **READMEs Atualizados:**
  - Sincronizados [`README.md`](README.md), [`launcher/README.md`](launcher/README.md) (de `v0.0.1.a`/GitHub Releases para `v0.0.4.a`/CDN VPS `27080` + logs diagnósticos + filtro estrito de fichas aprovadas) e [`server/README.md`](server/README.md) (`ArcaneMP 1.16.1`, `26` migrations em runtime e script incremental `viccs_accio_hogwartsmp_character_delete_sync_20261201.sql`).
- **Verificação:** `73/73` testes passando em `node --test server/resources/viccs-*/test/*.test.js`, `9/9` testes passando em `cargo test` (`launcher/src-tauri`) e `tsc --noEmit` limpo (`exit 0`) em `website/` e `launcher/`.

---

## [0.4.8] / [Launcher 0.0.4.a] — 2026-12-01

### Sincronização Bidirecional de Exclusão de Personagens, ArcaneMP `1.16.1` & Accio RP Launcher `v0.0.4.a`
- **Banco de Dados Supabase (`ACCIO_Rp`, migration `character_delete_sync_20261201`) & [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql):**
  - Adicionadas as colunas `deleted_at`, `deleted_by`, `deleted_reason` e `last_game_character_id` (+ índice `idx_character_applications_deleted_at`) em `public.character_applications`.
  - Criadas as RPCs `soft_delete_character_application(UUID, TEXT)` (usuário dono ou staff) e `mark_character_application_deleted_by_server(UUID, BIGINT, TEXT, TEXT)` (`service_role`), revogando automaticamente códigos/tickets em `server_link_codes` e `server_join_tickets` e bloqueando fichas deletadas em `issue_server_link_code` e `issue_server_join_ticket`.
- **Banco de Dados MariaDB & Resources do Servidor (`viccs-characters`, `viccs-sorting`):**
  - Criada migration `v6` em [`viccs-characters/server/database.js`](server/resources/viccs-characters/server/database.js), arquivo SQL incremental [`viccs_accio_hogwartsmp_character_delete_sync_20261201.sql`](server/.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql) e atualizado o dump geral [`viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql`](server/.agent/banco-de-dados/viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql).
  - [`viccs-characters/server/handlers.js`](server/resources/viccs-characters/server/handlers.js) e [`supabaseBridge.js`](server/resources/viccs-characters/server/supabaseBridge.js): sincronização automática in-game ➔ Supabase (`hmp:character:deleted` + reconciliação de deletados locais) e Portal Web/Supabase ➔ servidor (descarrega/deleta online e offline no MariaDB sem loop), com limpeza automática de sessões em [`viccs-sorting/server/handlers.js`](server/resources/viccs-sorting/server/handlers.js).
- **Portal Web (`website/` — push subtree `4f1703d` em `accio_rp_website.git`):**
  - Suporte ao status `'deleted'` e exclusão com confirmação inline em [`ValidationModal.tsx`](website/src/components/ValidationModal.tsx) e [`AdminPanelModal.tsx`](website/src/components/AdminPanelModal.tsx), revogação visual em [`GameSyncCodeCard.tsx`](website/src/components/GameSyncCodeCard.tsx) e contagem ativa ajustada em [`supabase.ts`](website/src/lib/supabase.ts).
- **Accio RP Launcher (`v0.0.4.a`) + ArcaneMP `1.16.1`:**
  - Atualizado [`App.tsx`](launcher/src/App.tsx) e [`SidebarAuthPanel.tsx`](launcher/src/components/SidebarAuthPanel.tsx) para exibir **apenas personagens aprovados e não deletados** (`status === 'approved' && !deleted_at`), bloqueando **Jogar** sem personagem aprovado e ressincronizando em tempo real, no foco, após encerrar o jogo e a cada `20s`.
  - Atualizada [`OpeningSplash.tsx`](launcher/src/components/OpeningSplash.tsx) para exibir `displayVersion` dinâmico (`0.0.4.a`), compilado o instalador [`Accio.RP.Launcher_0.0.4_x64-setup.exe`](launcher/dist-assets/launcher/Accio.RP.Launcher_0.0.4_x64-setup.exe) (`8.087.882` bytes, SHA-256 `0fb709e96b421595669e431ab520abd6bfd689369a0e5dae081c56598557da1d`) e atualizado `public.accio_settings.launcher_manifest` no Supabase com `0.0.4.a` e runtime ArcaneMP `1.16.1`.
- **Verificação:** `73/73` testes `node --test` (`viccs-*`), `9/9` testes `cargo test`, `npm --prefix launcher run tauri:build`, `npm --prefix launcher run build` (`3.21s`) e `npm --prefix website run build` (`5.95s`).

---

## [0.4.7] / [Launcher 0.0.2.a] — 2026-12-01

### Accio RP Launcher `v0.0.2.a` (Logs Diagnósticos), CDN Própria na VPS (`27080`) & Fim da Dependência de GitHub Releases
- **Sistema de Logs Datados & Numerados (`v0.0.2.a`):**
  - Criado [`launcher/src-tauri/src/logger.rs`](launcher/src-tauri/src/logger.rs) gerando arquivos em `%LOCALAPPDATA%\AccioRPLauncher\logs\` no formato `YYYY-MM-DD_HH-MM-SS_log_NNN.log` com redação automática de segredos (`ticket=[REDACTED]`) e registro automático de eventos de boot, manifesto, downloads/erros de sync, updates e launch.
  - Adicionados comandos `get_logs_overview`, `log_frontend_event` e `export_diagnostic_log` em [`launcher/src-tauri/src/lib.rs`](launcher/src-tauri/src/lib.rs) e card simples na aba **Ajustes** ([`SettingsStage.tsx`](launcher/src/components/SettingsStage.tsx)) com botões **Gerar Log (.log)**, **Copiar Log** e **Abrir Pasta de Logs**.
  - Corrigida exibição de erros Tauri (`string` pura) via `formatAppError` em [`App.tsx`](launcher/src/App.tsx) e adicionado `connect_timeout(12s)` em [`mod_sync.rs`](launcher/src-tauri/src/mod_sync.rs).
  - Compilada versão `0.0.2.a` (`Accio RP Launcher_0.0.2_x64-setup.exe`, `8.089.300` bytes, SHA-256 `13d9902401afec79811d803f811490aaab54924f6fd38e6173a4ad259c24286c`).
- **CDN 100% na VPS (`45.146.81.41:27080`) + Remoção de GitHub Releases:**
  - Empacotado [`arcanemp-client-1.15.1.zip`](launcher/dist-assets/client/arcanemp-client-1.15.1.zip) (`250` arquivos, `246.388.189` bytes, SHA-256 `dc60c290aecb29dec9fb449d22582286fc08564d2275c22b6495428f76f2701c`).
  - Validado servidor [`scripts/manifest-server.mjs`](scripts/manifest-server.mjs) ao vivo na VPS (`HTTP 200` em `/health`, `/manifest.json`, `/client/arcanemp-client-1.15.1.zip` e `/mods/1520949_9012969.zip`) e confirmada leitura direta pelo Launcher no log `2026-12-01_00-18-18_log_003.log`.
  - Adicionada rota `/launcher/` em [`scripts/manifest-server.mjs`](scripts/manifest-server.mjs), zerado `githubRepo: ""` e removido fallback `edge.forgecdn.net` (`403`) em [`manifest.example.json`](launcher/manifest.example.json), [`manifest.json`](launcher/manifest.json), [`generate-manifest.mjs`](launcher/scripts/generate-manifest.mjs), [`GUIA_ATUALIZACAO_E_SINCRONIA.md`](launcher/.agent/updating/GUIA_ATUALIZACAO_E_SINCRONIA.md), [`scripts/migration_accio_rp.sql`](scripts/migration_accio_rp.sql) e na tabela `public.accio_settings` (`launcher_manifest`) no Supabase.
- **Verificação:** `9/9` testes em `cargo test` (`launcher/src-tauri`), `node --check scripts/manifest-server.mjs`, `npm run manifest` (`35` resources, `1` mod) e atualização ao vivo confirmada no Supabase `accio_settings`.

---

## [0.4.6] / [Launcher 0.0.1.a] — 2026-11-30

### Accio RP Launcher (`v0.0.1.a`), Manifesto em Nuvem, Gate de Prontidão & Correções Pós-Teste
- **Novo Accio RP Launcher (`launcher/` — `v0.0.1.a`, Tauri v2 + Rust + React 19 + Tailwind v4):**
  - Construído cliente desktop instalável com wireframe inspirado no Riot Client, splash animada (`OpeningSplash`), SFX Web Audio, ícones oficiais gerados de `.agent/assets/IDV_Logo/logohigh_4x.jpg`, troca dinâmica de tema das 4 Casas (`[data-house-theme]`) e instalador Windows NSIS (`Accio RP Launcher_0.0.1_x64-setup.exe`).
  - **Login Unificado & Conexão 1-Clique:** Autenticação via Discord OAuth2 idêntica ao `website/` (`auth_loopback.rs`), nova RPC `issue_server_join_ticket` em [`scripts/migration_accio_rp.sql`](scripts/migration_accio_rp.sql) (aplicada no Supabase `ACCIO_Rp`) e auto-claim de fichas aprovadas em [`viccs-characters/server/handlers.js`](server/resources/viccs-characters/server/handlers.js).
  - **Sincronização Automática (`mod_sync.rs`, `generate-manifest.mjs`, `manifest-server.mjs`):** Checagem por SHA-256 do runtime `ArcaneMP 1.15.1`, instalação e registro automático do mod CurseForge `#1520949` (`Sil_LondonDungeon`) em `Documents\Hogwarts Legacy\Mods\87986\` + `library.json` (preservando UTF-8 BOM), suporte a `customPaks`, limpeza segura de cache `.fwpak` e auto-updater (`updater.rs`).
- **Correções Pós-Teste ao Vivo (`Beco Diagonal F4`, `Manifesto`, `Gate` e `Hogwarts Aberto`):**
  - **Manifesto Remoto via Supabase (`manifest.rs` + `accio_settings.launcher_manifest`):** Publicado o manifesto oficial na tabela `public.accio_settings` (chave `launcher_manifest`) e adicionado fetch paralelo VPS + Supabase REST API em `fetch_manifest`, eliminando o aviso de manifesto offline quando a porta `27080` da VPS não estiver aberta.
  - **Gate Estrito de Prontidão (`App.tsx`, `TitleBar.tsx`, `SidebarAuthPanel.tsx`, `ModsSyncStage.tsx`, `SettingsStage.tsx`):** Adicionado comando `check_backend_health` e estado `systemReadiness` para manter os botões de ação (**Jogar**, **Sincronizar**, **Entrar com Discord**, **Atualizar**, **Limpar Cache**) desabilitados até todos os subsistemas front-end e back-end responderem online.
  - **Detecção Live do Jogo (`game_detect.rs` + `App.tsx`):** Adicionado `.creation_flags(0x0800_0000)` (`CREATE_NO_WINDOW`), parser CSV exato (`tasklist_has_active_game`) e polling a cada `2s` (+ `focus`/`visibilitychange`), limpando automaticamente o estado `"Hogwarts Aberto"` ao fechar `HogwartsLegacy.exe`.
  - **Teleporte F4 & Notificações Seguras (`viccs-admin`, `viccs-ui`, `server.json`):** Corrigido `"mods": ["1520949"]` em [`server/server.json`](server/server.json#L12) (string array exigido pelo `ArcaneMPServer.exe`; pendente de replicação na VPS `45.146.81.41`), substituídas as chamadas quebradas `Hmp.ui.notify` pelo helper `notifyClient` em [`viccs-admin/client/main.js`](server/resources/viccs-admin/client/main.js#L79-L97) e [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js#L89-L107) e evitado toast duplicado pós-teleporte em [`viccs-admin/server/main.js`](server/resources/viccs-admin/server/main.js#L806-L819).
- **Documentação & Governança:**
  - Criado guia completo passo a passo para manter Launcher, Servidor, Mods e ArcaneMP sincronizados em [`launcher/.agent/updating/GUIA_ATUALIZACAO_E_SINCRONIA.md`](launcher/.agent/updating/GUIA_ATUALIZACAO_E_SINCRONIA.md).
  - Atualizados `.agent/overview/PROJECT_STATUS.md`, `.agent/memory/`, `.agent/context/` e `README.md`.
- **Verificação:** `56/56` testes em `node --test server/resources/viccs-*/test/service.test.js`, `6/6` testes em `cargo test` (`launcher/src-tauri`), `npm run build` + `npm run tauri:build` NSIS (`8.056.023` bytes), `npx tsc --noEmit` limpo em `website/` e leitura REST confirmada de `accio_settings.launcher_manifest` no Supabase.

---

## [0.4.5] — 2026-11-30

### Sincronização Completa de Overview, Memória, Contexto & Planos (`.agent/`)
- **Cortex `.agent/` Sincronizado:**
  - Atualizados [`stack.md`](.agent/context/stack.md), [`architecture.md`](.agent/context/architecture.md), [`master-plan.md`](.agent/implementation-plans/master-plan.md), [`phase-2-core-resources-plan.md`](.agent/implementation-plans/phase-2-core-resources-plan.md) e [`phase-2-ui-ux-rework-plan.md`](.agent/implementation-plans/phase-2-ui-ux-rework-plan.md) para refletir a conclusão local integral da Fase 2 (`v0.4.3` Rework UI/UX 3D e `v0.4.4` Teleportes F4 + `F10` global + Mod `#1520949`).
  - Limpo [`active_task.md`](.agent/memory/active_task.md) após registro concluído e atualizado [`PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md) com as contagens exatas verificadas do workspace.
- **Verificação:** `55/55` testes passando em `node --test`, `43/43` arquivos `.js` (`viccs-*`) aprovados no `node --check`, `45/45` `.json` (`server/data/` + `viccs-*`) válidos, `server/server.json` válido (`[1520949]`), `56` presets em `viccs-admin` e `npx tsc --noEmit` limpo em `website/`.

---

## [0.4.4] — 2026-11-29

### Teleportes F4 (`viccs-admin`), Correções de Runtime, Toggle Global `F10` & Mod `#1520949`
- **Catálogo de Teleportes Especiais & Correção de `yaw` (`viccs-admin`):**
  - Implementada aba **Teleportes** no painel `F4` e comando `/tpworld` com **`56` presets** filtráveis por categoria (Azkaban, Beco Diagonal `#1520949`, Gringotes via `travelToPlace`, Sala Precisa + `FT_HW_RoomOfRequirement`, Provas & História, Corredores & Minas, Tumbas/Castelos/Cavernas, Arenas e retorno para Hogwarts/Hogsmeade).
  - Corrigida dupla normalização em [`viccs-admin/server/service.js`](server/resources/viccs-admin/server/service.js#L589-L593) que transformava `yaw: null` em `yaw: 0` e causava `travelToMap options.yaw needs options.position` em mapas `usePlayerStart`.
  - Validados todos os subníveis contra os arquivos `.utoc` reais de Hogwarts Legacy: corrigidos `sanctuary-ror` (8 subníveis com `SUB_Global_Light` e estruturas), `deathly-hallows` (`AreaCloak`/`Stone`/`Wand` Render + Lights), `haunted-shop` (`_Rendering`/`_Landscape`/`_Lighting`/`_Mission`), `azkaban` (`Azkaban_Render_1`/`_Light`), substituído `Intro_HogwartsTour` por `intro-glade` (`Intro_Glade_Render`), e fechado o painel F4 antes de `travelToMap` / `travelToPlace` / `fastTravel` em [`viccs-admin/server/main.js`](server/resources/viccs-admin/server/main.js#L752-L815) e [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js#L981-L999).
- **Toggle Global `F10` (Modo Menu Nativo) em Todas as UIs:**
  - Removido o timer de auto-bloqueio de `3,5s` em [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js#L335-L407); `F10` agora alterna persistentemente o Modo Menu Nativo mesmo com `Hmp.input.controls.held()` ativo, fecha overlays via `viccs:ui:nativeMenu:closeCustom`, desregistra `escape` enquanto ativo e recebe `keydown` direto nas WebViews CEF de `viccs-ui`, `viccs-characters`, `viccs-admin`, `viccs-sorting`, `hmp-inventory`, `hmp-emotes`, `hmp-business` e `hmp-characters`.
- **Mod CurseForge `#1520949` (`Sil_LondonDungeon` — Diagon Alley London & Knockturn Alley):**
  - Configurado `1520949` em [`server/server.json`](server/server.json#L10-L15) para sincronização automática no cliente via ModSync e instalado localmente em `Documents\Hogwarts Legacy\Mods\87986\1520949_9012969`.
- **Verificação:** `55/55` testes passando em `node --test`, `20/20` `.js` aprovados no `node --check`, `7/7` scripts inline HTML válidos e `56/56` presets validados contra os `.utoc` do jogo e do mod.

---

## [0.4.3] — 2026-11-29

### Rework Completo de UI/UX da Fase 2 (3D em Tempo Real + Identidade Unificada)
- **Skills & Documentação Técnica (`docs.arcane.mp`):**
  - Atualizados [`arcanemp-scripting-foundations.md`](.agent/context/arcanemp-scripting-foundations.md), [`create-ui-panel.md`](.agent/skills/create-ui-panel.md), [`visual-consistency-and-magic-motion.md`](.agent/skills/visual-consistency-and-magic-motion.md), [`ui_ux.md`](.agent/guidelines/ui_ux.md) e criada a skill [`live-avatar-and-camera-ui.md`](.agent/skills/live-avatar-and-camera-ui.md) para uso de `AvatarPreview` (`#hole` + `amp:hole:cover`), `CreatorPreview`, `Camera`, `Hud.hideGroup`, `LocalPlayer.gear` / `wand` e `hmp.inventory.ui/v1`.
- **Livro do Jogador (`Esc`), HUD Minimalista & Coordenador `AvatarPreview` (`viccs-ui`):**
  - Adicionado [`avatar-hole.js`](server/resources/viccs-ui/ui/avatar-hole.js), coordenador singleton de `AvatarPreview` em [`viccs-ui/client/main.js`](server/resources/viccs-ui/client/main.js), HUD mínimo configurável (`featureToggles.hudEnabled`) em [`ui/hud/`](server/resources/viccs-ui/ui/hud/index.html), ponte `viccs:ui:equipment:apply` com rate limit `2/s` e novo Hub com Diamond Cards + avatar 3D vivo em [`ui/book/`](server/resources/viccs-ui/ui/book/index.html).
- **Criador Vanilla JS, Seletor & Spawn Cinemático (`hmp-characters`, `hmp-spawn`):**
  - Reescritos [`creator.html`](server/resources/hmp-characters/dist/creator.html) e [`creator.js`](server/resources/hmp-characters/dist/creator.js) em Vanilla JS puro (sem React no CEF) com sidebar translúcida à direita, rotação por arrasto, presets de câmera e pílula discreta do Código `ACCIO-*`; modernizados [`hmp-characters/dist/index.html`](server/resources/hmp-characters/dist/index.html) e [`hmp-spawn`](server/resources/hmp-spawn/dist/index.html).
- **Inventário Tático Tarkov + Equipamento 3D (`hmp.inventory.ui/v1`):**
  - Implementado [`viccs-ui/ui/inventory/`](server/resources/viccs-ui/ui/inventory/index.html) + integração em [`hmp-inventory/dist/client.js`](server/resources/hmp-inventory/dist/client.js) e [`server/data/hmp-inventory.json`](server/data/hmp-inventory.json) com grade 2D, compartimento `SEGURO`, inspeção CSS 2.5D e aba `Equipamento 3D` com `AvatarPreview` rotacionável (`Head`, `Face`, `Neck`, `Hand`, `Outfit`, `Back`, estilos nativos de varinha).
- **Ficha 3D, Seleção no Salão Principal, Emotes & Lojas:**
  - Integradas projeção 3D + troca de estilo de varinha em [`viccs-characters/ui/`](server/resources/viccs-characters/ui/index.html), câmera `Camera.orbit` + painel lateral em [`viccs-sorting`](server/resources/viccs-sorting/client/main.js), atalhos rápidos 1–8 + exclusividade de figura em [`hmp-emotes`](server/resources/hmp-emotes/dist/menu.html) e painel lateral de loja em [`hmp-business`](server/resources/hmp-business/dist/index.html).
- **Verificação:** `52/52` testes passando em `node --test`, `48/48` `.js` validados com `node --check`, `45/45` `.json` válidos e inline scripts verificados.

---

## [0.4.2] — 2026-11-29

### Painel Administrativo & de Moderação (`viccs-admin` — Fase 2)
- **Novo Resource [`viccs-admin`](server/resources/viccs-admin/) (`priority: 40`):**
  - Controle de acesso server-authoritative para **Moderadores** (`mod`, `moderator`) e **Administradores** (`admin`, `super_admin` + bootstrap `hmp-admin`), com registro automático de todas as ações em `viccs_audit`, atalho `F4`, página exclusiva para staff no **Livro do Jogador (`Esc`)** e registro em [`viccs-core/server/ecosystemBridge.js`](server/resources/viccs-core/server/ecosystemBridge.js).
  - **God Powers:** Invencibilidade cliente + regra prioritária `hmp-pvp` (`priority: 1000`), `setHealthRecovery(true)`, restauração contínua/defensiva de vitais e export `god.isActive(player)` para futuros sistemas de sobrevivência/magia.
  - **NoClip:** Voo 3D livre atravessando colisões, ajuste de velocidade e invisibilidade no painel, proteção de pouso (`resetFall`) e sincronização de posição após teleporte.
  - **Wall Lines:** Overlay passivo CEF (`ui/wall/index.html`, `pointer-events: none`) com projeção 3D→2D de jogadores próximos, cor da Casa, distância, rótulos e indicadores na borda da tela.
  - **Dashboard de Coordenadas & Teleportes Avançados:** `9` formatos de coordenadas ao vivo (cm, metros, rotação, área/VW, câmera, raycast 3D e snippet `Interact`) com botão **Copiar** (fallback `execCommand` CEF), **Teleporte por Coordenadas** (`/tpcoords`, input/colagem rápida JSON e unidade em metros) e **Teleporte por Marcação no Mapa** (`/tpmap` via `hmp-blips.waypoints` + fallback `Blips.waypoint()`).
  - **Gestão de Jogadores, Inspec & Revive:** Lista filtrável de jogadores online com **Ir até** (`/tpto`), **Trazer até mim** (`/tpme`), **Inspecionar Inventário** (`/inspec`: itens customizados `hmp-inventory`, nativos `hmp_inventory_native`, Galeões e varinha), **Reviver Jogador** e **Reviver Todos** com restauração completa de necessidades (`/reviver <id|all>` + evento `viccs:needs:restoreAll`).
- **Verificação:** `49/49` testes aprovados em `node --test` (`viccs-admin`, `viccs-ui`, `viccs-core`, `viccs-characters`, `viccs-sorting`), `40/40` `.js` aprovados no `node --check` e `45/45` arquivos `.json` válidos.

---

## [0.4.1] — 2026-11-28

### Dump SQL para VPS (HeidiSQL) & Sincronização Completa dos Repositórios
- **Banco de Dados VPS (`server/.agent/banco-de-dados/`):**
  - Gerado e validado via importação limpa em schema temporário o dump [`viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql`](server/.agent/banco-de-dados/viccs_accio_hogwartsmp_fase2_v0.4.0_20261128.sql) (`42` tabelas completas, `25` migrations registradas em `hmp_schema_migrations`, `utf8mb4_unicode_ci`, sem `DROP DATABASE` e sem `DEFINER`).
- **Git, Cortex `.agent/` & Higiene:**
  - Adicionado `/server.zip` ao `.gitignore` para impedir envio acidental de pacotes/binários locais.
  - Realizado full commit & push na raiz (`9b319bf` -> `VICCS_ACCIO.git` `origin/main`) e atualização automática do subtree web (`f4ad0f5` -> `accio_rp_website.git` `website/main`).
  - Sincronizados integralmente `.agent/overview/PROJECT_STATUS.md`, `.agent/memory/active_task.md`, `.agent/memory/todos.md`, `.agent/context/database_schema.md`, `.agent/implementation-plans/master-plan.md`, `.agent/implementation-plans/phase-2-core-resources-plan.md`, `README.md` e `server/README.md` com o estado validado da Fase 2 (`42/42` testes `node --test`, `34/34` `.js` em `node --check`, `42/42` JSONs válidos, `npx tsc --noEmit` limpo em `website/` e `server/.agent/logs/9.log`).

---

## [0.4.0] — 2026-11-28

### Webhooks Temáticos, Sincronia de Status, Seleção Canônica de Casa & Responsividade Web
- **4 Webhooks Temáticos & Sincronia Supabase ↔ Servidor (`website/`, `viccs-characters`, `viccs-core`, `hmp-webhooks`, `scripts/migration_accio_rp.sql`):**
  - Criada configuração centralizada no site ([`website/src/config/webhooks.json`](website/src/config/webhooks.json)) e no servidor (`server/data/hmp-webhooks.json` + `hmp-webhooks.example.json` + `viccs-characters` `config/default.json` / `server/data/viccs-characters.json`) cobrindo os canais **Pendente (Ministério da Magia)**, **Aprovado (Expresso de Hogwarts)**, **Reprovado (Ministério da Magia)** e **Chapéu Seletor (Salão Principal)**.
  - Aplicada migration `add_application_status_webhook_tracking` no Supabase (`webhook_notified_status`, `webhook_notified_at` e RPCs atômicas `claim_application_webhook_dispatch`, `release_application_webhook_dispatch` e `list_pending_status_webhooks`) evitando envios duplicados entre site e servidor.
  - Adicionados [`statusWebhookService.js`](server/resources/viccs-characters/server/statusWebhookService.js), migration `v5` em [`viccs-characters/server/database.js`](server/resources/viccs-characters/server/database.js) (`application_status`, `application_reviewed_by`, `application_reviewer_notes`, `application_status_updated_at`), polling periódico em `viccs:core:serverTick`, notificações `viccsUi.notify` in-game e comando administrativo `/fichastatus`.
  - Corrigida assinatura de `sendWebhookSafe(destination, payload)` em [`viccs-core/server/ecosystemBridge.js`](server/resources/viccs-core/server/ecosystemBridge.js) e evitado disparo duplicado em `viccs:sorting:completed`.
- **Chapéu Seletor Canônico & Sincronia Bidirecional de Casas (`viccs-sorting`, `viccs-characters`, `website/`):**
  - Integrado `preferred_house` do portal web ao fluxo do Chapéu Seletor (`AWAITING_CHOICE`: jogador pode manter a preferência declarada no site ou aceitar o veredito do teste quando divergirem).
  - Sincronização bidirecional entre `viccs:sorting:completed` / `hmp:houses:changed` e `character_applications.sorted_house` no Supabase + subscrições Realtime e [`houseResolution.ts`](website/src/lib/houseResolution.ts) no `website/`.
  - Corrigida falha de inicialização `migration viccs-sorting:1 was modified after it was applied` em [`viccs-sorting/server/database.js`](server/resources/viccs-sorting/server/database.js), restaurando `version: 1` original e mantendo as colunas extras apenas na `version: 2`.
- **Bilhete Único, Responsividade & Cantoneiras Fixas (`website/`):**
  - Separado `#ACCIO-000X` (bilhete sequencial, [`ticketFormat.ts`](website/src/lib/ticketFormat.ts)) do código único in-game `ACCIO-XXXXXXXX` (`GameSyncCodeCard.tsx` + `issue_server_link_code`), corrigido overflow em modais responsivos e fixadas as 4 cantoneiras SVG em `<ArcaneFrame scrollable>` (`ArcaneOrnaments.tsx`).
  - Website comitado e publicado em `accio_rp_website.git` (`8cb277c` -> `8a7d311`).
- **Verificação:** `42/42` testes passando em `node --test` (`viccs-ui`, `viccs-core`, `viccs-characters`, `viccs-sorting`), `node --check` sem erros, JSONs válidos, `tsc -b && vite build` aprovado em `website/` e boot + sessão ao vivo validados em [`server/.agent/logs/9.log`](server/.agent/logs/9.log) (`34/34` resources iniciados, código `ACCIO-EA9B1EDD`, Chapéu Seletor -> `Hufflepuff`, sync Supabase e despacho `hmp-webhooks`).

---

## [0.3.4] — 2026-11-27

### Sincronização Completa de Overview, Memória & Schema
- **Cortex `.agent/` & `README.md`:**
  - Consolidado o estado pós-checkpoint `v.0.1.a` (`eb29533`) em `.agent/overview/PROJECT_STATUS.md`, `.agent/memory/active_task.md`, `.agent/memory/todos.md` e `README.md`.
  - Integrada a migração v3 de `viccs_character_profiles` (`robes_house`, `robes_applied`) diretamente na listagem de tabelas de `.agent/context/database_schema.md`.
  - **Verificação:** `31/31` testes em `node --test`, `33/33` arquivos `.js` (`viccs-*`) no `node --check`, `39/39` JSONs válidos e `npx tsc --noEmit` aprovado em `website/`.

---

## [0.3.3] — 2026-11-27

### Correções de Runtime ao Vivo (Fase 2): `Alt`, `Esc`, Salão Principal e Vestes Iniciais
- **`viccs-ui` (`client/main.js`, `ui/book/app.js`, `ui/ornaments.js`, `server/main.js`):**
  - Corrigido o handler de atalho do Olho Mágico (`Alt`) para ler `(physicalKey, state)` emitidos por `hmp-lib` (em vez de `event.state`), registrando `alt`, `lalt` e `ralt` com janela anti-duplicação (`80ms`).
  - Corrigido `Uncaught TypeError` em `ui/book/app.js` substituindo `ViccsOrnaments.attachCorners(panel)` por `ViccsOrnaments.injectFrameCorners(panel)` (com alias em `ornaments.js`), pré-aquecimento das views no `worldReady` e watchdog anti-travamento em `openBookOverlay`.
  - Substituído `PlayerManager.byId` por `resolveOnlinePlayer` usando `PlayerManager.getById`.
- **`viccs-characters` (`config/default.json`, `server/service.js`, `server/handlers.js`):**
  - Habilitado uniforme escolar neutro automático (`applyUnaffiliatedOnJoin: true`) com `Outfit_001_Basic` e `Back_001_Basic` antes da Seleção (`Unaffiliated`), atualizando automaticamente para as cores da Casa após o veredito sem sobrescrever roupas personalizadas já equipadas.
  - Separado `op: 'give'` (`player.inventory.patch`) de `op: 'equip'` (`player.gear.equip` com `variation`), evitando `Unknown inventory patch operation` no host nativo, e corrigido `PlayerManager.byId` → `PlayerManager.getById`.
- **`viccs-sorting` (`config/default.json`, `server/handlers.js`) & `viccs-core` (`server/service.js`):**
  - Adicionada configuração `ceremonyLocation` (`fastTravelId: "FT_HW_GreatHall"`, suporte opcional a `coordinates`, `timeoutMs: 12000`, `settleMs: 450`, `alreadyThereRadiusCm: 3000`).
  - Corrigido `PlayerManager.byId` → `PlayerManager.getById` no evento `viccs:characters:onboardingReady` e implementado transporte automático ao Salão Principal (`player.setFastTravelUnlocked` + `player.fastTravel('FT_HW_GreatHall')` + `playerFastTravelComplete`) com cortina de fade antes de abrir o Chapéu Seletor.
  - Atualizado `summarizeRobesInventory` para exibir o status do uniforme neutro equipado no Livro do Jogador.
- **Verificação:** `node --check` em todos os `.js`, validação JSON e `31/31` testes em `node --test` aprovados (incluindo testes VM/DOM de `book/app.js`, atalhos `lalt`/`alt`/`escape`, uniforme `unaffiliated` + `gear.equip` e fluxo `onboardingReady` → `FT_HW_GreatHall` → Sorting Hat).

---

## [0.3.2] — 2026-11-27

### Regras de Imersão, Controles (`Alt` vs `Esc`), Vestes & Recuperação
- **Governança (Fases 2–6):** Regras de `server/.agent/scripting/regras-de-implementacao-experiencia-imersiva-accio.md` integradas em `.agent/global-rules/rules.md`, `.agent/guidelines/ui_ux.md`, `.agent/guidelines/resource_conventions.md`, `.agent/skills/create-ui-panel.md`, `phase-2-core-resources-plan.md` e `master-plan.md`.
- **`viccs-core`:** Implementado `getPlayerBookSnapshot`, `summarizeRobesInventory`, enriquecimento real de `inventory` em `getPlayerContext`, e `openService` para `'book'` e `'reapply-robes'`.
- **`viccs-ui`:**
  - Refatorado `Alt` (**Olho Mágico**) em `ui/eye/*` + `client/main.js` + `server/main.js` como retícula central pura de mundo (não bloqueia câmera/controles, não abre menu geral de sistemas, revalida `available`/`unavailable`/`blocked` no servidor, extensível por `eye.registerTargetProvider`).
  - Criado `Esc` (**Livro do Jogador**) em `ui/book/*` substituindo o Field Guide nativo via `Game.setPauseMenuEnabled(false)`, preservando acesso seguro às configurações do jogo (`F10`), atualizando por eventos reais e extensível por `book.registerPageProvider`.
- **`viccs-characters` & `viccs-sorting`:** Corrigido `pushCreatorPrefill` (`first_name`/`last_name`), adicionada migração v3 (`robes_house`, `robes_applied`) e `planHouseRobePatch` não-destrutivo (`Outfit_001_Basic` / `Back_001_Basic` + botão **"Reaplicar Vestes da Casa"** no Livro), pausa/retomada sem reroll no Chapéu Seletor e saída segura no vínculo.
- **Verificação:** `27/27` testes unitários (`viccs-core`: 9, `viccs-ui`: 8, `viccs-characters`: 5, `viccs-sorting`: 5), `node --check` em todos os `.js` dos 4 resources e validação de `13` arquivos JSON.

---

## [0.3.1] — 2026-11-27

### Ponte Anti-Spoofing Site ↔ Jogo, Áudio One-Shot & Fluxo Seamless da Fase 2
- **Ponte Segura Direct Connect & Sincronia Bidirecional (`scripts/migration_accio_rp.sql`, `website/`, `viccs-core`, `viccs-characters`):**
  - Adicionadas colunas `sorted_house`, `secondary_house`, `is_hatstall`, `sorted_at` e `game_character_id` em `public.character_applications` (e tipagem em `website/src/types.ts`) para registrar o veredito oficial do Chapéu Seletor de volta no portal web.
  - Criadas as tabelas server-only `public.server_join_tickets` e `public.server_link_codes` (RLS sem políticas `anon`/`authenticated`) e a RPC `public.issue_server_link_code()` emitindo códigos únicos `ACCIO-*` (validade de 10 minutos).
  - Atualizado `website/src/components/TicketModal.tsx` e `website/src/lib/supabase.ts` (`issueServerLinkCode`) com emissão e cópia do Código de Embarque In-Game.
  - Implementado resgate seguro em `viccs-core/server/ticketBridge.js`, modal CEF `viccs-characters/ui/link/index.html`, proteção anti-duplicidade `idx_viccs_profiles_app_unique` + colunas `full_name`, `character_backstory`, `intro_completed` (`viccs-characters/server/database.js` v2) e bloqueio de reaproveitamento de ficha entre personagens (`isApplicationClaimedElsewhere`).
- **Correção Anti-Loop de Áudio (`viccs-ui`):**
  - Adicionado `resolveAudioCue()` com `SUSTAIN_LOOP_BLACKLIST` (`accio`, `accio_cast` → `stinger`), limite de duração (`maxCueDurationSeconds: 3`) e encerramento do handle prévio (`stopPlayerAudio`) antes de novos cues Wwise.
- **Cascata Automática Pós-Spawn (`viccs-characters` + `viccs-sorting` + `viccs-ui`):**
  - Encadeamento automático sem comandos: `hmp:spawn:complete` → `viccs:characters:onboardingReady` → `Fade` → `viccs-sorting` → `viccs:sorting:closed` → `Fade` → Ficha Ministerial (`wand` tab) → aviso de boas-vindas com o Olho Mágico (`[ALT]`).
- **Verificação:** `19/19` testes unitários passando em `node --test server/resources/viccs-*/test/service.test.js` e `npx tsc --noEmit` aprovado sem erros em `website/`.

---

## [0.3.0] — 2026-11-26

### Fase 2 — Core Resources VICCS, Ponte Universal, Visual ArcaneMP & Localização PT-BR
- **4 Resources Autorais VICCS Implementados (`server/resources/viccs-*` + `server/data/viccs-*.example.json`):**
  - **`viccs-core`:** Config em camadas (`config/default.json` + override em `data/`), `EraGate`, `Registry`, `safeImport`, auditoria (`viccs_audit` + `viccs_era_state`), `ticketBridge`, event bus (`server/events.js`) e **Ponte Universal do Ecossistema** (`server/ecosystemBridge.js`).
  - **`viccs-ui`:** Sistema visual compartilhado em CEF (`ui/tokens.css`, `ui/ornaments.js`, emblemas das 4 Casas, 11 cutouts e 11 sketches de varinhas, fontes locais `Cinzel` e `Spectral`), componentes Pergaminho (`ui/parchment/`), Fade (`ui/fade/`), Olho Mágico via tecla `Alt` (`ui/eye/`) e broadcast reativo `viccs:theme:changed`.
  - **`viccs-characters`:** Gestão de perfis (`viccs_character_profiles`), varinhas (`viccs_character_wands`), bridge com Supabase (`server/supabaseBridge.js`), tela de vínculo (`ui/link/index.html`) e envio de pré-preenchimento para o criador nativo (`hmp-creator:prefill`).
  - **`viccs-sorting`:** Motor *Fail-Proof* do Chapéu Seletor (`viccs_sorting_sessions`, 12 dilemas, Fisher-Yates, limiar de Hatstall `< 1.6`, trava contra troca de personagem durante a cerimônia via `hmp:character:may-switch` e atribuição em `hmp-houses`).
- **Ponte Universal do Ecossistema (`viccs-core/server/ecosystemBridge.js`):**
  - Integração modular e lazy (`getApi`) entre todos os **30 módulos `hmp-*`** e **4 módulos `viccs-*`** sem warnings de dependência ausente, com `getPlayerContext(player)`, `openService(player, target)`, espelhamento `hmp:*` → `viccs:ecosystem:*` e encaminhamento opcional para `hmp-webhooks`.
  - Expansão do Olho Mágico (`viccs-ui/server/service.js` e `main.js`) para oferecer atalhos contextuais sem comandos (`banking`, `jobs`, `business`, `beasts`, `link`, `duel-accept`).
- **Unificação Visual das 7 WebViews HMP & Correção do Criador:**
  - Aplicados tokens `viccs-ui/ui/tokens.css`, cantos SVG `ViccsOrnaments.injectFrameCorners`, botões chanfrados `--bevel` e escuta de `viccs:theme` em `hmp-ui/dist/index.html`, `hmp-spawn/dist/index.html`, `hmp-characters/dist/index.html`, `hmp-characters/dist/creator.html` + `creator.js`, `hmp-inventory/dist/index.html`, `hmp-emotes/dist/menu.html` (removida dependência externa Google Fonts) e `hmp-business/dist/index.html`.
  - Corrigido erro de sintaxe residual em `hmp-characters/dist/creator.js` próximo ao handler de `hmp-creator:snapshot`.
- **Tradução Completa para Português Brasileiro (PT-BR):**
  - Localizados UIs, notificações, menus contextuais, alertas, interações `[F]` e respostas de chat nos módulos `hmp-characters`, `hmp-spawn`, `hmp-interact`, `hmp-doors`, `hmp-audio`, `hmp-blips`, `hmp-worldstate`, `hmp-lib`, `hmp-inventory`, `hmp-banking`, `hmp-shops`, `hmp-beasts`, `hmp-duels`, `hmp-houses`, `hmp-jobs`, `hmp-emotes`, `hmp-activities`, `hmp-pvp`, `hmp-spells`, `hmp-progression`, `hmp-loot`, `hmp-npcs`, `hmp-business`, `hmp-admin` e `hmp-webhooks`.
  - Localizados catálogos e mensagens visíveis em `server/data/` (`hmp-core.json`, `hmp-inventory.json`, `hmp-shops.json`, `hmp-business.json`, `hmp-spells.json`, mantendo `hmp-characters.json` e `hmp-spawn.json` em PT-BR).
- **Verificação:** `31/31` JSONs válidos, `89/89` arquivos JS aprovados no `node --check`, `19/19` testes unitários passando em `node --test` e boot real de `ArcaneMPServer.exe` com `34/34` resources JS iniciados e zero erros.

---

## [0.2.1] — 2026-11-26

### Arquitetura ArcaneMP, Ecossistema & Novas Skills (`.agent/`)
- **Mapeamento Real do Runtime ArcaneMP `1.15.1` + HMP Foundations `v0.12.0`:**
  - Criado `.agent/context/arcanemp-scripting-foundations.md` documentando todos os 30 resources `hmp-*`, suas prioridades (`-1000` a `-250`), exports reais e primitivas (`Imports.get`, `Exports.register`, `MySQL.migrate`, `Events.onClient`, `Events.emitServer`, `Hmp.config`, `Hmp.input`, `Hmp.rateLimit`, `Spells.define`).
  - Atualizados `.agent/global-rules/rules.md`, `.agent/guidelines/resource_conventions.md`, `.agent/skills/create-resource.md` e `.agent/skills/inter-resource-communication.md` com contrato universal do ecossistema, `status()` obrigatório, `safeImport` com degradação graciosa e configs com override em `server/data/viccs-*.json`.
- **Novas Skills Extraídas do GDD (`hogwarts-rp-gdd.md`) & Spec do Chapéu Seletor (`especifica_o_t_cnica_sistema_chap_u_seletor.md`):**
  - `.agent/skills/sorting-hat-system.md` — Motor *Fail-Proof* do Chapéu Seletor (`HouseKey`, pesos anti-gaming, Fisher-Yates, detecção de Hatstall `< 1.6`, persistência anti-reroll e cascata `viccs:sorting:completed`).
  - `.agent/skills/diegetic-immersion-and-adapter.md` — Separação `service.js` puro vs adapter, imersão diegética sem UI de videogame e escada de fidelidade L0 → L1 → L2.
  - `.agent/skills/canon-era-and-calendar.md` — Política de cânone Tiers A–F, `EraGate` configurável (reconciliado com era anos 2000 do servidor) e relógio escolar `viccs-clock`.
  - `.agent/skills/pottermore-gameplay-loops.md` — Loops em 3 escalas, sinergias obrigatórias, `viccs-housecup`, `viccs-moments`, `viccs-discipline`, `viccs-collectibles`, `viccs-prophet`, `viccs-director` e DoD unificado.
  - `.agent/skills/visual-consistency-and-magic-motion.md` — Consistência visual unificada (`website/src/index.css` + `ArcaneOrnaments.tsx` + ArcaneMP + HL native assets via `hmp-inventory`, `hmp-characters`, `hmp-audio`) e coreografia de animações mágicas suaves (`--ease-arcane`, `title-glint`, `[data-house-theme]`).
  - Atualizados `.agent/guidelines/ui_ux.md`, `.agent/skills/create-ui-panel.md` (bridge real ArcaneMP `Web.createView` / `Web.emit` / `callEvent` + template visual espelhado do `website/`) e `.agent/global-rules/rules.md`.
- Sincronizado `.agent/overview/PROJECT_STATUS.md`, `README.md` e `.agent/implementation-plans/master-plan.md`.

---

## [0.2.0] — 2026-11-25

### Servidor ArcaneMP (`server/` + `client/`)
- **Base do Servidor Instalada e Aberta Localmente:**
  - Extraídos os binários oficiais **ArcaneMP `1.15.1`** (`b8ce055`, Framework `44.1.1`) em `server/` (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll`) e em `client/` (`ArcaneMPLauncher.exe`).
  - Instalado pacote oficial **HMP Foundations `v0.12.0`** com todos os 30 resources `hmp-*` em `server/resources/` e 26 configurações em `server/data/` (+ `hmp-mysql.example.json`).
  - Reparadas tabelas de sistema Aria corrompidas no XAMPP local (`mysql.db`, `mysql.procs_priv`), criado usuário dedicado `hogwartsmp` e gravadas credenciais em `server/data/hmp-mysql.json`.
  - Validada criação automática das 37 tabelas e 17 migrations em `hogwartsmp`.
  - Resolvido conflito de download de `.fwpak` causado pelo `AppleMobileDeviceProcess.exe` na porta `127.0.0.1:27015`: alterada a porta do servidor para **`27016`** (UDP+TCP) em `server/server.json` e adicionada checagem automática de conflito de porta.
  - Criado painel gerenciador **`server/Accio_Server_Manager.bat`** (`server/server-manager.ps1`) com menu amigável, boot com Super Admin (`HMP_ADMIN_BOOTSTRAP_SECRET`), gestão de contas/cargos `admin`, backups `mysqldump`, editor de `server.json` e filtro de logs.
  - Atualizado `.gitignore` para proteger binários, pacotes `hmp-*`, `.packages/`, `backups/`, `.admin-secret.local`, `server.json`, `data/*.json` e `client/`.

### Plataforma Web (`website/` -> `accio_rp_website.git`)
- Atualizada lore para os anos 2000 (Diretor Aurelian Vale Diggory), corrigida renderização de avatar do Discord no header, removido isotipo da navbar, ajustado padding das camadas `.frame` e aplicada imagem hero full-bleed (`logohigh_4x.jpg`) com profundidade sutil ao movimento do ponteiro.
- Integrados os emblemas oficiais das quatro Casas (`public/assets/emblemas/*.png`) nos componentes da UI e no `CastleBanners3D.tsx` em proporção 1:1 sem distorção, com recorte real em alfa na cauda em V e textura de relevo têxtil (`bumpMap`).
- Subtree `website/` sincronizado com `https://github.com/pauloviccs/accio_rp_website.git` (commit `94e26d8`).

---

## [0.1.1] — 2026-11-25

### Documentação & Sincronização
- **Auditoria e Sincronização Completa do Cortex `.agent/` e READMEs:**
  - Atualizado `.agent/overview/PROJECT_STATUS.md` com a árvore real de arquivos do projeto (todos os 14 componentes de `website/src/components/`, `website/public/audio/` com 6 faixas MP3, `website/public/wands/` com 83 `.webp` + 11 cutouts `.png`, `website/src/types.ts` e remoção de dependências não instaladas como `DOMPurify`).
  - Atualizados `.agent/context/architecture.md` e `.agent/context/stack.md` substituindo referências antigas de "Next.js/Astro" pela stack real em produção (`React 19 + Vite 6 + TypeScript + Tailwind CSS v4 + Three.js + jsPDF + html2canvas`).
  - Atualizado `.agent/context/database_schema.md` para documentar os índices SQL ativos de `character_applications` e alinhar os estados de aplicação (`pending`, `approved`, `rejected`, `revision_requested`).
  - Atualizado `.agent/implementation-plans/master-plan.md` marcando a entrega antecipada da Plataforma Web de Pré-Registro e Painel Admin Web.
  - Reescrito `website/README.md` e atualizado `README.md` na raiz com instruções, schema e arquitetura reais.

---

## [0.1.0] — 2026-11-23

### Adicionado
- **Plataforma Web de Pré-Registro Completa (`website/`):**
  - Aplicação construída com React 19, Vite 6, TypeScript e Tailwind CSS v4.
  - Animação da Carta de Convocação de Hogwarts em 3D com selo de cera lacrado.
  - Autenticação OAuth2 via Discord conectada ao fluxo de emissão do bilhete de pioneiro.
  - Estandartes 3D das quatro Casas em Three.js com simulação física de vento em tecido e iluminação de tochas medievais.
  - Motor universal de temas dinâmicos das Quatro Casas com transição suave, adaptando fundos, letterings, partículas e botões.
  - Criação de personagem no padrão de console de Hogwarts Legacy com 11 famílias de cabos de varinhas recortadas em PNG transparente (remoção de arrasto nativo de mouse).
  - Pedestal cinematográfico com alternador entre `3D Macro` e `Guia de Campo` (pergaminho do século XIX).
  - Seletores canônicos de dormitórios (`Bruxo/Wizard` vs `Bruxa/Witch`), linhagens arcanas e núcleos de Garrick Ollivanders.
  - Gerador de pergaminho oficial de matrícula em PDF estilizado (`jsPDF` + `html2canvas`) e upload automático para o Supabase Storage (`character_sheets`).
  - Cronômetro Apple Timer responsivo com roleta inspirada no iOS para controle do prazo de pré-registro (61 dias em `constants.ts` / até `2027-01-21`) com suporte a Realtime WebSockets.
  - Reprodutor de trilha sonora orquestral (`MusicPlayerWidget`) com 6 faixas MP3 e efeitos sonoros procedurais via Web Audio API (`soundManager`).
  - Painel Administrativo Ministerial (`AdminPanelModal`) com revisão de candidaturas e gestão de cargos RBAC.
  - Disparo de notificações diagramadas via Webhook Ministerial no Discord a cada novo registro.
  - Skill permanente documentada: `wand-asset-artisan.md` cobrindo a taxonomia das 11 famílias de varinhas de HL.

### Corrigido & Migrado
- **Migração do Banco de Dados Supabase Oficial (`ACCIO_Rp`):**
  - Corrigido o apontamento para o projeto oficial `ACCIO_Rp` (`siwjyavftankitbdagzo`) da organização `VICCS`.
  - Criadas e ativadas as tabelas `character_applications`, `accio_settings` e `user_roles` via `scripts/migration_accio_rp.sql`.
  - Configurado o bucket de armazenamento público `character_sheets` para PDFs com limite de 10 MB.
  - Implementadas políticas de Row Level Security (RLS) e publicações no `supabase_realtime`.
  - PauloViccs configurado com cargo `super_admin` no RBAC.

---

## [0.0.1] — 2026-11-20

### Adicionado
- Estrutura inicial da pasta `.agent` (Cortex do projeto)
- `context/architecture.md` — Arquitetura completa do servidor
- `context/stack.md` — Stack tecnológico detalhado
- `context/database_schema.md` — Schema de banco de dados inicial
- `guidelines/code_style.md` — Guia de estilo de código completo
- `guidelines/ui_ux.md` — Diretrizes visuais "Wizarding Elegance"
- `guidelines/resource_conventions.md` — Padrões para criação de resources
- Skills de desenvolvimento para Arcane MP
- Planos de implementação por fase
- `memory/` — Sistema de memória e tracking
- `overview/PROJECT_STATUS.md` — Status do projeto
