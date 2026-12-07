# Deploy Cumulativo — Versão `1.64.1.0.0.6i`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6h` para **ArcaneMP `1.64.1`**) e adiciona o novo resource **`viccs-zones`** (Motor Procedural de Zonas Espaciais / PolyZone, Dashboard `/poly` e Banner Cinematográfico de Entrada):

1. **Core Geométrico & Spatial Hash Grid (`viccs-zones/shared/` + `server/spatial-grid.js`):**
   - Suporte a `PolyZone` (Ray-Casting 2D + AABB + `minZ`/`maxZ` + `floorId`), `BoxZone` rotacionada (`heading`) e `SphereZone` (esfera 3D ou cilindro);
   - `SpatialHashGrid` indexada por célula (`5000 cm`) e `virtualWorld` para consulta $O(1)$ e hibernação por proximidade;
   - Amostragem aleatória de pontos internos (*Rejection Sampling*) para polígonos côncavos/convexos com espaçamento mínimo configurável (`minSpacingUnits`).

2. **Motor Server-Authoritative, Persistência & Modificadores (`viccs-zones/server/`):**
   - Migration MariaDB (`viccs_zones` via `hmp-mysql`) com exportação sincronizada para `server/data/viccs-zones.json` (+ `.example.json`);
   - Eventos `viccs:zones:enter`, `viccs:zones:exit`, `viccs:zones:proceduralMobKilled` e `viccs:zones:resourceHarvested`, além dos exports públicos em `Imports.get('viccs-zones')`;
   - Modificadores automáticos de área (`pvpAllowed` integrado ao `hmp-pvp`, `blockedSpellCategories`, `allowBroomFlight`, `allowedHouses` e `manaRegenMultiplier`);
   - Motor procedural sob demanda (*Proximity Hibernation*) para spawn de mobs (`hmp-npcs` / `NPC.create` + loot) e nós de minérios/herbologia (`hmp-interact` + `hmp:spells:cast`) ancorados ao solo via `World.lineTrace`.

3. **Dashboard `/poly`, Gizmo 3D & Banner Cinematográfico (`viccs-zones/client/` + `ui/`):**
   - Comando `/poly` com validação RBAC (`admin` / `super_admin` via `viccs-core`), 5 abas no padrão `viccs-ui` (Geometria, Banner & Regras, Mobs Hostis, Minérios & Recursos, Lista & Teleporte seguro com pausa de `MapCapture`);
   - Modo Desenho ao Vivo (`E` marca mira via `Camera.screenToRay` + `World.lineTrace`, `P` posição atual, `Z` desfaz, `TAB` retorna ao painel) e renderização em `<canvas>` 2D via `Camera.worldToScreen`;
   - Banner de entrada não-intrusivo (`pointer-events: none`, sem `Web.focusView`) com presets de perigo (`safe`/`caution`/`dangerous`/`lethal`), lettering `Marcellus` e áudio *one-shot* via `hmp-audio`.

## Novos Arquivos Incluídos na `1.64.1.0.0.6i`

- **Configs Públicas:**
  - `server/data/viccs-zones.json`
  - `server/data/viccs-zones.example.json`
- **Resource `viccs-zones` (`17` arquivos de runtime + UI):**
  - `server/resources/viccs-zones/package.json`
  - `server/resources/viccs-zones/config/default.json`
  - `server/resources/viccs-zones/shared/constants.js`
  - `server/resources/viccs-zones/shared/geometry.js`
  - `server/resources/viccs-zones/server/{main,database,spatial-grid,zone-manager,modifiers,procedural-engine,events,commands}.js`
  - `server/resources/viccs-zones/client/{debug-renderer,main}.js`
  - `server/resources/viccs-zones/ui/{index.html,styles.css,app.js}`

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` de `viccs-zones` validados sem erros (`JS_SYNTAX_OK`)
- **Validação JSON (`ConvertFrom-Json`):** `package.json`, `config/default.json`, `viccs-zones.json` e `viccs-zones.example.json` válidos (`JSON_OK`)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`165/165` aprovados** em `10` arquivos de teste (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `398` arquivos em `server/` (`30` arquivos em `server/data/` e `16` resources em `server/resources/`, com `MISMATCHES=0` em relação ao `server/` local; arquivos de teste `*.test.js` e segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json` e `.env` excluídos do pacote)
- **`server.zip`:** `14.496.530` bytes · `398` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `5AEE9EA213F06B75EC42208A3BAD2AEFD4C761254A356E6EC6B0E180CB17EC72`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6i` sobre a pasta `server/` na VPS, sobrescrevendo os arquivos (preservando `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Inicie o `ArcaneMPServer.exe` e valide:
   - **Boot & Migration:** confirme no log o carregamento do `viccs-zones` (`priority: 30`) e criação da tabela `viccs_zones` no MariaDB;
   - **Dashboard `/poly`:** execute `/poly`, teste o Modo Desenho ao Vivo (`E` / `P` / `Z` / `TAB`), o preview 3D, `Testar Banner na Tela`, a criação/salvamento de uma zona e o teleporte na Aba 5.
