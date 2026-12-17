# Skill: NPC e Beast System

## Quando Usar
Ao criar, configurar ou expandir NPCs (personagens não-jogáveis) e Beasts
(criaturas mágicas) no servidor VICCS Accio.

## NPCs e Beasts no ArcaneMP (`1.18.2 / FW 44.4.0`)

### APIs Reais Server-Side (NUNCA usar `new NPC` ou `stateBag` inexistentes)
```
Character.create(key, modelId, opts) → Humanos customizáveis (`look`, vestes, varinha, `playClip`, `moveAlong`)
Beast.create(species, opts)          → Criaturas mágicas (`Hippogriff`, `Thestral`, `pelagem`, `gênero`, `name`)
hmp-npcs (spawn / movement / catalog)→ Inimigos & arquétipos oficiais (`NPC.create`), patrulha e virtualWorld
hmp-interact (register)              → Prompts 3D em PT-BR vinculados à posição/entidade com requisitos no server
```

### Spawn Real com `Character.create` + `hmp-interact` + `hmp-npcs`

```javascript
// ═══════════════════════════════════════════════════════════════
// Spawnar NPC humano customizado ou arquétipo oficial HL (server)
// ═══════════════════════════════════════════════════════════════
const HmpNpcs = Imports.get('hmp-npcs');
const Interact = Imports.get('hmp-interact');

// 1) Personagem humano com look JSON, varinha e animação em loop:
const npcHandle = Character.create('viccs-npc:olivaras', 'NPC_Ollivander', {
    x: 1234.5,
    y: 567.8,
    z: 90.1,
    yaw: 180.0,
    scale: 1.0,
    // NÃO passar opts.label/opts.name: Post::CharacterOverlays sobrepõe WebViews CEF!
    // Nametags são renderizadas via #hud-npc-nametags (viccs-ui) + viccs:ui:menuState.
    // look: savedLookJson (opcional)
});

npcHandle?.playClip?.('/Game/Animation/Human/Stations/...', { loop: true, hold: true });

// 2) Arquétipo/Inimigo oficial via hmp-npcs (validado em hmp-npcs/types.d.ts):
const snap = HmpNpcs.spawn({
    resource: 'viccs-npc',
    enemyId: 'Goblin_Grunt',
    position: { x: 1400, y: 600, z: 90 },
    yaw: 90,
    disposition: 'friendly',
    maxHealth: 500,
    scale: 1.0,
});
HmpNpcs.movement.along(snap.id, 'viccs-npc', waypoints, { gait: 'walk', loop: 'loop' });
```

### Config de NPCs (config/npcs.json)

```json
{
    "$schema": "viccs-config",
    "$resource": "viccs-npc",
    "$version": "1.0.0",
    "$description": "Definição e posicionamento de NPCs do servidor",

    "npcDefaults": {
        "invincible": true,
        "interactable": true,
        "respawnOnRestart": true,
        "interactRange": 3.0
    },

    "npcs": {
        "shopkeeper_hogsmeade_01": {
            "name": "Madame Rosetta",
            "model": "npc_shopkeeper_female_01",
            "role": "shopkeeper",
            "position": { "x": 1234.5, "y": 567.8, "z": 90.1 },
            "rotation": 180.0,
            "world": 0,
            "schedule": null,
            "dialogues": {
                "greeting": "Bem-vindo ao Três Vassouras! O que posso servir?",
                "farewell": "Volte sempre, querido!",
                "shopId": "shop_three_broomsticks"
            },
            "appearance": {
                "outfit": "shopkeeper_dress_01",
                "accessories": ["apron_01"]
            }
        },
        "professor_flitwick": {
            "name": "Professor Flitwick",
            "model": "npc_flitwick",
            "role": "professor",
            "position": { "x": 500.0, "y": 200.0, "z": 50.0 },
            "rotation": 0,
            "world": 0,
            "schedule": {
                "weekday": [
                    { "time": "08:00", "location": "charms_classroom", "action": "teach" },
                    { "time": "12:00", "location": "great_hall", "action": "eat" },
                    { "time": "14:00", "location": "charms_classroom", "action": "teach" },
                    { "time": "18:00", "location": "staff_lounge", "action": "idle" }
                ],
                "weekend": [
                    { "time": "10:00", "location": "library", "action": "read" },
                    { "time": "15:00", "location": "courtyard", "action": "patrol" }
                ]
            },
            "dialogues": {
                "greeting": "Ah, um aluno! Pronto para a aula de Feitiços?",
                "classActive": "Por favor, tome seu lugar. A aula vai começar!",
                "classInactive": "Estou ocupado agora. Volte no horário da aula."
            }
        }
    }
}
```

## Beasts (Criaturas Mágicas)

### Spawn Real com `Beast.create` e `Beast.catalog()`

```javascript
// Catálogo nativo verificado em runtime:
const speciesList = Beast.catalog?.() || [];

const beast = Beast.create('Hippogriff', {
    x: 2000.0,
    y: 300.0,
    z: 10.0,
    yaw: 90,
    name: 'Bicuço',
    gender: 'male',
    color: 'White',
    // preferredOwnerId: player.id (opcional para escopo por mundo virtual)
});

// Movimento via waypoints quando exposto pelo handle:
beast?.moveAlong?.(waypoints, { gait: 'walk', loop: 'loop' });
```

> Para captura com Nab-Sack e vivários do jogador, consumir `Imports.get('hmp-beasts')` (`bag.give`, `bag.take`, `bag.release`, `bag.rename`, `menu.open` e evento `hmp:beasts:captured`).

### Config de Beasts (config/beasts.json)

