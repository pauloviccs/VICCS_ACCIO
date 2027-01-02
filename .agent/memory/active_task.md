# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-02 — Wave 1.21.1.0.0.14s (Aba Atualizar ArcaneMP + Stand Up Straight, ForgeFx, ImperioCurseColors, First Person, Director Cam, Character Taxonomy & mod_sync.rs) concluída e auditada; aguardando janela VPS e rebuild do Launcher`

## Artefatos Prontos (`14s`)

- **Pacote Servidor `1.21.1.0.0.14s`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14s/README-DEPLOY.md) (`243.469.212` B, `3.195` entradas, `12` overrides, `49` resources, SHA-256 `6432c81db016124d539785ded70531db121dab23b11e34b5f2da1dbb861856cd`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14s_14r`.
- **Pacote Dashboard `1.21.1.0.0.14s`:** `dashboard_1.21.1.0.0.14s.zip` (`1.320.172` B, `78` entradas, SHA-256 `9b2659854add194a05b2c4da2185543d5a795d5683c23bd5f713607ad2047c28`, `DASH_CRC=OK DASH_LEAKS=0`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`servers.production.serverVersion = resources.serverVersion = 1.21.1.0.0.14s`, **`49` resources**, **`16` mods**).

## Próximos Passos

1. Janela VPS `14s`: extrair `server_1.21.1.0.0.14s.zip` + `dashboard_1.21.1.0.0.14s.zip` preservando segredos/`overrides/`, reiniciar (`49/49`), publicar `:27080/manifest.json` sem BOM, confirmar HTTP `200` + SHA-256 antes da virada no Supabase.
2. Reconstruir release do **Accio RP Launcher** para distribuir os fixes de `mod_sync.rs` (`CF Error 25` da `14m` + ordenação/latestUpdatedFile da `14s`).
3. Aceite em jogo (`1360x768` e `1920x1080`) da aba `ArcaneMP`, `Director Cam`, `First Person`, chips `Vanilla`/`Mods`, `ForgeFx` e `ImperioCurseColors`.
