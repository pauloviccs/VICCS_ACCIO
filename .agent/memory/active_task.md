# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `IDLE / ENTREGA 1.19.3.0.0.9a & LAUNCHER v0.0.8.a PUBLICADOS NO SUPABASE (2026-12-20)` — **ArcaneMP `1.19.3` (`FW 45.2.0`)** no ar na VPS, **`Accio RP Launcher v0.0.8.a`** (`0.0.8`, com Hero de notícias em slide + aviso flutuante `FloatingUpdateToast` + `[OBRIGATÓRIA]`) publicado em `launcher-updates` e `accio_settings.launcher_manifest` sincronizado (`0.0.8.a` / `1.19.3` / `45.2.0` / `41` resources). Portal Web [`https://acciorp.vercel.app/`](https://acciorp.vercel.app/) live com Notícias v2 + `AccioIcon` + `Navbar`.

## Aplicado no Supabase (`ACCIO_Rp` — `siwjyavftankitbdagzo`)

- **Migrations versionadas (`supabase/migrations/`):** [`0000_baseline.sql`](../../supabase/migrations/0000_baseline.sql) + [`20261217103000_accio_news_rich_body.sql`](../../supabase/migrations/20261217103000_accio_news_rich_body.sql) (Notícias v2 `body_doc`/`body_version`/`cover_alt`, allowlist `validate_accio_news_doc`, RPCs `upsert_accio_news`/`delete_accio_news` restritas a `admin`/`super_admin`, bucket `accio-news-media`).
- **Storage (`launcher-updates` & `accio_settings`):** **`0.0.8.a`** publicada (`Accio_RP_Launcher_0.0.8_x64-setup.exe` `8.683.470` B, `.sig` `448` B, `latest.json` `1.197` B com `[OBRIGATÓRIA]`), SHA-256 conferido via HTTPS, **`0.0.5`–`0.0.7` preservadas** para rollback, e `public.accio_settings.launcher_manifest` atualizado (`0.0.8.a` / `1.19.3` / `FW 45.2.0` / `41` resources).
- **Portal Web (`https://acciorp.vercel.app/`):** `AccioIcon` (`18` variantes SVG animadas), `Navbar` reorganizada, `MusicPlayerWidget` `360px` (`405178a`), Notícias v2 + `NewsAdminPanel` lazy e abertura sob demanda de `Validação`.

## Entregas desta Rodada (`2026-12-20`)

- `7de4324`: Etapa 1 — `ArcaneMP 1.19.3` / `FW 45.2.0`, voice chat `3 / 7 / 15 m`, docs/skills/rules atualizados.
- `eb3d6f0`: Etapa 2 — `NewsHeroCarousel` estilo Riot Client consumindo `public.accio_news` real.
- `8d74fe3`: Etapa 3 — `FloatingUpdateToast` (mesmo fluxo `handleApplyUpdate`, estados completos, dispensa por sessão, `z-40` abaixo do modal `z-50`).
- `dffe193`: Etapa 4 — `Launcher v0.0.8.a` assinado, `arcanemp-client-1.19.3.zip` (`257` arq., `321.673.208` B), `manifest.json`, `latest.json` (`[OBRIGATÓRIA]`) e pacote VPS `.agent/vps/updates/1.19.3.0.0.9a/` (`server.zip` `715` arq., `0` segredos).
- **Validação final:** `218/218` testes servidor, `10/10` Rust (`cargo test`), `10/10` Notícias/Editor, `sync-news-content.mjs --check` OK e QA visual em `1060x660`, `1280x760` e `1600x900`.

## Pendências Operacionais Restantes (Paulo)

1. **CDN `:27080` na VPS:** copiar `arcanemp-client-1.19.3.zip` para `C:\launcher\dist-assets\client\` e confirmar `manifest-server.mjs` + firewall TCP `27080` (deu timeout externo durante a checagem de `2026-12-20`).
2. **Teste em jogo (`1.19.3`):** validar atualização `0.0.7.a → 0.0.8.a`, feitiços em vassoura, altura real, animações por gênero/disfarce, voz `3/7/15 m` e mod `#1520949`.
3. **Cristais (Comercial) & Backup Chave Tauri:** definir pacotes/preços BRL e gateway em `website/src/lib/crystalsCatalog.ts`; manter backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key`.
4. **Push Git (quando quiser):** commits locais `7de4324`, `eb3d6f0`, `8d74fe3`, `dffe193` (+ commit final de docs) aguardam push.
