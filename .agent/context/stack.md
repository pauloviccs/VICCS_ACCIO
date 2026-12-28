# Stack Tecnológico — VICCS Accio HL Server

## Runtime & Framework

| Camada | Tecnologia | Versão | Notas |
| -------- | ----------- | -------- | ------- |
| Framework Core | Arcane MP (MafiaHub) | `1.20.1` local (FW `46.0.0`) | Binários locais (`client/.mafiahub/build-manifest.json` em `1.20.1`, commit `c4c93b1`), `arcanemp-client-1.20.1.zip` (`4dc1d828…`) e `launcher/manifest.json` (`4c240e15…`) atualizados e commitados em `origin/main` (`97311ac`); VPS/CDN `:27080` ainda em `1.20.0` (`1.20.0.0.0.10a` live) + `Launcher v0.0.9.a`; **`1.20.0.0.0.10g` pronto (não publicado)**; sessões reais `logs/58`–`logs/61` (`2026-12-26`/`27`) |
| HMP Foundations | Base Resources (`hmp-*`) | `0.12.0` (`29`) + `hmp-loot 0.13.0` | `30` resources em `server/resources/` (`hmp-inventory` mantém patch local documentado; upstream `0.15.0` auditado em `2026-12-25` sem requisito `1.20.0`) |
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
| Website | TypeScript + React 19 + Vite 6 | Tailwind CSS v4, Three.js, `AccioIcon` (18 SVGs animados), Tiptap v3 (lazy-loaded só em `NewsAdminPanel`), jsPDF, html2canvas |
| Desktop Launcher (`launcher/`) | Tauri v2 (`~2.12.0`) + Rust + React 19 + TypeScript (`v0.0.9.a`) | Vite 6, Tailwind CSS v4, `NewsHeroCarousel`, `FloatingUpdateToast` (`[OBRIGATÓRIA]`), `<NewsContent>` puro (sem Tiptap), `tauri-plugin-updater`, `tauri-plugin-process`, `reqwest`, `tokio`, `sha2`, `zip`, NSIS x64 assinado (`latest.json`) |
| Fonte Compartilhada (`shared/news-content/`) | TypeScript + CSS + Node ESM | Allowlist fechada, validador, extração/fallback legado, `<NewsContent>` e `scripts/sync-news-content.mjs` (`--check`) espelhados em `website/` e `launcher/` |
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

## Ecossistema VICCS (12 Resources Autorais em `server/resources/`)

