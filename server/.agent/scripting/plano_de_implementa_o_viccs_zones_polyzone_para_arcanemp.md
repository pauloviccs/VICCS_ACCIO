# Arquitetura & Plano de Implementação: `viccs-zones` (PolyZone Procedural para ArcaneMP)

> **Contexto do Projeto:** VICCS Accio — Hogwarts Legacy Roleplay (`ArcaneMP 1.64.1` / Client `1.16.2` / Framework `44.2.0` / `HMP Foundations v0.12.0`).
> **Objetivo:** Recriar, adaptar e expandir o conceito do **PolyZone** (originalmente criado para FiveM por `mkafrin`) como um **Motor Procedural de Mundo e Zonas Espaciais (`viccs-zones`)**, totalmente **Server-Authoritative**, **Config-Driven** e integrado aos hubs existentes (`viccs-ui`, `viccs-admin`, `viccs-spells`, `viccs-needs`, `hmp-npcs`, `hmp-loot`, `hmp-interact`, `hmp-houses`).

---

## 1. Análise Comparativa: FiveM (PolyZone) vs. ArcaneMP (`VICCS_ACCIO`)

No FiveM, o `PolyZone` roda majoritariamente no cliente em loops `Citizen.CreateThread` a cada frame (`0ms` ou `50ms`), usando natives da engine RAGE (`DrawLine`, `DrawPoly`, `GetEntityCoords`, `IsEntityInArea`) para detectar polígonos 2D extrudados em altura (`minZ` / `maxZ`), caixas rotacionadas (`BoxZone`), esferas/cilindros (`CircleZone`) e conjuntos (`ComboZone`).

No **ArcaneMP (`1.64.1`)**, a arquitetura e as regras absolutas do servidor VICCS exigem uma inversão de paradigma:

| Aspecto | PolyZone (FiveM Original) | `viccs-zones` (ArcaneMP / VICCS Accio) |
| :--- | :--- | :--- |
| **Runtime** | Lua 5.4 (Client-heavy) | **Node.js** (Server Authoritative) + **V8 Sandbox** (Client) + **CEF** (Dashboard `/poly` & Banner) |
| **Autoridade** | Client detecta entrada/saída e avisa o server | **Server é a única fonte de verdade** (`player.position` + Spatial Hash Grid); client recebe apenas eventos validados ou renderiza debug autorizado |
| **Geometria 3D** | Polígono 2D (`points[]`) + extrusão vertical (`minZ`, `maxZ`) | Base matemática Ray-Casting + `minZ`/`maxZ`, **ampliada** para **Andares de Hogwarts (`Minimap.floorAt(z)`)**, **Volumes 3D**, **Sub-zonas** e **Virtual Worlds** |
| **Debug Visual** | `DrawLine` / `DrawPoly` nativos no loop de render | `Camera.worldToScreen()` + `<canvas>` 2D leve no CEF (`viccs-zones/ui/`), respeitando a restrição **sem GPU no CEF** |
| **Conteúdo Procedural** | Apenas detecção geométrica | **Motor Procedural Nativo:** Spawners configuráveis de mobs hostis (`NPC.create` / `hmp-npcs`) e nós de minérios/recursos (`hmp-loot` / `hmp-interact`) usando assets oficiais do *Hogwarts Legacy* |
| **Experiência Visual** | Nenhuma nativa | **Banner Cinematográfico de Entrada** com lettering mágico (`Marcellus`), nível de perigo, VFX de borda e cues Wwise via `hmp-audio` |
| **Ferramenta Admin** | Comandos de chat `/pzcreate` | **Dashboard Visual Completo (`/poly`)** com abas de Criação 3D ao vivo, Spawners Procedurais, Atmosfera/Banner e Explorador de Zonas com Teleporte |

---

## 2. Stacks Necessárias para Construção

Como o projeto `VICCS_ACCIO` já possui a fundação estabelecida, **nenhuma dependência externa pesada é necessária** — tudo é construído com Node.js puro e as APIs nativas do ArcaneMP `1.64.1`:

