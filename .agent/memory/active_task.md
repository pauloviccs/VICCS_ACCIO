# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-02 — Accio RP Launcher v0.0.11 (0.0.11.a) rework concluído, assinado, auditado e pré-publicado no Supabase Storage; Wave 1.21.1.0.0.14s aguardando janela VPS`

## Artefatos Prontos

- **Launcher `v0.0.11` (`0.0.11.a`):** [README-DEPLOY.md](../vps/updates/launcher-0.0.11/README-DEPLOY.md) — `Accio_RP_Launcher_0.0.11_x64-setup.exe` (`9.265.758` B, SHA-256 `b68330868b78619ae25a686a304ff799daa8afc1797595016b45172191430a5f`) + `.sig` (`452` B, SHA-256 `5885587073a5b936e43c1683b7397ffe97b6af45593fe62b3d3cc7cdf6718beb`) no bucket `launcher-updates` (virada de `latest.json` e `manifest.json` reservada à janela; rollback `0.0.10` preservado).
- **Pacote Servidor `1.21.1.0.0.14s`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14s/README-DEPLOY.md) (`243.469.212` B, `3.195` entradas, `12` overrides, `49` resources, SHA-256 `6432c81db016124d539785ded70531db121dab23b11e34b5f2da1dbb861856cd`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14s_14r`.
- **Pacote Dashboard `1.21.1.0.0.14s`:** `dashboard_1.21.1.0.0.14s.zip` (`1.320.172` B, `78` entradas, SHA-256 `9b2659854add194a05b2c4da2185543d5a795d5683c23bd5f713607ad2047c28`, `DASH_CRC=OK DASH_LEAKS=0`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`servers.production.serverVersion = resources.serverVersion = 1.21.1.0.0.14s`, **`49` resources**, **`16` mods**).

## Próximos Passos

1. Janela VPS `14s`: extrair `server_1.21.1.0.0.14s.zip` + `dashboard_1.21.1.0.0.14s.zip` preservando segredos/`overrides/`, reiniciar (`49/49`), publicar `:27080/manifest.json` sem BOM, confirmar HTTP `200` + SHA-256 antes da virada no Supabase.
2. Janela Launcher `0.0.11`: subir `staged/latest.json` sobre `launcher-updates/latest.json`, atualizar `launcher/manifest.json` e `accio_settings.launcher_manifest`, confirmar auto-update de um cliente `0.0.10` → `0.0.11`.
3. Aceite em jogo (`1360x768` e `1920x1080`) da aba `ArcaneMP`, `Director Cam`, `First Person`, chips `Vanilla`/`Mods`, `ForgeFx` e `ImperioCurseColors`.
