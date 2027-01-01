# Deploy Wave 1.21.0.0.0.14e — ArcaneMP v1.21.0 + Housing (`14d`)

- **Pacote Servidor:** `server_1.21.0.0.0.14e.zip`
- **Tamanho:** `240420517` bytes | **Entradas:** `2968` (`7` arquivos sobre `14d`, incl. `ArcaneMPServer.exe` `1.21.0`, `libnode.dll` `1.21.0`, `server.example.json`, `viccs-voice/package.json`, `viccs-admin/server/{smoke-1210,commands}.js`, `tests/arcanemp-1210-migration.test.js`)
- **SHA-256 Servidor:** `ea7082402713c6accca40859eda28162f88808be8c61385bbe342910cedf3521`
- **Auditoria:** `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True CF_MODS=16`
- **Pacote Cliente:** `launcher/dist-assets/client/arcanemp-client-1.21.0.zip` (`325721021` bytes, `260` entradas, `CRC=OK`)
- **SHA-256 Cliente:** `03704ea9c14431ca84624e3f649e47b60ab2bc501d293273b790e856cac9a33e`
- **Rollback preservado:** `rollback/manifest.json.pre_14e_14d`
- **Manifesto preparado (UTF-8 sem BOM):** `launcher/manifest.v1.21.0.prepared.json`

## Mudanças críticas ArcaneMP v1.21.0 (Players e servidor atualizam juntos!)
- **Voice normalization:** microfones baixos e altos nivelados (grito continua mais alto; mic muito baixo leva alguns segundos de fala). Zero `getUserMedia` nas UIs CEF atuais.
- **CEF & Billboards:** CPU rendering em drivers AMD < Adrenalin `26.1.1` ou após 2 GPU crashes; 1 processo por resource (`viccs-ui`: `14` views); **billboard budget `0/32`**.
- **Pacotes `.fwpak` com hash + `download-origin-secret`:** reenviar novos nomes ao CDN se copiar à mão; campo opcional `download-origin-secret` adicionado em `server/server.example.json`.
- **Telemetria MafiaHub:** `server-token` ativo (`<SET>`) envia perf, contagem e crashes 1×/min à MafiaHub.
- **Smoke test staff (`/test1210`):** `status`, `squid` (`World.startEvent`), `broom` (`Broom.setDismountEnabled`), `frames` (`Frames.getStats`), `region`, `nightwear`, `blink`, `eyes`.

## Janela de virada (VPS `45.146.81.41`)
1. Preservar `server/server.json` (`16` IDs CurseForge, `server-token`, adicionar `"download-origin-secret"` se usar CDN/nginx), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json` e `server/data/overrides/`.
2. Subir `arcanemp-client-1.21.0.zip` em `:27080/client/` e `server_1.21.0.0.0.14e.zip` no servidor; confirmar boot `48/48` (`viccs-housing` + `7` tabelas `viccs_house*`) e novos `.fwpak` com hash.
3. Trocar `:27080/manifest.json` por `launcher/manifest.v1.21.0.prepared.json` **sem BOM**.
4. **Somente após HTTP `200` e SHA-256 conferidos** (`ea708240…` server, `03704ea9…` client): virar `public.accio_settings.launcher_manifest` no Supabase (mantido em `1.20.3.0.0.12o`).
5. Executar `/test1210` em jogo (voz normalizada, `squid`, `broom`, `frames`, `region`, `nightwear`, `blink`, `eyes`) + aceite Housing (`1360x768` e `1920x1080`).

