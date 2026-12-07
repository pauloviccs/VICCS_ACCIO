# Deploy Cumulativo — Versão `1.64.1.0.0.6h`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6h` para **ArcaneMP `1.64.1`**) e entrega os hotfixes identificados na análise de `server/.agent/logs/22` e capturas de tela:

1. **Correção de Spawn / Teleporte no Login e `DestinationTeleport` (`hmp-spawn` + `viccs-ui`):**
   - Pausa automática de `MapCapture.capture` e bloqueio de `LocalPlayer.restorePlayerInput()` no cliente (`viccs-ui/client/main.js`) durante a janela de transição (`hmp-spawn:transition` até `hmp-spawn:complete`/`hmp-spawn:failed` ou timeout de segurança de `16s`), evitando que capturas de minimapa e restauração de input concorram com o streaming do destino e causem falha `DestinationTeleport request 9 status 4` (`[Viagem] The destination could not be loaded. Choose another location.`);
   - Retentativa automática em `hmp-spawn/dist/server.js` (até 2 tentativas em códigos de falha transitórios `2`/`4`/`5` com `snapToGround: true`) e fallback seguro de destino quando o spawn salvo em `"last"` falha.

2. **Persistência e Restauração Completa de Roupas / Sobretudo no Spawn (`viccs-characters`):**
   - `buildGearSnapshotFromState` e `planGearRestorePatch` em `server/service.js` passam a registrar `appearanceOverrides` e `hasExplicitState` mesmo quando slots (como `Back` / sobretudo) foram explicitamente desequipados (`null`);
   - `sanitizeLookGearWithSnapshot` e `extractGhostGearSlotsFromLook` também filtram prefixos `Overcoat`/`Coat`/`Cloak`/`Mantle`/`Robe` em `look.gear`, eliminando sobretudo fantasma (`Outfit_028_Common` / casaco indesejado);
   - `server/handlers.js` agora escuta `playerGearChanged` com debounce (`180ms`) persistindo estado explícito (incluindo slots vazios via `allowAllEmpty: true`), revalida restauração em ondas (`1200ms`, `3200ms`, `6500ms`) após carregamento de inventário e também dispara recuperação em `hmp:spawn:failed`.

3. **Posicionamento, Altura (`Z`) e Direção Correta ao Sentar / Deitar (`viccs-ui` + `viccs-seating`):**
   - `seating.default.json`, `viccs-seating.json` e `viccs-seating.example.json`: `excludePropTypes` ampliado com `wall`/`stairs`/`ground`, clipe de `chair.loop` alterado para clipes nativos de estação (`STUM_STN_SIT_ArmChair_Proper_ANM` / `HU_STN_SIT_Bench_Idle_ANM`), `SM_HighLedge_2s` e `SM_FreeSitting_4s` desabilitados e padrões genéricos de parede/degrau/chão removidos;
   - `viccs-ui/client/main.js` e `server/seating.js`: filtragem de malhas arquitetônicas gigantes em `LevelObjects.near`, rastreamento real do piso (`readRoomFloorInfo` / `roomFloorZ`) e altura de colchão (`mattressZ` em janela segura contra dossel `floor+115..+14` em `probeFallbackFurnitureOrientation`);
   - Camas (`kind: 'bed'`, inclusive `LevelObjects.seats()` nativas com bounds) agora centralizam sobre o colchão na cota `mattressZ` com animação `Laying`; cadeiras/poltronas/bancos de fallback ancoram no `roomFloorZ` com offset frontal de `AnimStart` (`halfProj + 14`) e eixo/rotação corrigidos por probing; verificação de `World.lineTrace` na saída com fallback para `preSitFloorPos` evitando `[Anchor] release: no room at the exit`.

## Arquivos Runtime/Config Alterados na `1.64.1.0.0.6h`

- **Spawn / Teleporte:**
  - `server/resources/hmp-spawn/dist/server.js`
- **Vestimentas & Snapshots:**
  - `server/resources/viccs-characters/server/service.js`
  - `server/resources/viccs-characters/server/handlers.js`
- **Sentar / Deitar & Anti-concorrência de Teleporte:**
  - `server/data/viccs-seating.json`
  - `server/data/viccs-seating.example.json`
  - `server/resources/viccs-ui/config/seating.default.json`
  - `server/resources/viccs-ui/server/seating.js`
  - `server/resources/viccs-ui/client/main.js`

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `5/5` arquivos `.js` de runtime alterados validados sem erros (`JS_SYNTAX_OK`)
- **Validação JSON (`JSON.parse`):** `3/3` arquivos JSON alterados válidos (`JSON_OK`)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`157/157` aprovados** em `9` arquivos de teste (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `379` arquivos em `server/` (`MISMATCHES=0` em relação ao `server/` local; arquivos de teste `*.test.js` e segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json` e `.env` excluídos do pacote)
- **`server.zip`:** `14.425.086` bytes · `379` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `52BCDCD57F5884F47C77FF8F5E67C05638D97161F35313CF9940768F69D5C0E8`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6h` sobre a pasta `server/` na VPS, sobrescrevendo os arquivos (preservando `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - **Login / Teleporte / Roupas:** entre com um personagem deslogado sem sobretudo (`Back` vazio) ou em Hogsmeade/castelo, confirme que não ocorre erro `DestinationTeleport request 9 status 4`, que o personagem nasce na posição esperada sem o sobretudo padrão fantasma reaparecendo e que desequipar/trocar roupa persiste após relogar;
   - **Sentar / Deitar:** segure `Alt` perto de camas, cadeiras, poltronas e bancos, confirme que o personagem deita sobre o colchão na direção correta (e não no chão) e senta alinhado aos assentos sem travar em paredes/escadas, saindo normalmente com **`Espaço`** sem mensagem `no room at the exit`.

