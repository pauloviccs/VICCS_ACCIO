# Plano de Arquitetura & Implementação — Accio RP Launcher (`v0.0.1.a`)

> **Pasta do Projeto:** `launcher/`  
> **Versão Inicial:** `0.0.1.a`  
> **Identidade Visual:** Riot Client (wireframe estrutural) × *Wizarding Elegance* (`website/` + `.agent/guidelines/ui_ux.md` + `.agent/skills/visual-consistency-and-magic-motion.md`)  
> **Ícone / Favicon Oficial:** `.agent/assets/IDV_Logo/logohigh_4x.jpg` (convertido em `.ico` multi-resolução e `.png` para instalador, barra de tarefas e WebView)

---

## 1. Diagnóstico do Problema Atual (Observado no Repositório & Logs)

Durante a investigação técnica em `server/ArcaneMPServer.exe`, `client/ArcaneMPClient.dll`, `client/logs/ArcaneMP.log` e `C:\Users\oldga\AppData\Local\Hogwarts Legacy\Mods\UserData\87986\library.json`, foram identificadas as **3 causas reais** da dessincronização entre servidor e cliente:

1. **Tipo inválido em `server.json` (`mod.curseforge.mods`):**
   - `ArcaneMPServer.exe` exige estritamente **array de strings** (`["1520949"]`), registrando no binário: `"Server 'mod.curseforge.mods' must be an array of CurseForge project id strings; requiring none"`.
   - `server/server.json` estava com `[1520949]` (inteiro) e, no último log de conexão na VPS (`45.146.81.41:27016`), o cliente recebeu apenas `1` chave de config (`mod.autoRespawn`), sem receber `mod.curseforge.mods`.
