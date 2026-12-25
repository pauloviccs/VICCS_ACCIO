# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `LIVE — ArcaneMP 1.20.0 (Framework-46.0.0) + Launcher v0.0.9.a + Pacote VPS 1.20.0.0.0.10a PUBLICADOS (2026-12-25)` — VPS atualizada (`:27080` HTTP `200`), Supabase Storage `launcher-updates` (`0.0.9` `.exe` / `.sig` / `latest.json` com SHA-256 conferido via HTTPS, `0.0.5`–`0.0.8` preservados para rollback) e `public.accio_settings.launcher_manifest` atualizados via MCP (`updated_at: 2026-12-25 13:15:28.593994+00`).

## Artefatos Live

- **Servidor VPS (`1.20.0.0.0.10a`):** `.agent/vps/updates/1.20.0.0.0.10a/server_1.20.0.0.0.10a.zip` (`733` arq. / `114.993.220` B / SHA-256 `d19fa7639f12a7ed27d7ad4e8868fd4009e16726145997a39c0efd76495e7c4d` / `LEAKED_COUNT=0`).
- **Cliente Limpo (`1.20.0`):** `http://45.146.81.41:27080/client/arcanemp-client-1.20.0.zip` (`HTTP 200` / `321.703.136` B / SHA-256 `ad5faae24feddfe113bc9af780cfa17fe09cc31bb7ae4d17547fece43e60283a`).
- **Launcher Assinado (`0.0.9.a`):** `https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/launcher-updates/Accio_RP_Launcher_0.0.9_x64-setup.exe` (`HTTP 200` / `8.680.549` B / SHA-256 `c25914d0740bc0c16405de788d61ad3dfb00bb6ca600843fda68e15bb348ef25`) + `.sig` (`448` B) + `latest.json` (`1.220` B, `[OBRIGATÓRIA]`).
- **Manifestos:** `http://45.146.81.41:27080/manifest.json` (`HTTP 200` / `7.263` B) e `public.accio_settings.launcher_manifest` (`0.0.9.a` / `1.20.0` / `46.0.0` / `42` resources).

## Próximos Passos

1. Executar o checklist de reteste in-game em `.agent/vps/updates/1.20.0.0.0.10a/README-DEPLOY.md` (login `1.20.0`, recusa de cliente `1.19.3`, update `0.0.8.a → 0.0.9.a`, aglomeração/de-sync, voice PTT/aba `Voz` em sombra e itens pendentes da leva 7).
2. Testar matriz de acerto pt-BR da PoC `viccs-voice` em campo (`cast: false`) e definir pacotes/gateway de Cristais (`website/src/lib/crystalsCatalog.ts`).
