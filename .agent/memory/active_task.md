# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Housing 7 Vilas + NPC Creator + Blips Mapa/Minimapa (wave 1.21.1.0.0.14g) prontos e auditados`

## Artefatos Prontos

- **ArcaneMP local:** **`v1.21.1`** (`ArcaneMPServer.exe` `b4c56919…`, `ArcaneMPClient.dll` `a293f7d5…`, `ArcaneMPLauncher.exe` `acecfdb9…`, `epic_sign_in.exe` `48468475…`, `hogwarts-gdk.patterns` `6cab23cf…`).
- **Cliente ZIP `1.21.1` (mantido de `14f`):** `arcanemp-client-1.21.1.zip` (`325.728.215` B, `260` entradas, `CRC=OK`, SHA-256 `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Pacote Servidor `1.21.1.0.0.14g`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14g/README-DEPLOY.md) (`240.483.419` B, `2.986` entradas, `14` arquivos incl. `data/viccs-housing-villages.json`, SHA-256 `90150bfb35ffac5227d45c6bead0b29c410764299539e98e5bf511a376c8ba24`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True HAS_GITIGNORED_VILLAGES=True RES_COUNT=48 CF_MODS=16`), rollback `rollback/manifest.json.pre_14g_14f`.
- **Manifesto sem BOM:** `launcher/manifest.v1.21.1.prepared.json` (`serverVersion = 1.21.1.0.0.14g`, `requiredFiles[].sha256` direto do ZIP `1.21.1`, **`48` resources**).

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Na VPS (`45.146.81.41`), fazer backup de `server/data/viccs-housing-villages.json` se já existir captura prévia, subir `server_1.21.1.0.0.14g.zip` preservando `server.json` (`16` mods, `server-token`) e confirmar boot `48/48`.
2. Trocar `:27080/manifest.json` por `launcher/manifest.v1.21.1.prepared.json` **sem BOM** e só virar Supabase após HTTP `200` + SHA-256 (`90150bfb…` / `9c50a860…`).
3. Aceite em jogo: `2` blips do Hub Hogsmeade no mapa/minimapa (`0` vilas falsas), `housing_shop`/`housing_broker` no Criador de NPC, comandos `/moradia`, `/decorar`, `/lojamoveis`, captura das `7` vilas + `27` lotes via `/housingpin <villageId> [lotId]` e hot-reload `map.*` no Dashboard.
