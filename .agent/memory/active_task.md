# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `IDLE / LEVA 7 SWARM (V–AA) + Pvp.getVitals (spells) + isDead recovery + PATCH hmp-inventory + PACOTE 1.19.3.0.0.9e PUBLICADOS (2026-12-21)` — `8` commits enviados ao `origin/main` (`a483071..` + docs), **`365/365` testes servidor (`32` suítes)**, **`10/10` Rust**, **`10/10` Notícias/Editor**, **`sync --check` OK**, e pacote VPS cumulativo `.agent/vps/updates/1.19.3.0.0.9e/server_1.19.3.0.0.9e.zip` (`733` arq. / `114.969.370` B / `0` segredos).

## Aplicado no Supabase (`ACCIO_Rp` — `siwjyavftankitbdagzo`)

- **Migrations versionadas (`supabase/migrations/`):** [`0000_baseline.sql`](../../supabase/migrations/0000_baseline.sql) + [`20261217103000_accio_news_rich_body.sql`](../../supabase/migrations/20261217103000_accio_news_rich_body.sql) (Notícias v2 `body_doc`/`body_version`/`cover_alt`, allowlist `validate_accio_news_doc`, RPCs `upsert_accio_news`/`delete_accio_news` restritas a `admin`/`super_admin`, bucket `accio-news-media`).
- **Storage (`launcher-updates` & `accio_settings`):** **`0.0.8.a`** publicada (`Accio_RP_Launcher_0.0.8_x64-setup.exe` `8.683.470` B, `.sig` `448` B, `latest.json` `1.197` B com `[OBRIGATÓRIA]`), SHA-256 conferido via HTTPS, **`0.0.5`–`0.0.7` preservadas** para rollback, e `public.accio_settings.launcher_manifest` atualizado (`0.0.8.a` / `1.19.3` / `FW 45.2.0` / `41` resources).
- **Portal Web (`https://acciorp.vercel.app/`):** `AccioIcon` (`18` variantes SVG animadas), `Navbar` reorganizada, `MusicPlayerWidget` `360px` (`405178a`), Notícias v2 + `NewsAdminPanel` lazy e abertura sob demanda de `Validação`.

## Entregas desta Rodada (`2026-12-20`)

- `7de4324`: Etapa 1 — `ArcaneMP 1.19.3` / `FW 45.2.0`, voice chat `3 / 7 / 15 m`, docs/skills/rules atualizados.
- `eb3d6f0`: Etapa 2 — `NewsHeroCarousel` estilo Riot Client consumindo `public.accio_news` real.
- `8d74fe3`: Etapa 3 — `FloatingUpdateToast` (mesmo fluxo `handleApplyUpdate`, estados completos, dispensa por sessão, `z-40` abaixo do modal `z-50`).
- `dffe193`: Etapa 4 — `Launcher v0.0.8.a` assinado, `arcanemp-client-1.19.3.zip` (`257` arq., `321.673.208` B), `manifest.json`, `latest.json` (`[OBRIGATÓRIA]`) e pacote VPS `.agent/vps/updates/1.19.3.0.0.9a/` (`server.zip` `715` arq., `0` segredos).
- **Validação final (`2026-12-21`):** `218/218` testes servidor (`11` suítes), `10/10` Notícias/Editor, `sync-news-content.mjs --check` OK; `10/10` Rust (`cargo test`) e QA visual em `1060x660`, `1280x760` e `1600x900` validados em `2026-12-20`.

## Pendências Operacionais Restantes (Paulo)

1. **Deploy VPS `1.19.3.0.0.9e` (manual pelo Paulo):** fazer backup `server_backup_1.19.3.0.0.9d/`, extrair `server_1.19.3.0.0.9e.zip` (`SHA-256: b9b5e1418cd8e1059d26e8827768c7cf1d494cc0eb39c773184ee36a4b5791f0`), limpar `server/.packages/` e subir com `Start_Server_VPS_Turbo.bat`. *(Nota: `hmp-inventory/dist/server.js` patchado já está incluído no zip; ver `.agent/context/hmp-inventory-local-patch.md`.)*
2. **Reteste in-game:** seguir checklist em `.agent/vps/updates/1.19.3.0.0.9e/README-DEPLOY.md` (`/voice` sem travar, aba `Voz` calibrando, preview do inventário `ready`, relog sem descarte de vassoura, fome/sede drenando vida, Wiggenweld curando/recusando cheia, logs `[viccs-ui][wand-fsm]`).
3. **Limitações upstream (`ArcaneMP 1.19.3` / `foundations 0.13.0`):** `player.setScale` (só `Npc.setScale`), troca autoritativa de vassoura, oclusão/ducking acústicos Wwise, `Spells.cast(4)` no slot 5 e atualização futura dos outros 29 `hmp-*` para `0.13.0` (mediante autorização por recurso).
4. **CDN `:27080` / Cristais / Chave Tauri:** confirmar firewall TCP `27080`, definir pacotes/gateway em `website/src/lib/crystalsCatalog.ts` e manter backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key`.
