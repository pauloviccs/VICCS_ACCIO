# Pacote Cumulativo VPS — `1.82.2.0.0.8e` (`ArcaneMP v1.18.2` · `FW 44.4.0` · `Launcher 0.0.6.a`)

Entrega de fechamento do sistema **Notícias ACCIO (Editor Rico Tiptap + Espelhamento Website ⇄ Launcher v2)** sobre a base cumulativa `1.82.2.0.0.8d`.

> [!NOTE]
> Não houve alterações nos scripts/resources do servidor de jogo (`server/resources/*` e `server/data/*` seguem iguais à base `1.82.2.0.0.8d`). O `server.zip` é mantido cumulativo conforme §11 das regras globais, incluindo também os scripts `.ps1`/`.bat` de inicialização/tuning e `server.json`.

- **Arquivo ZIP do servidor:** [`server.zip`](server.zip) (`61.163.556` bytes · `711` arquivos em `server/data/`, `server/resources/`, `server/*.ps1`, `server/*.bat` e `server/server.json`)
- **SHA-256 (`server.zip`):** `919066a734b47834cf2cb08f8e09cb71588a3271d094483d532a9fe2d1c63616`
- **Validação de integridade:** `BAD_SLASH=0`, `LEAKED=0`, `SHA256_MISMATCH=0`
- **Instalador Launcher `0.0.6.a`:** [`launcher/Accio_RP_Launcher_0.0.6_x64-setup.exe`](launcher/Accio_RP_Launcher_0.0.6_x64-setup.exe) (`8.678.918` bytes · SHA-256 `f5eb16bab4ccb94c9c1204b9aa9e859fd9ef6a540653548c52de6e72289b7506`)

---

## 1. Resumo do que esta versão entrega

1. **Banco Supabase (`supabase/migrations/20261217103000_accio_news_rich_body.sql` + `0000_baseline.sql` + testes `supabase/tests/accio_news_rich_body.test.sql`):**
   - Já **aplicado ao vivo** no projeto `ACCIO_Rp` (`siwjyavftankitbdagzo`).
   - Novas colunas em `public.accio_news`: `body_doc jsonb` (`<= 262.144` bytes), `body_version int` (`1` ou `2`) e `cover_alt text`, preservando integralmente o `body` textual legado.
   - Validador recursivo server-side `validate_accio_news_doc` com allowlist fechada (sem HTML cru, `iframe`, `script` ou URL `javascript:`), derivação automática de `body` no servidor e escrita/exclusão (`upsert_accio_news` v2 / `delete_accio_news`) restrita a `admin`/`super_admin` via `public.is_accio_admin()`. `mod` mantém apenas leitura de rascunhos (`is_auth_accio_staff()` no `SELECT`).
   - Novo bucket `accio-news-media` (leitura pública; upload/update/delete restritos via `public.is_accio_admin()`; limite `5 MB`; tipos `image/webp`, `image/png`, `image/jpeg`).

2. **Fonte Compartilhada (`shared/news-content/`) & Sync (`scripts/sync-news-content.mjs`):**
   - Allowlist fechada, validador TS espelhado do SQL, conversor legado (`legacyBodyToNewsDoc`), extração de texto puro, renderer React puro `<NewsContent>` (zero `dangerouslySetInnerHTML`) e CSS `.accio-news-content` com Nova IDV ACCIO (`#0A0808` / `#141010` / `#2B080A` / `#D89B35`, `--hair`, `--house-*`, float colapsando abaixo de `520px`).
   - Verificado por hash via `node scripts/sync-news-content.mjs --check` entre `shared/news-content/`, `website/src/news-content/` e `launcher/src/news-content/`.

3. **Website (`website/`):**
   - Leitura em `NewsSection.tsx` via `<NewsContent>` dentro de `createPortal(..., document.body)` (`z-[80]`) + rótulos unificados (`NEWS_CATEGORY_LABELS`).
   - Editor rico Tiptap v3 (`NewsAdminPanel.tsx` + `NewsRichEditor.tsx` + `newsEditorSchema.ts` + `newsMediaUpload.ts`) carregado via `React.lazy` exclusivamente no `AdminPanelModal.tsx` para `admin`/`super_admin` (`mod` não vê a aba Notícias, zero Tiptap no bundle inicial público).
   - Preview alternável Website (`672px`) / Launcher (`590px`) nos 4 temas de casa (`[data-house-theme]`), rascunho automático em `localStorage` (`Restaurar`/`Descartar`), banner de conversão `v1 → v2` e compressão client-side para `accio-news-media`.

4. **Accio RP Launcher (`v0.0.6.a` / `0.0.6`):**
   - Leitura em `NewsCrystalsModal.tsx` com `<NewsContent>`, colunas `body_doc`, `body_version`, `cover_alt`, rótulos unificados, contenção responsiva e tingimento por casa.
   - Guarda `window.__TAURI_INTERNALS__` em `TitleBar.tsx` e `App.tsx` permitindo execução limpa no navegador de preview/QA sem crash.

---

## 2. Arquivos Preservados na VPS (NÃO sobrescritos pelo `server.zip`)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Binários (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll`) e pastas `test/`, `tests/`, `node_modules/`, `.packages/`, `logs/`.

---

## 3. Passos de Deploy Pendentes (Operação Manual)

1. **Launcher `0.0.6.a` (Auto-Update HTTPS & Ponte CDN):**
   - Suba `launcher/Accio_RP_Launcher_0.0.6_x64-setup.exe`, `.sig` e `latest.json` (sobrescrevendo) para o bucket `launcher-updates` do Supabase Storage conforme [`launcher/NOTAS_PUBLISH_LAUNCHER_0.0.6.a.md`](launcher/NOTAS_PUBLISH_LAUNCHER_0.0.6.a.md).
   - Espelhe o `.exe` + `manifest.json` na CDN HTTP da VPS (`:27080` / `launcher/dist-assets/launcher/`).
2. **Website (`website/`):**
   - Subtree `website/` enviada via fast-forward ao repositório `accio_rp_website.git` — realize o build/deploy do portal hospedado conforme seu fluxo de produção (Vercel/CDN).
3. **Servidor VPS (`45.146.81.41`):**
   - Se a VPS já estiver atualizada na base `1.82.2.0.0.8d`, não há mudança obrigatória nos scripts Node do servidor; se ainda estiver na `1.82.2.0.0.8c` ou anterior, extraia `server.zip` preservando os JSONs privados, remova `server/.packages/` e inicie com `Start_Server_VPS_Turbo.bat`.
4. **Backup da Chave Privada Tauri:**
   - Confirme backup offline seguro de `%USERPROFILE%\.tauri\accio-rp-launcher.key`.

