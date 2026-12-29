# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP `1.20.1` · FW `46.0.0`** + **HMP Foundations (`29` módulos `0.12.0` + `hmp-loot 0.13.0` + patch local `hmp-inventory`)**, com servidor autoritativo em Node.js, painéis diegéticos em CEF, desktop launcher Tauri v2 (**`v0.0.9.a`**) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual (`2026-12-29`, `main` em `e3adf04`):** **`43` resources** ativos (`30` `hmp-*`: `29` em `0.12.0` incl. patch local documentado em `hmp-inventory` + **`hmp-loot` `0.13.0`**; `13` `viccs-*`: `12` em `1.0.0` incl. **`viccs-classes@1.0.0`** + **`viccs-voice@0.1.0` server-authoritative**). Binários locais e [`launcher/manifest.json`](launcher/manifest.json) em **`ArcaneMP 1.20.1` (`Framework-46.0.0`)**. Pacote VPS cumulativo mais recente pronto localmente: **[`1.20.1.0.0.11i`](.agent/vps/updates/1.20.1.0.0.11i/README-DEPLOY.md)** (`944` arquivos, `131.576.315` B, SHA-256 `fa1f7a3f…`; rollback `11h`; deploy remoto pendente por ausência de SSH/RDP). **`431/431` testes do servidor** no working tree (`428/428` isolado em `e3adf04`), **`10/10` Notícias/Editor**, **`sync-news-content --check` OK** (`2026-12-29`), **`10/10` Rust (`cargo test`, `2026-12-25`)** e **Website [`https://acciorp.vercel.app/`](https://acciorp.vercel.app/) live na Vercel**.

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | `43` resources (`30` `hmp-*` + `13` `viccs-*`, incl. `viccs-classes@1.0.0`, `hmp-loot 0.13.0`, patch local `hmp-inventory` e `viccs-voice@0.1.0`), `65` JSONs em `server/data/` (`37` `viccs-*` + `28` `hmp-*`), binários **`1.20.1` (`FW 46.0.0`)**, tuning VPS ([`runtime-tuning.ps1`](server/runtime-tuning.ps1), `Start_Server_VPS_Turbo.bat`, `Accio_Server_Manager.bat`) |
| [`client/`](client/) | Runtime do Cliente Arcane MP | `ArcaneMPLauncher.exe` + `ArcaneMPClient.dll` **`1.20.1` (`FW 46.0.0`)**, `files/paks/` (`RemoteAvatar_P.*`) e `speech/` (`zipformer2` + `whisper/tiny.en` ONNX) |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.9.a`)** | Tauri v2 + `tauri-plugin-updater` assinado (`latest.json` em `0.0.9`), Hero de notícias (`NewsHeroCarousel`), aviso flutuante (`FloatingUpdateToast`), Central de Notícias espelhada (`<NewsContent>` puro, portal `https://acciorp.vercel.app`) + Cristais, mod-sync (`#1520949`), Discord OAuth2, `arcanemp-client-1.20.1.zip` e [`launcher/manifest.json`](launcher/manifest.json) |
| [`shared/news-content/`](shared/news-content/) | Fonte Única Notícias (`v2`) | `8` arquivos (`7` espelhados via [`scripts/sync-news-content.mjs`](scripts/sync-news-content.mjs) `--check`, exceto `news-content.test.ts`): allowlist fechada, validador TS, conversor legado `v1 → v2`, renderer puro `<NewsContent>` e CSS |
| [`supabase/`](supabase/) | Migrations & Testes SQL | Baseline [`0000_baseline.sql`](supabase/migrations/0000_baseline.sql), migration [`20261217103000_accio_news_rich_body.sql`](supabase/migrations/20261217103000_accio_news_rich_body.sql) (RPC v2 + `accio-news-media` aplicadas) e suíte transacional [`accio_news_rich_body.test.sql`](supabase/tests/accio_news_rich_body.test.sql) |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | Nova Identidade Visual ACCIO, `AccioIcon` (18 variantes SVG animadas) + `Navbar` + `MusicPlayerWidget` `360px`, seção `O Profeta Diário` (`<NewsContent>` em portal), Editor Rico Tiptap lazy (`admin`/`super_admin`), Cofre de Cristais global, whitelist com pré-cadastro, Estandartes 3D (Three.js), PDF oficial e Staff RBAC |
| [`scripts/`](scripts/) | Utilitários VPS, Sync & SQL | [`sync-news-content.mjs`](scripts/sync-news-content.mjs), [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, guias de assets HL ([`assets-hl/`](.agent/implementation-plans/assets-hl/)), regra permanente FModel (`C:\Ferramentas\FModel\Output\Exports\Phoenix\Content`), notas ArcaneMP (`arcanemp-updates/`), `17` specs futuras (`sistemas-futuros/`), schema SQL (`78` tabelas / `49` migrations), memória (`changelog.md`, `todos.md`, `past_bugs.md`), **`27` skills**, **`82` pastas VPS** até `1.20.1.0.0.11i` (rollback: `11h`) e `.agent/keys/` protegido no `.gitignore` |

---

## Ecossistema VICCS (`server/resources/viccs-*`)

- **`viccs-core`:** Fundação autoritativa, `EraGate`, `roleBridge` (`public.user_roles` ↔ `hmp-core`), `noclipBridge` (`ViccsCore.noclip`), `ticketBridge`, `ecosystemBridge.js`, `nativeAdoptionBridge.js`, `viccs_audit` e **`xpService.js`** (contrato único `xp.grant`, ledger idempotente `viccs_xp_ledger`, curva em `server/data/viccs-xp.json`).
- **`viccs-ui`:** Design System CEF (`tokens.css` + `ornaments.js`, zero `backdrop-filter`), **Hub do Menu de Pausa (`ESC`, `viccs-ui:4`)** com perfil/grade 2 colunas/`viccs_hub_preferences`/`viccs_problem_reports` e snapshot server-side, **Grimório real dentro do Livro** (fonte única de `viccs-spells`), **Crosshair Personalizável (`viccs-ui:5`, `/mira`)** com presets `ACCIO-XH1:...`, detecção dupla `mouse2` + poll `33ms` e **âncora central fixa `#xh-anchor` fora de `#hud-root`**, **Menu Radial no `TAB`** (`viccs_radial_bindings` v3, badges `TAB 4–8` ao vivo na grade), **Inventário Grid Tarkov/DayZ** (compartimento seguro com motivos reais PT-BR, imagens originais HL e nomes legíveis no Equipamento 3D, SFX único `450 ms`), **Atlas Cartográfico 2D Medieval 4K (`M`), Radar & Bússola Real**, HUD 60fps com `F5` varinha, `AvatarPreview`, Voice Chat (`F3`/`V`/`F8`), Olho Mágico `Alt` e `useMapCapture: false`.
- **`viccs-classes` (`priority 52`):** Ciclo escolar completo com **Painel do Aluno** (`Meu Registro`, `Aulas`, `Estudos`, `Minha Casa`, `Escola`, `Quadribol`, `18` aulas, `Caderno de Reposições`), **Painel do Professor** (visível apenas para docentes em `viccs_class_teachers`, catálogo completo das `18` aulas editáveis com auditoria e `INSERT IGNORE`, aulas marcadas, chamada, pontos de casa, aba Cerimônia e **Ensinar Feitiço**), **Minigame de Aprendizado em canvas CEF** (39 feitiços, validado no servidor antes de conceder feitiço/lição/XP) e boot corrigido via `Imports.get`.
- **`viccs-sorting` (`v3`):** Cerimônia do Chapéu Seletor em fila conduzida pelo corpo docente (`ceremony-queue.js`, `viccs_sorting_ceremonies`, `viccs_sorting_ceremony_queue`), `12` dilemas + Hatstall (Pottermore), desempate determinístico `["G","R","H","S"]`, escolha final entre minigame e `preferred_house` do website, cachecol automático (`Neck_001_Basic`), envio aos Salões Comunais e XP `milestone_completed` idempotente.
- **`viccs-quests` (`v2`):** Termos em tela cheia, Carta, Jornada Inicial (`onboarding_diagon` editável como qualquer quest), **Painel de Gestão de Quests da Equipe** (`ui/editor/`, `F4` / `/questsadmin`, capability `admin.quests.manage`), tabelas `viccs_quests` / `viccs_character_quest_steps`, CRUD completo com arquivamento suave auditado e recompensas de itens/Galeões/feitiço/pontos/XP.
- **`viccs-characters`:** Perfis RP (`v6`), 11 famílias de varinhas (`v7`), criador de Vestes sem presets + roda HSV `#RRGGBB`, altura pós-criação (`v8`), `houseRobes` com cachecol e sync Supabase ↔ MariaDB.
- **`viccs-admin`:** Painel `F4` / `/painel` com capability `admin.school.manage` corrigida, **Gestão de Quests**, **aba Blips do Mapa** (contenção e scroll corrigidos), **aba Gringotes**, cargos + re-sync Supabase, modal de feitiços, gate PIN + requerimentos Super Admin do Build Mode, `Polyzone`, `F10` Staff, NoClip 3D, Wall Lines, Coords e Testar Varinha.
- **`viccs-economy`, `viccs-needs`, `viccs-spells`:** Galeões + ponte autoritativa de **Cristais (`crystals.js`)**, necessidades com HP real (`Pvp.getVitals`), `refundMana`, Escudo Mágico e catálogo de `39` feitiços (`4` slots rápidos, `Bombarda → Expulso`, `WAND_APPEARANCE_LOCKED`).
- **`viccs-voice` (`v0.1.0`):** conjuração por voz **server-authoritative** (`speechCastEnabled: true`, `cast: true`) via `Speech` nativo (`18` feitiços `nativeCastable: true` aprendidos, equipados ou não), PTT único configurável, `unwrapSpellsApi()` com mana real e reembolso.
- **`viccs-zones` & `viccs-builder`:** PolyZone Studio (`/poly`, `/polynodes`, `SpatialHashGrid`, Noclip 3D) e Build Mode 3D (`/builder`, 412 props HL, Gizmo 3D, colisores, NPC Studio com diálogos/experiências e **Create a Shop** `viccs_npc_shops` v3).

---

## Verificação e Operação Local / VPS

- **Testes automatizados (`server`):**

  ```powershell
  Get-ChildItem -Path "server/resources" -Recurse -Filter "*.test.js" | ForEach-Object { node --test $_.FullName }
  node --experimental-strip-types --test shared/news-content/news-content.test.ts website/tests/newsEditorSchema.test.ts
  node scripts/sync-news-content.mjs --check
  ```

  *(Validado em `2026-12-29`: **`431/431` testes do servidor** no working tree / `428/428` isolado em `e3adf04`, **`10/10` testes Notícias/Editor** e **`sync --check` OK**; último `cargo test` verde em `2026-12-25`: **`10/10`**.)*
- **Iniciador & Otimização VPS (`WIN-TVJFV24LUKT` / `4424 MB` RAM / `3 vCPUs`):**
  - Painel completo (MariaDB, backups, Super Admin e **`[T]` Otimizar MariaDB/VPS**): `server/Accio_Server_Manager.bat`.
  - Produção contínua na VPS: `server/Start_Server_VPS_Turbo.bat` (ou `server/start-server.ps1 -AutoRestart`).
- **Documentação interna:** Consulte [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md), [`.agent/memory/changelog.md`](.agent/memory/changelog.md) e [`.agent/memory/past_bugs.md`](.agent/memory/past_bugs.md).
