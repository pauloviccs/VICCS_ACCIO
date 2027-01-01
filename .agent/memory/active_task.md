# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `SYNC 2027-01-01 — Wave cumulativa 1.20.3.0.0.14c (código 85a126b · HEAD 1740e0d) auditada e pronta localmente; Cortex, memória, README e PROJECT_STATUS sincronizados com o disco`

## Artefatos & Estado Atual

- **ArcaneMP local:** `v1.20.3` · `Framework-46.1.0` (`max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`, **`16` mods CurseForge** ativos em `server/server.json`).
- **Supabase `public.accio_settings.launcher_manifest`:** mantido em **`1.20.3.0.0.12o`** (sem BOM, `47` recursos, `1.20.3` / `46.1.0`, `updated_at: 2026-12-31 03:49:08.415204+00`) até deploy e validação na VPS.
- **VPS (`45.146.81.41:27080`):** aguarda subida da wave cumulativa **`1.20.3.0.0.14c`**, preservação de `server/server.json` (`16` IDs CurseForge), configuração de `builderAccess.passcodeHashes` / `VICCS_BUILDER_PASSCODES` e troca do `:27080/manifest.json` pelo `manifest.v1.20.3.prepared.json` sem BOM.
- **Pacote VPS mais recente:** [server_1.20.3.0.0.14c.zip](../vps/updates/1.20.3.0.0.14c/server_1.20.3.0.0.14c.zip) (`2.913` entradas / `239.921.912` B / SHA-256 `088fb9aaa2ec51c89a29796902335e883ee1363e37a62a2cf67520665cf228a4`, `CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`), rollback `rollback/manifest.json.pre_14c_14b`.
- **Pacote Dashboard mais recente:** [dashboard_1.20.3.0.0.12m.zip](../vps/updates/1.20.3.0.0.12m/dashboard_1.20.3.0.0.12m.zip) (`42` entradas / `545.803` B / SHA-256 `ceb39b8076108b58f16125595011e7f124d23e52aeb26b17b29852b10522413e`) — *há alterações pós-`12m` no disco (`launcherEngine.mjs`, `LauncherSection.tsx`, `lifeskills-12s-balance.test.mjs`, `launcher-upload.test.mjs`) ainda sem novo ZIP dedicado*.
- **Launcher `v0.0.10.a` (`0.0.10`) LIVE:** `launcher-updates/latest.json` e Edge Function `submit-client-log` v2 (`ACTIVE`, `verify_jwt: true`, Vault `0.3.2`).
- **Painel da equipe (`web_accio_adminDashboard/`):** React 19 + Vite 6 + `node:http` (`{auth,index,manifestEngine,itemsEngine,stationsEngine,calendarEngine,launcherEngine}.mjs`), seções **Itens**, **Estações**, **Calendário/AutoSeason** e **Launcher**, hot-reload `5s`, RBAC e `/api/server/*` restart programado.

## Entregas Consolidadas nas Waves `12q` → `14c` (`2026-12-31` → `2027-01-01`)

