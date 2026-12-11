# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7f`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`627` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências e `0` arquivos secretos de banco/webhooks incluídos).

- **Arquivo ZIP:** `server.zip` (`15.781.819` bytes)
- **SHA-256 (`server.zip`):** `77b2dc237018b7907f5bc013b9a9b711564833c2a463e3eef97e625cdfad5a4e`
- **Suíte de testes automatizados validada após todas as edições:** `199 / 199` aprovados em 11 suítes (`0` falhas, `0` ignorados).

## Correções e Novidades da `1.17.4.0.0.7f` (inclui toda a base `1.17.4.0.0.7e`)

1. **Inventário Espacial Grid-Based (Escape From Tarkov / DayZ + ACCIO RP):**
   - Novo motor espacial UMD compartilhado ([`viccs-ui/ui/inventory/grid-engine.js`](../../../server/resources/viccs-ui/ui/inventory/grid-engine.js)) e serviço autoritativo ([`viccs-ui/server/inventory-grid-service.js`](../../../server/resources/viccs-ui/server/inventory-grid-service.js)) com persistência SQL incremental (`viccs-ui` migration **`v2`**, tabela `viccs_inventory_layouts`).
   - Cabeçalho com **Nome do Personagem + Casa**, **Peso Usado / Livre (`kg`)** com barra de carga, **Capacidade Espacial**, filtros por **Categoria** e busca em tempo real.
   - Tamanhos espaciais configuráveis (`1×1` poções/sucos, `1×2`/`2×1` garrafas/cartas, `2×2` caldeirões/livros/expansor, `2×3` vestes, `3×1` varinhas, `4×1` vassouras), **Drag & Drop** com ghost verde/vermelho, **Rotação (`R` ou botão)** e botão **✦ Organizar** (*auto-pack largest-first*).
   - Arquivo de balanceamento editável em [`server/data/viccs-inventory.json`](../../../server/data/viccs-inventory.json) + [`viccs-ui/config/inventory-grid.default.json`](../../../server/resources/viccs-ui/config/inventory-grid.default.json).

2. **Consumo Visual em Tempo Real + VFX/SFX Otimizados (`viccs-ui` + `hmp-inventory`):**
   - Ao usar consumíveis (alimentos, poções, cartas ou Expansor), o servidor dispara `viccs:inventory:consumed` + `viccs:inventory:consumeFx` e a NUI executa animação imediata de dissolução arcana com indicador flutuante (`-1` / `Consumido` / `+10 Espaços`), atualização instantânea da quantidade e SFX/VFX otimizados no mundo.

3. **Expansor de Mochila Mágica (`magic_bag_expander`):**
   - Novo item com arte estilo Hogwarts Legacy ([`magic-bag-expander.png`](../../../server/resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png)) registrado em `hmp-inventory` e incluído nas listas da aba **Create a Shop** do `/builder` (`F4`).
   - Ao consumir no inventário, expande permanentemente **+1 linha (`+10 células`)** e **+10 kg de capacidade** (de `10×5` até `10×10`), com rolagem interna sem quebrar layout ou modais.

4. **Correção do Loop Eterno de "Borbulhar" (`Nurturing_Brewing_CompleteBrewing_Play`) e Falas/SFX/Animações de NPC (`logs/38` + vídeo `L8Ur9ZyXQNw`):**
   - Identificado em [`logs/38/ArcaneMP.log`](../../../server/.agent/logs/38/ArcaneMP.log) (`16:49:11.100`) e na análise acústica do vídeo que `Nurturing_Brewing_CompleteBrewing_Play` (`Nurturing_Brewing_AKB`) era disparado sem terminador na abertura do inventário/notificação `success` e permanecia em loop contínuo ao ar livre em Hogsmeade. Blindado em `viccs-notifications.json`, `hmp-ui/dist/*`, [`hmp-audio/dist/{client,server}.js`](../../../server/resources/hmp-audio/dist/client.js) (remap no `createCatalog().resolve()`), `viccs-builder`, `viccs-ui` e `viccs-spells` para eventos one-shot seguros (`fgb_magic_item_pickup_Play` / `COM_38_Chest_Appearing_Stinger`) com `Audio.stopSound`.
   - Substituídos clipes quebrados/ausentes que geravam `Asset load failed` em NPCs (`Hu_AM_CONV_Ronen_Greet_v01_anm` em `TimothyTeasdale`, `HU_YM_CONV_Sit_HndsLap_Idle_anm` em `idle_sit_bench`, além do fallback em [`shops.js`](../../../server/resources/viccs-builder/server/shops.js) e VFX `/AmbientFX/VFX_NS_DustMotes_Local`) por clipes/VFX verificados (`Hu_Cart_Bench_Idle_Cntr_anm`, `Fig_STN_STND_Conv_Talk_anm`, `/AmbientFX/Dust/VFX_NS_DustMotes_Local`), com higienização automática na hidratação do banco (`npcs.js` / `dialogues.js` -> `hydrateFromDb()`) e em [`validation.js`](../../../server/resources/viccs-builder/shared/validation.js) (`sanitizeAudioCue`, `sanitizeAnimPath`, `sanitizeVfxPath`).
   - Corrigida a cadeia ponta-a-ponta de SFX/falas de NPCs em [`viccs-builder/shared/validation.js`](../../../server/resources/viccs-builder/shared/validation.js) (`dispatchWorldAudioFx`), [`viccs-builder/server/{shops,dialogues,events,main}.js`](../../../server/resources/viccs-builder/server/shops.js) e [`viccs-builder/client/{main,shop-view}.js`](../../../server/resources/viccs-builder/client/shop-view.js): pré-carga automática de soundbanks Wwise (`Audio.bankFor` + `Audio.isBankLoaded` + `Audio.loadBank`) no `studio:open`, `studio:snapshot` e init do client, despacho server-side `hmp-audio` (`{ bank, duration }`), remoção de `{ range }` inválido no client, retry em 2 estágios (`420 ms` / `950 ms`) com fallback 2D e suporte a `npc.audio.onCloseCue` ao fechar loja/diálogo.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Faça backup rápido das pastas modificadas (`data/` e `resources/`) se desejar ponto de retorno.
2. Envie `server.zip` para a raiz do servidor na VPS preservando seus arquivos secretos citados acima.
3. Reinicie o servidor ArcaneMP (`viccs-ui` executará automaticamente a migration SQL **`v2`** criando `viccs_inventory_layouts`, e `viccs-needs` mantém a `v2` de escudo).
4. Verifique no log de boot:
   - `[viccs-ui] Tabelas viccs_hud_layouts e viccs_inventory_layouts verificadas`
   - Ausência de `Nurturing_Brewing_AKB` e de `Asset load failed: ...Ronen_Greet_v01_anm`.

