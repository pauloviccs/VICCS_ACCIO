# Accio RP Launcher (`v0.0.1.a`)

Launcher desktop instalável para Windows (Tauri v2 + React 19 + TypeScript + Tailwind CSS v4) do servidor **VICCS Accio — Hogwarts Legacy Roleplay (ArcaneMP)**.

## Funcionalidades

1. **Identidade Riot Client × Wizarding Elegance:** abertura animada, barra customizada frameless, tema dinâmico das 4 Casas (`[data-house-theme]`), micro-interações em todos os elementos e ícone oficial derivado de [logohigh_4x.jpg](../.agent/assets/IDV_Logo/logohigh_4x.jpg).
2. **Login Unificado com o Portal (`website/`):** autenticação Discord OAuth2 via Supabase (`ACCIO_Rp` PKCE loopback), carregando cargo RBAC, fichas, Casa e varinha automaticamente.
3. **Click-n-Play (`arcanemp://`):** emite ticket único via RPC `public.issue_server_join_ticket` e abre `ArcaneMPLauncher.exe` conectado diretamente ao servidor sem digitar IP.
4. **Sincronia Total de Mods, Runtime & Resources:**
   - Valida e baixa mods CurseForge (ex.: `#1520949` Beco Diagonal & Travessa do Tranco), extrai para `Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>` e registra/ativa automaticamente em `%LOCALAPPDATA%\Hogwarts Legacy\Mods\UserData\87986\library.json`.
   - Sincroniza pacotes customizados (`.pak/.ucas/.utoc`) em `client/files/paks/` e valida integridade do runtime `ArcaneMP`.
   - Consulta os resources do servidor (`30 hmp-*` + `5 viccs-*`) e oferece limpeza de cache `.fwpak` se necessário.
5. **Auto-Updater (`0.0.1.a`+):** verifica novas versões via GitHub Releases (`launcher-v*`) e manifesto oficial da VPS.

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

Use [scripts/manifest-server.mjs](../scripts/manifest-server.mjs) na VPS (`45.146.81.41:27080`) ou Nginx/Caddy apontando para `launcher/manifest.json` e os pacotes `.zip` em `launcher/dist-assets/mods/`.

