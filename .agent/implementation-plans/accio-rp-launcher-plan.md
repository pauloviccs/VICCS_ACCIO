# Plano de Implementação — Accio RP Launcher (`launcher/`)

> **Documento Principal:** [`launcher/PLAN.md`](../../launcher/PLAN.md)  
> **Versão Inicial Planejada:** `0.0.1.a`  
> **Status:** ✅ Concluído (`v0.0.1.a` · `4/4` testes Rust + `tsc -b && vite build` + instalador NSIS `.exe` gerados e validados localmente).

## Decisões Confirmadas
1. **Stack:** Tauri v2 (`Rust` + `React 19` + `Vite 6` + `Tailwind CSS v4`).
2. **Distribuição & Manifesto:** GitHub Releases (auto-update do Launcher `0.0.1.a`+) + VPS (`45.146.81.41`) para manifesto e espelho de mods/runtime.
3. **Acesso Click-n-Play:** Qualquer usuário autenticado via Discord no Supabase (`ACCIO_Rp`) pode clicar em **JOGAR** (status da ficha exibido na interface).
4. **Destino:** Produção (`45.146.81.41:27016`) por padrão; opção Dev Local (`127.0.0.1:27016`) visível apenas para Staff (`mod`/`admin`/`super_admin`).

## Resumo das Entregas
- **L0 ✅:** Corrigido `server/server.json` (`"mods": ["1520949"]`), criada e aplicada a migration `add_issue_server_join_ticket_rpc` no Supabase (`ACCIO_Rp`), adicionado auto-claim por ticket verificado em `viccs-characters/server/handlers.js` (`56/56` testes `node --test`) e criado `scripts/manifest-server.mjs` + `launcher/scripts/generate-manifest.mjs`.
- **L1–L4 ✅:** Criados ícones multi-resolução a partir de `.agent/assets/IDV_Logo/logohigh_4x.jpg`, implementado backend Tauri v2 (`config`, `game_detect`, `auth_loopback`, `manifest`, `mod_sync`, `updater`, `game_launcher`), interface animada estilo Riot Client com splash de abertura e tema dinâmico `[data-house-theme]`, e gerado o instalador `launcher/src-tauri/target/release/bundle/nsis/Accio RP Launcher_0.0.1_x64-setup.exe`.

## Resumo Executivo
- **Causa raiz descoberta:** `ArcaneMPServer.exe` requer `"mod.curseforge.mods"` como array de strings (`["1520949"]`, não `[1520949]`), a VPS ainda não sincronizou a exigência do mod e `%LOCALAPPDATA%\Hogwarts Legacy\Mods\UserData\87986\library.json` não registrava `1520949` localmente.
- **Solução (`launcher/`):** Construir o **Accio RP Launcher (`v0.0.1.a`)** em **Tauri v2 (Rust) + React 19 + TypeScript + Tailwind CSS v4**, com identidade visual espelhada do `website/` e wireframe inspirado no Riot Client:
  1. Auto-update do próprio Launcher e do runtime cliente `ArcaneMP`.
  2. Motor de sincronia de mods (CurseForge `87986/` + `library.json`, e custom `.pak/.ucas/.utoc` em `files/paks/`) e verificação de integridade/conectividade dos resources do servidor antes de iniciar o jogo.
  3. Login unificado via Supabase (`ACCIO_Rp`) + Discord OAuth2 (PKCE loopback) compartilhando as mesmas credenciais/fichas do `website/`.
  4. Click-n-Play em 1 clique via `issue_server_join_ticket` + `arcanemp://<host>:<port>?ticket=...&nickname=...` (já suportado nativamente por `ArcaneMPClient.dll` e `viccs-core/server/ticketBridge.js`).
  5. Ícone/favicon multi-resolução gerado a partir de `.agent/assets/IDV_Logo/logohigh_4x.jpg`, splash de abertura e animações em todos os controles interativos.

## Fases de Execução
- **L0:** Corrigir `server.json` (`["1520949"]`), adicionar RPC `issue_server_join_ticket` em `scripts/migration_accio_rp.sql` e definir `manifest.json`.
- **L1:** Gerar ícones a partir de `logohigh_4x.jpg` e criar estrutura Tauri v2 + React 19 + Tailwind v4 em `launcher/` com animação de abertura e layout Riot Client.
- **L2:** Implementar autenticação Discord/Supabase PKCE + carregamento de fichas/temas `[data-house-theme]`.
- **L3:** Implementar engine de sincronia de mods/paks/resources (`SHA-256`, ZIP, `library.json`) + auto-updater `0.0.1.a`+.
- **L4:** Implementar Click-n-Play (`arcanemp://`), gerar instalador NSIS `.exe` e validar conexão + teleporte ao Beco Diagonal ao vivo.
