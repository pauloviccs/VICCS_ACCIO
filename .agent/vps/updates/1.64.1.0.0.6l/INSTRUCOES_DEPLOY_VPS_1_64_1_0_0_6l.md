# Deploy Cumulativo — Versão `1.64.1.0.0.6l`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6k` para **ArcaneMP `1.64.1`**) e entrega as correções e recursos solicitados a partir de `server/.agent/logs/25` e da captura visual:

1. **Dropdowns Customizados Escuros em TODAS as Interfaces CEF (`viccs-ui`, `viccs-zones`, `viccs-admin`):**
   - `server/resources/viccs-ui/ui/ornaments.js` + `server/resources/viccs-ui/ui/tokens.css`: implementado aprimoramento progressivo universal `ViccsOrnaments.enhanceSelects()` com portal `#viccs-select-portal` em HTML/CSS puro (`#0b101b`, borda dourada, suporte completo a `<optgroup>`, `MutationObserver` e sincronia reativa de `.value`). Elimina **definitivamente** os popups brancos nativos do Windows CEF Off-Screen Rendering (`ViewD3D12`) no `/poly`, no `F4` (`viccs-admin`) e no editor de HUD (`viccs-ui`);
   - `server/resources/viccs-zones/ui/styles.css`, `ui/app.js` e `server/resources/viccs-admin/ui/panel/styles.css`: ajustados tamanhos/larguras e inicialização do dropdown customizado.

2. **Modo Voo Noclip 3D Sem Interface Atrapalhando (`/poly`):**
   - `server/resources/viccs-zones/ui/index.html` + `ui/app.js`: botão **`✈ Voar (Noclip)`** no cabeçalho e **`✈ Voar / Noclip 3D`** na Aba 1 (*Geometria*). Ao ativar, o painel principal do `/poly` se oculta, ficando apenas uma barra fina no topo (`WASD` voar · `Espaço/Ctrl` subir/descer · `Shift/Alt` rápido/lento · `N` alternar nodes · `TAB/ESC` voltar ao painel) mantendo o Preview 3D da zona ativo;
   - `server/resources/viccs-zones/client/main.js` + `server/events.js`: controle de voo 3D Noclip autoritativo (verificação `hasDashboardAccess`, `LocalPlayer.setCollision(false)`, proteção de queda ao pousar e limpeza garantida no `resourceStop`).

3. **Visualização In-Game de TODOS os Nodes Procedurais + Correção dos Modelos em `logs/25`:**
   - **Correção crítica de `logs/25` (`rejected mesh path` no `hmp-interact`):** `shared/constants.js`, `config/default.json`, `server/data/viccs-zones.json`, `server/data/viccs-zones.example.json` e `server/procedural-engine.js` atualizados com os caminhos oficiais aceitos pelo `WorldObject.create` (`/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C`, `BP_Moonstone_M`, `BP_Moonstone_L`, `BP_Horklump.BP_Horklump_C`, `BP_LacewingFly.BP_LacewingFly_C`, `BP_AshwinderEgg_Nest.BP_AshwinderEgg_Nest_C`, `BP_LeechForagable.BP_LeechForagable_C`, `SM_HW_PC_PotionsIngredient_*` e `BP_Container_HW_Chest_A`), além de alias automático `resolvePropModelPath()` para zonas antigas salvas no banco;
   - `server/procedural-engine.js` + `server/events.js` + `server/commands.js`: adicionado `getActiveNodesSnapshot()`, streaming a cada `450ms` para admins observadores (`viccs:zones:nodesSnapshot`), toggle **`Ver Nodes Procedurais`** no `/poly` (funciona mesmo durante voo Noclip ou após fechar o painel) e comandos `/poly nodes` e `/polynodes`;
   - `client/debug-renderer.js` + `ui/app.js`: projeção 3D de todos os nós vivos no mundo com marcadores verticais e etiquetas detalhadas (`[REC]` turquesa com item/cargas/distância e `[MOB]` rubi com nome/nível/arquétipo/distância), indicadores direcionais na borda da tela e contador em tempo real.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` alterados válidos sem erros
- **Validação JSON:** `default.json`, `viccs-zones.json` e `viccs-zones.example.json` válidos (`JSON_OK`)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`168/168` aprovados** (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `561` arquivos (`MISMATCHES=0` vs. `server/` local; arquivos de teste `*.test.js`, `*.bak`, `.log`, `server.json` e credenciais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `15.428.757` bytes · `561` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `C81EDB0F868945CDBA01481B6E7208CCDA4E5FD5E5BE8F5390A86858AA50ED8B`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6l` sobre a pasta raiz do servidor na VPS, preservando `server/server.json` e as credenciais em `server/data/`.
3. No painel **`https://mafiahub.dev/dashboard/servers`**, atualize a descrição da listagem **`ACCIO RP`** para a versão `1.64.1.0.0.6l`:
   `[ALFA] Servidor brasileiro de Roleplay no universo de Hogwarts Legacy (anos 2000, pós-Batalha de Hogwarts). Sistema autoral VICCS Accio com Chapéu Seletor, varinhas canônicas, grimório, missões, economia e zonas procedurais. | Versão: 1.64.1.0.0.6l`
4. Inicie o `ArcaneMPServer.exe` e valide:
   - Todos os dropdowns de `/poly`, `F4` e editor de HUD abrem em menu escuro customizado (zero fundo branco);
   - O botão **`✈ Voar (Noclip)`** oculta a interface grande do PolyZone e permite voar livremente vendo a área 3D;
   - **`Ver Nodes Procedurais`** (ou `/polynodes`) exibe in-game todos os recursos e mobs procedurais ativos — agora sem `rejected mesh path` no log do servidor.