1. **Matemática & Geometria Computacional (Shared — JS ES2022+):**
   * **Ray-Casting (Even-Odd Rule)** e **Bounding Box (AABB)** para filtragem rápida $O(1)$ antes do teste poligonal $O(V)$.
   * **Matriz de Rotação 2D (`heading` / `yaw`)** para `BoxZone` rotacionada e amostragem aleatória de pontos internos (*Rejection Sampling* + triangulação por orelhas/bounding box) para posicionar mobs e minérios dentro de polígonos côncavos.
   * **Spatial Hash Grid (Grade Espacial 2D/3D):** Divide o mapa (Castelo, Hogsmeade, Overland, Beco Diagonal) em células (ex.: $50\text{m} \times 50\text{m}$) no servidor para que cada tick verifique apenas as zonas próximas aos jogadores ativos.
2. **Backend Autoritativo & Procedural (Node.js — `server/`):**
   * `hmp-lib`: `logger`, `validation`, `rateLimit`, `config`, `position`, `command` (registro seguro do comando `/poly`).
   * `hmp-mysql`: `MySQL.migrate('viccs-zones', [...])` para persistir zonas, spawners e banners criados no dashboard `/poly`.
   * `hmp-npcs` & `NPC.create`: Spawn procedural de criaturas e bruxos hostis do *Hogwarts Legacy* com atributos sobrescritos (nível, HP, dano, velocidade, escala, AI/aggro).
   * `hmp-loot` & `hmp-interact`: Geração procedural de veios de minérios (Pedra da Lua, Ferro Mágico) e plantas de Herbologia com exigência de feitiços (`playerSpellCast`) ou interação.
   * `viccs-core`: `safeImport`, `audit`, `roleBridge` (validação RBAC do `/poly`), `ecosystemBridge` e `status()`.
3. **Frontend Dashboard `/poly` & Banner Cinematográfico (V8 Client + CEF — `client/` & `ui/`):**
   * `Camera.worldToScreen({ x, y, z })` + `Camera.screenToRay()` (`ArcaneMP 1.16.0+`) para desenhar vértices no mundo em tempo real e projetar bordas em `<canvas>` 2D transparente (sem WebGL).
   * `World.lineTrace(start, end, { channel: 'world', ignoreSelf: true })` para ancorar automaticamente pontos clicados, mobs spawnados, nós de minérios e destinos de teleporte exatamente no relevo do solo.
   * `hmp-audio`: Disparo de cues Wwise breves *one-shot* ao entrar em zonas.

---

## 3. Dashboard Administrativo `/poly` (Especificação Visual & UX)

O comando `/poly` abre o **Dashboard de Engenharia Espacial & Procedural**, construído estritamente com a identidade visual **ArcaneMP + ACCIO** (`#090e17`, ouro `#c9b07a`, moldura dupla `.frame`, cantoneiras SVG `CornerBracket`, tipografia `Marcellus` + `Source Sans 3`, botões chanfrados `--bevel`).

### 3.1 Contrato de Controles & Foco (`ArcaneMPClient.dll 1.16.2`)
* **Abertura (`/poly`):** Servidor valida permissão (`admin` / `super_admin` via `viccs-core`) e emite `viccs:zones:openDashboard`. O cliente adquire `Hmp.input.controls` e chama `Web.focusView(viewId, true)`.
* **Modo Desenho ao Vivo (Minimizar HUD):** Ao clicar em **"Marcar Pontos no Mundo"**, o dashboard recolhe para uma barra compacta no canto superior, chama `Web.focusView(viewId, false)` (devolvendo câmera e movimento ao admin) e ativa o gizmo 3D na mira (`Camera.screenToRay()`).
* **Fechamento (`ESC` ou botão Fechar):** Sempre executa `Web.focusView(viewId, false)` e libera `Hmp.input.controls` antes de ocultar a view.

### 3.2 Abas do Dashboard `/poly`

1. **Aba 1 — Geometria & Delimitação (Poly / Box / Sphere):**
   * Seletor de tipo (`Polígono Livre`, `Caixa Rotacionada`, `Esfera 3D`), nome técnico (`zone_id`), Virtual World e vinculação opcional de andar (`Minimap.floorAt(z)`).
   * Controles de elevação (`minZ`, `maxZ`, botão **"Auto-ajustar ao Chão/Teto"**) e lista editável de vértices `(X, Y, Z)` com botões para adicionar na posição do personagem, adicionar via mira (`screenToRay`), reordenar ou remover vértice.
