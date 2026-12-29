# Accio RP Launcher (`v0.0.9.a` / `0.0.9`)

Launcher desktop instalável para Windows (Tauri v2 + React 19 + TypeScript + Tailwind CSS v4) do servidor **VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)**.

## Funcionalidades

1. **Nova Identidade Visual ACCIO Roleplay:** abertura animada, barra customizada frameless, paleta oficial (`#0A0808` Obsidian, `#141010` Superfície, `#2B080A` Carmesim, `#D89B35` / `#F5D276` Ouro Real, `#F3EDE2` Pergaminho Claro, tipografia `Cinzel` + `Plus Jakarta Sans` + `EB Garamond` + `JetBrains Mono`), tema dinâmico das 4 Casas (`[data-house-theme]`), ícones Lucide React (zero emoji), micro-interações e marca derivada de [logohigh_4x.jpg](../.agent/assets/IDV_Logo/logohigh_4x.jpg).
2. **Login Unificado, Mural de Notícias Rico & Carteira de Cristais:** autenticação Discord OAuth2 via Supabase (`ACCIO_Rp` PKCE loopback), carregando cargo RBAC, Casa, varinha, **apenas personagens aprovados e ativos** (`status === 'approved' && !deleted_at` via Realtime + foco + pós-jogo + polling `20s`), **Hero de notícias em slide** (`NewsHeroCarousel.tsx` inspirado no Riot Client, consumindo `public.accio_news` real com autoplay/pausa/fallback bordô-ouro), **aviso flutuante de atualização** (`FloatingUpdateToast.tsx`, reutilizando `handleApplyUpdate` com estados completos, `[OBRIGATÓRIA]` e dispensa por sessão), **Mural de Notícias** (`accio_news`) sincronizado via `<NewsContent>` (espelho puro de `shared/news-content/` consumindo `body_doc` v2 validado por allowlist com fallback legado `v1`, imagens com lazy loading/caption/layout responsivo, callouts, links externos seguros via `onOpenPortal`, `PORTAL_URL` oficial `https://acciorp.vercel.app`, sem Tiptap no Launcher e guarda de `window.__TAURI_INTERNALS__` em `TitleBar.tsx`/`App.tsx`), e **Carteira de Cristais** (`crystal_wallets`, `crystal_ledger` via Realtime; loja em preparação).
3. **Click-n-Play (`arcanemp://`):** emite ticket único via RPC `public.issue_server_join_ticket` e abre `ArcaneMPLauncher.exe` conectado diretamente ao servidor sem digitar IP.
4. **Sincronia Total de Mods, Runtime & Resources (`ArcaneMP 1.20.1` local / `1.20.0` live · `FW 46.0.0`):**
   - Valida e baixa mods CurseForge (`#1520949` Beco Diagonal & Travessa do Tranco), extrai para `Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>` e registra/ativa automaticamente em `%LOCALAPPDATA%\Hogwarts Legacy\Mods\UserData\87986\library.json`.
   - Sincroniza pacotes customizados (`.pak/.ucas/.utoc`) em `client/files/paks/` e valida integridade por SHA-256 do runtime `ArcaneMP 1.20.1` (`arcanemp-client-1.20.1.zip` em `launcher/manifest.json`; `1.20.0` ainda live na CDN `:27080` e em `latest.json` `0.0.9`, inclui `speech/` ONNX `zipformer2` + `whisper/tiny.en`).
   - Consulta os **`43` resources** do servidor (`30 hmp-*` + `13 viccs-*`, incl. `viccs-classes`) e oferece limpeza segura de cache `.fwpak` se necessário. *(Nota: `launcher/manifest.json` atual em `1.20.1` lista os resources do runtime; atualizar após o próximo rebuild do manifesto quando incluir `viccs-classes`.)*
5. **Auto-Update Nativo Tauri 2 (`tauri-plugin-updater`), CDN VPS (`27080`) & Logs Diagnósticos (`logger.rs`):** usa `tauri-plugin-updater` + `tauri-plugin-process` (`relaunch`) assinados via Minisign consumindo `latest.json` no bucket público `launcher-updates` do Supabase Storage (com fallback para `manifest.json` da VPS `45.146.81.41:27080` e `accio_settings.launcher_manifest`, mantendo transição ponte para clientes `0.0.4.a`), além de gerar logs datados/numerados com redação automática de tokens na aba **Ajustes**.

*(Última validação Rust: **`10/10` testes aprovados** em `cargo test`.)*

## Comandos

```bash
cd launcher

# Instalar dependências
npm install

# Gerar/atualizar ícones a partir de .agent/assets/IDV_Logo/logohigh_4x.jpg
npm run icons

# Gerar manifesto atualizado a partir de server/ e mods locais
npm run manifest

# Rodar em desenvolvimento (Tauri + Vite)
npm run tauri:dev

# Gerar instalador Windows (.exe NSIS)
npm run tauri:build
```

## Hospedagem de Manifesto & Mods na VPS

Use [scripts/manifest-server.mjs](../scripts/manifest-server.mjs) na VPS (`45.146.81.41:27080`) — opcionalmente via bandeja do Windows com [scripts/ManifestTray.ps1](../scripts/ManifestTray.ps1) / [scripts/IniciarTray.vbs](../scripts/IniciarTray.vbs) — ou Nginx/Caddy apontando para `launcher/manifest.json` e os pacotes `.zip` em `launcher/dist-assets/mods/`.
