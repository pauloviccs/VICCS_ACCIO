# Active Task — VICCS Accio RP

## Estado Atual

- Nenhuma tarefa de implementação em andamento (**Sincronização Bidirecional de Exclusão de Personagens**, **Atualização ArcaneMP `1.16.1`**, **Polimentos de UI/Book ESC `AvatarPreview`** e **Accio RP Launcher `v0.0.4.a`** concluídos, testados e registrados).
- **Baseline Verificada (`2026-12-01`):**
  - **Servidor (`node --test`):** `73/73` testes passando em `server/resources/viccs-*/test/service.test.js`.
  - **Launcher (`v0.0.4.a`):** `9/9` testes passando em `cargo test` (`launcher/src-tauri`), `npm --prefix launcher run build` (`3.21s`), instalador [`Accio.RP.Launcher_0.0.4_x64-setup.exe`](launcher/dist-assets/launcher/Accio.RP.Launcher_0.0.4_x64-setup.exe) (`8.087.882` bytes, SHA-256 `0fb709e96b421595669e431ab520abd6bfd689369a0e5dae081c56598557da1d`) e filtro estrito exibindo apenas personagens aprovados e não deletados.
  - **Website (`website/`):** sincronizado via `git subtree push` no repositório `accio_rp_website.git` (commit `4f1703d`).
  - **Supabase (`ACCIO_Rp`):** migration `character_delete_sync_20261201` aplicada (`deleted_at`, `deleted_by`, `deleted_reason`, `last_game_character_id` + RPCs `soft_delete_character_application` e `mark_character_application_deleted_by_server`) e `public.accio_settings.launcher_manifest` atualizado para `v0.0.4.a` + `ArcaneMP 1.16.1`.

## Próxima Ação

1. Subir na VPS (`45.146.81.41`): `Accio.RP.Launcher_0.0.4_x64-setup.exe` + `launcher/manifest.json` para a rota HTTP `27080`, executar [`viccs_accio_hogwartsmp_character_delete_sync_20261201.sql`](server/.agent/banco-de-dados/viccs_accio_hogwartsmp_character_delete_sync_20261201.sql) no MariaDB e atualizar os resources `viccs-characters` e `viccs-sorting`.
2. Corrigir os avisos apontados no log da VPS (`hmp-pvp` em `viccs-admin/package.json`, política de `hmp-loot.json` / job `pippins` e `package-secret`), fazer push da branch `main` no `origin` e iniciar a **Fase 3**.
