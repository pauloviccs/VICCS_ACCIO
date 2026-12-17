# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `IDLE / ENTREGA 1.82.2.0.0.8e CONCLUÍDA (NOTÍCIAS RICAS v2 & LAUNCHER 0.0.6.a ASSINADO)` — Base **ArcaneMP `1.18.2` (`FW 44.4.0`)**, Launcher **`0.0.6.a`** (`0.0.6`) com Auto-Update nativo Tauri 2 assinado, Editor Rico Tiptap lazy no Website + renderização espelhada `<NewsContent>` Website ⇄ Launcher (`shared/news-content/`) e migration `20261217103000_accio_news_rich_body` aplicada ao vivo no projeto Supabase `ACCIO_Rp` (`siwjyavftankitbdagzo`).

## Aplicado no Supabase (`ACCIO_Rp` — `siwjyavftankitbdagzo`)

- **Migrations versionadas (`supabase/migrations/`):** [`0000_baseline.sql`](../../supabase/migrations/0000_baseline.sql) (fotografia read-only do estado real) + [`20261217103000_accio_news_rich_body.sql`](../../supabase/migrations/20261217103000_accio_news_rich_body.sql) aplicada ao vivo (sobre base `20261217063910` + `20261217064010`, sem alterar notícias legadas).
- **Schema Notícias v2 (`public.accio_news`):** colunas aditivas `body_doc jsonb` (`<= 262.144` bytes), `body_version integer NOT NULL DEFAULT 1 CHECK IN (1, 2)` e `cover_alt text`; `body` textual derivado no servidor para busca, fallback e launchers antigos.
- **Autorização & Allowlist Fechada:** escrita/exclusão via RPC (`upsert_accio_news` v2 com `14` parâmetros e `delete_accio_news`) restrita a `admin`/`super_admin` via `public.is_accio_admin()`; `EXECUTE` revogado de `PUBLIC`/`anon`; `mod` mantém leitura de rascunhos via `public.is_auth_accio_staff()` no `SELECT`. Validador recursivo `validate_accio_news_doc` recusa HTML cru, `iframe`, links `javascript:`/`http:`, atributos extras e imagens externas.
- **Storage (`accio-news-media`):** bucket público para leitura (`5 MB`, `image/webp`, `image/png`, `image/jpeg`, sem SVG/GIF); upload/update/delete restritos a `admin`/`super_admin` via `public.is_accio_admin()`.
- **Fonte Compartilhada & Editor:** [`shared/news-content/`](../../shared/news-content/) espelhado via [`scripts/sync-news-content.mjs`](../../scripts/sync-news-content.mjs) (`--check`) para `website/src/news-content/` e `launcher/src/news-content/`; editor Tiptap v3 (`NewsAdminPanel.tsx` / `NewsRichEditor.tsx`) isolado em chunk `React.lazy` dentro de `website/` (zero Tiptap no bundle público inicial e no Launcher).
- **Storage (`launcher-updates` & `accio_settings`):** artefatos da `0.0.6.a` (`Accio_RP_Launcher_0.0.6_x64-setup.exe`, `.sig` e `latest.json`) publicados ao vivo via HTTPS HTTP 200 (com `0.0.5` preservado); `public.accio_settings.launcher_manifest` sincronizado via Supabase MCP para `0.0.6.a` (`ArcaneMP 1.18.2`, `41` resources, URL HTTPS direta para transição de clientes `0.0.4.a+`).
- **Validação Local & Ao Vivo (`2026-12-17`):** QA em navegador real (`:3000` Website + `:1420` Launcher), correções ao vivo de `StrictMode`/`commands`, modal de leitura em `createPortal` (`z-[80]`) e guarda `window.__TAURI_INTERNALS__`; **`10/10` testes Notícias/Editor** (`node --test`), **`sync --check` OK**, **`10/10` testes Rust** (`cargo test`), builds `website` e `launcher` `v0.0.6.a` verdes.

## Pendências Operacionais Restantes (Paulo)

1. **Espelho CDN `:27080` na VPS (opcional para clientes sem Supabase):** copiar `Accio_RP_Launcher_0.0.6_x64-setup.exe` + `manifest.json` para `launcher/dist-assets/launcher/` caso utilize o manifesto HTTP local `:27080`.
2. **Deploy Portal Web & VPS:** publicar build de produção da subtree `website/` (`accio_rp_website.git` em `1ac06d1`), executar `git push origin main` quando desejar enviar os commits locais e confirmar extração do pacote `server.zip` caso a VPS ainda esteja anterior à `1.82.2.0.0.8d`.
3. **Cristais (Comercial) & Backup Chave Tauri:** definir pacotes/preços BRL e gateway em `website/src/lib/crystalsCatalog.ts`; manter backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key`.
4. **Próxima Fase (Phase 5 — não iniciada):** sistemas futuros em `.agent/implementation-plans/sistemas-futuros/` somente após validação desta entrega.
