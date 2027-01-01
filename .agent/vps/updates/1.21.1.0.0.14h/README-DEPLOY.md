# Deploy Wave 1.21.1.0.0.14h — Correções Críticas `logs/90` (9 Itens)

- **Pacote Servidor:** `server_1.21.1.0.0.14h.zip`
- **Tamanho:** `240830600` bytes | **Entradas:** `3017` (`40` arquivos sobre `14g`, incl. `data/viccs-housing-villages.json`, `data/viccs-zones.json` e patches `hmp-characters`/`hmp-admin` gitignored)
- **SHA-256 Servidor:** `3317b2a3b732c55f21a098d4bbf4bdf18d7c0bcd906bb0bb85ce0599cef121dc`
- **Auditoria:** `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_NPC_PNG=True HAS_VILLAGES=True HAS_ZONES=True HAS_TEST=True CF_MODS=16 RES_COUNT=48`
- **Pacote Cliente (inalterado de `14f`):** `arcanemp-client-1.21.1.zip` (`325728215` bytes, `260` entradas, `CRC=OK`)
- **SHA-256 Cliente:** `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`
- **Rollback preservado:** `rollback/manifest.json.pre_14h_14g`
- **Manifesto preparado (UTF-8 sem BOM):** `launcher/manifest.v1.21.1.prepared.json` (`resources.serverVersion = "1.21.1.0.0.14h"`, `48` resources, `16` mods CurseForge)

## Os 9 itens corrigidos nesta wave
1. **Movimento RP padrão:** `LocalPlayerGait.setWalkDefault(true)` em `viccs-ui/client/main.js` — andar padrão, **`C`** alterna andar ↔ corrida leve (mantido após sprint), **`Shift`** corrida rápida.
2. **Mapa `M` — Floresta Proibida:** bridge `zones` corrigido em `viccs-ui/client/main.js` + polígono **`forbidden_forest_danger`** (`#A62626`, borda tracejada carmesim) cobrindo a Floresta Proibida inteira (`reg_1553`, `ov_floo_252272`, `ov_floo_253023`) sem invadir Hogsmeade/Hogwarts.
3. **Cadastro aprovado obrigatório (fail-closed):** corrigido curto-circuito de `ViccsCore.config.load()` que impedia leitura de `server/data/viccs-characters.json` (era `supabaseSync: false`, `requireWhitelistVerification: false`), `ticketBridge.js` agora valida `character_applications.status === 'approved'`, `hmp-characters/dist/server.js` fail-closed em `beginCreate`/`confirmCreate`, e `creator.js` com `requireCode: true` inicial.
4. **Revive sem teleporte para Ala Hospitalar:** `downedService.js` ganhou `clearDownedState()` e ouve `viccs:admin:playerRevived`, `viccs:admin:playerHealed` e `playerDownedEnd`; `viccs-admin` e `hmp-admin` limpam `downed` imediatamente ao reviver/curar.
5. **Housing real front ↔ back (zero mocks):** removidos todos os mocks de `ui/hub` e `ui/shop` (`Helena Vance`, `14.850`, `8.420`, 6 itens fake); protocolo CEF corrigido para `CustomEvent` (`ev.detail` / objeto sem `JSON.stringify`); adapter real de Galeões (`viccs-economy.policy` + `hmp-banking`) e Cristais (`spendForPlayer` / `creditIdempotent`); tiers canônicos (`cottage_entry`/`hogsmeade_home`/`manor_prestige`); compra da 1ª casa sem `houseId`; botões separados **Alugar** e **Comprar**; fix `rentExpiresAt` SQL (`parseTimestampMs`), `mode === 'buy'`, `propId`, `origin: 'crafting'` e `houseInventory` enriquecido.
6. **PvP ON padrão sem target automático:** `downedService.js` e `viccs-zones/server/modifiers.js` agora passam **`aim: 'skillshot'`** e **`curses: 'crosshair'`** no `Pvp.configure(...)` (`hmp-duels` mantém `aim: 'lock'` apenas nos duelos formais).
7. **Sem pontos pré-criados do Housing:** removidos `housing_shop_hogsmeade` e `housing_broker_hogsmeade` de `villages.default.json` e `data/viccs-housing-villages.json`; `map.enabled`/`showShopNpc`/`showBrokerNpc` = `false`. Acesso exclusivo pelos NPCs criados no NPC Creator (`housing_shop` / `housing_broker`).
8. **Blip de NPC na IDV bordô e ouro:** copiado PNG raw original HL `UI_T_MiniMap_RelationshipConversation.png` de FModel para `viccs-ui/ui/assets/maps/blips/`; NPCs do NPC Creator passaram de `#7dd3fc`/`#7cc4ff` para bordô **`#6D1B2A`** e ouro **`#D89B35`** no mapa mundial, minimapa e bússola.
9. **HUD ocultada com Housing aberto:** `viccs-housing/client/main.js` usa `zIndex: 218` (`210` em `decorate`), `Hmp.input.controls.acquire/release` e emite `viccs:ui:menuState`; `viccs-ui/client/main.js` agora checa `activeExternalOverlays.size > 0` em `shouldShowHud()` e esconde `hudView` + grupos nativos imediatamente.

## Janela de virada (VPS `45.146.81.41`)
1. **ATENÇÃO:** `server/data/viccs-characters.json` NÃO entra no ZIP (contém `serviceRoleKey`). Preservar `server/server.json`, `viccs-characters.json` (`supabaseSync: true`, `requireWhitelistVerification: true`), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e `server/data/overrides/`.
2. Extrair `server_1.21.1.0.0.14h.zip` (inclui `data/viccs-zones.json`, `data/viccs-housing-villages.json` e patches `hmp-characters`/`hmp-admin`).
3. Confirmar no log de boot: `viccs-characters` com `supabaseSync=true`, `viccs-housing` `0` blips pré-criados, boot `48/48`.
4. Trocar `:27080/manifest.json` por `launcher/manifest.v1.21.1.prepared.json` **sem BOM**.
5. **Somente após HTTP `200` e SHA-256 conferidos** (`3317b2a3…` server, `9c50a860…` client): virar `public.accio_settings.launcher_manifest` no Supabase.
6. **Aceite em jogo (`1360x768` e `1920x1080`):** andar padrão + `C`/`Shift`; Floresta Proibida em vermelho no mapa `M`; criação sem código/ficha aprovada bloqueada; `/reviver` tira da tela de desmaio e não teleporta para Ala Hospitalar após `90s`; PvP ON sem auto-target constante em outros jogadores; Housing via NPC Creator com dados reais, compra/aluguel funcionando e zero HUD sobreposta; blips de NPCs bordô e ouro.
