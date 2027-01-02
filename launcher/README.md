# Accio RP Launcher (`v0.0.12.a` / `0.0.12`)

Launcher desktop instalável para Windows (Tauri v2 + React 19 + TypeScript + Tailwind CSS v4) do servidor **VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)**.

## Funcionalidades

1. **Wireframe Modernizado & Identidade ACCIO Roleplay (`v0.0.11.a`):** abertura minimalista (`OpeningSplash.tsx`, `850ms`/`180ms`), barra customizada frameless limpa (`TitleBar.tsx`, `h-14`), trilho esquerdo estreito (`IconRail.tsx`, `64px`), hero full-bleed bordô e ouro sem costura vertical (`HomeStage.tsx`), botão `Jogar` em pílula (`PlayActionPill.tsx`), abas segmentadas WAI-ARIA (`SegmentedTabs.tsx`: **Visão geral** / **Notas de atualização**), leitura editorial (`PatchNotesView.tsx`), skeleton no formato final (`HomeSkeleton.tsx`), pílula e gaveta direita da conta (`AccountPill.tsx` + `AccountDrawer.tsx`, `340px`, com trap de foco e Destino Staff), paleta oficial (`#1A0507`, `#2B080A`, `#D89B35`, `#F5D276`, `#F3EDE2`, `Cinzel` + `Plus Jakarta Sans` + `EB Garamond` + `JetBrains Mono`), tema dinâmico das 4 Casas (`[data-house-theme]`), zero emoji e marca derivada de [logohigh_4x.jpg](../.agent/assets/IDV_Logo/logohigh_4x.jpg).
2. **Login Unificado, Mural de Notícias Rico & Carteira de Cristais:** autenticação Discord OAuth2 via Supabase (`ACCIO_Rp` PKCE loopback), carregando cargo RBAC, Casa, varinha, **apenas personagens aprovados e ativos** (`status === 'approved' && !deleted_at` via Realtime + foco + pós-jogo + polling `20s`), **Hero de notícias em slide** (`NewsHeroCarousel.tsx` inspirado no Riot Client, consumindo `public.accio_news` real com autoplay/pausa/fallback bordô-ouro), **aviso flutuante de atualização** (`FloatingUpdateToast.tsx`, reutilizando `handleApplyUpdate` com estados completos, `[OBRIGATÓRIA]` e dispensa por sessão), **Mural de Notícias** (`accio_news`) sincronizado via `<NewsContent>` (espelho puro de `shared/news-content/` consumindo `body_doc` v2 validado por allowlist com fallback legado `v1`, imagens com lazy loading/caption/layout responsivo, callouts, links externos seguros via `onOpenPortal`, `PORTAL_URL` oficial `https://acciorp.vercel.app`, sem Tiptap no Launcher e guarda de `window.__TAURI_INTERNALS__` em `TitleBar.tsx`/`App.tsx`), e **Carteira de Cristais** (`crystal_wallets`, `crystal_ledger` via Realtime; loja em preparação).
3. **Click-n-Play (`arcanemp://`):** emite ticket único via RPC `public.issue_server_join_ticket` e abre `ArcaneMPLauncher.exe` conectado diretamente ao servidor sem digitar IP.
4. **Suporte ao Jogador — Enviar Log do Cliente (`v0.0.10.a`):** nova seção distinta em **Configurações** (card **Logs do Launcher (.log)** preservado intacto) com `UI_T_FG_OwlMail.png` (FModel raw), botões **Enviar log do cliente** e **Abrir pasta de logs** (`<arcanempClientDir>\logs\`), modal `SendClientLogModal.tsx` (título `100`, descrição `500`, usuário automático somente leitura, progresso, sucesso, erro preservando texto com retry e rate limit `5 min`), processamento em Rust (`client_log.rs`: seleção do `.log` não-vazio mais recente, leitura compartilhada Windows, redação `[REDACTED]`, `.zip` + truncamento declarado acima de `8 MiB`, rate limit local por `user_id`) e envio autenticado para a Edge Function **`submit-client-log` v2 (`verify_jwt: true`, webhook criptografado no Supabase Vault `0.3.2`)** + tabela `public.client_log_submissions`.
5. **Sincronia Total de Mods, Runtime & Resources (`ArcaneMP 1.20.1` · `FW 46.0.0`):**
   - Valida e baixa mods CurseForge (`#1520949` Beco Diagonal & Travessa do Tranco), extrai para `Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>` e registra/ativa automaticamente em `%LOCALAPPDATA%\Hogwarts Legacy\Mods\UserData\87986\library.json`.
   - Sincroniza pacotes customizados (`.pak/.ucas/.utoc`) em `client/files/paks/` e valida integridade por SHA-256 do runtime `ArcaneMP 1.20.1` (inclui `speech/` ONNX `zipformer2` + `whisper/tiny.en`).
   - Manifesto live (`VPS :27080` e `accio_settings.launcher_manifest`) em **`0.0.10.a` / `1.20.1` / `42` resources** (`viccs-classes` entra na virada do pacote servidor `1.20.1.0.0.11i`).
6. **Auto-Update Nativo Tauri 2 (`tauri-plugin-updater`), CDN VPS (`27080`) & Logs Diagnósticos (`logger.rs`):** usa `tauri-plugin-updater` + `tauri-plugin-process` (`relaunch`) assinados via Minisign consumindo `latest.json` (`0.0.10` **LIVE**) no bucket público `launcher-updates` do Supabase Storage (rollback `0.0.9`/`0.0.8` preservado; SHA-256 `4f2dc58fa267f72c6f4538ea6e5d8c12eea9d85af18a70309c1ce9ca5dba5207` confirmado em ambos), além de logs datados/numerados na aba **Ajustes**.

*(Validação `2027-01-02` na `0.0.12.a`: **`23/23` testes Rust (`cargo test -j 1 --lib`)** e **`4/4` testes TS (`node --experimental-strip-types --test tests/clientLogValidation.test.ts`)** aprovados; instalador NSIS `0.0.12` assinado em [.agent/vps/updates/launcher-0.0.12/](../.agent/vps/updates/launcher-0.0.12/README-DEPLOY.md).)*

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
