# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Wave 1.21.1.0.0.14m (fila invisível 8s + cargos, fix CF Error 25, PvP HUD, Lifeskills ALT + paredes, ABL_WandCast) pronta e auditada`

## Artefatos Prontos

- **Pacote Servidor `1.21.1.0.0.14m`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14m/README-DEPLOY.md) (`241.085.587` B, `3.072` entradas, `49` resources, SHA-256 `95d54f2d8c4d2e0024ec17be84398f41e564bf80ddb1bb67d89941eeea8401af`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14m_14l`.
- **Pacote Dashboard `1.21.1.0.0.14m`:** `dashboard_1.21.1.0.0.14m.zip` (`1.271.141` B, `76` entradas, SHA-256 `2b9a25f89d82dd7002838639a48e2a629f04c4b2b5e4ed9ec8cf6d6c74464f37`, `DASH_CRC=OK DASH_LEAKS=0`).
- **Cliente ZIP `1.21.1` (mantido):** `arcanemp-client-1.21.1.zip` (`9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704`).
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14m`, **`49` resources**, **`16` mods**).
- **Launcher Rust (`mod_sync.rs`):** fix `CF Error 25` validado (`4/4` testes Rust pass); rebuild de release do Launcher pendente para entrega aos jogadores.

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Preservar `server.json`, `viccs-core.json`, `viccs-characters.json`, demais segredos, `data/overrides/` e `.env` do Dashboard; subir `server_1.21.1.0.0.14m.zip` e `dashboard_1.21.1.0.0.14m.zip`.
2. Publicar `:27080/manifest.json` sem BOM e virar Supabase só após HTTP `200` + SHA-256 (`95d54f2d…` / `2b9a25f8…` / `9c50a860…`).
3. Aceite em jogo (`1360x768` e `1920x1080`): tela mínima `8s` + fila invisível por cargo (`Fundador > Staff > VIP > Padrão`), aba `Fila & Cargos` no Dashboard, indicador de vida + números de dano em PvP, coleta `ALT` por outro jogador e ausência de nodes em paredes de Hogwarts/Hogsmeade.
