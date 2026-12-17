# Pacote Cumulativo VPS — `1.82.2.0.0.8d` (`ArcaneMP v1.18.2` · `FW 44.4.0` · `Launcher 0.0.5.a`)

Atualização cumulativa completa de scripts, UI CEF (`Nova IDV ACCIO`), sistema de Notícias + Cristais (`viccs-economy`) e Auto-Update Tauri 2 assinado (`Launcher 0.0.5.a`), empacotada sobre a base `1.82.2.0.0.8c`.

- **Arquivo ZIP do servidor:** [`server.zip`](server.zip) (`61.140.451` bytes · `705` arquivos em `server/data/`, `server/resources/` e `server/server.json`)
- **SHA-256 (`server.zip`):** `a8d82a170909ce22e5936a95ec0e2f1f01f82cf228e200174ebb74bfa293a4b3`
- **Validação de integridade:** `BAD_SLASH=0`, `LEAKED=0`, `SHA256_MISMATCH=0`
- **Instalador Launcher `0.0.5.a`:** [`launcher/Accio_RP_Launcher_0.0.5_x64-setup.exe`](launcher/Accio_RP_Launcher_0.0.5_x64-setup.exe) (`8.674.337` bytes · SHA-256 `ee34f6b2dc7a9b3a32a09c5dddd441210c03bb41ccce1bf6aae21eb8cb5c7815`)

---

## 1. Resumo do que esta versão entrega

1. **Unificação da Nova Identidade Visual ACCIO (`Obsidian #0A0808`, `Carmesim #2B080A`, `Ouro Real #D89B35` / `#F5D276`, `Cinzel` + `Plus Jakarta Sans` + `EB Garamond`):**
   - `tokens.css` (CEF) e `launcher/src/index.css` alinhados em cores, fontes locais e escala de espaçamento `--space-1..--space-8`, alvos táteis (`44px`/`32px`) e raios canônicos.
   - Todas as `26` telas CEF (incluindo `hud`, `inventory`, `parchment`, `zones`, `sorting`, `worldmap`, `book`, `eye`, `logout`, `fade`, `characters`, `quests/*`, `spells`, `builder/*`, `admin/panel`, `admin/wall`) migradas sem `backdrop-filter`.
   - `AvatarPreview` / janela de personagem com transparência limpa (`#0A0808` somente no contorno externo/modal).

2. **Notícias Oficiais (`accio_news`) & Moeda Global Cristais (`crystal_wallets` + `crystal_ledger`):**
   - **SQL Supabase (`scripts/migration_accio_rp.sql`):** tabelas, RLS restritiva bloqueando escrita direta do cliente, RPCs `upsert_accio_news`, `delete_accio_news`, `get_crystal_wallet_summary`, `credit_crystals_idempotent` e `spend_crystals_authoritative` (proibindo conversão de Cristais em Galeões).
   - **Servidor (`server/resources/viccs-economy/server/crystals.js`):** módulo autoritativo `Exports['viccs-economy'].crystals` com guarda anti-Galeões e resolução segura de `discord_id`.
   - **Portal Web (`website/`) + Launcher (`0.0.5.a`):** aba/seção Notícias (`O Profeta Diário`) + painel Staff de publicação no Admin Modal Web + Cofre de Cristais global sincronizado em tempo real (pacotes/gateway isolados em `website/src/lib/crystalsCatalog.ts` como pendentes até definição final).

3. **Auto-Update Nativo Tauri 2 Assinado (`Launcher 0.0.4.a` → `0.0.5.a`):**
   - `tauri-plugin-updater` + `@tauri-apps/plugin-updater` + `@tauri-apps/plugin-process` (`relaunch`), `createUpdaterArtifacts: true` e `installMode: "passive"`.
   - Endpoint HTTPS oficial configurado para `https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/launcher-updates/latest.json` com chave pública Minisign embutida no executável.
   - Compatibilidade dupla: o `manifest.json` mantém `installerUrl` + `installerSha256` reais do `Accio_RP_Launcher_0.0.5_x64-setup.exe` para entrega ponte aos usuários na `0.0.4.a`.

---

## 2. Arquivos Preservados na VPS (NÃO sobrescritos pelo `server.zip`)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Binários (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll`) e pastas `test/`, `tests/`, `node_modules/`, `.packages/`, `logs/`.

---

## 3. Passos de Deploy Completo

1. **Banco Supabase (`scripts/migration_accio_rp.sql`):**
   - Execute o bloco atualizado no SQL Editor do projeto Supabase (`siwjyavftankitbdagzo`) para criar `accio_news`, `crystal_wallets`, `crystal_ledger`, as RPCs autoritativas e o bucket público `launcher-updates`.
2. **Servidor ArcaneMP na VPS (`45.146.81.41`):**
   - Pare `ArcaneMPServer.exe`.
   - Extraia **`server.zip`** na pasta raiz acima de `server/` sobrescrevendo `server/data/`, `server/resources/` e `server/server.json`.
   - **Obrigatório:** apague `server/.packages/` antes de iniciar o servidor para recompilar os `.fwpak` de `viccs-ui` e demais resources.
   - Garanta que `VICCS_SUPABASE_URL` e `VICCS_SUPABASE_SERVICE_KEY` (ou `server/data/viccs-core.json`) estejam configurados se for usar chamadas de Cristais em tempo real pelo servidor.
   - Suba o servidor (`Start_Server_VPS_Turbo.bat`).
3. **Publicação do Auto-Update do Launcher (`0.0.5.a`):**
   - Siga os passos de [`launcher/NOTAS_PUBLISH_LAUNCHER_0.0.5.a.md`](launcher/NOTAS_PUBLISH_LAUNCHER_0.0.5.a.md) para publicar no bucket Supabase `launcher-updates` e na VPS (`dist-assets/launcher/` + `manifest.json`).
