# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP `1.19.3` · FW `45.2.0`** (inclui `1.19.2`) + **HMP Foundations (`v0.12.0`)**, com servidor autoritativo em Node.js, painéis diegéticos em CEF, desktop launcher Tauri v2 (**`v0.0.8.a`**) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual (`2026-12-21`):** **`42` resources** ativos (`29` `hmp-*` `0.12.0` incl. patch local documentado em `hmp-inventory` + **`hmp-loot` `0.13.0`** com deps fixadas em `0.12.0` + `11` `viccs-*` + PoC **`viccs-voice`** em modo sombra), **`ArcaneMP 1.19.3` (`db56011`, `FW 45.2.0`)**, voz `300/700/1500 cm`, **7 levas do pipeline swarm (`A–AA` + `hmp-loot 0.13.0` + patch local `hmp-inventory`) todas `APROVADO` pelo QA**, **`365/365` testes do servidor (`32` suítes)**, pacote VPS cumulativo **`1.19.3.0.0.9e`** (`server_1.19.3.0.0.9e.zip` `733` arq. / `114.969.370` B, `0` segredos), **Launcher `v0.0.8.a` assinado** publicado em `launcher-updates`, e **Website [`https://acciorp.vercel.app/`](https://acciorp.vercel.app/) live na Vercel**.

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | `41` resources (`30` `hmp-*` + `11` autorais `viccs-*`), `61` JSONs em `server/data/` (`33` `viccs-*` + `28` `hmp-*`, incl. `viccs-worldmaps.json` e voice chat `3/7/15 m`), binários **`1.19.3` (`FW 45.2.0`)**, tuning VPS ([`runtime-tuning.ps1`](server/runtime-tuning.ps1), `Start_Server_VPS_Turbo.bat`, `Accio_Server_Manager.bat`) |
| [`client/`](client/) | Runtime do Cliente Arcane MP | `ArcaneMPLauncher.exe` + `ArcaneMPClient.dll` **`1.19.3` (`FW 45.2.0`, `stable`)** e `files/paks/` |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.8.a`)** | Tauri v2 + `tauri-plugin-updater` assinado (`latest.json` com `[OBRIGATÓRIA]`), Hero de notícias em slide (`NewsHeroCarousel`), aviso flutuante (`FloatingUpdateToast`), Central de Notícias espelhada (`<NewsContent>` puro, portal `https://acciorp.vercel.app`) + Cristais, mod-sync (`#1520949`), Discord OAuth2 e [`launcher/manifest.json`](launcher/manifest.json) (`1.19.3`, `41` resources) |
| [`shared/news-content/`](shared/news-content/) | Fonte Única Notícias (`v2`) | `8` arquivos (`7` espelhados via [`scripts/sync-news-content.mjs`](scripts/sync-news-content.mjs) `--check`, exceto `news-content.test.ts`): allowlist fechada, validador TS, conversor legado `v1 → v2`, renderer puro `<NewsContent>` e CSS |
| [`supabase/`](supabase/) | Migrations & Testes SQL | Baseline [`0000_baseline.sql`](supabase/migrations/0000_baseline.sql), migration [`20261217103000_accio_news_rich_body.sql`](supabase/migrations/20261217103000_accio_news_rich_body.sql) (RPC v2 + `accio-news-media` aplicadas) e suíte transacional [`accio_news_rich_body.test.sql`](supabase/tests/accio_news_rich_body.test.sql) |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | Nova Identidade Visual ACCIO, `AccioIcon` (18 variantes SVG animadas) + `Navbar` reorganizada + `MusicPlayerWidget` `360px`, seção `O Profeta Diário` (`<NewsContent>` em portal), Editor Rico Tiptap lazy (`admin`/`super_admin`), Cofre de Cristais global, whitelist com pré-cadastro, Estandartes 3D (Three.js), PDF oficial e Staff RBAC |
| [`scripts/`](scripts/) | Utilitários VPS, Sync & SQL | [`sync-news-content.mjs`](scripts/sync-news-content.mjs), [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, guias de assets HL ([`assets-hl/`](.agent/implementation-plans/assets-hl/)), notas ArcaneMP (`arcanemp-updates/` `v1.19.2`–`v1.19.3`), `17` specs futuras (`sistemas-futuros/`), schema SQL, memória (`changelog.md`, `todos.md`, `past_bugs.md` `0..56`), **`27` skills**, **`66` builds VPS** até `1.19.3.0.0.9e` e `.agent/keys/` protegido no `.gitignore` |

---

## Ecossistema VICCS (`server/resources/viccs-*`)

- **`viccs-core`:** Fundação autoritativa, `EraGate`, `roleBridge` (`public.user_roles` ↔ `hmp-core`), `noclipBridge` (`ViccsCore.noclip`), `ticketBridge`, `ecosystemBridge.js` e `viccs_audit`.
- **`viccs-ui`:** Design System CEF (`tokens.css` + `ornaments.js`, zero `backdrop-filter`), **Atlas Cartográfico 2D Medieval 4K (`M`), Radar & Bússola Real** (`viccs-worldmaps.json`, `9` mapas 4K + `9` tiles de radar sem sufixo `-radar` + `8` medalhões Nano Banana HL + emblemas em `ui/assets/emblemas/`, fim de `"Dungeon"`/`tactical_grid`, projeções `det > 0` em Hogsmeade e Beco Diagonal, bússola `yawToCompassDeg`, blips de NPCs no Mapa/Radar/Bússola, layout `1360x768` e bloqueio do `MapPawn` 3D), **Inventário Grid Tarkov/DayZ** (todos os coletáveis HL + `magic_bag_expander`), HUD 60fps com Escudo Mágico e **atalho `F5` para empunhar/guardar a varinha** (`#hud-wand-key-hint`), **`AvatarPreview` `1:1`** no Livro `ESC`, desprendimento universal por `Espaço`, bloqueio de `I` e `T` nativos, nametags ajustadas, Voice Chat (`F3`/`V`/`F8`), Olho Mágico `Alt` e `useMapCapture: false`.
- **`viccs-characters`:** Perfis RP (`v6`), 11 famílias de varinhas (`v7`), criador de Vestes sem presets + roda HSV `#RRGGBB`, persistência explícita dos 6 slots, captura/restauração de roupas pós-noclip e sync Supabase ↔ MariaDB.
- **`viccs-sorting`:** Cerimônia do Chapéu Seletor (`FT_HW_GreatHall`, 12 dilemas, regra Hatstall, opt-in pós-spawn e `hmp-houses`).
- **`viccs-admin`:** Painel `F4` / `/painel` com **aba Blips do Mapa** (`viccs_map_blips` via `hmp-mysql` `statements[]`, categorias semânticas e ícones HL), **aba Gringotes**, cargos + re-sync Supabase, modal de feitiços, gate PIN + requerimentos Super Admin do Build Mode, botão `Polyzone` (`super_admin`), `F10` Staff, NoClip 3D, Wall Lines, Coords e Testar Varinha.
- **`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`:** Economia centralizada em Galeões + ponte autoritativa de **Cristais (`crystals.js` / `Exports['viccs-economy'].crystals`)** sem conversão para Galeões, necessidades com debuff de mana + Escudo Mágico + dano letal em fome/sede zeradas, Jornada Inicial (Beco Diagonal → Gringotts → Hogsmeade sem entrega automática de vassoura, controle preservado após teleporte e degradê suave de missão concluída) e catálogo de 39 feitiços (`41` ícones PNG, Grimório `K`, slots `1..5`, fizzle VFX/SFX).
- **`viccs-zones`:** PolyZone Studio (`/poly`, `/polynodes`), zonas côncavas/box/sphere em `SpatialHashGrid`, fechamento via `ESC`, Voo Noclip 3D, 39 entidades HL e Banner cinematográfico.
- **`viccs-builder`:** Build Mode 3D (`/builder`) sem bloqueio de UI, props visíveis (412 props + 18 SVGs), Gizmo 3D (`Quaternion.fromEuler`), FreeCam `RMB`, colisores físicos (`colliders.js`), catálogo completo de NPCs HL em interiores/exteriores, **`interaction.interactAnim` configurável** em lista + retorno limpo ao idle sem loop infinito no `F`/`ALT`, transições suaves entre animações, integração das experiências de `viccs-locations.json` no NPC Creator e nas **opções de diálogo**, broadcast `viccs:map:npcsUpdated` para o Atlas/Radar/Bússola e sub-sistema **Create a Shop** (`viccs_npc_shops` v3 + `ui/shop/`).

---

## Verificação e Operação Local / VPS

- **Testes automatizados (`server`):**

  ```powershell
  Get-ChildItem -Path "server/resources" -Recurse -Filter "*.test.js" | ForEach-Object { node --test $_.FullName }
  node --experimental-strip-types --test shared/news-content/news-content.test.ts website/tests/newsEditorSchema.test.ts
  node scripts/sync-news-content.mjs --check
  ```

  *(Validado em `2026-12-21`: **`365/365` testes do servidor** em `32` suítes `*.test.js`, **`10/10` testes Notícias/Editor** via `node --test`, **`sync --check` OK** com `7` arquivos espelhados e **`10/10` testes Rust** (`cargo test`).)*
- **Iniciador & Otimização VPS (`WIN-TVJFV24LUKT` / `4424 MB` RAM / `3 vCPUs`):**
  - Para abrir o painel completo (MariaDB, backups, Super Admin e opção **`[T]` Otimizar MariaDB/VPS**): execute `server/Accio_Server_Manager.bat`.
  - Para rodar em produção contínua na VPS (com tuning automático de V8 Heap `NODE_OPTIONS`, `UV_THREADPOOL_SIZE=6`, prioridade `High`, rotação de log e auto-restart): execute `server/Start_Server_VPS_Turbo.bat` (ou `server/start-server.ps1 -AutoRestart`).
- **Documentação interna:** Consulte [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md), [`.agent/memory/changelog.md`](.agent/memory/changelog.md) e [`.agent/memory/past_bugs.md`](.agent/memory/past_bugs.md).
