# Arquitetura do Servidor VICCS — Arcane MP

## Visão Geral

O VICCS Accio é um servidor de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre o framework **Arcane MP** (antigo HogwartsMP), que por sua vez é baseado no **MafiaHub Framework** (C++).

```
┌─────────────────────────────────────────────────────────────────┐
│                     CAMADA DE APRESENTAÇÃO                       │
│ Website (React/Three) │ Admin Dashboard │ Launcher (Tauri) │ CEF│
│  Fonte Única Notícias: shared/news-content/ -> sync-news-content │
└─────────────────────┬───────────────────────┬───────────────────┘
                      │                       │
┌─────────────────────▼───────────────────────▼───────────────────┐
│                     CAMADA CLIENT-SIDE                            │
│  V8 Sandbox │ CEF UI Panels (HTML/CSS/JS) │ HUD │ ModSync/DeepLk│
│  clientScripts → Renderização local, câmera, UI overlays        │
└─────────────────────┬───────────────────────────────────────────┘
                      │ Events.emit / Events.on (Event Bus)
┌─────────────────────▼───────────────────────────────────────────┐
│                     CAMADA SERVER-SIDE                            │
│  Node.js Runtime │ serverScripts │ Lógica autoritativa          │
│  Players │ NPCs │ Beasts │ World │ StateBags │ Zones            │
└─────────────────────┬───────────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────────┐
│                     CAMADA DE DADOS                              │
│  Supabase (PostgreSQL + Auth + Storage + Realtime + Edge Funcs) │
│  MySQL/MariaDB (HMP Foundations via hmp-mysql)                  │
└─────────────────────────────────────────────────────────────────┘
```

## Modelo de Execução (Runtime)

### Server Runtime (Node.js)

- **Autoridade absoluta** sobre o estado do jogo
- Valida TODAS as ações dos jogadores antes de aplicar
- Gerencia: Players, NPCs, Beasts, World Objects, Zones, StateBags
- Acesso a banco de dados, lógica de negócio, anti-cheat

### Client Runtime (V8 Sandboxed)

- Executa em contexto V8 isolado no cliente
- Gerencia: Apresentação local, câmera, inputs, HUD, animações locais
- **NÃO tem acesso** ao banco de dados ou lógica privilegiada
- Comunica-se com o servidor APENAS via Event Bus

### CEF UI Panels (Chromium Embedded Framework)

- Interface web renderizada sobre o jogo
- HTML/CSS/JS padrão para menus, inventários, diálogos, HUD
- Declarados na seção `files` do `package.json` do resource

## Modelo de Comunicação

```
Client (V8)  ──Events.emit("requestAction", data)──►  Server (Node.js)
                                                           │
                                                     [Validação]
                                                     [Lógica]
                                                     [Persistência]
                                                           │
Client (V8)  ◄──Events.emit("actionResult", result)───────┘
```

### StateBags (Estado Replicado)

- Key-value stores anexados a entidades (Player, WorldObject, etc.)
- Sincronizam automaticamente via rede para clientes relevantes
- **EFÊMEROS** — para estado de sessão (UI toggles, visual states, buffs temporários)
- **NÃO substituem** persistência em banco de dados

## Estrutura de Resources

Cada funcionalidade é um **Resource** independente, dividido em duas camadas complementares integradas via **Ponte Universal (`viccs-core/server/ecosystemBridge.js`)**:

