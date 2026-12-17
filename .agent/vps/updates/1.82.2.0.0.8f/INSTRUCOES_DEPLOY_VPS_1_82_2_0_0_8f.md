# Pacote Cumulativo VPS — `1.82.2.0.0.8f` (`ArcaneMP v1.18.2` · `FW 44.4.0` · `Launcher 0.0.7.a`)

Entrega de correção definitiva da URL oficial do portal (`https://acciorp.vercel.app`) em toda a integração do **Accio RP Launcher (`v0.0.7.a` / `0.0.7`)**, templates `.env.example`, metadados Open Graph e placeholder do editor no `website/`.

> [!NOTE]
> Não houve alterações nos scripts/resources do servidor de jogo (`server/resources/*` e `server/data/*` seguem idênticos à base `1.82.2.0.0.8d` / `8e`). O `server.zip` é mantido cumulativo conforme §11 das regras globais.

- **Arquivo ZIP do servidor:** [`server.zip`](server.zip) (`61.163.556` bytes · `711` arquivos em `server/data/`, `server/resources/`, `server/*.ps1`, `server/*.bat` e `server/server.json`)
- **SHA-256 (`server.zip`):** `919066a734b47834cf2cb08f8e09cb71588a3271d094483d532a9fe2d1c63616`
- **Validação de integridade:** `BAD_SLASH=0`, `LEAKED=0`, `MISMATCH=0`
- **Instalador Launcher `0.0.7.a`:** [`launcher/Accio_RP_Launcher_0.0.7_x64-setup.exe`](launcher/Accio_RP_Launcher_0.0.7_x64-setup.exe) (`8.688.943` bytes · SHA-256 `d2dc4803ced9cec18eaafa3568074db44e39563fb7a9f074a04cf43e3b3d94ae`)

---

## 1. Resumo das Alterações desta Versão (`0.0.7.a`)

1. **Launcher (`launcher/`):**
   - [`launcher/src/lib/supabase.ts`](../../../../launcher/src/lib/supabase.ts): `PORTAL_URL` corrigido de `https://acciorp.com.br` para `https://acciorp.vercel.app` (com normalização sem barra final).
   - [`launcher/.env.example`](../../../../launcher/.env.example): `VITE_PORTAL_URL` atualizado para `https://acciorp.vercel.app`.
   - [`launcher/src/components/NewsCrystalsModal.tsx`](../../../../launcher/src/components/NewsCrystalsModal.tsx): botão `"Ver no Portal"` corrigido para abrir `${PORTAL_URL}/#news-section` (`https://acciorp.vercel.app/#news-section`), mantendo abertura externa de `PORTAL_URL` e de links CTA (`isValidAccioHttpsUrl(selectedPost.cta_url)`).
   - Bump para **`0.0.7.a`** (`0.0.7`) em `package.json`, `tauri.conf.json`, `Cargo.toml`, `src/manifest.rs`, `manifest.example.json`, `manifest.json`, `latest.json`, `App.tsx` e `SettingsStage.tsx`.
2. **Website (`website/`):**
   - [`website/index.html`](../../../../website/index.html): `<meta property="og:url">` atualizado para `https://acciorp.vercel.app/`.
   - [`website/src/components/NewsAdminPanel.tsx`](../../../../website/src/components/NewsAdminPanel.tsx): placeholder da URL do botão CTA atualizado para `https://acciorp.vercel.app/...`.

---

## 2. Arquivos Preservados na VPS (NÃO sobrescritos pelo `server.zip`)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Binários (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll`) e pastas `test/`, `tests/`, `node_modules/`, `.packages/`, `logs/`.

---

## 3. Passos de Deploy Pendentes

1. **Launcher `0.0.7.a` no Supabase Storage:** suba [`Accio_RP_Launcher_0.0.7_x64-setup.exe`](launcher/Accio_RP_Launcher_0.0.7_x64-setup.exe), [`Accio_RP_Launcher_0.0.7_x64-setup.exe.sig`](launcher/Accio_RP_Launcher_0.0.7_x64-setup.exe.sig) e [`latest.json`](launcher/latest.json) para o bucket público `launcher-updates` (overwrite em `latest.json`) e avise para atualizar `public.accio_settings.launcher_manifest` após o upload.
2. **Website na Vercel (`https://acciorp.vercel.app/`):** confirmar/disparar o deploy da branch `main` (`pauloviccs/accio_rp_website`) na Vercel após o novo push da subtree.
3. **VPS & Chave Tauri:** espelhar `.exe` + `manifest.json` em `:27080` apenas se utilizada e manter backup offline de `%USERPROFILE%\.tauri\accio-rp-launcher.key`.

