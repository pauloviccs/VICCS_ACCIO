# Deploy — Wave `1.21.1.0.0.14r` (Housing Retorno/Portas/Blips, Pilar Visível, Lock Polyzone, Anel F3 & Dashboard Moradias Sala Precisa)

## Artefatos Auditados

- **Servidor:** `server_1.21.1.0.0.14r.zip`
  - **Tamanho:** `243.442.014` bytes (`3.189` entradas, `91` overrides sobre `14q`)
  - **SHA-256:** `fd04e35dcba039310c5bab7c94d28c0095b8abbdcc90ca54b578aa204278d70a`
  - **Auditoria:** `CRC=OK` · `LEAKS=0` · `BOM=0` · `MANIFEST_NO_BOM=True` · `RES_COUNT=49` · `CF_MODS=16`
- **Dashboard:** `dashboard_1.21.1.0.0.14r.zip`
  - **Tamanho:** `1.283.080` bytes (`75` entradas)
  - **SHA-256:** `314e4cf4320e8c06917011411331b0443b0d62780ce0786e046fecb3d21f3c05`
  - **Auditoria:** `DASH_CRC=OK` · `DASH_LEAKS=0`
- **Manifesto sem BOM:** `launcher/manifest.v1.21.1.prepared.json` (`serverVersion = "1.21.1.0.0.14r"`)
- **Rollback preservado:** `rollback/manifest.json.pre_14r_14q` + `14q/server_1.21.1.0.0.14q.zip`

## Escopo da Wave `14r`

1. **Pilar de luz bem visível (`viccs-ui/ui/hud/world-drops.css`):** ampliado para `22–32×180–290 px` (sob mira `28–40×210–330 px`), núcleo `5–6 px`, base `42–62×16–24 px` e halo/glow forte.
2. **Anel 3D `F3` (`viccs-ui/client/main.js`):** `color` corrigido para `{ r, g, b, a }` (0..1) igual ao `hmp-interact`, espessura `12`, duração `3,5 s`.
3. **Lock de zona no `/poly` (`viccs-zones`):** campo `locked` em `shared/geometry.js`, bloqueio autoritativo `ZONE_LOCKED` em `zone-manager.js`, ação `lock-zone` em `events.js` e UI com checkbox + botão **Trancar/Destrancar**.
4. **Housing sem travar interface / retorno garantido / portas / blips (`viccs-housing` + `viccs-ui` + `viccs-quests`):** hub fecha ao receber `house:entered` (`ok: true`) liberando `controlsLease` e `viccs:ui:menuState`; `viccs-ui` checa `d?.ok === false`; `shouldUseSanctuary()` exige `Sanctuary.setDestination`; `enterHouse()` falha explicitamente se `setDestination` retornar `false`; `exitHouse()` + `/saircasa` sempre devolvem a `VW 0`; colunas opcionais `village_id`, `lot_id`, `door_{x,y,z,yaw,area_id,region_id}` em `viccs_houses` (`ALTER TABLE` não-destrutivo); `map-blips.js` aceita `'verified'`/`'captured'` + `buildPlayerHouseBlips`; hot-reload de `5s` também relê `viccs-housing-villages.json`; NPC `housing_broker` abre com `brokerOnly: true`.
5. **Dashboard `Moradias — Âncoras & Vilas` (`web_accio_adminDashboard`):** banner **Modo Sala Precisa ativo**, gravação `coordsStatus: 'verified'`, rotas `PUT/DELETE /api/housing/coords/village/:villageId/lot/:lotId` e editor de portas dos lotes com histórico/undo.
6. **Aba `Atualizar ArcaneMP`:** apenas especificação elaborada em `especificacao-aba-arcanemp-dashboard.md` (zero código até aprovação).

## Janela VPS (Somente com Autorização)

1. Backup de `server.json`, `data/` (incl. `overrides/`, segredos, `viccs-zones.json`, `viccs-housing-villages.json`), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e manifesto atual.
2. Parar servidor, extrair `server_1.21.1.0.0.14r.zip` preservando segredos/`overrides/` e reiniciar (`49/49` resources).
3. Atualizar Dashboard com `dashboard_1.21.1.0.0.14r.zip` (preservar `.env` e `history/`).
4. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (UTF-8 **sem BOM**), confirmar **HTTP `200`** e **SHA-256** antes da virada no Supabase.
5. Rollback: restaurar `rollback/manifest.json.pre_14r_14q` + `14q/server_1.21.1.0.0.14q.zip`.

## Checklist de Aceite em Jogo (`1360x768` e `1920x1080`)

- [ ] Pilar de luz de item dropado claramente visível à distância.
- [ ] Trocar alcance de voz (`F3`) desenha anel 3D colorido no chão e desaparece após `3,5 s`.
- [ ] `/poly` permite trancar uma zona (`🔒 Trancar`) e bloqueia edição/exclusão até destrancar.
- [ ] Entrar na moradia fecha o hub sem sumir HUD nem travar controles; `/saircasa` ou saída sempre devolvem ao mundo normal (`VW 0`).
- [ ] Dashboard exibe banner **Modo Sala Precisa ativo** e salva portas dos lotes com `coordsStatus: 'verified'` (hot-reload `5s`).
- [ ] Aprovação da spec da aba **Atualizar ArcaneMP** para execução na próxima wave (`14s`).
