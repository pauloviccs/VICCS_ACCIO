# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — Wave 1.21.1.0.0.14n (PvP HUD igual aos mobs, debuffs pesados + Imperius Mente Controlada, VFX no alvo para todos, UI ajustável) pronta e auditada; Housing Sala Precisa parado na Fase 0 aguardando aprovação`

## Artefatos Prontos (`14n`)

- **Pacote Servidor `1.21.1.0.0.14n`:** [README-DEPLOY.md](../vps/updates/1.21.1.0.0.14n/README-DEPLOY.md) (`241.127.635` B, `3.078` entradas, `49` resources, SHA-256 `8edaf4160e59483eb0d11bd3a9b8258e4ae37e6033c66445bf08f3c6224db715`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True`), rollback `rollback/manifest.json.pre_14n_14m`.
- **Dashboard `14m` (mantido — descobre coleção `debuffs` automaticamente):** `dashboard_1.21.1.0.0.14m.zip` (`2b9a25f89d82dd7002838639a48e2a629f04c4b2b5e4ed9ec8cf6d6c74464f37`, `34/34` pass).
- **Manifesto sem BOM:** `launcher/manifest.json` (`serverVersion = 1.21.1.0.0.14n`, **`49` resources**, **`16` mods**).

## Próximos Passos

1. Aprovação do usuário na **Fase 0 — Housing Sala Precisa** (zero código em `viccs-housing` até aprovação).
2. Janela VPS `14n`: preservar segredos/`overrides/`, extrair `server_1.21.1.0.0.14n.zip`, reiniciar (`49/49`), publicar `:27080/manifest.json` sem BOM, conferir HTTP `200` + SHA-256 antes de virar Supabase.
