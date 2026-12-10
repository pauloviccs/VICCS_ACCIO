# Accio RP Launcher (`v0.0.4.a`)

Launcher desktop instalável para Windows (Tauri v2 + React 19 + TypeScript + Tailwind CSS v4) do servidor **VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)**.

## Funcionalidades

1. **Identidade Riot Client × Wizarding Elegance:** abertura animada, barra customizada frameless, tema dinâmico das 4 Casas (`[data-house-theme]`), micro-interações em todos os elementos e ícone oficial derivado de [logohigh_4x.jpg](../.agent/assets/IDV_Logo/logohigh_4x.jpg).
2. **Login Unificado com o Portal (`website/`) & Filtro Estrito:** autenticação Discord OAuth2 via Supabase (`ACCIO_Rp` PKCE loopback), carregando cargo RBAC, Casa, varinha e **apenas personagens aprovados e ativos** (`status === 'approved' && !deleted_at`) com ressincronização automática (Realtime, foco, pós-jogo e polling `20s`).
3. **Click-n-Play (`arcanemp://`):** emite ticket único via RPC `public.issue_server_join_ticket` e abre `ArcaneMPLauncher.exe` conectado diretamente ao servidor sem digitar IP.
4. **Sincronia Total de Mods, Runtime & Resources (`ArcaneMP 1.16.2` / `FW 44.2.0`):**
   - Valida e baixa mods CurseForge (`#1520949` Beco Diagonal & Travessa do Tranco), extrai para `Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>` e registra/ativa automaticamente em `%LOCALAPPDATA%\Hogwarts Legacy\Mods\UserData\87986\library.json`.
   - Sincroniza pacotes customizados (`.pak/.ucas/.utoc`) em `client/files/paks/` e valida integridade por SHA-256 do runtime `ArcaneMP 1.16.2`.
   - Consulta os resources do servidor (`30 hmp-*` + `11 viccs-*` = `41` resources; `launcher/manifest.json` aguarda regeneração via `npm run manifest` para sair de `39` para `41`) e oferece limpeza segura de cache `.fwpak` se necessário.
5. **Auto-Updater, CDN VPS (`27080`) & Logs Diagnósticos (`logger.rs`):** busca atualizações e artefatos diretamente do servidor HTTP da VPS (`45.146.81.41:27080`) com fallback do manifesto no Supabase (`accio_settings.launcher_manifest`, sem dependência de GitHub Releases), além de gerar logs datados/numerados com redação automática de tokens na aba **Ajustes**.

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

