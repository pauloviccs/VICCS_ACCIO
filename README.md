# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP `1.20.1` · FW `46.0.0`** + **HMP Foundations (`29` módulos `0.12.0` + `hmp-loot 0.13.0` + patch local `hmp-inventory`)**, com servidor autoritativo em Node.js, painéis diegéticos em CEF, desktop launcher Tauri v2 (**`v0.0.9.a`**) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual (`2026-12-28`, `origin/main` em `97311ac`):** **`42` resources** ativos (`30` `hmp-*`: `29` em `0.12.0` incl. patch local documentado em `hmp-inventory` + **`hmp-loot` `0.13.0`**; `12` `viccs-*`: `11` em `1.0.0` + **`viccs-voice@0.1.0` server-authoritative**). Binários locais (`client/.mafiahub/build-manifest.json` em `1.20.1` / `c4c93b1`) e [`launcher/manifest.json`](launcher/manifest.json) atualizados para **`ArcaneMP 1.20.1` (`Framework-46.0.0`)** com `arcanemp-client-1.20.1.zip` (`258` entradas / SHA-256 `4dc1d828…`); VPS/CDN `:27080` ainda em `1.20.0` (`1.20.0.0.0.10a` live) até janela autorizada de deploy (**`1.20.0.0.0.10g`** pronto, rollback `10f`). **`396/396` testes do servidor (`34` suítes)**, **`10/10` Notícias/Editor**, **`sync-news-content --check` OK** (`2026-12-28`), **`10/10` Rust (`cargo test`, `2026-12-25`)** e **Website [`https://acciorp.vercel.app/`](https://acciorp.vercel.app/) live na Vercel**.

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | `42` resources (`30` `hmp-*` + `12` `viccs-*`, incl. `hmp-loot 0.13.0`, patch local `hmp-inventory` e `viccs-voice@0.1.0`), `61` JSONs em `server/data/` (`33` `viccs-*` + `28` `hmp-*`), binários **`1.20.1` (`FW 46.0.0`)**, tuning VPS ([`runtime-tuning.ps1`](server/runtime-tuning.ps1), `Start_Server_VPS_Turbo.bat`, `Accio_Server_Manager.bat`) |
| [`client/`](client/) | Runtime do Cliente Arcane MP | `ArcaneMPLauncher.exe` + `ArcaneMPClient.dll` **`1.20.1` (`FW 46.0.0`)**, `files/paks/` (`RemoteAvatar_P.*`) e `speech/` (`zipformer2` + `whisper/tiny.en` ONNX) |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.9.a`)** | Tauri v2 + `tauri-plugin-updater` assinado (`latest.json` preservado em `0.0.9`), Hero de notícias em slide (`NewsHeroCarousel`), aviso flutuante (`FloatingUpdateToast`), Central de Notícias espelhada (`<NewsContent>` puro, portal `https://acciorp.vercel.app`) + Cristais, mod-sync (`#1520949`), Discord OAuth2, `arcanemp-client-1.20.1.zip` e [`launcher/manifest.json`](launcher/manifest.json) (`1.20.1`, **`42` resources**) |
| [`shared/news-content/`](shared/news-content/) | Fonte Única Notícias (`v2`) | `8` arquivos (`7` espelhados via [`scripts/sync-news-content.mjs`](scripts/sync-news-content.mjs) `--check`, exceto `news-content.test.ts`): allowlist fechada, validador TS, conversor legado `v1 → v2`, renderer puro `<NewsContent>` e CSS |
| [`supabase/`](supabase/) | Migrations & Testes SQL | Baseline [`0000_baseline.sql`](supabase/migrations/0000_baseline.sql), migration [`20261217103000_accio_news_rich_body.sql`](supabase/migrations/20261217103000_accio_news_rich_body.sql) (RPC v2 + `accio-news-media` aplicadas) e suíte transacional [`accio_news_rich_body.test.sql`](supabase/tests/accio_news_rich_body.test.sql) |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | Nova Identidade Visual ACCIO, `AccioIcon` (18 variantes SVG animadas) + `Navbar` reorganizada + `MusicPlayerWidget` `360px`, seção `O Profeta Diário` (`<NewsContent>` em portal), Editor Rico Tiptap lazy (`admin`/`super_admin`), Cofre de Cristais global, whitelist com pré-cadastro, Estandartes 3D (Three.js), PDF oficial e Staff RBAC |
| [`scripts/`](scripts/) | Utilitários VPS, Sync & SQL | [`sync-news-content.mjs`](scripts/sync-news-content.mjs), [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, guias de assets HL ([`assets-hl/`](.agent/implementation-plans/assets-hl/)), regra permanente FModel (`C:\Ferramentas\FModel\Output\Exports\Phoenix\Content`), notas ArcaneMP (`arcanemp-updates/` `v1.19.2`–`v1.19.3`), `17` specs futuras (`sistemas-futuros/`), schema SQL (`59` tabelas / `42` migrations), memória (`changelog.md`, `todos.md`, `past_bugs.md`), **`27` skills**, **`73` pastas VPS** até `1.20.0.0.0.10g` (rollback: `10f`; live: `1.20.0.0.0.10a`) e `.agent/keys/` protegido no `.gitignore` |

---

## Ecossistema VICCS (`server/resources/viccs-*`)

- **`viccs-core`:** Fundação autoritativa, `EraGate`, `roleBridge` (`public.user_roles` ↔ `hmp-core`), `noclipBridge` (`ViccsCore.noclip`), `ticketBridge`, `ecosystemBridge.js` e `viccs_audit`.
- **`viccs-ui`:** Design System CEF (`tokens.css` + `ornaments.js`, zero `backdrop-filter`), **Menu Radial no `TAB`** (`ui/radial/`, `radial-service.js`, `radial-controller.js`, `viccs_radial_bindings` v3, 8 slots: `1=Varinha`, `2=Vassoura`, `3=Montaria`, `4–8=consumíveis/itens` sem estado duplicado, `ESC`/centro cancela, `1–8` seleciona, sem `controls.acquire`), **Inventário Grid Tarkov/DayZ** (layout em flex column sem ícone sobre peso/quantidade em `1×1`..`4×1`, painel direito ajustado em `1024×768`, SFX único discreto por categoria com alternância e cooldown `450 ms`, coletáveis HL + `magic_bag_expander`), **Atlas Cartográfico 2D Medieval 4K (`M`), Radar & Bússola Real** (`viccs-worldmaps.json`, `9` mapas 4K + `9` tiles de radar + `8` medalhões Nano Banana HL), HUD 60fps com Escudo Mágico e **atalho `F5` para empunhar/guardar a varinha**, **`AvatarPreview` `1:1`** no Livro `ESC`, desprendimento universal por `Espaço`, bloqueio de `I` e `T` nativos, nametags ajustadas, Voice Chat (`F3`/`V`/`F8`), Olho Mágico `Alt` e `useMapCapture: false`.
- **`viccs-characters`:** Perfis RP (`v6`), 11 famílias de varinhas (`v7`), criador de Vestes sem presets + roda HSV `#RRGGBB`, persistência explícita dos 6 slots, captura/restauração de roupas pós-noclip e sync Supabase ↔ MariaDB.
- **`viccs-sorting`:** Cerimônia do Chapéu Seletor (`FT_HW_GreatHall`, 12 dilemas, regra Hatstall, opt-in pós-spawn e `hmp-houses`).
- **`viccs-admin`:** Painel `F4` / `/painel` com **aba Blips do Mapa** (`viccs_map_blips` via `hmp-mysql` `statements[]`, categorias semânticas e ícones HL), **aba Gringotes**, cargos + re-sync Supabase, modal de feitiços, gate PIN + requerimentos Super Admin do Build Mode, botão `Polyzone` (`super_admin`), `F10` Staff, NoClip 3D, Wall Lines, Coords e Testar Varinha.
- **`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`:** Economia centralizada em Galeões + ponte autoritativa de **Cristais (`crystals.js` / `Exports['viccs-economy'].crystals`)** sem conversão para Galeões, necessidades com HP real via `Pvp.getVitals`/`hmp-pvp.vitals`, aviso diegético + dreno letal em fome/sede zeradas (`setHealthRecovery(false/true)`), `refundMana` nativo, debuff de mana + Escudo Mágico, Jornada Inicial (Beco Diagonal → Gringotts → Hogsmeade) e catálogo de 39 feitiços (`41` ícones PNG, teto rígido **`4` slots** + migração preguiçosa de `slot_5`, `Bombarda → Expulso`, `Accio` → `ABL_WandCast`, `WAND_APPEARANCE_LOCKED`).
- **`viccs-voice` (`v0.1.0`):** conjuração por voz **server-authoritative** (`speechCastEnabled: true`, `cast: true`) via API nativa local `Speech` (`sherpa-onnx` / `whisper/tiny.en` em `client/speech/`), critério **`"calibrável/conjurável por voz = aprendido"`** (`18` feitiços `nativeCastable: true` aprendidos, equipados ou não nos 4 slots rápidos; não aprendido recusado com `not_learned`; exclui `Expulso`/`Protego`/`Revelio`/`Oppugno`; `Bombarda` público e `Glacius` incluído), PTT único configurável (`Voice.setPushToTalkKey`), `unwrapSpellsApi()` com mana real (`viccs-spells`) e reembolso (`viccs-needs.refundMana`), UI bordô/ouro com ícones HL, dicas fonéticas PT-BR e estabilidade DOM (`lastSlotsKey`) + logs `[cast]` (`equipped`/`slot`), `[mana]` e `[cal-flow]`.
- **`viccs-zones`:** PolyZone Studio (`/poly`, `/polynodes`), zonas côncavas/box/sphere em `SpatialHashGrid`, editores visuais de loot/variantes, pouso seguro no-fly, drops validados, fechamento via `ESC`, Voo Noclip 3D, 39 entidades HL e Banner cinematográfico.
- **`viccs-builder`:** Build Mode 3D (`/builder`) sem bloqueio de UI, props visíveis (412 props + 18 SVGs), Gizmo 3D (`Quaternion.fromEuler`), FreeCam `RMB`, colisores físicos (`colliders.js`), catálogo completo de NPCs HL em interiores/exteriores, `interaction.interactAnim`/`thanksAnim` padrão `'none'` + retorno limpo ao idle, transições suaves entre animações, integração das experiências de `viccs-locations.json` no NPC Creator e nas **opções de diálogo**, broadcast `viccs:map:npcsUpdated` para o Atlas/Radar/Bússola e sub-sistema **Create a Shop** (`viccs_npc_shops` v3 + `ui/shop/` com venda atômica `amount`/`totalPrice`).

---

## Verificação e Operação Local / VPS

- **Testes automatizados (`server`):**

  ```powershell
  Get-ChildItem -Path "server/resources" -Recurse -Filter "*.test.js" | ForEach-Object { node --test $_.FullName }
  node --experimental-strip-types --test shared/news-content/news-content.test.ts website/tests/newsEditorSchema.test.ts
  node scripts/sync-news-content.mjs --check
  ```

  *(Validado em `2026-12-28`: **`396/396` testes do servidor** em `34` suítes `*.test.js`, **`10/10` testes Notícias/Editor** e **`sync --check` OK**; último `cargo test` verde em `2026-12-25`: **`10/10`**.)*
- **Iniciador & Otimização VPS (`WIN-TVJFV24LUKT` / `4424 MB` RAM / `3 vCPUs`):**
  - Para abrir o painel completo (MariaDB, backups, Super Admin e opção **`[T]` Otimizar MariaDB/VPS**): execute `server/Accio_Server_Manager.bat`.
  - Para rodar em produção contínua na VPS (com tuning automático de V8 Heap `NODE_OPTIONS`, `UV_THREADPOOL_SIZE=6`, prioridade `High`, rotação de log e auto-restart): execute `server/Start_Server_VPS_Turbo.bat` (ou `server/start-server.ps1 -AutoRestart`).
- **Documentação interna:** Consulte [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md), [`.agent/memory/changelog.md`](.agent/memory/changelog.md) e [`.agent/memory/past_bugs.md`](.agent/memory/past_bugs.md).