```text
server/resources/
├── hmp-* (30 módulos)    # HMP Foundations (29 em 0.12.0 incl. patches locais hmp-inventory/progression/interact/doors/blips/ui + hmp-loot 0.13.0)
│                         # Visual unificado com viccs-ui + localização PT-BR + sync de [data-house-theme]
├── viccs-core/           # [ATIVO] 19 exports: Identidade, EraGate, roleBridge, noclipBridge, nativeAdoptionBridge, xpService, downedService (desmaio 90s), mobHealthState (glifo), damageNumbers, calendarService (AutoSeason server-authoritative), restartControl, mods-registry.default.json (15 verificados + 1520949 = 16 ativos; mod #12 1868403 unresolved), auditoria, safeImport, ticketBridge e Ponte Universal HMP <-> VICCS
├── viccs-items/          # [ATIVO, priority 21] Fonte única do catálogo de itens: schema canônico, aliases, preços reconciliados, overrides dinâmicos, worldNodes e tools
├── viccs-lifeskills/     # [ATIVO, priority 32] Life Skills v1: 3 cadeias PT-BR (Herbologia/Poções, Mineração/Forja, Corte de Madeira/Marcenaria), 13 estações, 12 nós estáticos, 35 receitas, 4 tabelas MariaDB, mana na coleta com estorno, auto-equip, ritual Alt+F até 10,5m, barra GPU scaleX, VFX Niagara/varinha, cooldown visual, fly-to-bag, hmp-audio declarado e procedural-nodes.js
├── viccs-ui/             # [ATIVO] Design system CEF (2.107 arq. em ui/, 2.020 assets, 427 HL raw, zero backdrop-filter), Hub do Menu de Pausa (ESC, v6 system_prefs_json), Guia de Colecionáveis (collectiblesView preservado), Relógio de Estações (seasonClock), Olho Mágico deduplicado, bússola sem sobreposição (#hud-compass-marker-pill) + .hud-minimap-region sem overflow + brasão ACCIO_4Colors_RBG.svg + barra XP + sem F10 nativo, Crosshair (/mira, #xh-anchor), Glifo diegético de mob, Keybinds (F7), camera-controller, Menu Radial TAB (v3), Inventário Grid Tarkov/DayZ com drop no chão, Atlas 2D 4K (M) + Radar, HUD 60fps + F5 varinha + Voice (F3/V/F8) + ui/downed/ + ui/restart/ + ui/logout/
├── viccs-characters/     # [ATIVO] Perfis (v6), 11 varinhas (v7), altura pós-criação (v8), Wand Look (v9 wand_look_json + guarda Elder Wand + reapply no relog), criador FT_HW_HospitalWing, exitCreatorBackdrop() com enabled:false, Vestes sem presets, stealth noclip restore, portão whitelist estrito e Ficha 3D
├── viccs-sorting/        # [ATIVO] Cerimônia do Chapéu Seletor em fila (v3, 12 dilemas, Hatstall < 1.6, desempate determinístico, envio aos Salões Comunais e XP)
├── viccs-classes/        # [ATIVO, priority 52] Painel do Aluno, Painel do Professor (CRUD 18 aulas + reativação automática + v3 icon/archived), minigame gerenciável (39 feitiços), export professions (viccs_character_professions) e pontos de casa
├── viccs-collectibles/   # [ATIVO, priority 54] Guia de Colecionáveis no Livro (id: 'collectibles', zero preview 3D), 5 categorias (incl. field_guide Revelio/Accio), 14 desafios, busca anti-spoiler, silhuetas com pista, tracking autoritativo via hmp-loot e recompensas idempotentes
├── viccs-talents/        # [ATIVO] Árvore de talentos (60 pontos: 1 inicial + 1/nível até 60), tecla T / hub, validação server-side e guardrail impedindo compra por Cristais
├── viccs-admin/          # [ATIVO] Painel Admin & Moderação F4 + Menu Radial F6 (toggle, mod+, 13 ações alinhadas, RBAC, ESC 1 nível, favoritos por characterId, 13 ícones raw HL), Director Cam, builderAccess hardened (scrypt + timingSafeEqual), smoke tests /test1210 e /testwand1211, Cargos Escolares, Gestão de Quests, Blips, Gringotes, Polyzone, God, NoClip 3D, Teleportes e Revive
├── viccs-economy/        # [ATIVO] Política econômica centralizada (viccs-economy.json), daily mint (viccs_economy_daily_mint), Cofre/Baú de Gringottes vinculado ao personagem (gringottes-db.js, gringottes-vault.js, Ragnok, chave soulbound gringottes_vault_key, transferência atômica 2 fases, degraus 20/40/60 + expansão por Cristais), Mercado Global (market-db.js, market-service.js, escrow, order book, price discovery, taxa 5% Galeões, entregas atômicas, Cristais bloqueados), Gringotts <-> Lojas e ponte autoritativa de Cristais (server/crystals.js -> Supabase)
├── viccs-needs/          # [ATIVO] Fome, sede, mana (tryDrainMana + refundMana + pausa regen + debuff mana), HP real via Pvp.getVitals/hmp-pvp.vitals, Escudo Mágico, dano letal + respawn recovery e decaimento persistidos (viccs_character_needs v2)
├── viccs-quests/         # [ATIVO] Jornada Inicial + Painel de Gestão de Quests (v2, /questsadmin, ordem estrita de passos, recompensas de XP configuráveis via viccs-xp.example.json)
├── viccs-spells/         # [ATIVO] Catálogo 39 feitiços + Nox, conjuntos persistentes I-IV (loadout-service.js, v2/v3, X/U/badge), Bombarda -> Expulso, Accio -> ABL_WandCast, WAND_APPEARANCE_LOCKED, Pvp.getVitals e fizzle sem mana
├── viccs-voice/          # [ATIVO 0.1.0] Conjuração por voz server-authoritative (speechCastEnabled: true, cast: true) via Speech nativo local (sherpa-onnx + whisper/tiny.en), 18 feitiços aprendidos + Nox, PTT único configurável (Mouse 4 protegido), unwrapSpellsApi() + mana real via viccs-spells/viccs-needs.refundMana
├── viccs-zones/          # [ATIVO] PolyZone Studio (/poly, /polynodes), zonas espaciais, PvP global calibrável (zona segura + setLethal(false)), Pedra da Lua em rota única Alt+F (hmp-loot.json suppressGameLoot.moonstones: true, handleSpellCastOnNodes bloqueado), Voo Noclip 3D, Nodes procedurais e Banner cinematográfico
├── viccs-builder/        # [ATIVO] Build Mode 3D (/builder), catálogo completo 412 props HL (15 categorias PT-BR, visualCost, 145 ícones raw HL) + Mira Universal, Gizmo 3D (FreeCam RMB + Collider.create), NPC Studio (interactAnim + transições + locationBehaviorId + blips + ações gringottes_vault/gringottes_issue_key/market_open), Diálogos com XP configurável e Create a Shop (viccs_npc_shops v3)
├── viccs-housing/        # [ATIVO] Housing Sala Precisa (Sanctuary 13 locks, viccs_house_sanctuary_*, expansões/viveiros) + fallback legado Três Vassouras, 3 tiers (60/120/220), 388 props + 4 Marcenaria, 22 assets UI, portas configuráveis, HUD minimalista, 14º balance.manifest.json (hot-reload 5s) e blips viccs_housing_*
├── viccs-loading/        # [ATIVO] Tela de carregamento com vídeo .mp4 + áudio YouTube autoplay, botões configuráveis e fila invisível por prioridade de cargo (Fundador 100 / Staff 80 / VIP 50 / Padrão 0, mínimo 8s)
├── viccs-combat/         # [FASE 4] Duelos formais / arena expandidos (base atual em hmp-duels + viccs-zones PvP)
├── viccs-world/          # [FASE 4] Gestão do mundo, clima, tempo
├── viccs-npc/            # [FASE 4] NPCs customizados com IA
├── viccs-beasts/         # [FASE 4] Criaturas mágicas expandidas
├── viccs-crafting/       # [FASE 4] Poções, Herbologia, Crafting
├── viccs-social/         # [FASE 4] Chat RP, emotes, interações
└── (anti-cheat av.)      # [FASE 5] Expansão anti-cheat no viccs-admin
```

