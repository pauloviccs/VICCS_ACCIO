# VICCS Accio HL Server

Ecossistema completo de Roleplay MMO-RPG para **Hogwarts Legacy**, construído sobre **Arcane MP (`1.17.4` · Framework `44.3.0`)** + **HMP Foundations (`v0.12.0`)**, com servidor autoritativo em Node.js, painéis diegéticos em CEF, desktop launcher Tauri v2 (`v0.0.4.a`) e plataforma web em React 19 + Three.js + Supabase.

> **Estado Atual:** Runtime atualizado para **ArcaneMP `1.17.4` (`FW 44.3.0`)**, **`41` resources** ativos (`30` `hmp-*` + `11` `viccs-*`), **`57` tabelas / `38` migrations** no MariaDB (`hogwartsmp`), pacote cumulativo mais recente [`.agent/vps/updates/1.17.4.0.0.7h/server.zip`](.agent/vps/updates/1.17.4.0.0.7h/INSTRUCOES_DEPLOY_VPS_1_17_4_0_0_7h.md) (`200/200` testes aprovados) e auditoria completa dos logs `0..35` em [`.agent/memory/past_bugs.md`](.agent/memory/past_bugs.md) (+ análises até `logs/41`).

---

## Arquitetura do Monorepo

| Diretório | Função | Destaques |
| --- | --- | --- |
| [`server/`](server/) | Servidor Arcane MP + HMP Foundations | `41` resources (`30` `hmp-*` + `11` autorais `viccs-*`), `59` JSONs em `server/data/`, `Accio_Server_Manager.bat` / `start-server.ps1` |
| [`client/`](client/) | Runtime do Cliente Arcane MP (`1.17.4`) | `ArcaneMPLauncher.exe`, `ArcaneMPClient.dll` e `files/paks/` |
| [`launcher/`](launcher/) | **Accio RP Launcher (`v0.0.4.a`)** | Tauri v2 + Rust + React 19, mod-sync (`#1520949`), Discord OAuth2 loopback e [`launcher/manifest.json`](launcher/manifest.json) (`1.17.4`, `41` resources) |
| [`website/`](website/) | Plataforma Web **ACCIO RP** | Whitelist com pré-cadastro, responsividade iOS/Android + favicons multi-dispositivo, Estandartes 3D (Three.js), PDF oficial e Staff RBAC |
| [`scripts/`](scripts/) | Utilitários VPS & SQL | [`manifest-server.mjs`](scripts/manifest-server.mjs), [`ManifestTray.ps1`](scripts/ManifestTray.ps1) e [`migration_accio_rp.sql`](scripts/migration_accio_rp.sql) |
| [`.agent/`](.agent/) | Cortex de Contexto & Deploys | Visão geral, arquitetura, schema SQL, memória (`changelog.md`, `todos.md`, `past_bugs.md`), skills e builds VPS até `1.17.4.0.0.7h` |

---

## Ecossistema VICCS (`server/resources/viccs-*`)

- **`viccs-core`:** Fundação autoritativa, `EraGate`, `roleBridge` (`public.user_roles` ↔ `hmp-core`), `noclipBridge` (`ViccsCore.noclip`), `ticketBridge`, `ecosystemBridge.js` e `viccs_audit`.
- **`viccs-ui`:** Design System CEF (`tokens.css` + dropdowns escuros `ornaments.js`), **Inventário Grid Tarkov/DayZ** (`grid-engine.js`, `inventory-grid-service.js`, `magic_bag_expander`, consumo real + rollback de erro), HUD 60fps com **Escudo Mágico** e fade suave no Mapa `M`, **Livro `Esc`** com menu expansível simétrico e fechamento do Mapa via `ESC`, bloqueio da tecla `I` contra menu nativo (`Equipamento`), Voice Chat (`F3`/`V`/`F8` + `Nametags`), camada `#hud-npc-nametags` sem overlap (`viccs:ui:menuState`), minimapa ilustrado, Olho Mágico `Alt` + Sentar/Deitar 3D e Menu Nativo Staff `F10`.
- **`viccs-characters`:** Perfis RP (`v6`), 11 famílias de varinhas (`v7`), criador de Vestes configurável + roda HSV `#RRGGBB`, persistência explícita dos 6 slots, captura/restauração de roupas pós-noclip e sync Supabase ↔ MariaDB.
- **`viccs-sorting`:** Cerimônia do Chapéu Seletor (`FT_HW_GreatHall`, 12 dilemas, regra Hatstall, opt-in pós-spawn e `hmp-houses`).
- **`viccs-admin`:** Painel `F4` / `/painel` com **aba Gringotes** (`admin.gringotts.manage` — saldo/dar/retirar Galeões em personagens ativos), cargos em tempo real + re-sync Supabase, modal de feitiços, gate PIN 4 dígitos + requerimentos Super Admin do Build Mode, botão `Polyzone` (`super_admin`), `F10` Staff, NoClip 3D, Wall Lines, Coords (`56` teleportes + Beco Diagonal) e Testar Varinha.
- **`viccs-economy`, `viccs-needs`, `viccs-quests`, `viccs-spells`:** Economia centralizada, necessidades com **debuff de regeneração de mana**, **Escudo Mágico** por saciedade plena (`v2`), **dano letal por fome/sede zeradas**, re-registro resiliente de consumíveis com `hmp-inventory`, Jornada Inicial Q1→Q3 (Olivaras + cutscene 2 estágios, Gringotts, Hogsmeade, Vassoura) e catálogo completo de 39 feitiços (`41` ícones PNG, Grimório `K`, slots `1..5`, absorção de escudo e fizzle VFX/SFX).
- **`viccs-zones`:** PolyZone Studio (`/poly`, `/polynodes`), zonas côncavas/box/sphere em `SpatialHashGrid`, fechamento via `ESC` com `viccs:ui:overlayClosed`, Voo Noclip 3D, 39 entidades HL + 15 presets de recursos e Banner cinematográfico.
- **`viccs-builder`:** Build Mode 3D (`/builder`) com modais orientados por listas, catálogo visual de 412 props HL + 18 SVGs, Gizmo 3D (`Quaternion.fromEuler`) em props colocados/nativos (`viccs_world_level_overrides`) e NPCs/Feras, FreeCam `RMB` 360°, colisores físicos `Collider.create` (`colliders.js`), NPC Studio com 10.750+ clipes + seletor de orador, sub-sistema **Create a Shop** (`viccs_npc_shops` v3 + `ui/shop/` + `hmp-shops`) com SFX/VFX/animações server-authoritative (`preferServerAudio: true`) e árvores de diálogo com recompensas atômicas.

---

## Verificação e Operação Local

- **Testes automatizados (`server`):**

  ```powershell
  $tests = Get-ChildItem -Path "server/resources" -Recurse -Filter "*.test.js" | Select-Object -ExpandProperty FullName
  node --test $tests
  ```

  *(Última execução validada: **`200/200` testes aprovados** em `11` suítes `*.test.js`, `0` falhas, `0` pulados.)*
- **Servidor local:** Executar `server/Accio_Server_Manager.bat` (garantindo MariaDB ativo para `hogwartsmp`) ou `server/start-server.ps1`.
- **Documentação interna:** Consulte [`.agent/overview/PROJECT_STATUS.md`](.agent/overview/PROJECT_STATUS.md), [`.agent/context/stack.md`](.agent/context/stack.md), [`.agent/context/database_schema.md`](.agent/context/database_schema.md), [`.agent/memory/changelog.md`](.agent/memory/changelog.md) e [`.agent/memory/past_bugs.md`](.agent/memory/past_bugs.md).