```json
{
    "$schema": "viccs-config",
    "$resource": "viccs-beasts",
    "$version": "1.0.0",
    "$description": "Definição de criaturas mágicas",

    "beastDefaults": {
        "respawnTimeMs": 300000,
        "capturable": true,
        "tameable": true,
        "maxBondingLevel": 10
    },

    "species": {
        "hippogriff": {
            "name": "Hipogrifo",
            "rarity": "uncommon",
            "baseHealth": 200,
            "baseSpeed": 1.5,
            "rideable": true,
            "flyable": true,
            "behaviors": ["patrol", "graze", "sleep", "flee"],
            "tamingRequirements": {
                "food": "ferret",
                "minBondingForMount": 5,
                "approachSpeed": "slow",
                "bowRequired": true
            },
            "drops": {
                "hippogriff_feather": { "chance": 0.3, "quantity": [1, 3] }
            },
            "spawns": [
                { "zone": "forbidden_forest_east", "count": 3, "world": 0 },
                { "zone": "highlands_north", "count": 2, "world": 0 }
            ]
        },
        "niffler": {
            "name": "Pelúcio",
            "rarity": "common",
            "baseHealth": 50,
            "baseSpeed": 2.0,
            "rideable": false,
            "flyable": false,
            "behaviors": ["patrol", "dig", "steal_shiny", "hide"],
            "tamingRequirements": {
                "food": "gold_coin",
                "minBondingForMount": null,
                "approachSpeed": "normal",
                "bowRequired": false
            },
            "drops": {
                "niffler_fur": { "chance": 0.5, "quantity": [1, 2] }
            },
            "specialAbility": {
                "name": "Detector de Tesouros",
                "description": "Encontra itens escondidos no chão próximo",
                "range": 15.0,
                "cooldownMs": 60000
            }
        }
    },

    "vivariumSlots": {
        "maxBeastsPerVivarium": 12,
        "vivariumTypes": ["forest", "swamp", "coast", "grassland"],
        "feedingCooldownMs": 300000,
        "brushingCooldownMs": 300000,
        "bondingXpPerFeed": 10,
        "bondingXpPerBrush": 15
    }
}
```

## Fluxo de Interação com NPC

```
1. Client detecta proximity com NPC
   └► Events.emit('viccs:npc:approachPrompt', { npcId })

2. Server valida e envia dados do NPC
   └► Events.emit(player, 'viccs:npc:showInteract', { npcData })

3. Client mostra prompt de interação ("E para interagir")

4. Jogador interage
   └► Events.emit('viccs:npc:interact', { npcId })

5. Server processa baseado no role do NPC:
   ├── shopkeeper → abre loja (viccs-shops)
   ├── professor  → inicia aula/diálogo (viccs-classes)
   ├── questgiver → oferece/progride missão (viccs-quests)
   └── generic    → diálogo genérico

6. Server emite eventos para o resource responsável
```

## Regras

1. **NPCs são spawned pelo SERVER** — client renderiza
2. **Posições e schedules** vêm do config — NUNCA hardcoded
3. **Diálogos** suportam variáveis: `{player.name}`, `{player.house}`
4. **Beasts** respeitam o sistema de zonas do viccs-world
5. **Captura de beasts** é validada no server (anti-cheat)
6. **Metadados & Diálogos** sempre autoritativos no servidor (`hmp-interact` + `viccs-builder` / serviços em memória + MySQL, nunca *StateBags* client-side inexistentes).

## Notas do Runtime ArcaneMP (`v1.16.0 – v1.18.2 / FW 44.4.0`) & Studio (`viccs-builder`)

- **Render Distance & Animation Sharing (`v1.17.2+`):** NPCs e objetos do mundo continuam visíveis em até **`500 m`** (jogadores em `200 m`). Evite destruir/respawnar `Character` a cada pixel do Gizmo; mova in-place quando suportado ou confirme no `commitNpc` (usando `Quaternion.fromEuler`).
- **Nametags Sem Sobreposição de HUD:** **nunca** definir `opts.label`/`opts.name` nativo no `Character.create` (desenha acima de qualquer WebView CEF). Usar `#hud-npc-nametags` do `viccs-ui` acoplado ao barramento `viccs:ui:menuState`.
- **Colisões Físicas Reais:** gerenciar cilindro físico via `Collider.create` (`viccs-builder/server/colliders.js`) com bypass automático para staff em NoClip (`setCollisionFor(player, false)`).
- **Animação de Interação (`interaction.interactAnim`) & Transições Suaves:** no `viccs-builder`, usar `buildSmoothTransitionChain` e `HL_NEUTRAL_TRANSITION_CLIP` para encerrar a animação de interação (`F`/`ALT`) retornando sempre ao idle/neutral sem loop infinito, além de suportar comportamentos/experiências de `viccs-locations.json` (`locationBehaviorId`) e lojas vinculadas (`viccs_npc_shops` v3).
- **Inimigos & Loot Modificados:** `NPC.create` suporta inimigos vindos de mods (`.pak` / CurseForge) e *kill loot* aceita itens modificados (*modded*).
- **Seleção em Mira / Gizmo 3D (`viccs-builder`):** `World.lineTrace` atravessa cápsulas de NPCs com frequência; use interseção raio × cápsula (`GizmoMath.raySegmentClosestDistance`) contra `npcs` próximos antes de cair para `levelObject`.
- **Criaturas Montadas & Forma Animal (`v1.16.0+`):** suporte a ataques nativos de forma animal, correção de colisão ao desmontar/mudar de forma e proteção contra crash após morte montada. Ver também `.agent/skills/builder-studio-and-shops.md`.