## Painel Web da Equipe (`web_accio_adminDashboard/`)

- React 19 + Vite 6 servido por `node:http` (`server/{arcanempEngine,auth,calendarEngine,housingCoordsEngine,index,itemsEngine,launcherEngine,loadingEngine,manifestEngine,queueEngine,stationsEngine}.mjs` — **`11` engines**), completamente fora dos pacotes do jogo.
- Lê os **`14`** `balance.manifest.json` dos recursos e grava overrides fora do ZIP (`ACCIO_OVERRIDES_DIR`), com hot-reload `5s`.
- Seções dedicadas: **Atualizar ArcaneMP (`ArcaneMPSection.tsx`)**, **Moradias — Âncoras & Vilas (Sala Precisa + portas de lotes)**, **Tela de Carregamento (`loadingEngine`)**, **Fila & Cargos (`queueEngine`)**, **Itens (`ItemsSection.tsx`)**, **Estações (`StationsSection.tsx`)**, **Calendário/AutoSeason (`CalendarSection.tsx`)** e **Launcher (`LauncherSection.tsx`)**, com proxy seguro `/api/item-assets` para thumbnails `fw://`.
- RBAC validado no servidor (cache JWT SHA-256 `20s`), rate limit, CSP/HSTS, detecção de conflitos 3 vias e órfãos, histórico/desfazer e endpoints `/api/server/*` para restart programado com countdown in-game (`ui/restart/`).

## Princípios Arquiteturais

1. **Modularidade Total**: Cada resource é independente, com dependências declaradas
2. **Config-Driven**: Toda mecânica parametrizada via arquivos de config (JSON/YAML)
3. **Event-Driven**: Comunicação via Event Bus — zero acoplamento direto
4. **Server-Authoritative**: Servidor SEMPRE valida — cliente NUNCA tem autoridade
5. **Ecossistema Coeso**: Resources conversam via eventos padronizados e APIs compartilhadas
6. **Consistência Visual**: Código segue EXATAMENTE o mesmo padrão em todos os arquivos
