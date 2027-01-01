# Deploy Wave 1.21.1.0.0.14g — Catálogo de 7 Vilas, Fix NPC Creator & Blips Mapa/Minimapa

- **Pacote Servidor:** `server_1.21.1.0.0.14g.zip`
- **Tamanho:** `240483419` bytes | **Entradas:** `2986` (`14` arquivos sobre `14f`, incl. `data/viccs-housing-villages.json` gitignored)
- **SHA-256 Servidor:** `90150bfb35ffac5227d45c6bead0b29c410764299539e98e5bf511a376c8ba24`
- **Auditoria:** `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_GITIGNORED_VILLAGES=True CF_MODS=16 RES_COUNT=48`
- **Pacote Cliente (inalterado de `14f`):** `arcanemp-client-1.21.1.zip` (`325728215` bytes, `260` entradas, `CRC=OK`)
- **SHA-256 Cliente:** `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`
- **Rollback preservado:** `rollback/manifest.json.pre_14g_14f`
- **Manifesto preparado (UTF-8 sem BOM):** `launcher/manifest.v1.21.1.prepared.json` (`resources.serverVersion = "1.21.1.0.0.14g"`, `48` resources, `16` mods CurseForge, `requiredFiles[].sha256` direto do ZIP `1.21.1`)

## Destaques da wave
- **Catálogo de vilas sem coordenadas inventadas (`villages.js` + `config/villages.default.json` + `data/viccs-housing-villages.json`):** `1` Hub verificado (`hogsmeade_hub`, `FT_CentralHogsmeade` `385297, -521734, -81896.8` com `2` NPCs: `housing_shop_hogsmeade`, `housing_broker_hogsmeade`), `7` vilas e `27` lotes (`10` `cottage_entry`, `16` `hogsmeade_home`, `1` `manor_prestige`) marcados honestamente como `pending_capture` (`position: null`).
- **Fix NPC Creator (`viccs-quests/server/service.js` + `viccs-builder/server/catalogs.js`):** adicionados `housing_shop` e `housing_broker` no catálogo de `viccs-quests` e merge por `id` em `viccs-builder`, impedindo que a lista remota oculte ações locais.
- **Blips Mapa/Minimapa + Dashboard (`map-blips.js` + `worldmap-bridge.js` + `balance.manifest.json`):** ignora estritamente itens sem `coordsStatus === "verified"`, usa prefixo `viccs_housing_` sem sobrescrever `admin_blip_*`, emite `viccs:map:housingBlipsUpdated`, e adiciona categoria **`Mapa & Minimapa`** (`8` chaves `map.*`, hot-reload `5s`) no Dashboard.
- **Correções críticas do QA somente leitura:** `readHubNpcs()` lendo `getHub()?.npcs`, `normalizeHub()` preservando `areaId`/`regionId`/`coordsStatus`, match por `behaviorId` em `map-blips.js`, `commands.js` migrado para `hmp-lib.command.createRouter` + `events.on('chatCommand')` com `isStaff()` assíncrono (`viccsAdmin` / `viccsCore.roles.getPlayerRoleInfo` / `hmpAdmin` / `hmpCore`), e priorização de `housingApi?.mapBlips?.get?.()?.getBlips` em `worldmap-bridge.js`.

## Janela de virada (VPS `45.146.81.41`)
1. Preservar `server/server.json` (`16` IDs CurseForge, `server-token`), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json` e `server/data/overrides/`.
2. Extrair `server_1.21.1.0.0.14g.zip` (inclui `data/viccs-housing-villages.json`); **se já houver `data/viccs-housing-villages.json` com capturas `/housingpin` na VPS, fazer backup/mesclar antes de sobrescrever**.
3. Subir `arcanemp-client-1.21.1.zip` (se ainda não estiver no `:27080/client/`) e trocar `:27080/manifest.json` por `launcher/manifest.v1.21.1.prepared.json` **sem BOM**.
4. **Somente após HTTP `200` e SHA-256 conferidos** (`90150bfb…` server, `9c50a860…` client): virar `public.accio_settings.launcher_manifest` no Supabase.
5. **Aceite em jogo:**
   - Abrir mapa mundial e minimapa: confirmar os `2` blips do Hub de Hogsmeade (`Mercado de Mobílias` e `Corretor de Moradias`) e `0` blips falsos de vilas pendentes.
   - No Criador de NPC (`/builder`): confirmar `housing_shop` e `housing_broker` disponíveis.
   - Testar comandos `/moradia`, `/decorar`, `/lojamoveis` e capturar as `7` vilas + `27` lotes in-game com **`/housingpin <villageId> [lotId]`** (staff).
   - Alternar chaves `map.*` no Dashboard de Balanceamento e confirmar hot-reload em até `5s`.

