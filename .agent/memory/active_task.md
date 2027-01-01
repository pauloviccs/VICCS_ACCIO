# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `2027-01-01 — ArcaneMP v1.21.0 (wave 1.21.0.0.0.14e) + Housing Instanciado (wave 1.20.3.0.0.14d) prontos, testados e empacotados localmente`

## Pacotes Auditados & Artefatos Prontos

- **ArcaneMP local:** **`v1.21.0`** (`ArcaneMPServer.exe` `B0074EDD…`, `libnode.dll` `434D0200…`, `ArcaneMPClient.dll` `42D54366…`, `ArcaneMPLauncher.exe` `50E7D679…`).
- **Cliente ZIP `1.21.0`:** `launcher/dist-assets/client/arcanemp-client-1.21.0.zip` (`325.721.021` B, `260` entradas, `CRC=OK`, SHA-256 `03704ea9c14431ca84624e3f649e47b60ab2bc501d293273b790e856cac9a33e`).
- **Pacote Servidor `1.21.0.0.0.14e`:** [README-DEPLOY.md](../vps/updates/1.21.0.0.0.14e/README-DEPLOY.md) (`240.420.517` B, `2.968` entradas, SHA-256 `ea7082402713c6accca40859eda28162f88808be8c61385bbe342910cedf3521`, `CRC=OK LEAKS=0 BOM=0 MANIFEST_NO_BOM=True CF_MODS=16`), rollback `rollback/manifest.json.pre_14e_14d`, manifesto `launcher/manifest.v1.21.0.prepared.json` **sem BOM**.
- **Supabase `public.accio_settings.launcher_manifest`:** mantido em **`1.20.3.0.0.12o`** até deploy na VPS + HTTP `200` + SHA-256 conferidos.

## Próximos Passos (Janela VPS + Aceite em Jogo)

1. Na VPS (`45.146.81.41`), subir `arcanemp-client-1.21.0.zip` em `:27080/client/` e extrair `server_1.21.0.0.0.14e.zip` preservando `server.json` (`16` mods CurseForge, `server-token`, e `"download-origin-secret"` se houver CDN/nginx).
2. Confirmar boot `48/48` (`viccs-housing` + `7` tabelas `viccs_house*`) e novos `.fwpak` com hash em `server/.packages/`.
3. Trocar `:27080/manifest.json` por `launcher/manifest.v1.21.0.prepared.json` **sem BOM**, confirmar HTTP `200` + SHA-256 e só então virar Supabase.
4. Aceite em jogo (`1360x768` e `1920x1080`): `/test1210` (`status`, `squid`, `broom`, `frames`, `region`, `nightwear`, `blink`, `eyes`), voz normalizada, Housing (comprar, decorar, salvar, relogar, visita ACL, zero texto truncado).
