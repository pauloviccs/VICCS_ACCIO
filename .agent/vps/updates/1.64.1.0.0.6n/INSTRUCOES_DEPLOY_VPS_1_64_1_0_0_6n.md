# Deploy Cumulativo — Versão `1.64.1.0.0.6n`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6m` para **ArcaneMP `1.64.1`**) e resolve os dois problemas visuais e espaciais relatados com base em `server/.agent/logs/27` e nas capturas em anexo:

1. **Aterramento real no terreno para Nodes Procedurais (`Pedra da Lua`, recursos e mobs):**
   - **Causa encontrada em `logs/27`:** Todos os 5 nós spawnaram exatamente em `Z = -83763` (altura do jogador voando/desnivelada) porque `client/debug-renderer.js` passava `{ channel: 'world' }` ao `World.lineTrace`, que falhava silenciosamente no cliente e devolvia `startZ`, levando `resolveGroundedPoint` em `server/procedural-engine.js` a usar `fallbackZ = playerZ` e adicionar `+8` cm;
   - **Correção (`client/debug-renderer.js` + `client/main.js` + `server/procedural-engine.js`):**
     - `traceGroundZAt` agora usa canais válidos do ArcaneMP em cascata (`{ traceComplex: false, channel: 'visibility', ignoreLocalPlayer: true }`, `{ traceComplex: false, ignoreLocalPlayer: true }`, `{ channel: 'camera', ignoreSelf: true }` e sem opções), validando `hit.hit !== false`;
     - Adicionado filtro anti-copa/folhagem (`Tree`, `Foliage`, `Branch`, `Bush`, `Pine`, `Oak`, `Leaf`, `Canopy`, `Shrub`) que atravessa até 4 camadas para não spawnar objetos em cima de árvores, ancorando recursos em `tracedZ - 4` cm (rente/enraizado no terreno como no jogo original) e mobs em `tracedZ + 2` cm.

2. **Centralização do Banner de Entrada & Correção da Top Bar de Voo (`viccs-ui` + `viccs-zones`):**
   - `server/resources/viccs-ui/ui/tokens.css`: `.divider` atualizado com `margin: 6px auto;` para centralização horizontal;
   - `server/resources/viccs-zones/ui/styles.css`:
     - `.banner-card` em flex-column centralizado; `#banner-divider` com `width: 100%; display: flex; justify-content: center;`; `.banner-title` com `width: 100%; text-align: center; padding-left: 0.12em;` (compensando `letter-spacing` para alinhamento ótico exato) e `#banner-overlay` posicionado em `padding-top: 11.5vh;` para não colidir com a barra superior;
     - `.draw-hud-bar` (`#fly-hud-bar` / `#draw-hud-bar`) ajustado com `white-space: nowrap; flex-shrink: 0;` nos badges, teclas e botão **Voltar ao Painel** para manter toda a barra em uma única linha limpa sem quebra de texto.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` alterados válidos sem erros
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`168/168` aprovados** (`0` falhas, `0` cancelados, `0` pulados), incluindo teste de `traceGroundZAt` ignorando `SM_Tree_Pine_A` até `LandscapeTerrain`
- **Arquivos empacotados:** `561` arquivos (`MISMATCHES=0` vs. `server/` local; arquivos de teste `*.test.js`, `*.bak`, `.log`, `server.json` e credenciais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `15.429.878` bytes · `561` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `95550802D00C6E53651BAD25BAFD6FDF2424541B1BB6562DD740D137B086E655`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6n` sobre a pasta raiz na VPS, preservando `server/server.json` e credenciais em `server/data/`.
3. Atualize a descrição da listagem `ACCIO RP` no painel da **MafiaHub** para `Versão: 1.64.1.0.0.6n`.
4. Inicie o servidor e valide:
   - Todos os nós de `Pedra da Lua`, recursos e mobs nascem encaixados no terreno real (sem flutuar nem parar sobre árvores);
   - O banner `HOGSMEAD / Estação de Trem` exibe a linha ornamental e título centralizados abaixo da barra de Voo Noclip em linha única.

