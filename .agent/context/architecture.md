# Arquitetura do Servidor VICCS — Arcane MP

## Visão Geral

O VICCS Accio é um servidor de Roleplay MMO-RPG ambientado no universo de Hogwarts Legacy, construído sobre o framework **Arcane MP** (antigo HogwartsMP), que por sua vez é baseado no **MafiaHub Framework** (C++).

```
┌─────────────────────────────────────────────────────────────────┐
│                     CAMADA DE APRESENTAÇÃO                       │
│  Website (React/Three) │ Accio RP Launcher (Tauri/Rust) │ CEF UI│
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
├── hmp-* (30 módulos)    # HMP Foundations (29 em 0.12.0 incl. patch local hmp-inventory + hmp-loot 0.13.0)
│                         # Visual unificado com viccs-ui + localização PT-BR + sync de [data-house-theme]
├── viccs-core/           # [ATIVO] Identidade, EraGate, roleBridge, noclipBridge, auditoria, safeImport, ticketBridge e Ponte Universal HMP <-> VICCS
├── viccs-ui/             # [ATIVO] Design system CEF (Nova IDV Obsidian/Carmesim/Gold, tokens.css + fontes locais + escala --space-*, wall/index.html integrado), Atlas 2D 4K (M) + Radar (viccs-worldmaps.json, det > 0, bússola real, blips de NPCs, sem "Dungeon"), Inventário Grid Tarkov/DayZ (hmp-inventory), HUD 60fps + Escudo + atalho F5 varinha + Voice (F3/V/F8), AvatarPreview 1:1, Olho Mágico (Alt + Sentar/Deitar + Espaço), Livro (Esc), bloqueio I/T, Logout e F10 Staff
├── viccs-characters/     # [ATIVO] Perfis (v6), 11 varinhas (v7), Vestes configuráveis sem presets, persistência 6 slots, stealth noclip restore, portão whitelist estrito, ponte Supabase ↔ MariaDB e Ficha 3D
├── viccs-sorting/        # [ATIVO] Cerimônia do Chapéu Seletor (12 dilemas, Hatstall < 1.6, sessão DB e hmp-houses)
├── viccs-admin/          # [ATIVO] Painel Admin & Moderação F4 (Blips do Mapa, Gringotes, Cargos, Feitiços, Gate Build Mode, Polyzone, F10, God Powers, NoClip 3D, Wall Lines, Coords, Teleportes 56 locais, Inspec, Revive)
├── viccs-economy/        # [ATIVO] Política econômica centralizada (viccs-economy.json), sincronização Gringotts <-> Lojas e ponte autoritativa de Cristais (server/crystals.js -> Supabase sem conversão em Galeões)
├── viccs-needs/          # [ATIVO] Fome, sede, mana (tryDrainMana + pausa regen + debuff mana), Escudo Mágico, dano letal e decaimento persistidos (viccs_character_needs v2)
├── viccs-quests/         # [ATIVO] Jornada Inicial Beco Diagonal → Olivaras → Gringotts → Hogsmeade (sem vassoura automática, degradê suave, VFX & SFX)
├── viccs-spells/         # [ATIVO] Catálogo 39 feitiços, Grimório + barra rígida 4 slots (K, slot_5 dormente), falha sem mana (fizzle) e persistência (viccs_character_spells)
├── viccs-voice/          # [POC 0.1.0] Conjuração por voz via Speech nativo local (cast: false / modo sombra, 4 slots)
├── viccs-zones/          # [ATIVO] PolyZone Studio (/poly, /polynodes), zonas espaciais, Voo Noclip 3D, Nodes procedurais e Banner cinematográfico
├── viccs-builder/        # [ATIVO] Build Mode 3D (/builder), 412 props HL + Mira Universal, Gizmo 3D (Quaternion.fromEuler + FreeCam RMB + Collider.create), NPC Studio (interactAnim + transições + locationBehaviorId + sync de blips viccs:map:npcsUpdated), Diálogos e Create a Shop (viccs_npc_shops v3)
├── viccs-inventory/      # [FASE 3+] Inventário expandido (base atual em hmp-inventory + bridge viccs-ui)
├── viccs-classes/        # [FASE 3+] Aulas e progressão acadêmica
├── viccs-combat/         # [FASE 3] PvP e PvE expandido
├── viccs-world/          # [FASE 4] Gestão do mundo, clima, tempo
├── viccs-npc/            # [FASE 4] NPCs customizados com IA
├── viccs-beasts/         # [FASE 4] Criaturas mágicas expandidas
├── viccs-housing/        # [FASE 4] Habitações de jogadores
├── viccs-crafting/       # [FASE 4] Poções, Herbologia, Crafting
├── viccs-social/         # [FASE 4] Chat RP, emotes, interações
└── (anti-cheat av.)      # [FASE 5] Expansão anti-cheat no viccs-admin
```

## Princípios Arquiteturais

1. **Modularidade Total**: Cada resource é independente, com dependências declaradas
2. **Config-Driven**: Toda mecânica parametrizada via arquivos de config (JSON/YAML)
3. **Event-Driven**: Comunicação via Event Bus — zero acoplamento direto
4. **Server-Authoritative**: Servidor SEMPRE valida — cliente NUNCA tem autoridade
5. **Ecossistema Coeso**: Resources conversam via eventos padronizados e APIs compartilhadas
6. **Consistência Visual**: Código segue EXATAMENTE o mesmo padrão em todos os arquivos