2. **Aba 2 — Atmosfera & Banner de Entrada:**
   * Modal/seção dedicada para configurar a experiência do jogador ao cruzar a borda:
     * **Título Principal** (ex.: *Floresta Proibida — Clareira das Acromântulas*).
     * **Subtítulo / Descrição** (ex.: *Território Sombrio • Nível Recomendado 25+*).
     * **Nível de Perigo:** Seletor visual com 4 presets (`safe` Verde/Ouro, `caution` Âmbar, `dangerous` Carmesim, `lethal` Roxo/Obsidiana) que alteram a moldura, partículas e cor do selo.
     * **Audio Cue Wwise (`hmp-audio`) & VFX de Tela:** Seletor com botão de pré-visualização imediata ("Testar Banner na Tela") e cooldown anti-spam por jogador.
3. **Aba 3 — Gerador Procedural de Entidades Hostis (Mobs):**
   * Permite vincular **1 ou mais perfis de spawn** à zona usando o catálogo nativo do *Hogwarts Legacy* (Trasgos, Acromântulas, Duendes de Ranrok, Bruxos das Trevas, Inferi, Lobos) ou IDs modded.
   * **Sliders & Inputs de Customização de Status:**
     * *Identidade:* Nome exibido (ex.: `Acromântula Anciã`), arquétipo base (`blueprintPath`), escala física (`0.5x` a `2.5x`).
     * *Atributos de Combate:* Nível (`1–50`), Vida Máxima (`maxHealth`), Multiplicador de Dano (`damageMultiplier`), Velocidade de Movimento (`moveSpeedMultiplier`), Resistência a Controle.
     * *Comportamento & Ciclo:* Máximo simultâneo na zona (`maxAlive`), Intervalo de Respawn (`respawnSec`), Raio de Aggro/Patrulha (`patrolRadius`), Restrição de Horário (`any` / `day` / `night` via `hmp-world`) e Tabela de Loot (`dropTableId`).
4. **Aba 4 — Gerador Procedural de Minérios & Recursos:**
   * Configura pontos de coleta gerados proceduralmente dentro do polígono usando props oficiais do jogo (Veios de Pedra da Lua, Minério Rúnico, Cristais, Plantas de Herbologia):
     * **Densidade & Espaçamento:** Quantidade máxima de nós ativos (`maxNodes`) e distância mínima entre nós (`minSpacingUnits`) para evitar sobreposição.
     * **Raridade & Composição:** Lista ponderada de recursos (ex.: `70% Minério Comum`, `25% Pedra da Lua`, `5% Cristal Arcano`).
     * **Mecânica de Extração:** Interação simples (`hmp-interact`), ferramenta equipada ou **Extração por Feitiço** (ex.: exigir `diffindo`, `confringo` ou `depulso` via evento `playerSpellCast` no prop), número de golpes/cargas por veio e tempo de regeneração.
5. **Aba 5 — Lista de Zonas & Teleporte Instantâneo:**
   * Tabela interativa com busca por nome/ID, filtro por nível de perigo ou tipo de spawner, exibindo:
     * Nome & ID da Zona, Nível de Perigo, Coordenadas do Centroide `(X, Y, Z)`, Área aproximada ($m^2$), Mobs Vivos (`ativos/máx`), Recursos Ativos (`ativos/máx`) e Jogadores dentro no momento.
     * **Ações Diretas por Zona:**
       * **Teleportar:** Calcula a altura exata do solo no centroide via `World.lineTrace` (evitando cair no limbo ou ficar preso no teto), pausa o `MapCapture` durante a transição e teleporta o administrador com segurança.
       * **Editar / Duplicar / Ativar-Desativar / Excluir:** Persistência imediata no MariaDB e exportação sincronizada para `server/data/viccs-zones.json`.

---

## 4. Fluxo do Banner Cinematográfico de Entrada (`Lettering + VFX + SFX`)

Quando o servidor detecta que um jogador cruzou a borda de uma zona (`viccs:zones:enter`) com `banner.enabled === true` e fora do cooldown individual (`bannerCooldownMs`), ele envia `Events.emitClient(player, 'viccs:zones:showBanner', bannerPayload)`:

