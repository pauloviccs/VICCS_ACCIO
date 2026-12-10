# Stack Tecnológico — VICCS Accio HL Server

## Runtime & Framework

| Camada | Tecnologia | Versão | Notas |
| -------- | ----------- | -------- | ------- |
| Framework Core | Arcane MP (MafiaHub) | 1.17.4 (FW 44.3.0) | Framework C++ com hooks no Hogwarts Legacy |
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

## Ecossistema VICCS (11 Resources Autorais em `server/resources/`)

| Resource | Categoria | Função |
| ---------- | ----------- | -------- |
| `viccs-core` | Fundação | `EraGate`, **`roleBridge` (sync `user_roles` ↔ `hmp-core`)**, `viccs_audit`, `ticketBridge`, `ecosystemBridge.js` e snapshot do Livro |
| `viccs-ui` | Interface & HUD | Design System CEF, 41 ícones PNG de feitiços + SVG/PNG HL, HUD 60fps + **Voice Chat por proximidade (`voice.js`, `F3`/`V`/`F8`, `Nametags`)**, **minimapa ilustrado estilo HL (`minimapStyle: "illustrated"` + `willReadFrequently` + pausa de `MapCapture` no teleporte)**, Editor Visual, ritual centralizado `Sair e Fechar o Jogo` (`ui/logout`), Olho Mágico `Alt` com **Sentar/Deitar 3D corrigido (`viccs-seating.json` + `seating.js` + `Espaço`)**, Livro `Esc`, Mapa `M` e `F10` Staff |
| `viccs-characters` | Identidade | Perfis RP (`v6`), 11 varinhas (`v7`), criador Vestes sem presets (`viccs-creator-wardrobe.json`), roda HSV `#RRGGBB`, persistência explícita dos 6 slots (`playerGearChanged`, `allowAllEmpty`), filtro contra `Overcoat`/`Coat`/`Back` fantasma, recuperação pós-spawn/`hmp:spawn:failed`, sync Supabase ↔ MariaDB, webhooks e Ficha 3D |
| `viccs-sorting` | Admissão | Cerimônia do Chapéu Seletor (`FT_HW_GreatHall`, 12 dilemas, Hatstall `< 1.6`, `autoStartOnOnboarding: false` opt-in, sync `hmp-houses`) |
| `viccs-admin` | Moderação | Painel `F4` / `/painel`: **cargos em tempo real + re-sync Supabase**, **modal de gestão de feitiços (outros/self)**, **modal de PIN 4 dígitos + lista Super Admin para Build Mode (`viccs_builder_access_requests`)**, botão **`Polyzone` (`super_admin`)**, botão **Menu Nativo (`F10`)**, God, NoClip 3D, Wall Lines, Coords (`Copiar Todas` + Beco Diagonal), Teleportes (`56` locais), Testar Varinha Staff, Inspec e Revive |
| `viccs-economy` | Gameplay Inicial | Política econômica central (`viccs-economy.json`), controle inicial de Galeões e integração Gringotts ↔ Lojas |
| `viccs-needs` | Gameplay Inicial | Necessidades vitais (`viccs_character_needs`), consumo/dreno contínuo de mana (`tryDrainMana`, `setManaRegenPaused`, `manaExact`), regen e HUD |
| `viccs-quests` | Gameplay Inicial | Termos em tela cheia, Carta, Jornada Q1→Q3 (Olivaras minigame numerado `ui/wand` + cutscene 2 estágios, Gringotts, Hogsmeade, Vassoura), Banner Épico + Recompensa + VFX/SFX |
| `viccs-spells` | Gameplay Inicial | **Catálogo completo dos 39 feitiços** (`hmp-spells.json` + `viccs-spells-balance.json` + ícones), Grimório `K` + slots `1..5`, **falha/fizzle VFX+SFX ao conjurar sem mana**, política `nonverbal` (`hmp-audio`), dreno contínuo (`Lumos`), cooldown ao desativar e persistência em MariaDB |
| `viccs-zones` | Mundo Espacial | **PolyZone Studio (`/poly`, `/polynodes`)**: zonas `PolyZone`/`BoxZone`/`SphereZone`, `SpatialHashGrid`, Voo Noclip 3D, Preview 3D near-plane, catálogo das 39 entidades HL + Blueprints oficiais ancorados no terreno real e Banner cinematográfico |
| `viccs-builder` | Construção & NPCs | **Build Mode 3D (`/builder` e modal `Build Mode` no `F4`)**: 412 props verificados do HL, Gizmo 3D (`Mover`/`Rotacionar`/`Escalar` + Snap + Undo/Redo), NPC Studio (`Character.create` / `hmp-npcs` + animações em loop sobre 10.750+ clipes), árvores de diálogo com recompensas atômicas e streaming espacial em MariaDB |

## Ferramentas de Desenvolvimento

| Ferramenta | Uso |
| ----------- | ----- |
| Git | Versionamento (monorepo `VICCS_ACCIO.git` + subtree `accio_rp_website.git`) |
| `node --test` / `node --check` | Suíte unitária/DOM/VM (**`190/190` testes aprovados** nos `11` `*.test.js` de `viccs-*`) e validação sintática JS |
| `cargo test` / `tauri build` | Testes unitários Rust (`9` testes) e empacotamento Windows NSIS (`Accio.RP.Launcher_0.0.4_x64-setup.exe`) |
| `Accio_Server_Manager.bat` | Painel Windows (`server-manager.ps1` / `start-server.ps1`) com Super Admin, backup SQL e logs |
| `scripts/manifest-server.mjs` | Servidor HTTP leve na VPS (`45.146.81.41:27080`) para `/manifest.json`, `/launcher/*.exe`, `/mods/*.zip` e `/client/*.zip` (com bandeja Windows em `scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`) |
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