2. **Ausência de Sincronia Pré-Voo no Cliente (`Documents\Hogwarts Legacy\Mods\87986\` + `library.json`):**
   - O cliente padrão (`client/ArcaneMPLauncher.exe`) não exibe nem pré-valida de forma clara se o mod `#1520949` (`Sil_LondonDungeon` — Beco Diagonal) está devidamente baixado, extraído e registrado no `library.json` do jogo, nem sincroniza eventuais `.pak/.ucas/.utoc` customizados ou atualizações do próprio cliente/resources antes de entrar.
   - Resultado in-game observado em `client/logs/ArcaneMP.log`: `[MapTravel] [warning] request 4 map '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap' is not installed on this client`.
3. **Conexão Manual & Identidade Desacoplada:**
   - Abrir `ArcaneMPLauncher.exe` diretamente obriga o jogador a gerenciar IPs/Direct Connect e não aproveita nativamente a sessão Discord já autenticada no portal web (`website/`).
   - O `ArcaneMPClient.dll` **já suporta** deep links `arcanemp://<host>:<port>?ticket=<token>&nickname=<nick>` e o servidor (`viccs-core/server/ticketBridge.js`) **já possui** `redeemJoinTicket()` integrado à tabela `public.server_join_tickets` do Supabase — faltava apenas a peça cliente (Launcher) + a RPC `issue_server_join_ticket` no Supabase.

---

## 2. Objetivos & Requisitos Funcionais (`v0.0.1.a`)

1. **Nome & Versionamento:** **Accio RP Launcher**, versionado semanticamente a partir de **`0.0.1.a`** (ex.: `0.0.1-alpha.1` / exibição `v0.0.1.a`).
2. **Instalável no Windows:** Gerar instalador Windows (`.exe` NSIS / `.msi`) com ícone oficial derivado de `.agent/assets/IDV_Logo/logohigh_4x.jpg`, atalho no Menu Iniciar / Área de Trabalho e desinstalador limpo.
3. **Click-n-Play (Conexão Automática):** Autenticar uma vez e conectar ao servidor oficial Accio RP com **1 clique em "JOGAR"**, sem digitar IP/porta manualmente, usando `arcanemp://<host>:<port>?ticket=...&nickname=...`.
4. **Auto-Atualização do Launcher & Cliente ArcaneMP:** Detectar se há versão mais recente do próprio Launcher ou do runtime `ArcaneMP` (`1.15.1` / `ArcaneMPClient.dll` / `files/paks/`) e aplicar atualização com progresso visível antes de liberar o jogo.
5. **Sincronia Total de Mods & Resources:**
   - Ler o **Manifesto Oficial do Servidor** (`accio-manifest.json` hospedado via HTTPS/servidor/CDN).
   - **CurseForge Mods (ex.: `#1520949`):** verificar pasta `%USERPROFILE%\Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>\`, integridade `SHA-256` e registro em `%LOCALAPPDATA%\Hogwarts Legacy\Mods\UserData\87986\library.json`; baixar, extrair e registrar automaticamente se ausente ou desatualizado.
   - **Custom Asset Paks (se houver):** sincronizar `.pak/.ucas/.utoc` para `<clientDir>/files/paks/` validando `SHA-256` e evitando duplicatas na pasta base do jogo.
   - **Server Resources (`.fwpak`):** validar disponibilidade do servidor de arquivos (`http://<host>:<port>/files`), versão/manifesto dos `35` resources (`30 hmp-*` + `5 viccs-*`) e exibir o inventário sincronizado ao jogador. (Nota: a descriptografia dos `.fwpak` de runtime ocorre nativamente no handshake do `ArcaneMPClient.dll`, mas o Launcher pré-valida integridade, conectividade HTTP e versão publicada pelo servidor, além de poder limpar cache corrompido em `%APPDATA%\MafiaHubIntegration\servers\` se necessário.)
   - **Fix Complementar no Servidor:** corrigir `"mods": ["1520949"]` (array de strings) em `server/server.json` e na VPS (`45.146.81.41:27016`).
6. **Login Unificado com o Website (`website/`):**
   - Utilizar o mesmo projeto **Supabase (`ACCIO_Rp`)** (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`, **nunca** `service_role`) e **Discord OAuth2**.
   - Fluxo desktop seguro via PKCE no navegador padrão + callback loopback HTTP local (`http://127.0.0.1:<porta>/callback`) ou protocolo `acciorp://auth/callback`.
   - Carregar automaticamente avatar Discord, cargo RBAC (`user_roles`), fichas (`character_applications`), casa oficial/escolhida (`sorted_house` / `preferred_house`) e emitir `server_join_tickets` via RPC autenticada `public.issue_server_join_ticket(p_application_id)`.
7. **UI Estilo Riot Client + Animações Completas:**
   - Wireframe inspirado no Riot Client (barra lateral esquerda de ação/login/progresso + palco hero à direita + barra superior customizada + sub-abas limpas).
   - **Animação de abertura cinematográfica** (selo/logo `logohigh_4x.jpg` + `accio-roleplay-identidade.svg` + `title-glint` + transição para o painel).
   - **Animação em todos os elementos interativos** (`--ease-arcane`, `--ease-sheet`, hover lift, brilho dourado por Casa `[data-house-theme]`, stagger de cards, micro-feedback sonoro opcional em Web Audio API).

---

## 3. Arquitetura Técnica Confirmada

### Stack Escolhida: **Tauri v2 + React 19 + TypeScript + Vite 6 + Tailwind CSS v4**

### Decisões Arquiteturais Travadas
1. **Stack Desktop:** **Tauri v2** (`Rust` + `React 19` + `Vite 6` + `Tailwind CSS v4`, instalador NSIS/MSI leve).
2. **Hospedagem de Updates & Manifesto:** **GitHub Releases** para auto-update do Launcher (`0.0.1.a`+) e **VPS (`45.146.81.41`)** para o manifesto oficial (`manifest.json`) + espelho de mods/runtime.
3. **Regra de Entrada (`Click-n-Play`):** Qualquer conta Discord autenticada pode clicar em **JOGAR** (o painel exibe o status real da ficha do site, mantendo eventual bloqueio apenas no fluxo de criação/moderação).
4. **Seleção de Servidor:** **Produção (`45.146.81.41:27016`)** como destino padrão; seletor para **Dev Local (`127.0.0.1:27016`)** exibido apenas para **Staff** (`mod`, `admin`, `super_admin` em `user_roles`).

**Por que Tauri v2 é superior para este caso (e já tem toolchain pronta nesta máquina):**
- Ambiente verificado localmente: `rustc 1.94.0`, `cargo 1.94.0`, `Node.js 22.17.0`, Visual Studio Build Tools e `Microsoft Edge WebView2 158.0.4370.45` já instalados.
- **Reaproveitamento visual 1:1 do `website/`:** mesma stack (`React 19`, `Vite 6`, `Tailwind v4`, `index.css`, `ArcaneOrnaments`, `[data-house-theme]`, fontes e emblemas).
- **Instalador leve (~12–18 MB vs ~90+ MB do Electron)** com inicialização instantânea para rodar a animação de abertura a 60 FPS.
- **Backend Rust nativo de alta performance:** downloads assíncronos em paralelo com streaming (`reqwest` + `tokio`), hash `SHA-256` rápido em arquivos grandes de mods, descompactação ZIP nativa, manipulação segura de JSON (`library.json`), detecção automática de `HogwartsLegacy.exe` (Steam/Epic), listener HTTP loopback para OAuth Discord, auto-update nativo (`tauri-plugin-updater`) e spawn controlado de `ArcaneMPLauncher.exe`.

### Diagrama de Fluxo & Integração

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                    ACCIO RP LAUNCHER (Desktop Windows)                    │
│  Frontend: React 19 + TS + Tailwind v4 (Riot Layout + Wizarding Elegance) │
│  Backend Rust (Tauri v2):                                                 │
│   ├─ Auth Loopback + Supabase PKCE (mesmo ACCIO_Rp / Discord do website)  │
│   ├─ Auto-Updater (Launcher 0.0.1.a+ e Runtime ArcaneMP client/)          │
│   ├─ ModSync Engine (Manifesto -> SHA256 -> ZIP -> HL Mods + library.json)│
│   └─ Process Launcher ("arcanemp://host:port?ticket=...&nickname=...")    │
└───────────────┬─────────────────────────────┬─────────────────────────────┘
                │ HTTPS (Anon Key + JWT)      │ HTTP/JSON Manifesto + Files
                ▼                             ▼
┌───────────────────────────────┐ ┌─────────────────────────────────────────┐
│     SUPABASE (ACCIO_Rp)       │ │   SERVIDOR ACCIO RP (VPS / Dev Local)   │
│  • Discord OAuth2             │ │  • ArcaneMPServer.exe (27016)           │
│  • character_applications     │ │  • server.json ("mods": ["1520949"])    │
│  • user_roles & accio_settings│ │  • viccs-core/ticketBridge (redeem)     │
│  • RPC issue_server_join_ticket│ │  • Manifesto de Mods/Resources/Versão  │
└───────────────────────────────┘ └─────────────────────────────────────────┘
```

---

## 4. Wireframe da Interface (Riot Client × Wizarding Elegance)

Janela `frameless` (`1280×760`, redimensionável, mínimo `1060×660`), tema dinâmico `[data-house-theme]` respondendo à Casa do personagem logado:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ [Logo] ACCIO RP LAUNCHER  v0.0.1.a      ● Online (VPS) · 12 bruxos   [_][×] │
├───────────────────────────┬─────────────────────────────────────────────────┤
│  SIDEBAR ESQUERDA (340px) │  PALCO PRINCIPAL (Hero + Abas)                  │
│                           │                                                 │
│  [Banner / Card Conta]    │   [Início]   [Mods & Resources]   [Ajustes]     │
│  Avatar Discord + Cargo   │  ─────────────────────────────────────────────  │
│  Nome do Personagem       │                                                 │
│  Casa (Emblema 1:1)       │   EXEMPLO ABA "INÍCIO":                         │
│  Seletor de Ficha (se >1) │   ┌─────────────────────────────────────────┐   │
│                           │   │ Arte Hero (logohigh_4x.jpg + vinheta)   │   │
│  [Status de Sincronia]    │   │ Eyebrow: ANOS 2000 · AURELIAN DIGGORY   │   │
│  ✓ Launcher v0.0.1.a      │   │ Título com title-glint:                 │   │
│  ✓ ArcaneMP 1.15.1        │   │ "BEM-VINDO DE VOLTA A HOGWARTS"         │   │
│  ↻ Beco Diagonal #1520949 │   │                                         │   │
│    [██████░░░░] 64%       │   │ Cards animados (stagger):               │   │
│    148 / 230 MB · SHA256  │   │ [Status Ficha] [Varinha] [Patch Notes]  │   │
│                           │   └─────────────────────────────────────────┘   │
│  [Destino do Servidor]    │                                                 │
│  • Produção (Oficial)     │   EXEMPLO ABA "MODS & RESOURCES":               │
│  (Staff: Dev Local)       │   • Lista de Mods (CurseForge + Custom Paks)    │
│                           │     com versão, tamanho, hash e estado local    │
│  ┌─────────────────────┐  │   • Lista de Resources do Servidor (35 módulos) │
│  │  ⬡   J O G A R   ⬡  │  │   • Botões: [Verificar Tudo] [Limpar Cache]   │
│  └─────────────────────┘  │                                                 │
│  [Sair / Abrir Portal]    │   EXEMPLO ABA "AJUSTES":                        │
│                           │   • Caminho de HogwartsLegacy.exe (auto/manual) │
│  [🔇 Música] [⚙ Pasta]    │   • Pasta de Instalação do Cliente ArcaneMP     │
│                           │   • Canal (alpha/stable) & Logs de Diagnóstico  │
└───────────────────────────┴─────────────────────────────────────────────────┘
```

### Coreografia de Animações Obrigatória
1. **Abertura (`OpeningSequence`, ~1.6s):** fundo abissal `#090e17`, revelação do brasão `logohigh_4x.jpg` dentro da moldura `.frame` + `CornerBracket` animada em `stroke-dashoffset`, varredura `title-glint` no monograma `ACCIO RP`, e transição suave `--ease-sheet` para o workspace principal (com botão discreto para pular na primeira execução e respeito a `prefers-reduced-motion`).
2. **Elementos Interativos (100% animados):**
   - Botões `--bevel`: micro-elevação (`translateY(-2px)`), brilho `--house-glow` e varredura metálica no hover; feedback tátil `scale(0.98)` no clique.
   - Abas do palco: indicador deslizante dourado (`layout` transition) e transição cruzada suave de painel.
   - Cards (Mods, Patch Notes, Ficha, Status): entrada em cascata (`stagger`), borda iluminada ao passar o mouse e `frame-zoom` na arte hero.
   - Barra de progresso mágica: gradiente da Casa ativa + brilho pulsante contínuo durante download/hash/extração.
   - Modais/Dropdowns: entrada `appleScaleIn` (`scale(0.95) translateY(8px)` → `1`).

---

## 5. Estrutura de Arquivos Planejada em `launcher/`

```text
launcher/
├── PLAN.md                         # Este planejamento arquitetural
├── package.json                    # Scripts Vite + Tauri CLI (versão 0.0.1-alpha.1 / label 0.0.1.a)
├── index.html                      # Entry HTML com título "Accio RP Launcher" e favicon
├── tsconfig.json                   # TypeScript estrito
├── vite.config.ts                  # Config Vite 6 para Tauri
├── scripts/
│   └── generate-icons.mjs/.py      # Gera .ico/.png/.icns oficiais a partir de ../.agent/assets/IDV_Logo/logohigh_4x.jpg
├── public/
│   ├── assets/                     # Cópia/sync de logohigh_4x.jpg, accio-roleplay-identidade.svg e emblemas/
│   └── audio/                      # SFX leves / opção de trilha de fundo
├── src/                            # Frontend React 19 + Tailwind v4
│   ├── main.tsx
│   ├── App.tsx                     # Orquestração Splash -> Auth -> Workspace
│   ├── index.css                   # Tokens ArcaneMP + ACCIO ([data-house-theme], --bevel, --ease-arcane)
│   ├── types/
│   │   └── launcher.ts             # Manifest, ModState, ResourceState, Profile, AuthSession
│   ├── lib/
│   │   ├── supabase.ts             # Mesmo cliente ACCIO_Rp + OAuth desktop PKCE + issue_server_join_ticket
│   │   ├── tauriBridge.ts          # Wrappers tipados para comandos invoke() + eventos de progresso
│   │   ├── sound.ts                # Web Audio SFX procedurais discretos
│   │   └── theme.ts                # Resolução de Casa [data-house-theme]
│   └── components/
│       ├── OpeningSplash.tsx       # Animação cinematográfica de abertura
│       ├── TitleBar.tsx            # Barra customizada frameless (logo, versão 0.0.1.a, ping, janela)
│       ├── ArcaneOrnaments.tsx     # Frame duplo + 4 CornerBrackets + BevelButton + Divider
│       ├── SidebarAuthPanel.tsx    # Login Discord/Site, seletor de personagem, progresso e CTA JOGAR
│       ├── HomeStage.tsx           # Hero parallax, status da matrícula, varinha e Patch Notes
│       ├── ModsSyncStage.tsx       # Lista de mods/resources, integridade SHA-256 e reparo
│       └── SettingsStage.tsx       # Detecção Hogwarts Legacy, pasta ArcaneMP, canal e diagnóstico
└── src-tauri/                      # Backend nativo Rust (Tauri v2)
    ├── Cargo.toml                  # tauri, reqwest, tokio, sha2, zip, serde, tauri-plugin-updater, window-shadows
    ├── tauri.conf.json             # ProductName "Accio RP Launcher", version "0.0.1", bundle NSIS/MSI, icons/icon.ico
    ├── capabilities/
    │   └── default.json            # Permissões estritas (window, updater, shell/open URL apenas segura)
    ├── icons/                      # Gerados de .agent/assets/IDV_Logo/logohigh_4x.jpg
    └── src/
        ├── main.rs
        ├── lib.rs                  # Comandos Tauri registrados
        ├── config.rs               # Persistência local (%LOCALAPPDATA%\AccioRPLauncher\settings.json)
        ├── game_detect.rs          # Localiza HogwartsLegacy.exe (Steam/Epic) e Documents\Hogwarts Legacy\Mods
        ├── auth_loopback.rs        # Servidor HTTP efêmero 127.0.0.1 para retorno Discord OAuth PKCE
        ├── manifest.rs             # Busca e valida manifesto oficial (versão, mods, paks, resources, server)
        ├── mod_sync.rs             # Download streaming, SHA-256, extração ZIP, sync de library.json e files/paks
        ├── updater.rs              # Auto-update do Launcher (0.0.1.a+) e validação/sync do client ArcaneMP
        └── game_launcher.rs        # Dispara ArcaneMPLauncher.exe com arcanemp://host:port?ticket=...&nickname=...
```

---

## 6. Alterações Complementares Necessárias Fora de `launcher/`

Para que toda a ponta servidor ↔ site ↔ launcher funcione de ponta a ponta sem furos:

1. **`server/server.json` & `server/server.example.json` (e VPS `45.146.81.41`):**
   - Alterar `"mods": [1520949]` para `"mods": ["1520949"]` (array de strings exigido por `ArcaneMPServer.exe`).
2. **`scripts/migration_accio_rp.sql` & Supabase `ACCIO_Rp`:**
   - Criar a RPC `public.issue_server_join_ticket(p_application_id UUID DEFAULT NULL)` (`SECURITY DEFINER`), gerando token aleatório de uso único, gravando `sha256` em `public.server_join_tickets` (TTL 5 min) e retornando `{ ticket, expires_at, discord_id, nickname, application_id }`.
   - Configurar **Redirect URL** adicional no Supabase Auth / Discord Developer Portal para o fluxo desktop (ex.: `http://127.0.0.1:47832/callback` ou porta loopback configurada / wildcard localhost permitido pelo Supabase).
3. **Publicação do Manifesto & Releases (`launcher/manifest.example.json` + hospedagem):**
   - Definir hospedagem do `manifest.json` oficial e dos instaladores/updates (ex.: endpoint estático no repositório GitHub Releases + espelho no servidor VPS ou Supabase Storage bucket `launcher_releases`).
4. **Atualização do `viccs-core` / `viccs-characters` (opcional/verificação):**
   - Validar em teste ao vivo que `arcanemp://host:port?ticket=...` dispara `playerConnecting` → `hmp-core` `tickets.redeem` → `viccs-core/server/ticketBridge.js` (`accio-supabase`) preenchendo `verifiedByPlayer` automaticamente ao entrar pelo Launcher!
   - Atualizar `server/data/hmp-core.json` (opcionalmente manter `tickets.required: false` durante a transição alpha `0.0.1.a` para não travar staff via Direct Connect até o Launcher estar 100% adotado, e depois habilitar `tickets.required: true` quando quiser exigir conexão exclusiva via Launcher/Site).

---

## 7. Cronograma de Execução (Fases do Launcher)

| Fase | Entregas | Critério de Conclusão |
| :--- | :--- | :--- |
| **L0 — Pré-requisitos & Correções Base** | Corrigir `server.json` (`"mods": ["1520949"]`), criar RPC `issue_server_join_ticket` no Supabase e definir schema do `manifest.json` oficial. | `ArcaneMPServer.exe` anuncia mod `1520949` sem erro; RPC gera ticket válido no Supabase. |
| **L1 — Ícones & Scaffolding Tauri v2 (`0.0.1.a`)** | Converter `.agent/assets/IDV_Logo/logohigh_4x.jpg` em `.ico`/`.png`; inicializar projeto Tauri v2 + React 19 + Tailwind v4 em `launcher/` com tokens visuais do `website/`. | Janela frameless abre com ícone oficial e animação de abertura rodando a 60 FPS. |
| **L2 — Auth Unificada Discord/Supabase** | Implementar PKCE + loopback HTTP `127.0.0.1` em Rust + UI de perfil/fichas/tema dinâmico `[data-house-theme]` na sidebar esquerda. | Login no Launcher usa a mesma conta do `website/`, carrega ficha e aplica tema da Casa. |
| **L3 — Engine de Sincronização (Mods, Resources & Auto-Update)** | Implementar leitor de manifesto, download com progresso real, `SHA-256`, extração de mods CurseForge (`87986/` + `library.json`), custom `.pak` em `files/paks/`, check de `resources` e auto-updater `v0.0.1.a`+. | Launcher detecta falta de `#1520949`, baixa/registra no `library.json` e atualiza cliente/launcher sem intervenção manual. |
| **L4 — Click-n-Play & Build Instalável** | Integrar `issue_server_join_ticket` + `arcanemp://host:port?ticket=...&nickname=...` via `ArcaneMPLauncher.exe`, empacotar instalador NSIS `.exe` e testar conexão + TP ao Beco Diagonal ao vivo. | 1 clique em **JOGAR** conecta autenticado no servidor e teleporte ao Beco Diagonal funciona 100%. |
