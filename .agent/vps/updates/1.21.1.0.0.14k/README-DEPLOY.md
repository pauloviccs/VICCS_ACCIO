# Deploy VPS — Wave `1.21.1.0.0.14k` (`logs/93`)

**Data:** `2027-01-01`  
**Base anterior:** `1.21.1.0.0.14j` (`18d92c7`, rollback preservado em `rollback/manifest.json.pre_14k_14j`)  
**Runtime:** ArcaneMP `v1.21.1` · FW `46.1.0` (`49` resources · `16` mods CurseForge · `14` manifests)

## Artefatos Auditados

| Arquivo | Tamanho | Entradas | SHA-256 | Auditoria |
| --- | --- | --- | --- | --- |
| `server_1.21.1.0.0.14k.zip` | `241.016.750` B | `3.060` | `963f9079c102deb4ab97852c3781b0eaecbf69fd61f2bc05b5183a7c665f1c9d` | `CRC=OK LEAKS=0 BOM=0` |
| `dashboard_1.21.1.0.0.14k.zip` | `1.236.388` B | `72` | `85cbf7df00ba7f48397bebdc570504257f3e285ce4e2fedada221ded046b77c2` | `DASH_CRC=OK DASH_LEAKS=0` |
| `launcher/manifest.v1.21.1.prepared.json` | — | `49` resources / `16` mods | UTF-8 **sem BOM** | `MANIFEST_NO_BOM=True` |
| `arcanemp-client-1.21.1.zip` (mantido de `14f`) | `325.728.215` B | `260` | `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704` | `CRC=OK` |

## O que esta wave corrige / entrega

1. **Bloqueio de entrada / tela de personagens (`logs/93`):**
   - Causa raiz: `viccs-core/server/main.js` chamava `loadLayeredConfig('viccs-core', defaultConfig)`, que retornava cedo por causa de `viccs-core/config/balance.manifest.json` sem ler `server/data/viccs-core.json` — deixando `viccsCore.auth.isTicketBridgeConfigured() === false` e bloqueando criação em `hmp-characters` (`[Personagens] Sistema de verificação de cadastro indisponível no momento.`).
   - Correção: `mergeRuntimeCoreSecrets()` mescla explicitamente `identity` e `featureToggles` de `server/data/viccs-core.json` sem mutar `defaultConfig` e loga apenas booleanos (`override=`, `ticketValidation=`, `hasUrl=`, `hasKey=`), zero vazamento de segredos.
2. **Tela de carregamento travada em `78%` (`viccs-loading/client/main.js`):**
   - Causa raiz: `safeEmitView` ignorava eventos se `!viewReady`, sem fallback de fechamento quando `loadingFinished` chegava.
   - Correção: `safetyCloseTimer` garante `finalizeHide()` no `loadingFinished` mesmo sem `viewReady`, fallback de `25s` após `worldReady`, escuta `ready` + `viccs:loading:ui:ready` e repassa progresso acumulado ao ficar pronto.
3. **Áudio do YouTube + vídeo `.mp4`/`.webm` com autoplay automático (`viccs-loading` + Dashboard):**
   - `viccs-loading/server/main.js`: `extractYoutubeVideoId` + `sanitizeAudioUrl` (aceita links `youtube.com/watch?v=`, `youtu.be/`, `shorts/`, `embed/`, `music.youtube.com` e normaliza ID nu de 11 caracteres; rejeita `javascript:`/`data:`).
   - `viccs-loading/ui/{index.html,app.js}`: `autoplay` no `<video>` e `<audio>`, host oculto `#yt-audio-host` (`autoplay=1`, `loop=1`, `playlist=<id>`, `enablejsapi=1`, `referrerpolicy="strict-origin-when-cross-origin"`), controle via `postMessage`, vídeo `.mp4` mutado automaticamente quando há trilha YouTube/direta, `autoPlay` respeitado a cada abertura e `destroyYoutubeAudio()` no `viccs:loading:close` para não vazar áudio para o gameplay.
   - `web_accio_adminDashboard`: nova aba **`Carregamento`** (`server/loadingEngine.mjs`, `src/components/LoadingScreenSection.tsx`, rotas `GET/PUT /api/loading/config`, `GET/POST /api/loading/videos`, `DELETE /api/loading/videos/:filename`, upload `.mp4`/`.webm` até `250 MB` com validação de magic bytes e escrita atômica).

## Procedimento de Deploy (Janela VPS)

> [!CAUTION]
> **Preserve obrigatoriamente na VPS** (não vão nos ZIPs): `server/server.json`, `server/data/viccs-core.json`, `server/data/viccs-characters.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json`, `server/data/overrides/` e `.env` do Dashboard.

1. Fazer backup do diretório atual do servidor, do Dashboard e de `:27080/manifest.json` (`pre_14k_14j`).
2. Extrair `server_1.21.1.0.0.14k.zip` sobre a raiz do servidor (sem sobrescrever segredos) e `dashboard_1.21.1.0.0.14k.zip` sobre a pasta do Dashboard (preservando `.env` e `node_modules`).
3. Reiniciar o servidor ArcaneMP e validar no log:
   - `[viccs-core] Identity carregada (override=viccs-core.json, ticketValidation=true, hasUrl=true, hasKey=true)`
   - `[viccs-loading] viccs-loading v1.0.0 pronto`
   - Boot limpo `49/49` resources e zero erros `Sistema de verificação de cadastro indisponível`.
4. Reiniciar o serviço do Dashboard (`web_accio_adminDashboard`) e confirmar aba **`Carregamento`** ativa + `GET /api/loading/config` respondendo `200`.
5. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (**UTF-8 sem BOM**) e confirmar HTTP `200` + SHA-256 exato (`963f9079…` / `85cbf7df…` / `9c50a860…`).
6. **Virada Supabase:** só atualizar `public.accio_settings.launcher_manifest` após confirmar HTTP `200` e hash.

> **Nota sobre `.mp4`:** arquivos `.mp4`/`.webm` enviados pelo painel vão para `server/resources/viccs-loading/ui/assets/videos/` e entram no `.fwpak` no próximo reload/restart do servidor. Links de áudio do YouTube, textos, botões, volume e loop entram por hot-reload em **`5s`**.

## Rollback

Se houver regressão na janela:
1. Restaurar backup do servidor `14j`, Dashboard `14i` e `rollback/manifest.json.pre_14k_14j` em `:27080/manifest.json`.
2. Reiniciar servidor e Dashboard.
3. Reverter `public.accio_settings.launcher_manifest` se já tiver sido virado.

## Validação Local Executada

- `node --check` em `viccs-core/server/main.js`, `viccs-loading/{server,client}/main.js`, `viccs-loading/ui/app.js`: **OK**.
- `node --test`: **`52/52` pass** (`fix-14k-core-override-loading.test.js`, `viccs-loading/test/loading.test.js`, `fix-14h-auth-revive-pvp.test.js`, `viccs-core/test/*.test.js`).
- `npm --prefix web_accio_adminDashboard test`: **`29/29` pass**.
- `npm --prefix web_accio_adminDashboard run build`: **`tsc --noEmit && vite build` OK** (`3.98s`).
- `server/start-server.ps1 -CheckOnly`: **`START_SERVER_OK`**.
