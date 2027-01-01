# Deploy Wave `1.20.3.0.0.12z`

- **Commit (`origin/main`):** `5b0908e33247a1dc587999f0a36b9dcc82efde7e`
- **Pacote:** `server_1.20.3.0.0.12z.zip`
- **Tamanho:** `236191941` bytes
- **SHA-256:** `02b9ad222b427f96dfe52a4746ffe3ebb9a9855011d154e913dc925c8f70fcd2`
- **Entradas:** `2826` (`16` atualizadas/novas sobre `12y`, CRC-32 `OK`)
- **Rollback preservado:** `rollback/manifest.json.pre_12z_12y` (manifesto anterior `1.20.3.0.0.12y`)
- **Manifest preparado (UTF-8 sem BOM):** `launcher/manifest.v1.20.3.prepared.json` (`serverVersion: "1.20.3.0.0.12z"`)

## Regras de janela de virada
1. Backup/rollback na VPS antes da extração (`pre_12z`).
2. Extrair preservando segredos locais (`server/server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json`, `server/data/overrides/`).
3. Subir servidor, confirmar criação das tabelas `viccs_market_listings/deliveries/trades/ops` no MySQL + pacote baixável `HTTP 200` + SHA-256 conferido.
4. **Somente após passo 3:** virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12z`.
5. No Builder (`/builder`), vincular **`market_open`** ao NPC/balcão do Mercado Global.
