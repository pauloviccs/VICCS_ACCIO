# Deploy Wave 1.21.1.0.0.14f — ArcaneMP v1.21.1 + Wand Look v9 + Housing no Dashboard

- **Pacote Servidor:** `server_1.21.1.0.0.14f.zip`
- **Tamanho:** `240430724` bytes | **Entradas:** `2972` (`12` arquivos sobre `14e`)
- **SHA-256 Servidor:** `ff6ee9c4dc32bd98f228417e54e0ce3b6ca396ec05849a3e9fe5dbcd614391c2`
- **Auditoria:** `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=48 CF_MODS=16`
- **Pacote Cliente:** `launcher/dist-assets/client/arcanemp-client-1.21.1.zip` (`325728215` bytes, `260` entradas, `CRC=OK`)
- **SHA-256 Cliente:** `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`
- **Rollback preservado:** `rollback/manifest.json.pre_14f_14e`
- **Manifesto preparado (UTF-8 sem BOM):** `launcher/manifest.v1.21.1.prepared.json` (`requiredFiles[].sha256` direto do ZIP `1.21.1`, **`48` resources** incl. `viccs-housing`)

## Destaques da wave
- **Epic Games compatibility:** binários `1.21.1` (`ArcaneMPServer.exe`, `ArcaneMPClient.dll`, `ArcaneMPLauncher.exe`, `epic_sign_in.exe`, `hogwarts-gdk.patterns`).
- **Wand Look (server-authoritative appearance):** migration **`v9`** (`viccs_character_wands.wand_look_json`), helper `viccs-characters/server/wand-look.js` (cor/textura `shaft`/`handle`, `scale`/`length` `0.5..2.0`, guarda Elder Wand), reapply no login e fix `isEquipped()` → `equipped()` em `viccs-lifeskills/server/main.js:536`.
- **Smoke test staff:** `/testwand1211` (`status`, `color`, `scale`, `length`, `texture`, `reset`, `elder`, `transmog`).
- **Housing no Dashboard de Balanceamento:** `viccs-housing/config/balance.manifest.json` (`13º` manifesto descoberto automaticamente pelo `manifestEngine.mjs`, hot-reload `5s` em `viccs-housing/server/main.js`, histórico, undo, RBAC, conflitos 3 vias).

## Janela de virada (VPS `45.146.81.41`)
1. Preservar `server/server.json` (`16` IDs CurseForge, `server-token`), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json` e `server/data/overrides/`.
2. Subir `arcanemp-client-1.21.1.zip` em `:27080/client/` e `server_1.21.1.0.0.14f.zip` no servidor; confirmar migration `v9` (`wand_look_json`), boot `48/48` e novos `.fwpak` com hash.
3. Trocar `:27080/manifest.json` por `launcher/manifest.v1.21.1.prepared.json` **sem BOM**.
4. **Somente após HTTP `200` e SHA-256 conferidos** (`ff6ee9c4…` server, `9c50a860…` client): virar `public.accio_settings.launcher_manifest` no Supabase.
5. **Aceite em jogo:** Epic Games abre normalmente, Elder/varinha padrão visível para outros, `/testwand1211`, persistência de cor/tamanho após relog, `setTransmog`, e hot-reload Housing no Dashboard.