```
[Server: Spatial Grid Tick (200ms)]
       │
       ├─► Jogador entrou na zona "forbidden_forest_hollow"
       ├─► Verifica cooldown do jogador (ex.: 45s para não repetir ao pisar na borda)
       ├─► Ativa spawners procedurais da zona (se havia 0 jogadores nela)
       │
       ▼
[Client V8: viccs:zones:showBanner]
       │
       ├─► 1. SFX Wwise (hmp-audio): toca cue breve one-shot (ex.: "UI_Region_Discover_Dark")
       │      interrompendo qualquer cue anterior de zona para evitar sobreposição
       ├─► 2. VFX de Tela: aplica vinheta arcana sutil nas bordas conforme dangerLevel
       └─► 3. CEF Overlay (pointer-events: none):
              ├─► Moldura translúcida + emblema do Nível de Perigo
              ├─► Lettering animado em Marcellus (.title-glint + reveal letra-a-letra / tracking)
              ├─► Subtítulo em Crimson Pro / Source Sans 3
              └─► Auto-fade suave (--ease-arcane) após durationMs (ex.: 4500ms)
```

* **Regras de UX:** O overlay do banner possui `pointer-events: none` e **nunca** chama `Web.focusView(..., true)`, garantindo que o jogador continue andando, conjurando ou voando sem interrupção. Se o Mapa (`M`) ou Criador estiver aberto, o banner é suprimido discretamente.

---

## 5. Schemas JSON: Zonas, Banner & Spawners Procedurais

Em conformidade com a **Regra Absoluta #2 (Config-Driven Development)**, toda zona — seja definida em `server/data/viccs-zones.json` ou criada via `/poly` — segue esta estrutura padronizada:

```json
{
    "$schema": "viccs-config",
    "$resource": "viccs-zones",
    "$version": "1.1.0",
    "$description": "Configuração das zonas espaciais, banners cinematográficos e spawners procedurais",

    "featureToggles": {
        "enabled": true,
        "debugMode": false,
        "enableProceduralMobs": true,
        "enableProceduralResources": true,
        "enableEntryBanner": true
    },

    "engine": {
        "tickIntervalMs": 200,
        "proceduralTickMs": 2000,
        "spatialCellSizeUnits": 5000,
        "despawnEmptyZoneDelayMs": 30000,
        "bannerCooldownMs": 45000
    },

    "zones": {
        "forbidden_forest_spider_hollow": {
            "label": "Clareira das Acromântulas",
            "type": "poly",
            "enabled": true,
            "virtualWorld": 0,
            "floorId": null,
            "minZ": -1800.0,
            "maxZ": 400.0,
            "points": [
                { "x": -42150.0, "y": 19320.0 },
                { "x": -39800.0, "y": 19320.0 },
                { "x": -39400.0, "y": 21950.0 },
                { "x": -42500.0, "y": 22100.0 }
            ],

            "banner": {
                "enabled": true,
                "title": "Clareira das Acromântulas",
                "subtitle": "Floresta Proibida • Território Infestado (Nível 18+)",
                "dangerLevel": "dangerous",
                "theme": "dark-arcane",
                "durationMs": 4800,
                "soundEvent": "UI_Location_Discover_Danger",
                "screenVfx": "crimson_vignette_subtle"
            },

            "rules": {
                "pvpAllowed": true,
                "allowBroomFlight": false,
                "blockedSpellCategories": [],
                "manaRegenMultiplier": 1.0,
                "allowedHouses": []
            },

            "proceduralMobs": [
                {
                    "spawnerId": "acromantula_workers",
                    "displayName": "Acromântula Caçadora",
                    "archetypeId": "Spider_Thornback_Shooter",
                    "maxAlive": 5,
                    "respawnSec": 45,
                    "activeTime": "any",
                    "patrolRadius": 1200.0,
                    "aggroRadius": 1800.0,
                    "stats": {
                        "level": 18,
                        "maxHealth": 850,
                        "damageMultiplier": 1.35,
                        "moveSpeedMultiplier": 1.15,
                        "scale": 1.1
                    },
                    "lootTable": [
                        { "itemId": "spider_fang", "chance": 0.75, "min": 1, "max": 2 },
                        { "itemId": "acromantula_venom", "chance": 0.20, "min": 1, "max": 1 }
                    ]
                },
                {
                    "spawnerId": "acromantula_matriarch",
                    "displayName": "Matriarca Teia-Sombria",
                    "archetypeId": "Spider_Acromantula_Boss",
                    "maxAlive": 1,
                    "respawnSec": 300,
                    "activeTime": "night",
                    "patrolRadius": 800.0,
                    "aggroRadius": 2200.0,
                    "stats": {
                        "level": 25,
                        "maxHealth": 3200,
                        "damageMultiplier": 1.8,
                        "moveSpeedMultiplier": 1.05,
                        "scale": 1.45
                    },
                    "lootTable": [
                        { "itemId": "acromantula_venom", "chance": 1.0, "min": 2, "max": 3 }
                    ]
                }
            ],

            "proceduralResources": [
                {
                    "nodePoolId": "moonstone_veins_forest",
                    "label": "Veio de Pedra da Lua",
                    "maxNodes": 6,
                    "minSpacingUnits": 450.0,
                    "respawnSec": 120,
                    "harvestMethod": "spell_or_interact",
                    "requiredSpells": ["diffindo", "confringo", "depulso"],
                    "hitsRequired": 2,
                    "variants": [
                        {
                            "weight": 70,
                            "propAsset": "/Game/Environment/Props/Moonstone_Cluster_Small",
                            "itemId": "moonstone",
                            "minYield": 2,
                            "maxYield": 4
                        },
                        {
                            "weight": 30,
                            "propAsset": "/Game/Environment/Props/Moonstone_Cluster_Large",
                            "itemId": "moonstone",
                            "minYield": 5,
                            "maxYield": 8
                        }
                    ]
                }
            ]
        }
    }
}
```

