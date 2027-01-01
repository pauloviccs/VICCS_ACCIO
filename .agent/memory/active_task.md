# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — ArcaneMP v1.21.1 (wave 1.21.1.0.0.14f) + Wand Look v9 + Housing no Dashboard prontos e auditados`

## Artefatos Prontos

- **ArcaneMP local:** **`v1.21.1`** (`ArcaneMPServer.exe` `b4c56919…`, `ArcaneMPClient.dll` `a293f7d5…`, `ArcaneMPLauncher.exe` `acecfdb9…`, `epic_sign_in.exe` `48468475…`, `hogwarts-gdk.patterns` `6cab23cf…`).
- **Cliente ZIP `1.21.1`:** `launcher/dist-assets/client/arcanemp-client-1.21.1.zip` (`325.728.215` B, `260` entradas, `CRC=OK`, SHA-256 `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Pacote Servidor `1.21.1.0.0.14f`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14f/README-DEPLOY.md) (`240.430.724` B, `2.972` entradas, SHA-256 `ff6ee9c4dc32bd98f228417e54e0ce3b6ca396ec05849a3e9fe5dbcd614391c2`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True RES_COUNT=48 CF_MODS=16`), rollback `rollback/manifest.json.pre_14f_14e`.
- **Manifesto sem BOM:** `launcher/manifest.v1.21.1.prepared.json` (`requiredFiles[].sha256` direto do ZIP `1.21.1`, **`48` resources**).

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Na VPS (`45.146.81.41`), subir `arcanemp-client-1.21.1.zip` em `:27080/client/` e `server_1.21.1.0.0.14f.zip` no servidor, preservando `server.json` (`16` mods, `server-token`).
2. Confirmar migration `v9` (`wand_look_json`), boot `48/48`, novos `.fwpak` com hash e `13` manifests no Dashboard.
3. Trocar `:27080/manifest.json` por `launcher/manifest.v1.21.1.prepared.json` **sem BOM** e só virar Supabase após HTTP `200` + SHA-256.
4. Aceite em jogo: Epic Games, Elder/varinha padrão visíveis para terceiros, `/testwand1211`, persistência pós-relog, `setTransmog` e hot-reload Housing no Dashboard.
