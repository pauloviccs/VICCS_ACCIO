# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `IDLE / 3 LEVAS SWARM (A–K) + hmp-loot 0.13.0 + PACOTE 1.19.3.0.0.9b PRONTOS & PUBLICADOS (2026-12-21)` — `12` commits locais enviados ao `origin/main`, **`280/280` testes servidor (`21` suítes)**, **`10/10` Rust**, **`10/10` Notícias/Editor**, **`sync --check` OK**, **`hmp-loot 0.13.0`** atualizado isoladamente (deps fixadas em `0.12.0`, outros 29 `hmp-*` mantidos em `0.12.0`) e pacote VPS cumulativo `.agent/vps/updates/1.19.3.0.0.9b/server.zip` (`720` arq. / `114.889.834` B / `0` segredos).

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

1. **Deploy VPS `1.19.3.0.0.9b`:** fazer backup `server_backup_1.19.3.0.0.9a/`, extrair `server.zip` (`SHA-256: f3e75e34af5b54b6d187c56581d59673825c6769b56de260084486ab2abccd8b`), limpar `server/.packages/` e subir com `Start_Server_VPS_Turbo.bat`.
2. **Reteste em equipe:** seguir checklist completo em `.agent/vps/updates/1.19.3.0.0.9b/README-DEPLOY.md` (`hmp-loot` sem `"no Lootables builtin"`, `Expulso`/slot 5, Londres `0x8020cbbd`, `nativeAdoption`, `acromantula_venom`, no-fly, NPCs `'none'`, inventário `1360x768`, nameplates/caldeirão/`Core`).
3. **Limitações upstream (`ArcaneMP 1.19.3` / `foundations 0.13.0`):** `player.setScale` (só `Npc.setScale`), troca autoritativa de vassoura, oclusão/ducking acústicos Wwise, `Spells.cast(4)` no slot 5 e atualização futura dos outros 29 `hmp-*` para `0.13.0` (mediante autorização por recurso).
4. **CDN `:27080` / Cristais / Chave Tauri:** confirmar firewall TCP `27080`, definir pacotes/gateway em `website/src/lib/crystalsCatalog.ts` e manter backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key`.
