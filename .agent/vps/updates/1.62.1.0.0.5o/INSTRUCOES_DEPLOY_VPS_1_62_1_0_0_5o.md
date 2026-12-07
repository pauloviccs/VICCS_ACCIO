# Deploy Cumulativo — Versão `1.62.1.0.0.5o`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5o`), entregando as correções identificadas nos logs `logs/19`, ocultação individual de elementos da HUD, persistência real das cores livres `#RRGGBB` no Criador de Personagens (expandida para Cabelo, Olhos, Sobrancelhas e Barba) e o ritual imersivo **"Sair e Fechar o Jogo"** com sentar no chão e continuidade ao retornar.

## Correções e Entregas desta Versão (`1.62.1.0.0.5o`)

1. **Correções de Erros e Avisos dos Logs (`server/.agent/logs/19`):**
   - **`Uncaught ReferenceError: ender is not defined`:** Corrigido erro de digitação `ender();` → `render();` em [hmp-inventory/dist/index.html](../../../../server/resources/hmp-inventory/dist/index.html#L495).
   - **Caminho inválido de partícula Niagara:** Ajustado `/Game/VFX/Niagara/AmbientFX/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local` → `/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local` em [viccs-notifications.json](../../../../server/data/viccs-notifications.json), [viccs-notifications.example.json](../../../../server/data/viccs-notifications.example.json), [viccs-quests/client/main.js](../../../../server/resources/viccs-quests/client/main.js) e [viccs-quests/server/main.js](../../../../server/resources/viccs-quests/server/main.js).
   - **Ícones de blip fora da tabela do jogo:** Substituídos `'shop'` e `'bank'` pelo ícone nativo válido `'UI_T_MiniMap_Waypoint'` em [viccs-quests/server/main.js](../../../../server/resources/viccs-quests/server/main.js).
   - **Manifestos de dependências/exports:** Adicionados `"hmp-interact"` em [viccs-ui/package.json](../../../../server/resources/viccs-ui/package.json), export `"locations"` em [viccs-core/package.json](../../../../server/resources/viccs-core/package.json) e `"hmp-pvp"` em [viccs-admin/package.json](../../../../server/resources/viccs-admin/package.json).

2. **Ocultar / Exibir Elementos no Modo de Edição da HUD (`viccs-ui`):**
   - [viccs-ui/server/service.js](../../../../server/resources/viccs-ui/server/service.js): `normalizeHudLayout` agora preserva `hidden: true` em cada módulo (`compass`, `quests`, `vitals`, `spells`), inclusive sem alteração de coordenadas, salvo por slot em `viccs_hud_layouts.layout_json`.
   - [hud/index.html](../../../../server/resources/viccs-ui/ui/hud/index.html), [hud/styles.css](../../../../server/resources/viccs-ui/ui/hud/styles.css) e [hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js): adicionados botões de visibilidade na barra `#hud-editor-bar` (`#hud-ed-vis-list`) e em cada widget (`.hud-widget-vis-btn`), mantendo prévia translúcida apenas enquanto o editor estiver aberto.

3. **Persistência Real do Seletor `#RRGGBB` + Expansão do Color Wheel (`hmp-characters` + `viccs-characters`):**
   - **Causa raiz:** `Creator.commit()` gravava presets padrão na aparição final e `playerAppearanceChanged` sobrescrevia o `#rrggbb` selecionado; além disso `browColourHex`/`eyeColourHex` não eram repassados e `hmp-characters/dist/server.js` não mesclava `customColors` no look salvo.
   - **Correção:**
     - [hmp-characters/dist/creator.js](../../../../server/resources/hmp-characters/dist/creator.js) e [creator.html](../../../../server/resources/hmp-characters/dist/creator.html): roda de cores HSV + `#RRGGBB` expandida para **Cabelo** (`hairColour`), **Olhos** (`eyeColour`), **Sobrancelhas** (`browColour`) e **Barba** (`facialHairColor`), com botão **"Cabelo"** (`"hair"`) para sincronizar sobrancelha/barba com o cabelo e envio explícito de `customColors` na confirmação.
     - [hmp-characters/dist/client.js](../../../../server/resources/hmp-characters/dist/client.js): expõe capacidades `browColourHex`/`eyeColourHex`, registra handlers dedicados e reaplica `reapplyActiveCustomColors()` após updates de vestimenta e antes de `Creator.commit()`.
     - [hmp-characters/dist/server.js](../../../../server/resources/hmp-characters/dist/server.js): extrai `hexColourOf`, salva `customColors`, aplica `mergeCustomColorsIntoLook` em `onAppearanceChanged` antes de persistir `"look"` e reaplica `applyLook` se necessário.
     - [viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js): `syncPlayerGearAndLookSnapshot` preserva `#rrggbb` e `"hair"` nos metadados ao sincronizar trocas de roupa/capuz.

4. **Ritual Mágico "Sair e Fechar o Jogo" & Continuidade Sentada ao Retornar (`viccs-ui`):**
   - **Configuração central:** Novo bloco `logout` em [viccs-ui/config/default.json](../../../../server/resources/viccs-ui/config/default.json), [viccs-ui.json](../../../../server/data/viccs-ui.json) e [viccs-ui.example.json](../../../../server/data/viccs-ui.example.json) (padrão `countdownSeconds: 10`, `moveCancelDistanceCm: 35`, VFX Niagara, eventos Wwise e animações masculina/feminina de sentar e levantar no chão).
   - **Overlay CEF diegético:** Criada interface [ui/logout/index.html](../../../../server/resources/viccs-ui/ui/logout/index.html), [styles.css](../../../../server/resources/viccs-ui/ui/logout/styles.css) e [app.js](../../../../server/resources/viccs-ui/ui/logout/app.js) com sigilo arcano giratório e contagem regressiva sem quebrar a imersão.
   - **Ciclo completo & relog:** Em [viccs-ui/server/main.js](../../../../server/resources/viccs-ui/server/main.js) e [viccs-ui/client/main.js](../../../../server/resources/viccs-ui/client/main.js), o jogador senta no chão com VFX/SFX, cancela automaticamente se andar/`WASD`/`Space`/`Esc`, fecha via `Game._settingsMenuSend('app:quit', null)` (com salvamento + desconexão fallback) e, ao retornar, nasce **sentado com HUD e minimapa nativo ocultos**, executa a animação de levantar e só então devolve controles com fade-in suave da HUD.
   - **Documentação:** Atualizado [GUIA_COMPLETO_CONFIGS_E_COMANDOS.md](../../../../.agent/tutorials/GUIA_COMPLETO_CONFIGS_E_COMANDOS.md).

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `13/13` arquivos validados sem erros
- **Validação JSON:** `95/95` arquivos `.json` (`server/data/*.json`, `config/*.json` e `package.json`) válidos
- **Testes automatizados (`node --test server\resources\viccs-*\test\*.test.js`):** `128/128` aprovados (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `352` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local)
- **`server.zip`:** `12.880.326` bytes · `352` entradas POSIX (`/`, `0` caminhos inválidos, CRC válido) · SHA-256 `f0b26a6160ff00adcba45fd525ca8e750e62ae7b95d87ed8268ae5d3c19d7310`

## Passos de Deploy na VPS

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS (`45.146.81.41`).
2. Extraia o `server.zip` de `.agent/vps/updates/1.62.1.0.0.5o` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (mantenha intactos apenas seus arquivos secretos locais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`).
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Crie um personagem escolhendo uma cor livre na **Color Wheel** (Cabelo, Olhos, Sobrancelhas ou Barba) e finalize: a cor `#RRGGBB` escolhida deve permanecer exatamente igual após o spawn e nos próximos logins;
   - Abra o Livro (`Esc`) → **Sistema** → **Editar Posição & Visibilidade da HUD**: clique nos ícones/pílulas de visibilidade para ocultar qualquer elemento (ex.: bússola ou missão), salve no slot e confirme que o elemento permanece oculto;
   - No mesmo menu **Sistema**, clique em **Sair e Fechar o Jogo**: confirme o círculo mágico de `10s`, a animação de sentar no chão, o cancelamento ao andar e, ao completar o timer e relogar no servidor, confirme que o personagem retorna sentado no chão com a HUD oculta, levanta e revela a HUD em fade-in;
   - Verifique também se os erros dos logs `logs/19` (inventário `render()`, partícula `DustMotes`, blips do Beco Diagonal e avisos de `package.json`) não se repetem.

