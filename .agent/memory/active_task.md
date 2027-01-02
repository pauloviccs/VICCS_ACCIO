# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-02 — Accio RP Launcher v0.0.12.a (bcdefa1) e Servidor/Dashboard 1.21.1.0.0.14s (58cf4cd) publicados e LIVE; documentação e overview totalmente sincronizados`

## Versões Live Verificadas (`2027-01-02`)

- **Supabase `launcher-updates/latest.json`:** **`0.0.12`** (Minisign `DED6972351D99D15`).
- **VPS `45.146.81.41:27080/manifest.json`:** **`launcher=0.0.12.a`**, **`server=1.21.1.0.0.14s`**, **`49` resources**, **`16` mods** (`launcher/manifest.json` local alinhado, **sem BOM**).
- **HEAD Git:** `bcdefa1` (`origin/main`, sem `--force`).

## Artefatos Recentes

- **Launcher `v0.0.12.a`:** [README-DEPLOY.md](../vps/updates/launcher-0.0.12/README-DEPLOY.md) — `Accio_RP_Launcher_0.0.12_x64-setup.exe` (`9.275.691` B, SHA-256 `5f72f8d8f0ae868b975e4a4f255b1965a6e0b4bedb7cd3b127c03e11a6ff1c92`) + `.sig` (`452` B, SHA-256 `4b968c4c9a803ecab0757f87c46d773ef245184610eec35d92b247aad293c013`), rollback `0.0.11`.
- **Servidor `1.21.1.0.0.14s`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14s/README-DEPLOY.md) (`243.469.212` B, `3.195` entradas, SHA-256 `6432c81db016124d539785ded70531db121dab23b11e34b5f2da1dbb861856cd`), rollback `pre_14s_14r`.
- **Dashboard `1.21.1.0.0.14s`:** `dashboard_1.21.1.0.0.14s.zip` (`1.320.172` B, `78` entradas, SHA-256 `9b2659854add194a05b2c4da2185543d5a795d5683c23bd5f713607ad2047c28`).

## Próximos Passos

1. Confirmar auto-update `0.0.11 → 0.0.12.a` sem novo prompt de atualização e validar logos SVG oficiais.
2. Aceite em jogo (`1360×768` e `1920×1080`) da wave `14s`: aba `ArcaneMP`, `Director Cam`, `First Person`, chips `Vanilla`/`Mods`, `ForgeFx` e `ImperioCurseColors`.
3. Capturar portas/lotes reais das `7` vilas via `/housingpin` ou Dashboard `Moradias — Âncoras & Vilas`.
4. Opcional: resolver `fileId`/`sha256` do mod `#12` (`1868403`).
