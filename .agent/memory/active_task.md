# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Wave 1.21.1.0.0.14l (fix geral 78% server push + destroyView, barra minimalista, [hidden] fix e seletor de arquivo 1-clique no Dashboard) pronta e auditada`

## Artefatos Prontos

- **Pacote Servidor `1.21.1.0.0.14l`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14l/README-DEPLOY.md) (`241.020.745` B, `3.061` entradas, `49` resources, SHA-256 `cf7b4d812dddc5f9881ac2d3ef46b751b3a676e4ae9adecdd627ece38f4eca72`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14l_14k`.
- **Pacote Dashboard `1.21.1.0.0.14l`:** `dashboard_1.21.1.0.0.14l.zip` (`1.241.530` B, `73` entradas, SHA-256 `b8dce2399f7046e33839bf5a4cf5d3d35abd5173a86981c47daea6b3c3543075`, `DASH_CRC=OK DASH_LEAKS=0`).
- **Cliente ZIP `1.21.1` (mantido):** `arcanemp-client-1.21.1.zip` (`9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14l`, **`49` resources**, **`16` mods**).

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Preservar `server.json`, `viccs-core.json`, `viccs-characters.json`, demais segredos e `overrides/`; subir `server_1.21.1.0.0.14l.zip` e `dashboard_1.21.1.0.0.14l.zip`.
2. Reiniciar servidor e Dashboard, publicar `:27080/manifest.json` sem BOM e virar Supabase só após HTTP `200` + SHA-256 (`cf7b4d81…` / `b8dce239…` / `9c50a860…`).
3. Aceite em jogo (`1360x768` e `1920x1080`): tela de carregamento fecha imediatamente ao carregar (libera chat/personagem), barra inferior minimalista sem ícones duplicados, seletor de arquivo 1-clique aplica vídeo/imagem/áudio automaticamente no Dashboard.
