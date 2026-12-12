# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7k`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`661` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências, `0` entradas com barra invertida `\` e `0` arquivos secretos de banco/webhooks incluídos).

- **Arquivo ZIP:** `server.zip` (`25.283.910` bytes)
- **SHA-256 (`server.zip`):** `9e36860a8e896a4b457476dadf73eed4e5337581b76ba1c896e547819135a842`
- **Suíte de testes automatizados validada após todas as edições:** `207 / 207` aprovados em `11` arquivos `.test.js` (`0` falhas, `0` ignorados) + `node --check` em todos os arquivos JS modificados.

## Correções e Melhorias da `1.17.4.0.0.7k` (cumulativa com `1.17.4.0.0.7j`)

1. **Bloqueio do atalho nativo `T` (painel de feitiços HL) — [`viccs-ui/client/main.js`](../../../server/resources/viccs-ui/client/main.js):**
   - Adicionado `Game.setKeySwallowed('t', ...)` + `Game.setActionScreenEnabled(false)` sincronizados com `setNativePauseSuppressed`, impedindo que a tecla `T` abra o painel nativo de magias enquanto o modo nativo (`F10`) estiver desativado (e restaurando no `resourceStop` ou quando o Staff libera o modo nativo pelo `F10`).

2. **Comportamentos e lojas de `server/data/viccs-locations.json` no Criador de NPCs — [`viccs-quests`](../../../server/resources/viccs-quests/server/main.js), [`viccs-builder`](../../../server/resources/viccs-builder/server/main.js):**
   - `applyCentralLocationsToQuestConfig` em `viccs-quests/server/service.js` agora trata `viccs-locations.json` (`diagonShops`) como fonte autoritativa, removendo lojas deletadas e mantendo apenas as ativas (`ollivanders_diagon`).
   - Exportado `listLocationInteractions()` e `triggerLocationInteraction(player, interactionId, opts)` (`ollivanders_stage`, `gringotts_counter` com âncora customizada, `portkey_hogsmeade`, `letter_intro`, `terms_modal` e `shop:<id>` ativo).
   - No Studio do Builder (`ui/studio/index.html`, `ui/studio/app.js`, `server/catalogs.js`, `server/main.js`), adicionado o modo `location_behavior` e o seletor **"Experiência / Interação de Localização (viccs-locations.json)"**, permitindo vincular toda a experiência do Olivaras, Gringotts, Chave de Portal e lojas ativas diretamente a qualquer NPC criado.

3. **Props invisíveis no Build Mode — [`viccs-builder`](../../../server/resources/viccs-builder/server/props.js), [`viccs-builder-catalog.json`](../../../server/data/viccs-builder-catalog.json):**
   - Removidos 2 sockets de câmera sem geometria (`_ConvSocket_L`) do catálogo (`410` itens restantes), movido `sm_brr_racering_01` para `Quadribol & Troféus`, e marcados assets de subníveis de Hogwarts (`renderRisk: 'sublevel'`) e Blueprints (`renderRisk: 'blueprint'`).
   - `props.js` removeu chave não suportada `areaId` de `WorldObject.create`, propagou `virtualWorld` / `map` + `setVirtualWorld(...)`, garantiu escala mínima `>= 0.1` e validou riscos no `probeModel`.
   - Cliente (`viccs-builder/client/main.js`) ganhou `schedulePropVisibilityCheck` usando `World.lineTrace` após o spawn e o Studio passou a ordenar itens `"Pronto"` antes de `"Subnível HL"` / `"Blueprint"`.

4. **Altura e alcance das nametags de NPCs — [`viccs-ui`](../../../server/resources/viccs-ui/client/main.js):**
   - Altura ajustada a partir do centro da cápsula (`position.z` do ator): `104 * s` para humanos padrão, `72 * s` para goblins/elfos (`NPC_TAG_SHORT_HUMANOIDS`) e offsets recalibrados para animais.
   - Alcance máximo reduzido de `1800 cm` para `800 cm` (com atenuação gradual de opacidade a partir de `440 cm`), oclusão a partir de `115 cm` e transição suave de opacidade no CSS (`hud/styles.css`).

