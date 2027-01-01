# Deploy Wave `1.20.3.0.0.12y`

- **Commit (`origin/main`):** `5773b49dd19c3c832b723116819e348aeb265102`
- **Pacote:** `server_1.20.3.0.0.12y.zip`
- **Tamanho:** `236137749` bytes
- **SHA-256:** `7f5127992ebb40985ca5d0c529e8e3a2dd775e96d3ac0f9f20fb539c0f68737c`
- **Entradas:** `2820` (`4` atualizadas sobre `12x`, CRC-32 `OK`)
- **Rollback preservado:** `rollback/manifest.json.pre_12y_12x` (manifesto anterior `1.20.3.0.0.12x`)
- **Manifest preparado (UTF-8 sem BOM):** `launcher/manifest.v1.20.3.prepared.json` (`serverVersion: "1.20.3.0.0.12y"`)

## Regras de janela de virada
1. Backup/rollback na VPS antes da extração (`pre_12y`).
2. Extrair preservando segredos locais (`server/server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json`, `server/data/overrides/`).
3. Subir servidor, confirmar no log `[gringottes] Item soulbound gringottes_vault_key registrado em hmp-inventory.` + pacote baixável `HTTP 200` + SHA-256 conferido.
4. **Somente após passo 3:** virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12y`.