---

## 6. Arquitetura do Motor Procedural (`server/procedural-engine.js`)

Para manter alta performance e respeitar a autoridade do servidor:

1. **Ativação Sob Demanda (Proximity Hibernation):**
   * O `procedural-engine.js` monitora quantos jogadores estão dentro da zona (ou na célula adjacente da Spatial Grid).
   * Quando o primeiro jogador se aproxima, o motor calcula pontos válidos internos via **Amostragem Aleatória dentro do Polígono (`sampleRandomPointInZone`)** e solicita ao cliente mais próximo (ou via `World.lineTrace` no servidor) a coordenada exata `Z` do solo, spawnando os mobs (`hmp-npcs`) e os nós de minérios (`hmp-loot` / `hmp-interact`).
   * Se a zona ficar vazia por mais de `despawnEmptyZoneDelayMs` (ex.: `30s`), as entidades procedurais são limpas da memória para economizar recursos do servidor.
2. **Aplicação de Status Customizados nos Mobs:**
   * Após instanciar o arquétipo oficial via `hmp-npcs` / `NPC.create`, o motor aplica o pacote `stats`: escala (`setScale`), vida máxima e atual, multiplicador de dano interceptado no pipeline de combate (`hmp-pvp` / `viccs-combat`), velocidade de locomoção (`NPC.movement`) e recompensa customizada ao morrer (`onNpcDeath` $\rightarrow$ entrega segura via `hmp-inventory`).
