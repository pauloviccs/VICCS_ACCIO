# Deploy VPS — Wave `1.21.1.0.0.14l` (`logs/94`)

**Data:** `2027-01-01`  
**Base anterior:** `1.21.1.0.0.14k` (`00c4b2f`, rollback preservado em `rollback/manifest.json.pre_14l_14k`)  
**Runtime:** ArcaneMP `v1.21.1` · FW `46.1.0` (`49` resources · `16` mods CurseForge · `14` manifests)

## Artefatos Auditados

| Arquivo | Tamanho | Entradas | SHA-256 | Auditoria |
| --- | --- | --- | --- | --- |
| `server_1.21.1.0.0.14l.zip` | `241.020.745` B | `3.061` | `cf7b4d812dddc5f9881ac2d3ef46b751b3a676e4ae9adecdd627ece38f4eca72` | `CRC=OK LEAKS=0 BOM=0` |
| `dashboard_1.21.1.0.0.14l.zip` | `1.241.530` B | `73` | `b8dce2399f7046e33839bf5a4cf5d3d35abd5173a86981c47daea6b3c3543075` | `DASH_CRC=OK DASH_LEAKS=0` |
| `launcher/manifest.v1.21.1.prepared.json` | — | `49` resources / `16` mods | UTF-8 **sem BOM** | `MANIFEST_NO_BOM=True` |
| `arcanemp-client-1.21.1.zip` (mantido de `14f`) | `325.728.215` B | `260` | `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704` | `CRC=OK` |

## O que esta wave corrige / entrega

1. **Todos os jogadores travados em `78%` (`logs/94`):**
   - **Confirmação `14k`:** `hogwarts-mp.log:L94257` confirmou `Identity carregada (override=viccs-core.json, ticketValidation=true, hasUrl=true, hasKey=true)` — zero erros de verificação de cadastro!
   - **Causa raiz comprovada em `logs/94`:** no servidor, `WorldReady` e `LoadingFinished` chegaram para todos os jogadores (`L94671–94693`) e `ArcaneMP3.log:L81733` já tinha teleportado `Teste H` + carregado o HUD (`L82025`), porém `ArcaneMP3.log:L81750` mostrou `webFocus=true controlsLocked=true`: `viccs-loading/server/main.js` nunca encaminhava `worldReady`/`loadingFinished` para o cliente e o `client/main.js` nunca destruía a `WebView 5` (`zIndex: 250`).
   - **Correção:**
     - `viccs-loading/server/main.js`: escuta `worldReady` (envia `85%` + arma fallback de `12s`), `loadingFinished` (envia `100%` + **`viccs:loading:close`**) e limpa timers em `playerDisconnect`/`resourceStop`.
     - `viccs-loading/client/main.js`: escuta `viccs:loading:progress` e `viccs:loading:close` do servidor (+ `viccs:characters:sheet:open` e eventos locais) e no `finalizeHide()` executa `Web.focusView(vid, false)` + `Web.hideView(vid)` + **`Web.destroyView(vid)`** + `releaseControls()` com logs `[viccs-loading]`.

2. **Barra de mídia minimalista + ícones duplicados corrigidos (`viccs-loading/ui/styles.css`):**
   - **Causa raiz visual:** faltava `[hidden] { display: none !important; }`, exibindo simultaneamente Play+Pause e VolOn+VolOff.
   - **Correção:** adicionada regra `[hidden] { display: none !important; }` e redimensionado o rodapé para visual sutil/minimalista (`.media-bar` compacta, `.icon-btn` `24px`, `.ui-icon` `14px`, `.volume-slider` `48–68px × 3px`, `.progress-track` `3px`, `.access-card` enxuta).

3. **Seletor de arquivo universal 1-clique com auto-aplicação (`web_accio_adminDashboard`):**
   - Novo componente `FilePickerField.tsx` (clique abre a pasta / drag-and-drop, envia com progresso real e **aplica imediatamente**).
   - Novo endpoint `POST /api/loading/assets` (`saveUploadedAsset` em `loadingEngine.mjs` com magic bytes para `.mp4`, `.webm`, `.mp3`, `.ogg`, `.wav`, `.png`, `.jpg`, `.jpeg`, `.webp` e `targetField` para auto-apply imediato em `viccs-loading.json`).
   - Integrado em `LoadingScreenSection.tsx` (`videoUrl`, `posterUrl`, `audioUrl`) e **em qualquer campo de arquivo no `FieldControl.tsx`**.

## Procedimento de Deploy (Janela VPS)

> [!CAUTION]
> **Preserve obrigatoriamente na VPS** (não vão nos ZIPs): `server/server.json`, `server/data/viccs-core.json`, `server/data/viccs-characters.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json`, `server/data/overrides/` e `.env` do Dashboard.

1. Fazer backup do servidor `14k`, do Dashboard `14k` e de `:27080/manifest.json` (`pre_14l_14k`).
2. Extrair `server_1.21.1.0.0.14l.zip` e `dashboard_1.21.1.0.0.14l.zip` (sem sobrescrever segredos).
3. Reiniciar o servidor ArcaneMP (`49/49` resources) e o serviço do Dashboard.
4. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (**UTF-8 sem BOM**), confirmar HTTP `200` + SHA-256 (`cf7b4d81…` / `b8dce239…` / `9c50a860…`) e só então virar Supabase.

## Rollback

Restaurar backup `14k` + `rollback/manifest.json.pre_14l_14k`, reiniciar servidor/Dashboard e reverter `public.accio_settings.launcher_manifest` se virado.
