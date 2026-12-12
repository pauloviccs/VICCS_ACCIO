# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7i`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`661` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências e `0` arquivos secretos de banco/webhooks incluídos).

- **Arquivo ZIP:** `server.zip` (`25.276.905` bytes)
- **SHA-256 (`server.zip`):** `458d032e88bd96cd566e61eeba532aee473bb4b810e964ca772a8005cbb0f2f4`
- **Suíte de testes automatizados validada após todas as edições:** `203 / 203` aprovados (`0` falhas, `0` ignorados).

## Correções da `1.17.4.0.0.7i` (inclui toda a base `1.17.4.0.0.7h`)

1. **Espaço para levantar e desprender de animações (`viccs-ui` + `hmp-emotes`):**
   - Corrigido [`viccs-ui/client/main.js`](../../../server/resources/viccs-ui/client/main.js): `isSeatingStandBlockedByUi()` deixou de consultar `Chat.isUIVisible()` (que retorna `true` permanentemente no ArcaneMP FW) e passou a verificar apenas `Chat.isInputActive()`/`isTyping()`/`isOpen()`, além de `localNoclipHidden` e modais ativos; `finishStand()` também executa `LocalPlayer.finishActivity?.()` e `Events.emit('hmp-emotes:stop', '{}')`.
   - Em [`hmp-emotes/dist/client.js`](../../../server/resources/hmp-emotes/dist/client.js), adicionado rastreamento de `activeEmoteSession` / `activeActivitySession` com atalho `emote-detach-space` (`space`) e monitor leve para desprender o jogador de qualquer pose/emote/atividade via Espaço.

2. **Catálogo completo de Coletáveis Default HL no Inventário em Grid (`viccs-ui`):**
   - Criado [`viccs-ui/server/hl-collectibles.js`](../../../server/resources/viccs-ui/server/hl-collectibles.js) com todos os coletáveis de exploração (`demiguise_moon`, `daedalian_key`, `house_token`, `field_guide_page`, `gobstone_set`, `astronomy_chart`, `treasure_map`, `ancient_magic_trace`, `landing_platform_crest`, `merlin_trial_stone`, `conjuration_recipe`, `infamous_foe_trophy`, `wand_handle_collectible`), ervas/plantas, restos de criaturas e subprodutos de feras mágicas (`40+` itens), tamanhos `W×H`, pesos e `33` novos ícones raster (`.jpg`/`.png`) em `ui/assets/hl/collectibles/`.
   - Adicionada categoria `Colecionáveis` e suporte a wildcards `*texto*` em [`viccs-ui/ui/inventory/grid-engine.js`](../../../server/resources/viccs-ui/ui/inventory/grid-engine.js), [`viccs-ui/config/inventory-grid.default.json`](../../../server/resources/viccs-ui/config/inventory-grid.default.json), [`viccs-ui/server/inventory-grid-service.js`](../../../server/resources/viccs-ui/server/inventory-grid-service.js), [`viccs-ui/server/main.js`](../../../server/resources/viccs-ui/server/main.js) e [`viccs-ui/ui/inventory/app.js`](../../../server/resources/viccs-ui/ui/inventory/app.js).

3. **Criador de NPCs (`viccs-builder`) — Visibilidade em Interiores e Catálogo Completo:**
   - Em [`viccs-builder/server/npcs.js`](../../../server/resources/viccs-builder/server/npcs.js), adicionados `needsVirtualWorldPlacement()` e `applyHandleVirtualWorld()` para aplicar `virtualWorld` e `map` (`Sil_LondonDungeon_DungeonMap` etc.) em `Character.create` (`human`), `Beast.create` (`beast`) e `hmpNpcsApi.setVirtualWorld` (`archetype`), corrigindo NPCs invisíveis dentro de Gringotes e interiores.
   - Em [`viccs-builder/shared/constants.js`](../../../server/resources/viccs-builder/shared/constants.js), [`viccs-builder/shared/validation.js`](../../../server/resources/viccs-builder/shared/validation.js) e [`viccs-builder/ui/studio/app.js`](../../../server/resources/viccs-builder/ui/studio/app.js), incluído `Sil_LondonDungeon_DungeonMap` em `MAP_OPTIONS`, expandido catálogo de NPCs nomeados e figurantes (`T1`–`T4` e `Generic*`) + consulta dinâmica via `readDynamicApiCatalog()`, e corrigida inicialização/sync de coordenadas/mapa via `state.scope` e busca sem acento.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Pare o processo `ArcaneMPServer` na VPS e confirme que não há outra instância rodando na porta `27016`.
2. Envie `server.zip` para a pasta pai de `server/` na VPS e extraia sobrescrevendo (`unzip -o server.zip`, preservando os 4 arquivos secretos em `server/data/`).
3. Apague `server/.packages/` antes de iniciar para forçar a regeneração imediata dos `.fwpak` atualizados (`viccs-ui`, `viccs-builder`, `hmp-emotes`).
4. No jogo:
   - Sente em um banco ou deite em uma cama via Olho Mágico (`Alt + F`) e pressione `Espaço` para confirmar o levantamento imediato; teste também um emote de `/e` e saia com `Espaço`.
   - Abra o inventário (`I`), confirme a aba **Colecionáveis** e seus tamanhos/ícones na grid.
   - Entre em Gringotts (`Sil_LondonDungeon_DungeonMap`), crie/salve um NPC (ex.: `Lodgok` ou `Scrope`) e confirme o modelo 3D visível no local e a lista expandida no Studio.

