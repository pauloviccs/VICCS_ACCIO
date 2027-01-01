# Deploy Wave `1.20.3.0.0.12x`

- **Commit (`origin/main`):** `7b7eef2c33564c2a5de086e254a86f2fc4ca7229`
- **Pacote:** `server_1.20.3.0.0.12x.zip`
- **Tamanho:** `236136667` bytes
- **SHA-256:** `bfb0a2cc829a2d2201c96f9984228f1c21a0166e78eef77d7f541077eb2c4d84`
- **Entradas:** `2820` (`14` atualizadas/novas sobre `12w`, `0` duplicatas, CRC-32 `OK`)
- **Rollback preservado:** `rollback/manifest.json.pre_12x_12w` (manifesto anterior `1.20.3.0.0.12w`)
- **Manifest preparado (UTF-8 sem BOM):** `launcher/manifest.v1.20.3.prepared.json` (`serverVersion: "1.20.3.0.0.12x"`)

## Regras de janela de virada
1. Backup/rollback na VPS antes da extração (`pre_12x`).
2. Extrair preservando segredos locais (`server/server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json`, `server/data/overrides/`).
3. Subir servidor, confirmar boot limpo e pacote baixável `HTTP 200` + SHA-256 conferido.
4. **Somente após passo 3:** virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12x`.
5. No Builder (`viccs-builder`), vincular ao NPC de Gringottes as ações `gringottes_issue_key` (abre conta e entrega chave soulbound) e `gringottes_vault` (abre o cofre exigindo a chave).
