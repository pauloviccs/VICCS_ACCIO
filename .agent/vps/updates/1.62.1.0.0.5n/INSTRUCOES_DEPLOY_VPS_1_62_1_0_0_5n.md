# Deploy Cumulativo — Versão `1.62.1.0.0.5n`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5n`), entregando os **5 fine-tunings da Fase 2** e a documentação completa de configurações e comandos.

## Correções e Entregas desta Versão (`1.62.1.0.0.5n`)

1. **Persistência Exata das Roupas no Relog** (`viccs-characters` + `viccs-ui`):
   - **Causa raiz:** `hmp-characters` reaplicava `player.setLook(look)` com as roupas antigas da criação e o servidor não salvava/reconciliava os 6 slots equipados (`Outfit`, `Back`, `Head`, `Neck`, `Hand`, `Face`) entre trocas de roupa, `hmp:character:unloading`, desconexão e `hmp:spawn:complete` — além do onboarding poder reaplicar vestes escolares sobre um personagem já vestido.
   - **Correção:**
     - [service.js](../../../../server/resources/viccs-characters/server/service.js): adicionados `GEAR_SLOTS`, `extractSlotItemEntry`, `inferGearSlotFromRow`, `buildGearSnapshotFromState` e `planGearRestorePatch` (incluindo limpeza explícita com `null` dos slots que estavam vazios ao deslogar, impedindo sobreposição de peças padrão do ArcaneMP).
     - [handlers.js](../../../../server/resources/viccs-characters/server/handlers.js): adicionados `syncPlayerGearAndLookSnapshot` e `restoreSavedCharacterGearOnSpawn`, hooks em `hmp:character:unloading`, `playerInventoryUpdated`, `playerInventoryChanged`, `playerAppearanceChanged` e `playerDisconnect`, além de pular `applyHouseRobesForPlayer` quando `gearRestore.hasSavedGear` é verdadeiro.
     - [viccs-characters/server/main.js](../../../../server/resources/viccs-characters/server/main.js) e [viccs-ui/server/main.js](../../../../server/resources/viccs-ui/server/main.js): após `player.gear.apply(...)` no menu de equipamentos, persiste imediatamente via `hmp-inventory` (`native.save`) e sincroniza `syncGearSnapshot`.

2. **Silenciar Apenas Falas Verbais dos Feitiços (Mantendo VFX e SFX Mágicos)** (`hmp-audio` + `viccs-spells`):
   - [hmp-audio.json](../../../../server/data/hmp-audio.json): configurado `"dialogue": { "player": "nonverbal", "players": "nonverbal" }`.
   - [viccs-spells/config/default.json](../../../../server/resources/viccs-spells/config/default.json) e [viccs-spells/server/main.js](../../../../server/resources/viccs-spells/server/main.js): adicionado `dialoguePolicy` e `applySpellDialoguePolicy()` aplicando `hmp-audio.dialogue.set` / `Audio.setDialoguePolicy` (`'nonverbal'` para `player` e `players`) para remover apenas as vozes dizendo nomes de feitiços ("Lumos", etc.), preservando grunhidos/esforço não verbais e todos os efeitos sonoros dos feitiços.

3. **Correção do Seletor `#HEX` em Branco no Criador de Personagens** (`hmp-characters`):
   - **Causa raiz:** `<input type="color">` nativo abre um popup de sistema operacional em branco no CEF offscreen do ArcaneMP.
   - **Correção:** [creator.html](../../../../server/resources/hmp-characters/dist/creator.html) e [creator.js](../../../../server/resources/hmp-characters/dist/creator.js) substituíram o input nativo por uma **roda de cores HSV customizada em DOM/Canvas** (`#hex-wheel-popover`), com controle de brilho, prévia em tempo real e campo `#RRGGBB` inline, mantendo a compatibilidade com testes Node (`typeof document === 'undefined'`).

4. **Proteção do Minimapa contra Clarões de Feitiços + Opção do Minimapa Nativo** (`viccs-ui`):
   - **Causa raiz:** `MapCapture.capture` capturava o terreno de cima justamente durante os flashes verdes/brancos das partículas dos feitiços no mapa. O widget circular nativo (`Minimap` UMG) do Hogwarts Legacy é fixo na camada nativa e não pode ser embutido dentro de um frame CSS quadrado arrastável, mas pode ser alternado por configuração.
   - **Correção:**
     - [viccs-ui/config/default.json](../../../../server/resources/viccs-ui/config/default.json), [viccs-ui.json](../../../../server/data/viccs-ui.json), [viccs-ui.example.json](../../../../server/data/viccs-ui.example.json) e [viccs-ui/server/service.js](../../../../server/resources/viccs-ui/server/service.js): adicionados `minimapSpellSuppressMs` (`2800`) e `useNativeMinimap` (`false`).
     - [viccs-ui/client/main.js](../../../../server/resources/viccs-ui/client/main.js): suprime novas capturas e ignora `mapCaptured` dentro da janela de conjuração (`localSpellCast`, `spellCast`, `localSpellStopped`); se `useNativeMinimap: true`, mantém o grupo nativo `'minimap'` visível.
     - [viccs-ui/ui/hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js): `validateAndApplyMinimapImage` analisa uma grade `24x24` para descartar quadros saturados por clarões/bloom de magia, mantendo `lastCleanMinimapUri` estável no radar.

5. **Tutorial Completo de Configurações, Comandos e Atalhos**:
   - Criado [GUIA_COMPLETO_CONFIGS_E_COMANDOS.md](../../../../.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md) documentando todos os arquivos de `server/data/` e `config/default.json`, comandos `/` de jogadores e Staff, e atalhos de teclado.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `9/9` arquivos editados validados sem erros
- **Validação JSON:** `56/56` arquivos `.json` (`server/data/*.json` e `viccs-*/config/default.json`) válidos
- **Testes automatizados (`node --test server\resources\viccs-*\test\*.test.js`):** `125/125` aprovados (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `349` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local)
- **`server.zip`:** `12.868.037` bytes · `349` entradas POSIX (`/`, `0` caminhos inválidos) · SHA-256 `26bf374b305624dbbae9f0dc8050a7e683754de3eb028516dbc4183823f71d0c`

## Passos de Deploy na VPS

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS (`45.146.81.41`).
2. Extraia o `server.zip` de `.agent/vps/updates/1.62.1.0.0.5n` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (mantenha intactos apenas seus arquivos secretos locais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`).
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Vista uma combinação customizada de roupas, deslogue e reentre: as roupas devem voltar exatamente como estavam;
   - Conjure `Lumos` e outros feitiços: o efeito sonoro mágico toca normalmente, sem o personagem falar o nome do feitiço, e o minimapa não fica verde/branco;
   - Abra o Criador de Personagens e clique no seletor `#HEX`: a roda de cores abre normalmente sobre fundo escuro;
   - Se desejar testar o minimapa circular nativo do Hogwarts Legacy, altere `"useNativeMinimap": true` em `server/data/viccs-ui.json` e reinicie o servidor.

