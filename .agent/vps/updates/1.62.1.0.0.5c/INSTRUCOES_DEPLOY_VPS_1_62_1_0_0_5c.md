# Deploy VPS — VICCS Accio `1.62.1.0.0.5c`

## Resumo Técnico das Correções (`1.62.1.0.0.5c`)

1. **Spawn & Backdrop do Criador de Personagens em Londres / Beco Diagonal + Isolamento Visual (`viccs-characters`, `viccs-quests`, `hmp-spawn.json`, `viccs-locations.json`)**
   - Corrigido crash silencioso em `viccs-quests/server/main.js` e `viccs-characters/server/handlers.js` (`Cannot assign to read only property 'virtualWorld'`), substituído por `player.setVirtualWorld(...)`.
   - Cenário de criação (`creatorBackdrop`) movido de `Overland` para `/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap` (`Sil_LondonDungeon_DungeonMap`, `{ x: 305.65, y: -1162.27, z: 308.65 }, yaw: 109.96`) com suporte a `player.travelToMap(...)` entre mapas.
   - Adicionado isolamento completo durante a criação: `player.setVirtualWorld(10000 + player.id)` + `player.setVisible(false)` + `otherPlayer.setVisibleFor(creator, false)` (restaurando automaticamente ao sair, cancelar ou desconectar).
   - `server/data/hmp-spawn.json` configurado com `london_diagon` como `defaultLocation`.

2. **HUD Nativa Ocultada Imediatamente no Spawn (`viccs-ui/client/main.js`)**
   - Removido cache bloqueante de `hudPolicyHiddenGroups` que impedia `Hud.hideGroup` de ocultar os grupos recriados pelo jogo após spawn/teleporte/viagem de mapa.
   - Adicionado re-enforçamento automático (`scheduleNativeHudEnforcement`) em `worldReady`, `loadingFinished`, `hmp-spawn:complete`, `playerMapTravelComplete`, `hmp-characters:close` e `viccs:ui:hud:meta`, além de refresh periódico na malha de grupos nativos.

3. **Etapa `3. Vestes` Refatorada como Alfaiataria / Loja em Tempo Real (`hmp-characters`, `viccs-characters`)**
   - Corrigido o motivo pelo qual a troca visual não ocorria em tempo real: `Creator.importLook` ignorava roupas quando presets de corpo/rosto não mudavam. Agora o cliente emite `viccs:characters:creator:previewWardrobe` para o servidor aplicar as peças diretamente no modelo 3D via `player.setCosmetic('creator_outfit' | 'creator_back' | 'creator_neck' | 'creator_head' | 'creator_hand' | 'creator_face', { gear })`, sincronizando óculos (`Creator.applyPatch`) e capuz (`LocalPlayer.setHood`) e limpando os slots cosméticos ao concluir ou cancelar.
   - UI da etapa **Vestes** reformulada para o visual **Alfaiataria Civil · Beco Diagonal** com manequim interativo de 6 slots, busca de peças, abas por categoria com contadores, enquadramento automático e trava de zero-bônus / bloqueio de roupas de Casas via `server/data/viccs-creator-wardrobe.json`.

4. **Economia Bruxa Centralizada & Realista (`viccs-economy` + integração global)**
   - Criado resource `viccs-economy` (prioridade `35`) + config `server/data/viccs-economy.json` e `.example.json`.
   - Substituídos os valores inflacionados iniciais (`500` / `1000` Galeões) por bolsas realistas (`40 G` na Quest 1 e `35 G` em Gringotts na Quest 3; materiais do 1º Ano totalizando `35 G`, deixando `40 G` líquidos ao chegar a Hogwarts), além de reequilíbrio de poções, consumíveis, vassouras (`hmp-shops.json`, `hmp-business.json`, `viccs-needs`), página **Gringotts & Economia** no Livro (`ESC`), auditoria anti-inflação e teto diário no `viccs-core`.
   - Atualizado `launcher/manifest.json` (`count: 39`, incluindo `viccs-economy`).

## Passos de Aplicação na VPS

1. Pare o servidor (`stop`).
2. Extraia/sobrescreva `server/resources/` e `server/data/` com os arquivos deste pacote `1.62.1.0.0.5c` (preservando seus segredos locais de `server/data/hmp-mysql.json` e `server/data/viccs-characters.json`).
3. Atualize o `manifest.json` do launcher/HTTP estático com `launcher/manifest.json`.
4. Reinicie o servidor e confirme nos logs:
   - `[viccs-economy] Inicializado com economia realista (Q1=40G, Q3=35G, Materiais=35G, Teto=120G)`
   - `[viccs-quests] Inicializado com sucesso (4 lojas no Beco Diagonal)`

