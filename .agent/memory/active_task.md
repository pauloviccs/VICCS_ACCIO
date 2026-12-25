# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `PRONTO PARA VIRADA / AGUARDANDO AUTORIZAÇÃO — ArcaneMP 1.20.0 (Framework-46.0.0) + Launcher v0.0.9.a + Pacote VPS 1.20.0.0.0.10a (2026-12-25)` — todos os artefatos locais gerados e auditados (`369/369` testes servidor em `33` suítes, `10/10` Rust `cargo test`, `10/10` Notícias/Editor, `sync --check` OK). **Nenhum** deploy VPS, upload, mutação live em `accio_settings` ou `git push` foi executado (travas respeitadas).

## Artefatos Prontos Localmente

- **Servidor VPS (`1.20.0.0.0.10a`):** `.agent/vps/updates/1.20.0.0.0.10a/server_1.20.0.0.0.10a.zip` (`733` arq. / `114.993.220` B / SHA-256 `d19fa7639f12a7ed27d7ad4e8868fd4009e16726145997a39c0efd76495e7c4d` / `LEAKED_COUNT=0` / `BAD_CRC=None` / `BAD_SLASH=0` / `42` resources / patch `hmp-inventory` + `hmp-loot 0.13.0` + `viccs-voice` com dep `viccs-core` e `cast: false`).
- **Cliente Limpo (`1.20.0`):** `launcher/dist-assets/client/arcanemp-client-1.20.0.zip` (`258` arq. / `321.703.136` B / SHA-256 `ad5faae24feddfe113bc9af780cfa17fe09cc31bb7ae4d17547fece43e60283a` / zips antigos `1.15.1`–`1.19.3` removidos).
- **Launcher Assinado (`0.0.9.a`):** `Accio RP Launcher_0.0.9_x64-setup.exe` (`8.680.549` B / SHA-256 `c25914d0740bc0c16405de788d61ad3dfb00bb6ca600843fda68e15bb348ef25`) + `.sig` (`448` B).
- **Manifestos:** `launcher/manifest.json` (`42` resources, `1.20.0`, `FW 46.0.0`, `0.0.9.a`) e `launcher/latest.json` (`v0.0.9`, `[OBRIGATÓRIA]`).

## Aguardando Autorização do Paulo para Executar a Virada

1. Deploy manual na VPS (`Windows Server`, `UTC-08:00` Pacific = Bahia `-5h`): backup `server_backup_1.19.3.0.0.9e/` → extrair `server_1.20.0.0.0.10a.zip` → limpar `server/.packages/` → subir `Start_Server_VPS_Turbo.bat`.
2. Publicação no CDN `:27080`: `arcanemp-client-1.20.0.zip`, `Accio_RP_Launcher_0.0.9_x64-setup.exe` e `manifest.json`.
3. Publicação no Supabase Storage `launcher-updates` (`0.0.9` `.exe` + `.sig`, mantendo `0.0.5`–`0.0.8` para rollback), update de `public.accio_settings.launcher_manifest` via MCP (preservando `countdown_timer`, notícias, jogadores e Cristais) e, por último, `latest.json`.
4. `git push` (somente após autorização) e execução do checklist in-game em `.agent/vps/updates/1.20.0.0.0.10a/README-DEPLOY.md`.
