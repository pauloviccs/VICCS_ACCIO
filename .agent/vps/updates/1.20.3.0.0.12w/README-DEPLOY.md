# Deploy Wave `1.20.3.0.0.12w`

- **Commit (`origin/main`):** `6e00fe6def85df8ff9a86e925c23bc3e30cf2495`
- **Pacote:** `server_1.20.3.0.0.12w.zip`
- **Tamanho:** `236089861` bytes
- **SHA-256:** `b72f30bc8be7a90b2394e18910ea974c06b922d5f3a2f05dda3d1d1c841f6335`
- **Arquivos no ZIP:** `2818` (`20` atualizados/adicionados sobre `12v`)
- **Rollback preservado:** `rollback/manifest.json.pre_12w_12v` (manifesto anterior `1.20.3.0.0.12v`)
- **Manifest preparado (UTF-8 sem BOM):** `launcher/manifest.v1.20.3.prepared.json` (`serverVersion: "1.20.3.0.0.12w"`)

## Regras de janela de virada
1. Fazer backup/rollback na VPS antes da extração (`pre_12w`).
2. Extrair preservando segredos locais (`server/server.json`, `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json`, `server/data/overrides/`).
3. Subir servidor e confirmar boot limpo (`viccs_gringottes_accounts/items/ops` criadas no MySQL) + pacote baixável `HTTP 200` + SHA-256 conferido.
4. **Somente após passo 3:** virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12w`.
5. Expansão de Gringottes sai **desativada por padrão** (`priceCrystals: 0`, `maxPurchases: 0`) até a economia definir os valores no painel de balanceamento.
