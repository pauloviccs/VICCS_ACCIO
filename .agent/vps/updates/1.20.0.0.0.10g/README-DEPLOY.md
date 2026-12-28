# Deploy — `1.20.0.0.0.10g` (SEM PUBLICAR / AGUARDANDO AUTORIZAÇÃO)

- **Pacote:** `server_1.20.0.0.0.10g.zip` (`115.045.130` bytes, `738` arquivos)
- **SHA-256 (`10g`):** `d8c4ead8ceb077c1add51214a987c97e57e6201487cd77a29c0ba5da677e4166`
- **Rollback preservado (`10f`):** `server_1.20.0.0.0.10f.zip`
- **SHA-256 (`10f`):** `9dbb3e39230a88dbc48a1ca7836de901ba5cf501a8b8a88b7cf9345eba9cecb1`
- **Testes:** `396/396` verdes (`0` falhas)

## Conteúdo (cumulativo sobre `10f`)
1. `server/resources/viccs-ui/ui/inventory/app.js` — estrutura de célula em coluna flex (`.tile-head`, `.tile-icon-wrap`, `.tile-foot`), classes `.is-narrow` / `.is-compact-tile`, remoção de `playUiMicroChime()` empilhado no consumo.
2. `server/resources/viccs-ui/ui/inventory/styles.css` — rodapé/cabeçalho fixos acima da pilha (`z-index: 3`), ícone `contain` sem invadir rodapé em `1x1`, `1x2`, `1x4`, `2x1`, `2x2`, `2x3`, `3x1`, `4x1`; correção do painel direito em `1024x768` (`minmax(0, 1fr)`).
3. `server/resources/viccs-ui/ui/inventory/grid-engine.js` — inferência de `sfxCategory` (`comer`, `beber`, `pocao`, `planta`, `expansor`) e defaults sem stinger.
4. `server/resources/viccs-ui/config/inventory-grid.default.json` — remoção de `COM_38_Chest_Appearing_Stinger`, `fgb_magic_item_pickup_Play` e `UI_Location_Discover_Safe` de `expanderItem`, `consumeDefaults` e itens consumíveis/poções.
5. `server/resources/viccs-ui/server/inventory-grid-service.js` — emissão de `sfxCategory` em `consumeFx`/`consumed`, fallback Wiggenweld sem stinger, remoção do `audioCue('uiConfirm')` empilhado em `handleWiggenweldUse`.
6. `server/resources/viccs-ui/client/main.js` — `openRadialMenu()` não adquire mais `Hmp.input.controls.acquire()` (`Game.lockControls(true)`), mantendo cursor via `Web.focusView(radialView, true)` (ressalva do binário `1.20.0` documentada); `CONSUME_SFX_POOLS` por categoria com alternância anti-repetição, cap de `900 ms` e cooldown mínimo de `450 ms`.

## Preservação de segredos na VPS
Confirmado fora do zip (6 arquivos locais da VPS):
- `server/server.json`
- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`

## Bloqueador pendente (ArcaneMP `1.20.1`)
Os binários locais no workspace (`server/ArcaneMPServer.exe`, `client/ArcaneMPClient.dll`, `client/ArcaneMPLauncher.exe`, `client/.mafiahub/build-manifest.json`), em `Downloads` e nos logs `61` ainda estão em **`1.20.0`** (`39e455c`, `fw 46.0.0`). Nenhum hash/zip `1.20.1` foi fabricado. Assim que os binários `1.20.1` forem colocados em `client/` e `server/`, gerar `launcher/dist-assets/client/arcanemp-client-1.20.1.zip` e rodar `node launcher/scripts/generate-manifest.mjs`.

