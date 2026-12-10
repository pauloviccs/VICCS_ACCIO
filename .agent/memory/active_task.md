# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `CONCLUÍDA` (Pacote VPS `1.17.4.0.0.7c`, endurecimento RLS/whitelist no Supabase e sincronização de overview/memória em **2026-12-10**).

## Entregas Recentes Consolidadas
- **Pacote VPS Mais Recente (`1.17.4.0.0.7c` — pronto para deploy):**
  - Configurado `"server-token"` oficial da masterlist ArcaneMP `1.17.4` em `server/server.json` (`128` slots, sem senha fixa).
  - Endurecido portão de entrada em `server/data/viccs-characters.example.json` (`"requireWhitelistVerification": true`, `"allowAssertedDiscordInDev": false`) e no Supabase `ACCIO_Rp` via migration `harden_rls_and_join_ticket_gate` (fechamento de escrita pública RLS em `character_applications`, `user_roles`, `accio_settings`; `get_total_applications_count()`; `issue_server_join_ticket` exigindo ficha `approved` e não deletada).
  - Inclui todas as entregas da `1.17.4.0.0.7b` (`colliders.js`, `#hud-npc-nametags` + `viccs:ui:menuState`, FreeCam `RMB`, `190/190` testes aprovados; `server.zip` com `615` entradas, `15.604.957` bytes, SHA-256 `b480be3deda00959c741fe393b83ada404a37df3291b56958eab08835af00036`).
- **Auditoria de Logs (`0..35`) & Memória Histórica:**
  - Registro definitivo mantido em [`.agent/memory/past_bugs.md`](past_bugs.md) (com `logs/36` validado localmente em `2026-12-10` para `127.0.0.1:27016`).
- **Sincronização do Cortex & Documentação:**
  - Atualizados [`.agent/overview/PROJECT_STATUS.md`](../overview/PROJECT_STATUS.md), [`README.md`](../../README.md), [`.agent/memory/active_task.md`](active_task.md), [`.agent/memory/todos.md`](todos.md) e [`.agent/memory/changelog.md`](changelog.md).

## Próximo Passo Operacional
- Extrair `.agent/vps/updates/1.17.4.0.0.7c/server.zip` na VPS, aplicar `"requireWhitelistVerification": true` e `"allowAssertedDiscordInDev": false` no `server/data/viccs-characters.json` da VPS, liberar `27016/UDP` + `27017/TCP` e validar masterlist, gate de whitelist, colisão física NPCs/props, nametags sem overlap e câmera `RMB` no `/builder`, além de sincronizar `accio_settings.launcher_manifest` no Supabase com o `launcher/manifest.json` (`1.17.4`, `41` resources).
