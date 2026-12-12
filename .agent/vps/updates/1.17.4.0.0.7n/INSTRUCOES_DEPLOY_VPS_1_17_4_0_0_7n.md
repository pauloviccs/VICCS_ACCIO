# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7n`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`693` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256: `0` divergências, `0` entradas com barra invertida `\` e `0` arquivos secretos, logs ou `*.test.js` incluídos).

- **Arquivo ZIP:** `server.zip` (`60.880.191` bytes)
- **SHA-256 (`server.zip`):** `b6985ceb44c6b179c75d607251ed7b838d4290136772ed9fd14cb6eb3f785126`
- **Suíte de testes automatizados validada após todas as edições de código:** `214 / 214` aprovados em `11` arquivos `.test.js` (`0` falhas, `0` ignorados, `0` cancelados) + `node --check` em todos os `16` scripts JS alterados + validação JSON (`58` manifests e configurações).

## Novidades e Correções da `1.17.4.0.0.7n`

1. **Mapa Global `M`, Radar da HUD em Tempo Real & Beco Diagonal (`naxdrAslt3Q` e `H0zAso0D1K8`) — [`viccs-ui/client/main.js`](../../../server/resources/viccs-ui/client/main.js), [`viccs-ui/ui/worldmap/projection.js`](../../../server/resources/viccs-ui/ui/worldmap/projection.js), [`viccs-ui/ui/hud/app.js`](../../../server/resources/viccs-ui/ui/hud/app.js):**
   - Priorizado `LocalPlayer.location().areaId` via `resolveEffectiveAreaId(minimapState, location)` e validado `Hogwarts` vs `Hogsmeade` pelas coordenadas reais antes de assumir o mapa do Castelo (`Minimap.state().map` retornava `'Hogwarts'` na Estação de Hogsmeade e `'dungeon'` no Beco Diagonal).
   - Recalibrados limites `1:1` de `hogsmeade` em `projection.js` (`minX: 373500..405700, minY: -536500..-471500`) alinhando Praça Central, Três Vassouras e Estação de Hogsmeade.
   - Marcador `· AQUI` na barra de regiões agora acende apenas na região real do jogador, e blips fora das bordas `[-0.02..1.02]` do mapa local deixam de flutuar fora do pergaminho.
   - Bloqueio completo do mapa 3D nativo (`MapPawn` / página `'map'`) enquanto o Atlas 2D customizado está ativo, impedindo retorno acidental para o mapa padrão ao pressionar `M` ou `ESC`.

2. **Remoção de Blips da Internet & Blips Admin Semânticos com Medalhões HL (`Nano Banana` + `viccs-admin`) — [`viccs-ui/server/worldmap-bridge.js`](../../../server/resources/viccs-ui/server/worldmap-bridge.js), [`viccs-ui/server/service.js`](../../../server/resources/viccs-ui/server/service.js), [`viccs-ui/config/default.json`](../../../server/resources/viccs-ui/config/default.json), [`viccs-admin/server/blips-store.js`](../../../server/resources/viccs-admin/server/blips-store.js), [`viccs-admin/ui/panel/`](../../../server/resources/viccs-admin/ui/panel/app.js):**
   - Removidos todos os marcos externos de `hl-world-atlas.json` e desativado `showNativeMapIcons` (`false`) por padrão; apenas missões, lojas/locais ativos do servidor, waypoints, jogadores e blips criados pela Staff são exibidos.
   - Corrigida a migration `viccs-admin-blips` (`logs/47`: substituído `up:` por `statements: [...]` compatível com `hmp-mysql.migrate`).
   - Removida a categoria `"Blips Admin"` (`custom`) do mapa; ao criar blips no `F4`, o admin escolhe a categoria semântica (`quest`, `shop`, `travel`, `danger`, `landmark`, `house`, `magic`, `potion`), exibida com `8` medalhões PNG oficiais em estilo *Hogwarts Legacy* gerados via Nano Banana em [`ui/assets/maps/blips/`](../../../server/resources/viccs-ui/ui/assets/maps/blips/).

3. **Upscaling `4K` + Tiles Leves de Radar + Rework Visual da NUI `M` — [`ui/assets/maps/`](../../../server/resources/viccs-ui/ui/assets/maps/), [`ui/assets/maps/radar/`](../../../server/resources/viccs-ui/ui/assets/maps/radar/), [`ui/worldmap/`](../../../server/resources/viccs-ui/ui/worldmap/index.html):**
   - Todos os `9` mapas elevados para `4K` real (`4096x4096` nos mapas quadrados e `2730x4096` nos mapas `2:3`), mais `9` tiles leves (`1536px` / `1024x1536`) dedicados para o Radar em `ui/assets/maps/radar/`.
   - NUI do Mapa `M` alinhada integralmente ao Design System (`tokens.css`, `ornaments.js`, `Cinzel` + `Spectral`, tema dinâmico da Casa via `data-house-theme`, cantos chanfrados dourados, zero `backdrop-filter`).

4. **Correção do `AvatarPreview` (`ESC` Book) — [`viccs-ui/client/main.js`](../../../server/resources/viccs-ui/client/main.js):**
   - `claimAvatarPreview` alterado para escala esquelética `1:1` (`world: { scale: 1.0, depth: 120, margin: 16, isolate: true }`), corrigindo a explosão radial da física Chaos Cloth de vestes e cabelos longos.

5. **Animação de Interação Configurable dos NPCs Sem Loop Infinito (`F` / `ALT`) (`3eZRilPJvGM`) — [`viccs-builder/server/npcs.js`](../../../server/resources/viccs-builder/server/npcs.js), [`viccs-builder/shared/constants.js`](../../../server/resources/viccs-builder/shared/constants.js), [`viccs-builder/ui/studio/`](../../../server/resources/viccs-builder/ui/studio/index.html):**
   - Substituído o gesto padrão estranho de Magia Ancestral (`gesture_greet_wave` / `Hu_BM_AncMag_Wave_anm`) por `gesture_greet_ronen` (`Hu_Gesture_Walk_HandWave_LftHnd_anm`) e corrigido o retorno obrigatório para `npc.animations.items[0]` ou `HL_NEUTRAL_TRANSITION_CLIP` (`stopClip`), impedindo repetição em loop infinito.
   - Adicionado seletor `Animação ao Interagir (F / ALT Olho Mágico)` (`#sel-npc-interact-anim`) + botão `Testar` no Criador de NPCs (`viccs-builder`), incluindo opção `Nenhuma`.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Pastas `test/`, `tests/`, `node_modules/`, `.agent/`, `.packages/`, `*.test.js`, `hl-world-atlas.json`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Pare o servidor `ArcaneMPServer` na VPS e verifique que não restou instância presa.
2. Envie `server.zip` (`60.880.191` bytes, SHA-256 `b6985ceb44c6b179c75d607251ed7b838d4290136772ed9fd14cb6eb3f785126`) para o diretório pai de `server/` e extraia sobrescrevendo (`unzip -o server.zip`).
3. Remova `server/.packages/` antes de iniciar para forçar a recompilação dos `.fwpak` de `viccs-ui`, `viccs-admin` e `viccs-builder`.
4. Suba o servidor e confirme nos logs que a migration de `viccs-admin-blips` subiu sem avisos e teste em jogo: radar em Hogsmeade/Beco Diagonal, abertura/fechamento de `M` com `ESC`, `AvatarPreview` no `ESC` e interação `F`/`ALT` com NPCs.

