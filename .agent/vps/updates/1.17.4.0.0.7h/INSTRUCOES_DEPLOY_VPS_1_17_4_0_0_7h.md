# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7h`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`627` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências e `0` arquivos secretos de banco/webhooks incluídos).

- **Arquivo ZIP:** `server.zip` (`15.781.900` bytes)
- **SHA-256 (`server.zip`):** `a37a5385e2c473c26ddc54488af688aacfa6b96f6c956f8164fa8c863c9aaf42`
- **Suíte de testes automatizados validada após todas as edições:** `200 / 200` aprovados (`0` falhas, `0` ignorados).

## Correções da `1.17.4.0.0.7h` (inclui toda a base `1.17.4.0.0.7g`)

1. **Consumo de itens e correção de `consumeFx` (`viccs-ui` + `viccs-needs`):**
   - Corrigido [`viccs-ui/client/main.js`](../../../server/resources/viccs-ui/client/main.js#L3980-L3986): `viccs:inventory:consumeFx` chamava `safeParse(raw)` inexistente (`ReferenceError: safeParse is not defined` registrado 6 vezes em [`logs/41/ArcaneMP.log`](../../../server/.agent/logs/41/ArcaneMP.log#L95331-L95355)); trocado para `parseJsonSafe(raw, {})` e reforçado `playClientSfx` com pré-carregamento via `Audio.bankFor`/`Audio.loadBank` e nova tentativa automática em `420 ms`.
   - Em [`viccs-needs/server/main.js`](../../../server/resources/viccs-needs/server/main.js#L176-L195), adicionado listener de `resourceStart` para `'hmp-inventory'` garantindo re-registro automático dos 6 consumíveis (`cauldron_cake`, `chocolate_frog`, `cornish_pasty`, `pumpkin_juice`, `butterbeer`, `spring_water_flask`) caso `hmp-inventory` reinicie.
   - Em [`viccs-ui/ui/inventory/app.js`](../../../server/resources/viccs-ui/ui/inventory/app.js#L358-L410), adicionado rollback limpo via `clearPendingConsumeState()` no evento `actionError`, evitando que falhas deixem o slot apagado (`.is-consuming`) ou apaguem a seleção e o botão `Usar / Consumir`.

2. **Bloqueio da tecla `I` no menu nativo do Hogwarts Legacy (`viccs-ui`):**
   - Em [`viccs-ui/client/main.js`](../../../server/resources/viccs-ui/client/main.js#L1905-L1915), adicionado `setInventoryKeySwallowed(swallow)` (`Game.setKeySwallowed('i', next)`) ativado em `setNativePauseSuppressed(true)` e liberado apenas no Modo Menu Nativo (`F10` Staff) e em `resourceStop`.
   - Impede que pressionar `I` abra o Field Guide / tela nativa `Equipamento` por baixo da `Mochila Arcanum` (`[MenuGate] ESC refused: PauseMenu=true`), evitando dessincronização dos controles e interrupção de fluxo/NPCs.

3. **Restauração dos SFX de Comércio e Diálogos (`viccs-builder` + `hmp-audio`):**
   - Declarada dependência formal `hmp-audio` (`0.12.0`) em [`viccs-builder/package.json`](../../../server/resources/viccs-builder/package.json#L40).
   - Em [`viccs-builder/server/shops.js`](../../../server/resources/viccs-builder/server/shops.js#L283) e [`viccs-builder/server/main.js`](../../../server/resources/viccs-builder/server/main.js#L167), ativado `preferServerAudio: true` em `dispatchWorldAudioFx`.
   - Em [`viccs-builder/shared/validation.js`](../../../server/resources/viccs-builder/shared/validation.js#L153-L185), removido `opts.bank` redundante no servidor (evitando conflito de ownership em `hmp-audio`) e adicionado fallback para `viccsUiApi.audioCue` antes de emitir para o cliente; em [`viccs-builder/client/shop-view.js`](../../../server/resources/viccs-builder/client/shop-view.js#L259-L295), reforçado fallback local via `hmp-audio` (`sounds.play`) e `Audio.playSound` sem cancelar cues 2D em sequência rápida.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Pare o processo `ArcaneMPServer` na VPS e confirme que não há outra instância rodando na porta `27016`.
2. Envie `server.zip` para a pasta pai de `server/` na VPS e extraia sobrescrevendo (preservando os 4 arquivos secretos em `server/data/`).
3. Apague `server/.packages/` antes de iniciar se quiser forçar a regeneração imediata dos `.fwpak` atualizados (`viccs-ui`, `viccs-builder`) e certifique-se de manter `viccs-needs` e demais recursos `viccs-*` rodando normalmente.
4. No jogo:
   - Pressione `I` e confirme que apenas a `Mochila Arcanum` abre (sem a tela nativa `Equipamento` por baixo).
   - Selecione e consuma `Bolo de Caldeirão` / `Suco de Abóbora` / `Expansor de Mochila Mágica` confirmando VFX/SFX sem erros.
   - Abra a loja de um NPC, compre e venda itens para confirmar os SFX de abertura, compra e venda.

