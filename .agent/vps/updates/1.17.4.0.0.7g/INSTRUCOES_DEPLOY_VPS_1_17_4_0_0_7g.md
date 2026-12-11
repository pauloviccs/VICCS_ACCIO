# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7g`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`627` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências e `0` arquivos secretos de banco/webhooks incluídos).

- **Arquivo ZIP:** `server.zip` (`15.782.404` bytes)
- **SHA-256 (`server.zip`):** `212d9bf634ae3d1c34d2c4b9cb4495b023d22009c8c2ef86dad5d1457bbe9935`
- **Suíte de testes automatizados validada após todas as edições:** `199 / 199` aprovados em 11 suítes (`0` falhas, `0` ignorados).

## Correções da `1.17.4.0.0.7g` (inclui toda a base `1.17.4.0.0.7f`)

1. **Ativação definitiva do Inventário Grid Tarkov / DayZ ao pressionar `I` (`hmp-inventory` → `viccs-ui`):**
   - Em [`logs/40/ArcaneMP.log`](../../../server/.agent/logs/40/ArcaneMP.log#L93137), o cliente iniciava [`hmp-inventory/dist/client.js`](../../../server/resources/hmp-inventory/dist/client.js) (`18:47:21.453`) antes de o servidor concluir `Player connected` (`18:47:22.493`), fazendo `hmp-inventory:configure` ser perdido e abrindo `DEFAULT_VIEW_URL` legado (`fw://resources/hmp-inventory/dist/index.html`) em vez do Grid Inventory (`fw://resources/viccs-ui/ui/inventory/index.html`).
   - Corrigidos `DEFAULT_VIEW_URL` em [`hmp-inventory/dist/client.js`](../../../server/resources/hmp-inventory/dist/client.js) e `defaults.ui.url` em [`hmp-inventory/dist/server.js`](../../../server/resources/hmp-inventory/dist/server.js) para `fw://resources/viccs-ui/ui/inventory/index.html`, com cache de `lastGridState` até o `ready` da WebView e envio garantido de `configureClient(player)` em `onCharacterLoading` e `ui.open(player)`.

2. **Restauração dos SFX dos NPCs (`viccs-builder` + `hmp-audio` client):**
   - Em [`logs/40/ArcaneMP.log`](../../../server/.agent/logs/40/ArcaneMP.log#L93223-L93227), a chamada server-side em `dispatchWorldAudioFx` disparava carga assíncrona (`loading soundbank 'UI_Menu_AKB'`), falhava o primeiro play e marcava `audioPlayedByServer = true`, silenciando tanto o client [`shop-view.js`](../../../server/resources/viccs-builder/client/shop-view.js) quanto seus retries.
   - Em [`validation.js`](../../../server/resources/viccs-builder/shared/validation.js), `dispatchWorldAudioFx` mantém a resolução server-side de alias/soundbank (`bank`) e delega por padrão (`audioPlayedByServer: false`, com opt-in `preferServerAudio: true`) ao cliente, evitando supressão silenciosa.
   - Em [`shop-view.js`](../../../server/resources/viccs-builder/client/shop-view.js) e [`client/main.js`](../../../server/resources/viccs-builder/client/main.js), cacheado `Imports.get('hmp-audio')` (eliminando 25 imports repetidos), aplicado `Audio.playSound(cleanCue)` direto com fallback posicional + retries (`420 ms` / `950 ms`) e pré-carregamento dos soundbanks curados logo no startup/worldReady para todos os jogadores.

3. **Seletor de Orador (`Speaker`) com lista de NPCs criados (`4. Diálogos & Recompensas`):**
   - Substituído o campo de texto livre `#inp-node-speaker` em [`ui/studio/index.html`](../../../server/resources/viccs-builder/ui/studio/index.html#L431) por `<select id="inp-node-speaker" class="arcane-select">`, populado em [`ui/studio/app.js`](../../../server/resources/viccs-builder/ui/studio/app.js) com `{npc.name}`, `{player.name}` e todos os NPCs criados existentes em `state.npcs` (atualizado dinamicamente ao carregar, salvar ou excluir NPCs).

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Pare o processo `ArcaneMPServer` na VPS e verifique se não restou nenhuma instância na porta `27016`.
2. Envie `server.zip` para a raiz acima de `server/` na VPS e extraia sobrescrevendo (preservando seus 4 arquivos secretos acima em `server/data/`).
3. Remova o cache antigo em `server/.packages/` caso queira forçar o reempacotamento imediato de `hmp-inventory` e `viccs-builder` no boot, e inicie o servidor.
4. Ao entrar no jogo:
   - Pressione `I` e confirme nos logs `Created web view ... (fw://resources/viccs-ui/ui/inventory/index.html)` e a interface Tarkov/DayZ completa.
   - Interaja com um NPC / loja / diálogo / botão `Testar SFX/VFX/Anim` para confirmar os SFX e VFX.

