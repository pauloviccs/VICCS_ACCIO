# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-02 — Accio RP Launcher v0.0.12 (0.0.12.a) (fix loop de update, os error 32 & logos SVG oficiais) assinado, auditado e pré-publicado no Supabase Storage; aguardando janela de virada`

## Artefatos Prontos

- **Launcher `v0.0.12` (`0.0.12.a`):** [README-DEPLOY.md](../vps/updates/launcher-0.0.12/README-DEPLOY.md) — `Accio_RP_Launcher_0.0.12_x64-setup.exe` (`9.275.691` B, SHA-256 `5f72f8d8f0ae868b975e4a4f255b1965a6e0b4bedb7cd3b127c03e11a6ff1c92`) + `.sig` (`452` B, SHA-256 `4b968c4c9a803ecab0757f87c46d773ef245184610eec35d92b247aad293c013`) no bucket `launcher-updates` (rollback `0.0.11` preservado; virada reservada à janela).
- **Pacote Servidor `1.21.1.0.0.14s`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14s/README-DEPLOY.md) (`243.469.212` B, `3.195` entradas, `12` overrides, `49` resources, SHA-256 `6432c81db016124d539785ded70531db121dab23b11e34b5f2da1dbb861856cd`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14s_14r`.
- **Pacote Dashboard `1.21.1.0.0.14s`:** `dashboard_1.21.1.0.0.14s.zip` (`1.320.172` B, `78` entradas, SHA-256 `9b2659854add194a05b2c4da2185543d5a795d5683c23bd5f713607ad2047c28`, `DASH_CRC=OK DASH_LEAKS=0`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`servers.production.serverVersion = resources.serverVersion = 1.21.1.0.0.14s`, **`49` resources**, **`16` mods**).

## Próximos Passos

1. Janela VPS `14s`: extrair `server_1.21.1.0.0.14s.zip` + `dashboard_1.21.1.0.0.14s.zip` preservando segredos/`overrides/`, reiniciar (`49/49`), publicar `:27080/manifest.json` sem BOM, confirmar HTTP `200` + SHA-256 antes da virada no Supabase.
2. Janela Launcher `0.0.11`: subir `staged/latest.json` sobre `launcher-updates/latest.json`, atualizar `launcher/manifest.json` e `accio_settings.launcher_manifest`, confirmar auto-update de um cliente `0.0.10` → `0.0.11`.
3. Aceite em jogo (`1360x768` e `1920x1080`) da aba `ArcaneMP`, `Director Cam`, `First Person`, chips `Vanilla`/`Mods`, `ForgeFx` e `ImperioCurseColors`.
