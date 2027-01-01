# Deploy Wave 1.20.3.0.0.13a

- **Commit:** `29fa499ff0f0fd480376650f467769d310140f34` (`origin/main`)
- **Pacote:** `server_1.20.3.0.0.13a.zip`
- **Tamanho:** `236220485` bytes
- **SHA-256:** `a66b33f842396c7d4c942b89502af2e334837e86e88908d3d29768ba4b810d09`
- **Rollback preservado:** `rollback/manifest.json.pre_13a_12z`
- **Manifesto preparado (sem BOM):** `launcher/manifest.v1.20.3.prepared.json` (`13` mods CurseForge com `priority`, `group`, `sha256`, `size`, `downloadUrl`).

## Ordem segura de virada
1. Preservar backup da VPS (`pre_13a`) antes de extrair.
2. Subir `server_1.20.3.0.0.13a.zip` e reiniciar o servidor ArcaneMP; conferir boot limpo.
3. Conferir HTTP 200 e SHA-256 do pacote baixável antes de virar `public.accio_settings.launcher_manifest` (hoje mantido em `1.20.3.0.0.12o`).
4. **Nota:** os 6 itens pendentes/substituídos (WCRP #3, MM Hogwarts Hairstyle CAP #10, Character #12, More Hair Colors #14, First Person #16 nativo, Director Cam #17 nativo) estão documentados em `viccs-core/config/mods-registry.default.json`.
