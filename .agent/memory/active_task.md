# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Wave 1.21.1.0.0.14k (fix entrada viccs-core, destravamento 78%, YouTube audio autoplay & upload .mp4 no Dashboard) pronta e auditada`

## Artefatos Prontos

- **Pacote Servidor `1.21.1.0.0.14k`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14k/README-DEPLOY.md) (`241.016.750` B, `3.060` entradas, `49` resources, SHA-256 `963f9079c102deb4ab97852c3781b0eaecbf69fd61f2bc05b5183a7c665f1c9d`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14k_14j`.
- **Pacote Dashboard `1.21.1.0.0.14k`:** `dashboard_1.21.1.0.0.14k.zip` (`1.236.388` B, `72` entradas, SHA-256 `85cbf7df00ba7f48397bebdc570504257f3e285ce4e2fedada221ded046b77c2`, `DASH_CRC=OK DASH_LEAKS=0`).
- **Cliente ZIP `1.21.1` (mantido):** `arcanemp-client-1.21.1.zip` (`9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14k`, **`49` resources**, **`16` mods**).

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Preservar `server.json`, **`viccs-core.json`**, **`viccs-characters.json`** (**não** vão no ZIP), demais segredos e `overrides/`; subir `server_1.21.1.0.0.14k.zip` e `dashboard_1.21.1.0.0.14k.zip`.
2. Confirmar no boot: `Identity carregada (override=viccs-core.json, ticketValidation=true, hasUrl=true, hasKey=true)` e **`49/49` resources**.
3. Publicar `:27080/manifest.json` sem BOM e virar Supabase só após HTTP `200` + SHA-256 (`963f9079…` / `85cbf7df…` / `9c50a860…`).
4. Aceite em jogo (`1360x768` e `1920x1080`): entrada liberada até tela de personagens, carregamento fecha normalmente, upload `.mp4` + link YouTube com autoplay e sem vazamento de áudio ao entrar no mundo.
