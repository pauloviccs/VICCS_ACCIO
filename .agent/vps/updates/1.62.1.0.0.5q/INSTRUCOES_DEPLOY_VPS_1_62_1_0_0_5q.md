# Deploy Cumulativo — Versão `1.62.1.0.0.5q`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5q`), entregando as correções dos logs `logs/20`, o **hot-fix definitivo do Coat/Capa fantasma** em personagens já criados (com ou sem Casa selecionada), e o **sistema completo de Mana Contínua, Cooldowns, Config Dinâmica de Balanceamento do Meta e Animações Mágicas da HUD**.

## Correções e Entregas desta Versão (`1.62.1.0.0.5q`)

1. **Hot-fix do Coat / Capa Fantasma & `GEAR_SLOT_EMPTY` (`viccs-characters` + `hmp-characters`):**
   - **Causa raiz (`logs/20`):** No runtime do ArcaneMP, `player.gear.equipped` é um **método** (`player.gear.equipped()`), não um objeto plano. Como [viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js) e [hmp-characters/dist/server.js](../../../../server/resources/hmp-characters/dist/server.js#L819) testavam apenas `typeof player.gear.equipped === 'object'`, a leitura retornava `null`. Com isso, ao entrar com personagem já criado (como `"Teste E"`, *Sem Casa*), o pawn nascia com o coat padrão no slot `Back` (`gear=2`), `planGearRestorePatch` não emitia `diff.Back = null` e tentativas de envio em lote para slots já vazios disparavam `GEAR_SLOT_EMPTY`.
   - **Correção:**
     - Criado `readPlayerEquippedGear` e `readPlayerLiveLook` em [viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js#L1043-L1062) invocando `player.gear.equipped()` quando for função;
     - Adicionados `extractGhostGearSlotsFromLook` e sanitização de itens fantasma não possuídos em `buildGearSnapshotFromState` e `planGearRestorePatch` ([viccs-characters/server/service.js](../../../../server/resources/viccs-characters/server/service.js#L463-L523)), usando fallback de `viccs:starterWardrobe` e `unequip('Back')` seguro via `applyGearDiffSafely` / `runGearUnequipSlot` quando `Back` não pertence ao guarda-roupa salvo;
     - Corrigida leitura de `gearApi.equipped()` e envio seletivo de `null` em [hmp-characters/dist/server.js](../../../../server/resources/hmp-characters/dist/server.js#L819-L845) (só envia `slot: null` se `eqNow` tiver item equipado naquele slot, eliminando `GEAR_SLOT_EMPTY`).

2. **Correção do Erro `[hmp-loot] Startup failed` nos Logs `logs/20` (`server/data/hmp-loot.json`):**
   - `World.suppressLoot` foi descontinuado nas versões atuais do ArcaneMP (`1.16.0+`). Atualizado [server/data/hmp-loot.json](../../../../server/data/hmp-loot.json) com `"moonstones": false`, `"foragables": false` em `suppressGameLoot` e `"native"` em `gameLoot`.

3. **Consumo Contínuo de Mana, Cooldown ao Desativar & Config de Balanceamento (`viccs-needs` + `viccs-spells`):**
   - **Arquivo dedicado de meta/balanceamento:** [server/data/viccs-spells-balance.json](../../../../server/data/viccs-spells-balance.json) (com modelo [viccs-spells-balance.example.json](../../../../server/data/viccs-spells-balance.example.json) e fallback [balance.default.json](../../../../server/resources/viccs-spells/config/balance.default.json)). Permite calibrar `manaCost`, `manaDrainPerSecond`, `cooldownSeconds`, `cooldownOnDeactivate`, `damage`, `objectDamage`, `rangeMeters`, `durationSeconds`, `pvpDamageMultiplier` por feitiço e multiplicadores globais (`manaMultiplier`, `cooldownMultiplier`, `damageMultiplier`, `globalCooldownSeconds`, `manaDrainTickMs`).
   - **Dreno contínuo & Toggle (`Lumos`, `Disillusionment`):** Segurar um feitiço contínuo consome o `manaCost` inicial (`3` para `Lumos`), pausa a regeneração passiva de mana (`setManaRegenPaused`), drena `manaDrainPerSecond` (`2.5/s`) em ticks de `500ms` via `tryDrainMana` em [viccs-needs/server/service.js](../../../../server/resources/viccs-needs/server/service.js#L165-L197) e apaga automaticamente (`viccs:spells:forceStop`) se a mana zerar. O **cooldown** (`4s` no `Lumos`) só começa quando o jogador desativa (ou quando a mana acaba); feitiços instantâneos entram em recarga imediatamente na conjuração.
   - **Sincronização nativa (`viccs-spells/client/main.js`):** Escuta `localSpellCast`, `localSpellStopped`, `spellCooldownChanged` e resolve o índice `0..3` do diamante via `Spells.loadout()` para `Spells.cast(slot)` e `Spells.cooldowns()`.

4. **Animações Mágicas na HUD com Assets do Hogwarts Legacy (`viccs-ui`):**
   - Atualizados [viccs-ui/ui/hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js) e [viccs-ui/ui/hud/styles.css](../../../../server/resources/viccs-ui/ui/hud/styles.css):
     - Barra de mana com largura fracionária suave (`manaExact`) e fluxo animado `.hud-stat-row.draining` enquanto há dreno ativo;
     - Aura arcana giratória (`.hud-spell-active-aura`) e selo `-X/s` nos slots ativos;
     - Varredura radial a 60fps via `requestAnimationFrame` + `conic-gradient` (`.hud-spell-cd-sweep`), cronômetro regressivo (`.hud-spell-cd-timer`), barra inferior (`.hud-spell-cd-bar`), destaque `.no-mana` e clarão `.cd-ready-burst` ao concluir a recarga, usando os ícones oficiais de feitiços em `fw://resources/viccs-ui/ui/assets/hl/spells/*.png`.

## Verificação de Integridade do Pacote

- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** `134/134` aprovados (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `355` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local; segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `12.892.752` bytes · `355` entradas POSIX (`/`, `0` caminhos inválidos, CRC válido) · SHA-256 `486ef455ec14e1e59fe42bba3534692b5e54729bab9547a0b94241a733f2b41b`

## Passos de Deploy na VPS

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS (`45.146.81.41`).
2. Extraia o `server.zip` de `.agent/vps/updates/1.62.1.0.0.5q` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (mantenha intactos seus arquivos secretos locais `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Confira se o novo arquivo [server/data/viccs-spells-balance.json](../../../../server/data/viccs-spells-balance.json) está presente em `server/data/` na VPS — edite os valores lá sempre que quiser ajustar custos, dreno, cooldown ou dano do servidor sem mexer no código.
4. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Logue com personagem **Sem Casa** (`Teste E` ou novo): o coat marrom padrão **não** deve aparecer sobre as vestes iniciais, e nenhum erro `GEAR_SLOT_EMPTY` ou `hmp-loot` deve constar no log de boot;
   - Ative o **Lumos**: a barra de mana entra em pulso de dreno suave, o slot exibe aura arcana + `-2.5/s` e a regeneração pausa; ao apagar o **Lumos** (ou deixar a mana acabar), o slot inicia a contagem regressiva de `4s` com varredura radial na HUD.

