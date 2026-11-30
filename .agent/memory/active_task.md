# Active Task — VICCS Accio RP

## Estado Atual
- Nenhuma tarefa de implementação em andamento (sessão concluída com o **Accio RP Launcher `v0.0.1.a`**, correções pós-teste de runtime/teleporte F4 e guia completo em [`launcher/.agent/updating/GUIA_ATUALIZACAO_E_SINCRONIA.md`](../../launcher/.agent/updating/GUIA_ATUALIZACAO_E_SINCRONIA.md), devidamente registrados no `changelog.md`).
- **Baseline Verificada (`2026-11-30`):**
  - `node --test server/resources/viccs-*/test/service.test.js`: `56/56` passando (`0` falhas).
  - `cargo test` (`launcher/src-tauri`): `6/6` passando (`0` falhas).
  - `launcher/` (`npm run build` + `npm run tauri:build`): `accio-rp-launcher.exe` (`18.249.216` bytes) e `Accio RP Launcher_0.0.1_x64-setup.exe` (`8.056.023` bytes) compilados com êxito.
  - `website/` (`npx tsc --noEmit`): `0` erros.
  - **Supabase Cloud (`ACCIO_Rp`):** `public.accio_settings.launcher_manifest` (`v0.0.1.a`, server `0.4.5`, mod `#1520949`) e RPC `issue_server_join_ticket` ativos e verificados via REST.

## Próxima Ação
1. Atualizar na VPS (`45.146.81.41:27016`) o `server.json` (`"mods": ["1520949"]` como array de strings) e os resources `viccs-characters`, `viccs-admin` e `viccs-ui`, reiniciar o servidor e retestar o teleporte F4 do **Beco Diagonal** conectado via **Accio RP Launcher (`v0.0.1.a`)**.
2. Quando solicitado, realizar commit/push consolidado no monorepo (`VICCS_ACCIO.git`) + `accio_rp_website.git`, publicar a Release `launcher-v0.0.1.a` no GitHub com o instalador NSIS e iniciar a **Fase 3** (`viccs-houses` expandido, `viccs-spells`, `viccs-inventory`, `viccs-economy`, `viccs-combat`, `viccs-classes`, `viccs-quests`).
