# Deploy Cumulativo — Versão `1.62.1.0.0.5p`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5p`), entregando o **hot-fix de retorno exato ao ponto de log-off para jogadores com ou sem Casa**, eliminando o teleporte forçado para Hogwarts / Chapéu Seletor e corrigindo o erro de chegada em Hogsmeade visto nos logs `logs/19`.

## Correções e Entregas desta Versão (`1.62.1.0.0.5p`)

1. **Fim do Teleporte Forçado para Hogwarts / Chapéu Seletor no Relog (`viccs-sorting`):**
   - **Causa raiz:** `autoStartOnOnboarding` estava `true` em [viccs-sorting/config/default.json](../../../../server/resources/viccs-sorting/config/default.json). Sempre que um jogador ainda sem Casa entrava no servidor com `deferSortingForQuests === false` (por exemplo, após completar a Quest 3 em Gringotts), [viccs-sorting/server/handlers.js](../../../../server/resources/viccs-sorting/server/handlers.js) o teleportava automaticamente via `FT_HW_GreatHall` para dentro do Salão Principal de Hogwarts e forçava o quiz do Chapéu Seletor.
   - **Correção:**
     - Alterado `"autoStartOnOnboarding": false` em [viccs-sorting/config/default.json](../../../../server/resources/viccs-sorting/config/default.json) e [viccs-sorting.example.json](../../../../server/data/viccs-sorting.example.json).
     - Em [viccs-sorting/server/handlers.js](../../../../server/resources/viccs-sorting/server/handlers.js#L588-L598), alterada a guarda para `config.featureToggles?.autoStartOnOnboarding !== true` (estritamente *opt-in*). A Cerimônia do Chapéu Seletor continua disponível quando o próprio jogador escolher iniciá-la pelo Livro do Jogador (`[ESC]` → Personagem & Casa).

2. **Retorno Garantido ao Ponto Exato de Log-Off (`viccs-characters` + `hmp-spawn` + `viccs-ui`):**
   - **Não puxar quem já tem `last-location` de volta para Londres:** em [viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js), `beginOnboardingAfterSpawn` agora recebe `{ spawnLocation: payload?.location || null }` do `hmp:spawn:complete` e identifica `isRestoredLastLocation` (`key === 'last' || kind === 'last'`). Se o jogador retornou de `hmp-spawn:last-location`, **nunca** é redirecionado para `londonSpawn`, permanecendo no exato ponto em que deslogou (tenha Casa ou não).
   - **Preservação real de `areaId` / `map` em [hmp-spawn/dist/server.js](../../../../server/resources/hmp-spawn/dist/server.js):**
     - `captureLiveSnapshot` descarta posições zeradas `(0,0,0)` sem `areaId` durante desconexão e preserva `areaId`/`map` anteriores quando `player.location()` vier incompleto;
     - `saveSnapshot` sempre grava `areaId` e `map` resolvidos;
     - `inferSavedAreaId` e `matchesContext` impedem que coordenadas legadas de Londres salvas sem `areaId` (como `(4607.25, 10476.75, 156)` vista nos logs `logs/19`) sejam teleportadas dentro de `Overland` (Hogwarts), roteando via `startCrossMapSpawn` para `/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap`.
   - **Salvamento imediato no ritual "Sair e Fechar o Jogo":** [viccs-ui/server/main.js](../../../../server/resources/viccs-ui/server/main.js) emite `viccs:spawn:savePlayer` durante `viccs:ui:logout:commit`, recebido pelo [hmp-spawn/dist/server.js](../../../../server/resources/hmp-spawn/dist/server.js) para registrar as coordenadas finais antes do encerramento do cliente.

3. **Correção Bônus de Chegada em Hogsmeade (`viccs-quests`):**
   - Corrigida variável indefinida `isFirstHogsmeadeArrival` → `isFirstArrival` em [viccs-quests/server/main.js](../../../../server/resources/viccs-quests/server/main.js#L517) (que causou `[viccs-quests] Erro na chegada a Hogsmeade (char #22): isFirstHogsmeadeArrival is not defined` em `logs/19/1/hogwarts-mp.log`).
   - Documentação atualizada em [GUIA_COMPLETO_CONFIGS_E_COMANDOS.md](../../../../.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md#L119).

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `7/7` arquivos editados nesta versão validados sem erros
- **Validação JSON:** `95/95` arquivos `.json` (`server/data/*.json`, `config/*.json` e `package.json`) válidos
- **Testes automatizados (`node --test server\resources\viccs-*\test\*.test.js`):** `130/130` aprovados (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `352` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local)
- **`server.zip`:** `12.883.073` bytes · `352` entradas POSIX (`/`, `0` caminhos inválidos, CRC válido) · SHA-256 `5bdab960df0279a542f395d91effb944a425e35ab00b027baff8bcc51cfe8505`

## Passos de Deploy na VPS

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS (`45.146.81.41`).
2. Extraia o `server.zip` de `.agent/vps/updates/1.62.1.0.0.5p` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (mantenha intactos apenas seus arquivos secretos locais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`).
3. **Importante:** se houver um arquivo customizado `server/data/viccs-sorting.json` na VPS com `"autoStartOnOnboarding": true`, remova essa chave ou altere-a para `false`.
4. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Entre com um personagem **sem Casa**, caminhe pelo Beco Diagonal ou Hogsmeade (antes ou depois da Quest 3 / Chave de Portal), deslogue (normalmente ou via "Sair e Fechar o Jogo") e relogue: o personagem deve nascer **exatamente no ponto onde deslogou**, sem ir para Hogwarts nem abrir o Chapéu Seletor automaticamente;
   - Quando quiser realizar o Chapéu Seletor, abra o Livro (`[ESC]`) → Personagem & Casa e clique para iniciar a cerimônia.

