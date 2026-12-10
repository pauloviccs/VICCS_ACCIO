# Deploy Cumulativo — Versão `1.64.1.0.0.6o`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6n` para **ArcaneMP `1.64.1`**) e adiciona o novo resource **`viccs-builder`** integrado ao Painel Administrativo **`F4`** (`viccs-admin`):

1. **Build Mode em Mundo Livre com Gizmo 3D (`viccs-builder`):**
   - Catálogo pesquisável e paginado em [`server/data/viccs-builder-catalog.json`](../../../../server/data/viccs-builder-catalog.json) com **412 props verificados** do *Hogwarts Legacy* (móveis, iluminação, biblioteca, poções, quadribol, recipientes, artes das trevas e recursos), além de suporte a `/builder probe <id|caminho>` para validação ao vivo;
   - **Gizmo 3D em `<canvas>` 2D (`overlay.html` + `gizmo-math.js`)**: arrasto no mundo ou espaço local (`O`), modos **Mover (`1`)**, **Rotacionar (`2`)** e **Escalar (`3`)** por eixo, **Grudar no Chão (`G`)**, Voo Noclip (`N`), `Ctrl` snap, duplicação, trava e pilha Undo/Redo (`Desfazer` / `Refazer`);
   - **Persistência Otimizada (`MariaDB` + `BuilderSpatialIndex` + `WorldStreamer`):** grade espacial em células (`10000 cm`), hidratação em lote (`25/tick`) e hibernação por proximidade com `rev` otimista e backup atômico (`/builder export`).

2. **NPC Studio & Animações em Loop:**
   - Painel completo de criação de NPCs (`EleazarFig`, `MatildaWeasley`, `Sirona`, `GerboldOllivander`, monitores, lojistas — `60+` personagens `Character.create` e `15+` arquétipos `hmp-npcs`), comportamento (`idle`, `wander`, `patrol` com coleta de pontos), captura de aparência (`Copiar Minha Aparência`), varinha, nametag, prompt `F` + Olho Mágico `Alt`;
   - Agenda única agrupada (`500 ms`) executando animações em **loop**, **sequência**, **aleatória ponderada** ou **idle + gestos** a partir de catálogo pesquisável (`10.750+` clipes de `hmp-emotes`) apenas quando há jogadores por perto.

3. **Árvores de Diálogo Server-Authoritative & Recompensas Atômicas:**
   - Editor visual de nós, múltiplos caminhos (`next`/`end`), placeholders (`{player.name}`, `{player.house}`, `{npc.name}`), condições (`notClaimed`, `house`, `group`, `hasItem`, `hasSpell`, `minGalleons`, `flag`, `era`) e recompensas atômicas com rollback (`item`, `galleons`, `spell`, `housePoints`, `flag`, `notify`) e controle anti-abuso `once`/`cooldown` em `viccs_dialogue_claims`;
   - Botão **`Build Mode`** adicionado na aba **Poderes** do Painel **`F4`** (`viccs-admin`), liberado para `admin` e `super_admin` via capability `admin.builder.manage` (negado a `mod`).

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` de `viccs-builder` e `viccs-admin` válidos sem erros
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`175/175` aprovados** (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `592` arquivos (`MISMATCHES=0` vs. `server/` local; testes `*.test.js`, `*.bak`, `.log`, `server.json` e credenciais excluídos)
- **`server.zip`:** `15.542.854` bytes · `592` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `1C0752F88D7799AD6B858DA6FD8F175CD06A792EBEBCB13D17886E27A65E86E9`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6o` sobre a pasta raiz na VPS, preservando `server/server.json` e credenciais (`hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`).
3. Opcional: execute ou deixe o boot criar automaticamente as tabelas `viccs_world_props`, `viccs_world_npcs`, `viccs_npc_dialogues` e `viccs_dialogue_claims` (`MySQL.migrate` ou [`viccs_accio_builder_20261207.sql`](../../../../server/.agent/banco-de-dados/viccs_accio_builder_20261207.sql)).
4. Atualize a versão exibida na listagem `ACCIO RP` no painel da **MafiaHub** para `Versão: 1.64.1.0.0.6o` e inicie o servidor.