5. **Transição suave entre animações de NPCs e correção do clipe pulado — [`viccs-builder/server/npcs.js`](../../../server/resources/viccs-builder/server/npcs.js), [`shared/constants.js`](../../../server/resources/viccs-builder/shared/constants.js):**
   - Corrigida condição de corrida no spawn (`rt.nextAnimAt` respeitando a duração do 1º clipe + timers `[350, 950]`ms verificando `animIndex === 0` e ausência de fila de transição) que fazia o 2º clipe ser sobrescrito de volta ao 1º.
   - Adicionado `buildSmoothTransitionChain` usando clipes oficiais verificados de `PoseGroups/*/Transitions/*` e ponte neutra `HndsDown` entre poses opostas, controlado pela opção **"Transição Suave"** (`smoothTransitions`, ativa por padrão) e controles `-1s` / `+1s` por clipe no Studio.

6. **Correção do travamento total de controles após teleporte da Chave de Portal para Hogsmeade — [`hmp-inventory`](../../../server/resources/hmp-inventory/dist/client.js), [`viccs-quests`](../../../server/resources/viccs-quests/server/main.js):**
   - Causa raiz confirmada em [`server/.agent/logs/44/ArcaneMP.log`](../../../server/.agent/logs/44/ArcaneMP.log): (a) `hmp-inventory` não chamava `Web.focusView(view, false)` em `hide()` e permanecia aberto com foco/controles presos durante o `LoadMap`; (b) `handlePortkeyUse` enviava `ViccsUi.fade` com polaridade invertida (`'out'` antes e `'in'` depois, deixando a cortina preta travada por cima da tela no carregamento) e disparava banner/recompensa `900 ms` após a chamada antes mesmo de concluir a viagem.
   - Agora `handlePortkeyUse` fecha o inventário (`hmp-inventory:close`), aplica `fade('in')` ao iniciar viagem e aguarda `playerMapTravelComplete` em `Overland` (`finalizeHogsmeadeArrival` com fallback de segurança) para liberar o `fade('out')`, banner e entrega da vassoura. Cliente de quests e inventário também limpam modais, foco CEF e `keyLease` em `worldReady`, `loadingFinished` e `playerMapTravelComplete`.

7. **Degradê suave no banner de Quest Concluída — [`viccs-quests/ui/banner/styles.css`](../../../server/resources/viccs-quests/ui/banner/styles.css):**
   - Substituído o gradiente cortado nas bordas da `.banner-box` por `radial-gradient(closest-side at 50% 50%, ...)` combinado com `mask-image` / `-webkit-mask-image` desvanecendo gradualmente até transparência total antes das extremidades da caixa.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `tests/`, `node_modules/`, `.agent/`, `.packages/`, arquivos `*.test.js`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Pare o processo `ArcaneMPServer` na VPS e confirme que não há outra instância rodando na porta `27016`.
2. Envie `server.zip` (`25.283.910` bytes, SHA-256 `9e36860a8e896a4b457476dadf73eed4e5337581b76ba1c896e547819135a842`) para a pasta pai de `server/` na VPS e extraia sobrescrevendo (`unzip -o server.zip`, preservando os 4 arquivos secretos em `server/data/`).
3. Apague `server/.packages/` antes de iniciar o servidor para forçar a regeneração do `.fwpak` dos resources atualizados (`viccs-ui`, `viccs-quests`, `viccs-builder`, `hmp-inventory`).
4. Inicie o servidor e valide em jogo: tecla `T` bloqueada, comportamentos de `viccs-locations.json` no Studio -> NPCs, props em Build Mode com selo `Pronto`, nametags ajustadas, transições suaves de NPCs, teleporte para Hogsmeade mantendo controle total e banner de conclusão sem corte seco.

