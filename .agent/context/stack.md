# Stack Tecnológico — VICCS Accio HL Server

## Runtime & Framework

| Camada | Tecnologia | Versão | Notas |
| -------- | ----------- | -------- | ------- |
| Framework Core | Arcane MP (MafiaHub) | 1.15.1 (FW 44.1.1) | Framework C++ com hooks no Hogwarts Legacy |
| HMP Foundations | Base Resources (`hmp-*`) | v0.12.0 | 30 resources em `server/resources/` |
| Server Runtime | Node.js | 18+ LTS | Runtime dos serverScripts |
| Client Runtime | V8 (Sandboxed) | Embarcado | Execução isolada no cliente |
| UI Framework | CEF (Chromium) | Embarcado | Renderiza HTML/CSS/JS sobre o jogo |

## Linguagens

| Contexto | Linguagem | Padrão |
| ---------- | ----------- | -------- |
| Server Scripts | JavaScript (ES2022+) | Módulos, async/await, classes |
| Client Scripts | JavaScript (ES2022+) | Sandbox V8 |
| UI Panels | HTML5 + CSS3 + JavaScript | Web standards |
| Shared Scripts | JavaScript (ES2022+) | Lógica compartilhada client/server |
| Config Files | JSON | Configurações parametrizadas |
| Website | TypeScript + React 19 + Vite 6 | Tailwind CSS v4, Three.js, jsPDF, html2canvas |
| Desktop Launcher (`launcher/`) | Tauri v2 (`~2.12.0`) + Rust + React 19 + TypeScript | Vite 6, Tailwind CSS v4, `reqwest`, `tokio`, `sha2`, `zip`, instalador NSIS x64 |
| Edge Functions | TypeScript | Supabase Edge Functions (Deno — planejado) |

## Banco de Dados & Backend

| Serviço | Tecnologia | Uso |
| --------- | ----------- | ----- |
| Banco Primário (Jogo) | MySQL / MariaDB | Via hmp-mysql (HMP Foundations) |
| Backend Plataforma | Supabase | Auth, Storage, Realtime, Edge Functions |
| Banco Supabase | PostgreSQL | Dados do website, analytics, logs |

## HMP Foundations (Base)

Resources padrão do Arcane MP que utilizamos como fundação:

| Resource | Função |
| ---------- | -------- |
| `hmp-lib` | Utils, validação, comandos, localização, logging |
| `hmp-mysql` | Conexão pooled MySQL/MariaDB |
| `hmp-core` | Accounts, identity, characters, groups |
| `hmp-ui` | Notifications, dialogs, menus, inputs |
| `hmp-characters` | Criação e seleção de personagens |
| `hmp-houses` | Casas de Hogwarts, sincronização |
| `hmp-inventory` | Sistema de inventário base |
| `hmp-spawn` | Spawn e persistência de localização |
| `hmp-blips` | Marcadores no mapa e minimapa |
| `hmp-interact` | Zonas e prompts de interação |
| `hmp-shops` | Lojas e comércio |
| `hmp-pvp` | Arbitragem PvP |
| `hmp-admin` | Moderação e administração |
| `hmp-audio` | Playback de áudio via Wwise |
| `hmp-webhooks` | Envio de Rich Embeds e notificações para webhooks Discord |

## Ecossistema VICCS (5 Resources Autorais em `server/resources/`)

| Resource | Prioridade | Função |
| ---------- | ------------ | -------- |
| `viccs-core` | `20` | Fundação, `EraGate`, `viccs_audit`, `ticketBridge`, `ecosystemBridge.js` e snapshot do Livro |
| `viccs-ui` | `25` | Design System CEF (`tokens.css`, `ornaments.js`), Pergaminho, Fade, Olho Mágico (`Alt`) e Livro do Jogador (`Esc`) |
| `viccs-characters` | `30` | Perfis RP, 11 varinhas, ponte Supabase ↔ MariaDB, webhooks de status/Sorting Hat, `/fichastatus` e Ficha CEF |
| `viccs-sorting` | `35` | Cerimônia do Chapéu Seletor (`FT_HW_GreatHall`, 12 dilemas, Hatstall `< 1.6`, escolha canônica do portal) |
| `viccs-admin` | `40` | Painel Admin/Moderação (`F4`, `/painel`): God Powers, NoClip 3D, Wall Lines, Coords, TPs, Inspec e Revive |

## Ferramentas de Desenvolvimento

| Ferramenta | Uso |
| ----------- | ----- |
| Git | Versionamento (monorepo `VICCS_ACCIO.git` + subtree `accio_rp_website.git`) |
| `node --test` / `node --check` | Suíte unitária/DOM/VM (`56` testes em `viccs-*`) e validação sintática JS |
| `cargo test` / `tauri build` | Testes unitários Rust (`9` testes) e empacotamento Windows NSIS (`Accio RP Launcher_0.0.2_x64-setup.exe`) |
| `Accio_Server_Manager.bat` | Painel Windows (`server-manager.ps1` / `start-server.ps1`) com Super Admin, backup SQL e logs |
| `scripts/manifest-server.mjs` | Servidor HTTP leve na VPS (`45.146.81.41:27080`) para `/manifest.json`, `/launcher/*.exe`, `/mods/*.zip` e `/client/*.zip` |
| Vite 6 + TypeScript | Build, `tsc --noEmit` e bundling de `website/` e `launcher/` |
| Python / OpenCV | Processamento e recorte alfa de assets de varinhas |
| Supabase CLI | Gestão de banco e migrations (`supabase/` reservado) |

## Integrações Web (Website)

| Tecnologia | Uso |
| ----------- | ----- |
| Three.js | Estandartes 3D das Quatro Casas |
| jsPDF + html2canvas | Geração de ficha oficial em PDF e upload no Storage |
| Web Audio API + HTMLAudioElement | SFX procedurais e trilha sonora orquestral MP3 |
| Discord OAuth2 + Webhooks | Autenticação de jogadores e Rich Embeds ministeriais |

## Networking

| Aspecto | Detalhe |
| --------- | --------- |
| Protocolo | MafiaNet (UDP) + HTTP/TCP | Mesma porta para jogo e download de `.fwpak` |
| Porta | 27016 (Dev Local) / 27015 (Padrão) | Porta local alterada para 27016 para evitar conflito com `AppleMobileDeviceProcess.exe` em `127.0.0.1:27015` |
| Replicação | Interest-based spatial grid |
| VoIP | Proximity Voice (Opus, server-relayed) |
| Instâncias | Virtual Worlds para isolamento |