3. **Extração Procedural de Minérios & Plantas:**
   * Cada nó spawnado registra um ID temporário em `hmp-interact` (para coleta manual) e um listener em `playerSpellCast` (para mineração mágica com *Diffindo*/*Confringo*).
   * Ao atingir `hitsRequired`, o servidor valida distância/posse, concede os itens via `player.inventory.patch([{ op: 'give', ... }])`, remove o prop visual e agenda o respawn em outro ponto aleatório do polígono após `respawnSec`.

---

## 7. Estrutura de Diretórios & Manifesto (`viccs-zones`)

Seguindo `resource_conventions.md` e `code_style.md`:

```text
server/resources/viccs-zones/
├── package.json                  # priority: 25 (após viccs-core/viccs-ui, antes dos sistemas)
├── config/
│   └── default.json              # Parâmetros de tick, grid espacial, defaults de spawners e banners
├── shared/
│   ├── constants.js              # Tipos de zona, níveis de perigo, métodos de extração
│   └── geometry.js               # Matemática pura: AABB, Ray-Casting, BoxZone, SphereZone, samplePointInPoly
├── server/
│   ├── main.js                   # Boot, registro de Exports e status()
│   ├── spatial-grid.js           # Spatial Hash Grid O(1) por célula
│   ├── zone-manager.js           # Rastreamento de entrada/saída, cooldown de banner e emissão de eventos
│   ├── procedural-engine.js      # Ciclo procedural de Mobs Hostis e Nós de Minérios/Recursos
│   ├── modifiers.js              # Regras de área (magias bloqueadas, PvP, voo, casas, mana)
│   ├── database.js               # MySQL.migrate('viccs-zones') para persistir zonas criadas no /poly
│   ├── events.js                 # Handlers de requests do dashboard /poly, teleporte seguro e coleta
│   └── commands.js               # Comando /poly (com validação RBAC) e integração com F4 (viccs-admin)
├── client/
│   ├── main.js                   # Gerenciamento do dashboard /poly, Banner de Entrada e SFX Wwise
│   └── debug-renderer.js         # Projeção 3D -> 2D via Camera.worldToScreen + mira Camera.screenToRay
├── ui/
│   ├── index.html                # Dashboard /poly (5 abas) + Overlay Banner Cinematográfico + Canvas Gizmo
│   ├── styles.css                # Tokens oficiais (#090e17, #c9b07a, Marcellus, .frame, --bevel)
│   └── app.js                    # Lógica das abas, editores de spawners, lista com teleporte e lettering VFX
└── test/
    └── geometry.test.js          # Testes unitários node --test para polígonos, Z-bounds, amostragem e grid
```

---

## 8. Contratos de Eventos & API Inter-Resource

### Eventos Emitidos (`Events.emit(...)`)
* `viccs:zones:enter` $\rightarrow$ `{ playerId, characterId, zoneId, label, dangerLevel, rules, position }`
* `viccs:zones:exit` $\rightarrow$ `{ playerId, characterId, zoneId, label, durationMs }`
* `viccs:zones:proceduralMobKilled` $\rightarrow$ `{ playerId, zoneId, spawnerId, archetypeId, level }`
* `viccs:zones:resourceHarvested` $\rightarrow$ `{ playerId, zoneId, nodePoolId, itemId, amount }`

### Exports Públicos (`Imports.get('viccs-zones')`)
* `createZone(zoneId, definition)` / `updateZone(zoneId, patch)` / `removeZone(zoneId)`
* `getZone(zoneId)` / `listZones()`
* `isPointInside(zoneId, { x, y, z }, virtualWorld)`
* `isPlayerInside(playerId, zoneId)` / `getPlayerZones(playerId)`
* `triggerZoneBanner(playerId, zoneId)` (permite que `viccs-quests` dispare o banner cinematográfico sob demanda)
* `status()` (contrato universal de diagnóstico)

---

## 9. Roadmap de Implementação Passo a Passo

### Etapa 1 — Core Geométrico & Amostragem Espacial (`shared/` + `test/`)
* Implementar `shared/geometry.js` (`isPointInPolyZone`, `isPointInBoxZone`, `isPointInCircleZone`, `computePolygonBounds` e `sampleRandomPointInPoly` para geração procedural).
* Validar com `node --test test/geometry.test.js` cobrindo polígonos côncavos, Z-bounds, rotação e distribuição uniforme de pontos internos.

### Etapa 2 — Engine Autoritativa, Banco & Modificadores (`server/`)
* Implementar `spatial-grid.js`, `zone-manager.js`, `modifiers.js` e `database.js` (`MySQL.migrate('viccs-zones')` + sincronização com `server/data/viccs-zones.json`).
* Implementar teleporte administrativo seguro (`World.lineTrace` no centroide + pausa de `MapCapture`).

### Etapa 3 — Motor Procedural de Mobs & Minérios (`server/procedural-engine.js`)
* Integrar `hmp-npcs` / `NPC.create` aplicando multiplicadores de nível, HP, dano, velocidade, escala e loot customizado.
* Integrar `hmp-loot` / `hmp-interact` + `playerSpellCast` para extração procedural de minérios e plantas com respawn dinâmico.

### Etapa 4 — Dashboard `/poly`, Gizmo 3D & Banner Cinematográfico (`client/` + `ui/`)
* Construir a interface `/poly` com as 5 abas (Geometria, Banner/Atmosfera, Spawners de Mobs, Spawners de Recursos e Lista/Teleporte) no padrão visual **ArcaneMP + ACCIO**.
* Implementar o renderizador `Canvas 2D` projetado via `Camera.worldToScreen` / `Camera.screenToRay` e o Banner de Entrada com lettering animado, vinheta de perigo e cues sonoros Wwise (`hmp-audio`).