| Resource | Categoria | Função |
| ---------- | ----------- | -------- |
| `viccs-core` | Fundação | `EraGate`, **`roleBridge` (`user_roles` ↔ `hmp-core`)**, **`noclipBridge` (`ViccsCore.noclip`)**, `viccs_audit`, `ticketBridge`, `ecosystemBridge.js` e snapshot do Livro |
| `viccs-ui` | Interface & HUD | Design System CEF unificado (`tokens.css`, Nova IDV Obsidian `#0A0808` / `#141010` / Ouro `#D89B35`, 10 fontes locais `.ttf`, zero `backdrop-filter`), **Menu Radial no `TAB`** (`ui/radial/`, `radial-service.js`, `radial-controller.js`, `viccs_radial_bindings` v3, 8 slots sem estado duplicado, sem `controls.acquire`), **Inventário Grid Tarkov/DayZ** (`viccs_inventory_layouts` v2, flex column sem ícone sobre peso/quantidade em `1×1`..`4×1`, painel `1024×768` sem overflow, SFX único discreto por categoria + alternância + cooldown `450 ms`, coletáveis HL + `magic_bag_expander`), **Atlas Cartográfico 2D Medieval 4K (`M`) & Radar**, HUD 60fps + Escudo Mágico + **atalho `F5` varinha** + Voice Chat (`F3`/`V`/`F8`), **`AvatarPreview` `1:1`**, `Espaço` universal para levantar, bloqueio de `I`/`T`, `useMapCapture: false`, `ViccsOrnaments.enhanceSelects()`, ritual `ui/logout`, Olho Mágico `Alt` e `F10` Staff |
| `viccs-characters` | Identidade | Perfis RP (`v6`), 11 varinhas (`v7`), criador Vestes sem presets (`viccs-creator-wardrobe.json`), roda HSV `#RRGGBB`, persistência explícita dos 6 slots (`playerGearChanged`, `allowAllEmpty`), filtro contra `Overcoat`/`Coat`/`Back` fantasma, **`captureStealthAppearance`/`restoreStealthAppearance`** pós-noclip, portão whitelist estrito, sync Supabase ↔ MariaDB, webhooks e Ficha 3D |
| `viccs-sorting` | Admissão | Cerimônia do Chapéu Seletor (`FT_HW_GreatHall`, 12 dilemas, Hatstall `< 1.6`, `autoStartOnOnboarding: false` opt-in, sync `hmp-houses`) |
| `viccs-admin` | Moderação | Painel `F4` / `/painel`: **aba Blips do Mapa** (`viccs_map_blips` em `hmp-mysql`), **aba Gringotes**, cargos em tempo real + re-sync Supabase, modal de feitiços (outros/self), modal de PIN 4 dígitos + lista Super Admin para Build Mode (`viccs_builder_access_requests`), botão `Polyzone` (`super_admin`), Menu Nativo (`F10`), God, NoClip 3D invisível, Wall Lines, Coords (`Copiar Todas`), Teleportes (`56` locais), Testar Varinha Staff, Inspec e Revive |
| `viccs-economy` | Economia & Premium | Política econômica central (`viccs-economy.json`), Galeões e Gringotts ↔ Lojas, mais ponte autoritativa de **Cristais (`crystals.js` / `Exports['viccs-economy'].crystals`)** vinculada ao Supabase sem conversão para Galeões |
| `viccs-needs` | Gameplay Inicial | Necessidades vitais (`viccs_character_needs` v2 com **`shield` Escudo Mágico**), **debuff de regeneração de mana** + **dano letal em fome/sede zeradas**, consumo/dreno contínuo de mana (`tryDrainMana`, `setManaRegenPaused`, `manaExact`), regen e HUD |
| `viccs-quests` | Gameplay Inicial | Termos em tela cheia, Carta, Jornada Q1→Q3 (Olivaras minigame numerado `ui/wand` + cutscene 2 estágios, Gringotts, Beco Diagonal → Hogsmeade sem entrega automática de vassoura e controle preservado pós-teleporte), Banner Épico com degradê suave + Recompensa + VFX/SFX |
| `viccs-spells` | Gameplay Inicial | Catálogo completo dos 39 feitiços (`41` ícones PNG, `hmp-spells.json` + `viccs-spells-balance.json`), Grimório `K` + teto rígido **`4` slots nativos (`slot_5` dormente)**, falha/fizzle VFX+SFX ao conjurar sem mana, política `nonverbal` (`hmp-audio`), dreno contínuo (`Lumos`), cooldown ao desativar e persistência em MariaDB |
| `viccs-zones` | Mundo Espacial | PolyZone Studio (`/poly`, `/polynodes`): zonas `PolyZone`/`BoxZone`/`SphereZone`, `SpatialHashGrid`, Voo Noclip 3D invisível, fechamento via `ESC` (`viccs:ui:overlayClosed`), Preview 3D near-plane, catálogo das 39 entidades HL + Blueprints oficiais ancorados no terreno real e Banner cinematográfico |
| `viccs-builder` | Construção & NPCs | Build Mode 3D (`/builder` e modal `Build Mode` no `F4`): 412 props HL + Mira Universal (`viccs_world_level_overrides`), Gizmo 3D (`Quaternion.fromEuler`, `FreeCam` `RMB`, `Collider.create`), catálogo completo de NPCs HL em interiores/exteriores (`interaction.interactAnim` configurável + retorno idle/neutral sem loop infinito + transições suaves + `listNpcs()` / `viccs:map:npcsUpdated` para Atlas/Radar/Bússola), experiências `viccs-locations.json` no Creator e opções de diálogo (`locationBehaviorId`), **Create a Shop** (`viccs_npc_shops` v3 + `ui/shop/` + SFX server-side) e streaming espacial em MariaDB |
| `viccs-voice` | Voz (`0.1.0`) | Conjuração por voz **server-authoritative** (`speechCastEnabled: true`, `cast: true`) via API nativa local `Speech` (`sherpa-onnx` + `zipformer2` + `whisper/tiny.en`), critério **aprendido = calibrável/conjurável** (`18` feitiços `nativeCastable: true`, `not_learned` se não aprendido), PTT único configurável (`Voice.setPushToTalkKey`), `unwrapSpellsApi()` + mana real via `viccs-spells`/`viccs-needs.refundMana`, UI bordô/ouro com ícones HL e dicas fonéticas PT-BR, estabilidade DOM (`lastSlotsKey`), logs `[viccs-voice][cast]` (`equipped`/`slot`), `[mana]` e `[cal-flow]` |

## Ferramentas de Desenvolvimento

| Ferramenta | Uso |
| ----------- | ----- |
| Git | Versionamento (monorepo `VICCS_ACCIO.git` + subtree `accio_rp_website.git`) |
| `node --test` / `node --check` | Suíte unitária/DOM/VM (**`396/396` testes aprovados** nos `34` `*.test.js` de `viccs-*`) e validação sintática JS |
| `cargo test` / `tauri build` | Testes unitários Rust (`10` testes) e empacotamento NSIS assinado (`Accio_RP_Launcher_0.0.9_x64-setup.exe`, `.sig` e `latest.json` publicados em `launcher-updates`) |
| `Accio_Server_Manager.bat` / `Start_Server_VPS_Turbo.bat` | Painel Windows + iniciador VPS com [`server/runtime-tuning.ps1`](../../server/runtime-tuning.ps1) (`NODE_OPTIONS` V8 heap, `UV_THREADPOOL_SIZE`, prioridade `High`/`AboveNormal`, `[T]` MariaDB `my.ini`) |
| `scripts/manifest-server.mjs` | Servidor HTTP leve na VPS (`45.146.81.41:27080`) para `/manifest.json`, `/launcher/*.exe`, `/mods/*.zip` e `/client/*.zip` (com bandeja Windows em `scripts/ManifestTray.ps1` + `scripts/IniciarTray.vbs`) |
| Vite 6 + TypeScript | Build, `tsc --noEmit` e bundling de `website/` e `launcher/` |
| Python / OpenCV | Processamento e recorte alfa de assets de varinhas |
| Supabase CLI / SQL | Migrations versionadas (`supabase/migrations/`) e testes transacionais (`supabase/tests/`) aplicados ao `ACCIO_Rp` |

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
