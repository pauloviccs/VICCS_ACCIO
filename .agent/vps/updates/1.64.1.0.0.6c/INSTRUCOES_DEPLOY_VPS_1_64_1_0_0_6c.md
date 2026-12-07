# Deploy Cumulativo — Versão `1.64.1.0.0.6c`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6c` para **ArcaneMP `1.64.1`**) e corrige três problemas críticos reportados na HUD: o **loop infinito na animação de cooldown (ex.: `Lumos`)**, a **HUD permanecendo sobreposta ao Mapa Nativo (`M`)** e a **aparência super saturada de câmera superior no minimapa**, substituída por **estilo cartográfico ilustrado de Hogwarts Legacy**.

## Correções e Entregas desta Versão (`1.64.1.0.0.6c`)

1. **Fim do Loop Infinito de Cooldown na HUD (`viccs-ui` + `viccs-spells`):**
   - **Causa raiz:** O poller da HUD em [viccs-ui/client/main.js](../../../../server/resources/viccs-ui/client/main.js) reenviava a cada `180ms` o cache `hudSpells` ainda com `{ cooldownRemainingMs: 4000, cooldownEndsAt }`, pois [viccs-spells/server/main.js](../../../../server/resources/viccs-spells/server/main.js) não emitia refresh automático ao término da recarga. Assim que `cooldownEndsAt <= Date.now()`, [viccs-ui/ui/hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js) caía no fallback `now + remMs`, reiniciando o cooldown de `4.0s` infinitamente. Em paralelo, `syncHudWithNativeCooldowns()` em [viccs-spells/client/main.js](../../../../server/resources/viccs-spells/client/main.js) preservava `cooldownRemainingMs` expirados no cache do cliente.
   - **Correção:**
     - [viccs-ui/ui/hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js) passa a registrar timestamps concluídos em `slotCompletedCooldownEnds` / `slotCompletedLegacyKey`, nunca recria cooldown para `cooldownEndsAt <= now`, dispara `.cd-ready-burst` apenas uma vez e encerra o loop `requestAnimationFrame` retornando o slot ao estado ocioso padrão até o próximo uso;
     - [viccs-ui/client/main.js](../../../../server/resources/viccs-ui/client/main.js) adiciona `sanitizeHudSpells()` em `pushHudUpdate()` para zerar `cooldownEndsAt`, `cooldownRemainingMs` e `onCooldown` assim que expirarem;
     - [viccs-spells/server/main.js](../../../../server/resources/viccs-spells/server/main.js) agenda `scheduleCooldownExpirySync()` ao registrar recarga (`executeSpellActivation` / `deactivateToggleSpell`) para limpar `cooldownsUntil` e reemitir `viccs:spells:state` limpo no fim do tempo;
     - [viccs-spells/client/main.js](../../../../server/resources/viccs-spells/client/main.js) limpa slots cujo `cooldownEndsAt <= now` em `syncHudWithNativeCooldowns()`.

2. **HUD Totalmente Oculta ao Abrir o Mapa (`M`) (`viccs-ui`):**
   - **Causa raiz:** Ao pressionar `M`, `tryOpenNativeWorldMap()` em [viccs-ui/client/main.js](../../../../server/resources/viccs-ui/client/main.js) zerava `nativeMapOpenGraceUntil = 0` e reexibia a HUD após apenas `300ms` (`140ms + 160ms`), antes da transição `Open Field Guide` do Hogwarts Legacy concluir (observada nos logs levando ~`1.0s–1.95s`). Além disso, `pushHudUpdate()` só chamava `Web.hideView(hudView)` quando `hudVisible` local estava `true`, sem verificar `Web.isViewVisible(hudView)` nem cruzar o estado de minimapa oculto durante sessão de mapa.
   - **Correção:**
     - `tryOpenNativeWorldMap()` estende a janela de abertura segura (`nativeMapOpenGraceUntil = Date.now() + 2600`), sem abortar em `300ms` durante transição (abortando cedo apenas em recusas explícitas como `dungeon`, `held` ou `no-ui-manager`);
     - `startNativeMenuWatcher()` confirma a abertura (`nativeMapConfirmedOpen`), zera a carência após confirmar para restaurar a HUD imediatamente (<`50ms`) assim que o jogador fechar o mapa, e cruza `Game._mapState()`, `Game._menuPagesState()`, `Game.menuPageState('map')` e `Minimap.state()?.map === 'none'` durante sessão ativa iniciada em `M`;
     - `hideHudViewNow()` / `isHudViewCurrentlyVisible()` e o guard `data.visible === false` em [viccs-ui/ui/hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js) impedem que qualquer evento tardio reexiba a HUD sobre o mapa.