- `bfc04c7`, `9c07cd0`, `097af9f`, `834a0fb` (`12q`–`12t`): árvores na base `Alt+F` até `10,5 m`, `Shapes from/to`, relógio vivo, nós no mapa, tooltip `Alt`, VFX Niagara/varinha, mana na coleta com estorno, PT-BR `Corte de Madeira`, sinergia talentos/XP/economia, spawn Overland no criador, drops atômicos, notificações à esquerda e guarda de Transformation.
- `bfcf239`, `2500ae3`, `fe86555` (`12u`–`12v`): HUD Chronix-Accio + barra de XP, remoção do `F10` nativo, mapa medieval de zonas + blips em papel, ícones reais HL no Builder, `ESC` no Gringottes/HUD, aba Launcher no painel admin do site + upload/download do launcher, clip circular de blip e filtro de sentinela stuck `500ms` de Transformation.
- `6e00fe6`, `7b7eef2`, `5773b49` (`12w`–`12y`): **Gringottes** vinculado ao personagem (Ragnok, transferência atômica 2 fases, degraus `20`/`40`/`60` + expansão por Cristais, listener CEF + watchdog, ações `gringottes_vault`/`gringottes_issue_key`, chave `soulbound` `gringottes_vault_key` com `UI_T_Quest_KeyOfAdmittance.png`, `backpackItems` reais e enriquecimento de itens), spawn pós-criação no Beco Diagonal e brasão `ACCIO_4Colors_RBG.svg` em cross-fade.
- `5b0908e` (`12z`): **Mercado Global** (escrow, order book, price discovery, taxa `5%` em Galeões, trades/entregas atômicas, Cristais bloqueados e ação NPC `market_open`) + enriquecimento visual no cofre de Gringottes.
- `29fa499`, `60bb239`, `f5e7449`, `28c3e82`, `e699ab5`, `2d356bb` (`13a`–`13f`): load order determinístico (`mods-registry.default.json`), taxonomia nativa no criador, Director Cam `F4` (`ESC` + `hideHud`), fallback VFX, `16` mods verificados, âncora com colisão ativa (`MOVE_Falling` corrigido), swatches honestos (`.is-indexed` sem módulo 32), interior iluminado `FT_HW_HospitalWing` e normalização cross-map em `hmp-spawn`.
- `a222d79`, `d439c5e` (`14a`–`14b`): **Menu Radial Admin `F6`** (`mod`+, invisível a jogadores, auditoria `admin.radial.denied`, `13` ações alinhadas, RBAC, `ESC` por nível, favoritos por `characterId`, `13` ícones raw HL), **catálogo completo de `412` props reais** no Build Editor (`15` categorias, `145` ícones raw HL), hardening de `builderAccess.passcodes` (`scrypt` + `timingSafeEqual` + `VICCS_BUILDER_PASSCODES`), mod `#12` (`1868403` em `unresolved`), `diagon-alley` alinhado e `hogsmeade-station` `z: -84839.85`.
- `85a126b`, `1740e0d` (`14c` + docs): `exitCreatorBackdrop()` sempre emitindo `enabled: false` (elimina rubberband), `#hud-compass-marker-pill` fora dos graus, `.hud-minimap-region` sem overflow, notas de deploy `12v`–`14c`, specs Gringottes e atualização de `PROJECT_STATUS.md`/`README.md`.

## Verificação (`2027-01-01`)

- **Escala no disco:** `47` resources (`30` `hmp-*` + `17` `viccs-*`), **`98` tabelas MariaDB** (`37` `hmp-*` + **`61` `viccs-*`**), `66` JSONs em `server/data/`, `123` arquivos `*.test.js` (`52` em `resources/` + `71` em `server/tests/`), `2.107` arquivos em `viccs-ui/ui/` (`2.020` assets, `427` em `hl/`), `145` ícones em `viccs-builder/ui/assets/hl-props/`, `13` em `viccs-admin/ui/assets/hl/`, `118` pastas em `.agent/vps/updates/`, `90` pastas em `server/.agent/logs/`, `4` migrations Supabase e `16` CurseForge IDs em `server/server.json`.
- **Wave `14c` (`85a126b`):** `node --check` OK, suítes foco `14c` **`73/73 pass`** (`2.75s`), ZIP `CRC=OK LEAKS=0 MISSING=0 BOM=0 HASH_MISMATCH=0 MANIFEST_NO_BOM=True CF_MODS=16`.
- **Wave `14b` (`d439c5e`):** `9` arquivos **`76/76 pass`** (`584.51ms`).
- **`npm --prefix web_accio_adminDashboard test`:** **`18/18 pass`** (`4` de `6` arquivos em `tests/`, `446ms`).
- **`node scripts/sync-news-content.mjs --check`:** **OK (`7` arquivos sincronizados)**.

## Próximos Passos

1. Subir `server_1.20.3.0.0.14c.zip` na VPS (`45.146.81.41`), preservando `server/server.json` (`16` IDs CurseForge), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json`, `viccs-characters.json` e `overrides/`, e substituir `:27080/manifest.json` por `manifest.v1.20.3.prepared.json` **sem BOM**.
2. Configurar `builderAccess.passcodeHashes` (`scrypt`) ou `VICCS_BUILDER_PASSCODES` na VPS se desejar PIN global do Build Mode.
3. Confirmar boot limpo, tabelas `viccs_gringottes_*`/`viccs_market_*` criadas, HTTP `200` e SHA-256 (`088fb9aa…`) antes de virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.14c` (rollback `pre_14c` salvo).
4. Aceite em jogo (`1360x768` e `1920x1080`): saída do criador sem rubberband, bússola/minimapa sem overlap, radial `F6`, `412` props no Build Editor, Gringottes + Mercado Global (`market_open`), `diagon-alley` e `hogsmeade-station`.
5. Opcional: obter `fileId`/`sha256` do mod `#12` (`1868403`), observar conflito `F6` vs `viccs-quests.reopenTermsKey` e gerar novo pacote ZIP do `web_accio_adminDashboard` pós-`12m`.