3. **Minimapa Cartográfico Ilustrado Estilo Hogwarts Legacy (`viccs-ui`):**
   - **Pesquisa técnica ArcaneMP `1.64.1`:** A API `Minimap.state()` / `minimapChanged` expõe apenas metadados (`map`, `floor`, `tile` ex. `UI_T_MapMini_Hogwarts_Level_01_D`), sem expor bytes das texturas Unreal para o CEF (`Web` aceita apenas `fw://`). Ativar `useNativeMinimap: true` (`Hud.showGroup('minimap')`) sobreporia o canto inferior esquerdo já ocupado pelo conjunto `#hud-minimap` + `#hud-vitals` e pelo Editor de HUD. Já `MapCapture.capture()` gera uma captura ortográfica superior, que antes ficava estourada e laranja neon pelos filtros `brightness(1.42..2.25) saturate(1.08)`.
   - **Correção:**
     - Adicionada opção configurável `hud.minimapStyle` (`"illustrated"` padrão, ou `"raw"`) em [viccs-ui/config/default.json](../../../../server/resources/viccs-ui/config/default.json), [server/data/viccs-ui.json](../../../../server/data/viccs-ui.json) e [viccs-ui/server/service.js](../../../../server/resources/viccs-ui/server/service.js);
     - Adicionado o `<canvas id="hud-minimap-art">` em [viccs-ui/ui/hud/index.html](../../../../server/resources/viccs-ui/ui/hud/index.html) e estilos cartográficos em [viccs-ui/ui/hud/styles.css](../../../../server/resources/viccs-ui/ui/hud/styles.css) (removendo `saturate(1.08)` e o ganho de brilho neon);
     - `renderIllustratedMinimap()` em [viccs-ui/ui/hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js) processa cada nova captura de `MapCapture` para uma paleta cartográfica de ardósia noturna e pergaminho antigo do *Field Guide*, suprime picos de luz/fogo neon, aplica degraus pictóricos e detecção de contornos arquitetônicos Sobel em tinta escura + retículo e vinheta cartográfica discreta, preservando 100% da interface e do layout da HUD.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** Todos os arquivos `.js` de `viccs-ui` e `viccs-spells` validados sem erros
- **Validação JSON (`python -m json.tool`):** Configs alteradas (`server/resources/viccs-ui/config/default.json`, `server/data/viccs-ui.json`) válidas
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`142/142` aprovados** (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `355` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local; segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `12.917.071` bytes · `355` entradas POSIX (`/`, CRC válido) · SHA-256 `2c53458983e334487b66f427c9863c79d4e304a04c6a49c0eb3a4b8f1d85e9bc`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia o `server.zip` de `.agent/vps/updates/1.64.1.0.0.6c` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (mantenha intactos seus segredos locais `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Conjure e apague **Lumos**: após a recarga de `4.0s` terminar, o flash de conclusão dispara uma vez e o ícone retorna ao estado normal sem entrar em loop;
   - Pressione **`M`**: toda a HUD do servidor some imediatamente durante a transição e enquanto o mapa de Hogwarts/Mundo estiver aberto, reaparecendo ao fechar;
   - Observe o **minimapa** no canto inferior esquerdo: tons suaves de pergaminho/ardósia ilustrados com contornos arquitetônicos no estilo Hogwarts Legacy, sem estouro laranja/neon, mantendo intacto o layout com vitais, bússola e barra de magias.

