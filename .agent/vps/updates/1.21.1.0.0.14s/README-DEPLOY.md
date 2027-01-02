# Deploy — Wave `1.21.1.0.0.14s` (Aba Atualizar ArcaneMP + 6 Mods / Câmeras / Taxonomy / `mod_sync`)

## Artefatos Auditados

- **Servidor:** `server_1.21.1.0.0.14s.zip`
  - **Tamanho:** `243.469.212` bytes (`3.195` entradas, `12` overrides sobre `14r`)
  - **SHA-256:** `6432c81db016124d539785ded70531db121dab23b11e34b5f2da1dbb861856cd`
  - **Auditoria:** `CRC=OK` · `LEAKS=0` · `BOM=0` · `MANIFEST_NO_BOM=True` · `RES_COUNT=49` · `CF_MODS=16`
  - **Alinhamento de versão:** `servers.production.serverVersion = resources.serverVersion = "1.21.1.0.0.14s"`
- **Dashboard:** `dashboard_1.21.1.0.0.14s.zip`
  - **Tamanho:** `1.320.172` bytes (`78` entradas, `HAS_ARCANEMP=True`)
  - **SHA-256:** `9b2659854add194a05b2c4da2185543d5a795d5683c23bd5f713607ad2047c28`
  - **Auditoria:** `DASH_CRC=OK` · `DASH_LEAKS=0`
- **Manifesto sem BOM:** `launcher/manifest.v1.21.1.prepared.json`
- **Rollback preservado:** `rollback/manifest.json.pre_14s_14r` + `14r/server_1.21.1.0.0.14r.zip` + `14r/dashboard_1.21.1.0.0.14r.zip`

## Escopo da Wave `14s`

1. **Aba `Atualizar ArcaneMP` (`web_accio_adminDashboard`):** `server/arcanempEngine.mjs`, 5 rotas `/api/arcanemp*` (RBAC `super_admin`/`admin+`/`mod+`, upload `.zip` com magic bytes `PK\x03\x04` + SHA-256, probe HTTP `200` anti-SSRF, concorrência otimista `409`, histórico cap `50` + undo, zero exposição de `server.json`, manifest sem BOM), `ArcaneMPSection.tsx` em 3 passos e aba `ArcaneMP` em `App.tsx`.
2. **`mods-registry.default.json`:** adicionado `1520949` (`Diagon Alley`, total **16** mods), `groups` alinhados (`world`, `face`, `vfx_core`), notas de `WCRPCharacterExpansion` (`1` preset: `DA_WCRPFaceAdultMale001`) e `#1868403` (`Character`, `fileId` pendente CurseForge 403).
3. **`Stand Up Straight` (`#1197646`):** `posture-service.js` corrigido (`modId`/`slug`/`pluginName` em vez de `entry.id`), conectado em `viccs-core/server/main.js` e `client/posture.js` incluído em `viccs-core/package.json`.
4. **`Forge Spell Effects` (`#1833904`) & `Imperio-RP Core Assets` (`#1892481`):** ambos ativados em `viccs-spells/config/vfx-packs.default.json` (`15` Niagara VFX reais do `ForgeFx` + `/ImperioCurseColors/VFX/NS_Imperio_Curse_Color.NS_Imperio_Curse_Color`, confirmados nos `.utoc` IoStore), incluídos em `viccs-spells/package.json` e injetados em `viccs-spells/server/main.js` com fallback nativo seguro.
5. **`Director Cam` (`viccs-admin/client/main.js`):** fecha painel `F4` ao ativar, aguarda `180 ms` antes de iniciar `setPose`, rollback limpo no `catch` de `cam.activate`.
6. **`First Person` (`viccs-ui`):** fim do toggle otimista enganoso em `keybinds/app.js`, feedback real de `director_cam_active` / `first_person_unsupported` no `F7`.
7. **`Character Creator Taxonomy` (`hmp-characters/dist/creator.js`):** chips `Vanilla` e `Mods` renderizados em `#taxonomy-chip-row`.
8. **`mod_sync.rs` (`launcher/src-tauri/src/mod_sync.rs`):** preenche `latestUpdatedFile` e reordena `installedMods` por `priority` do manifesto (`5/5` testes Rust pass — requer rebuild do Launcher para distribuir aos players).

## Janela VPS (Somente com Autorização)

1. Backup de `server.json`, `data/` (incl. `overrides/`, segredos, `viccs-zones.json`, `viccs-housing-villages.json`), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e `.env`/`history/` do Dashboard.
2. Extrair `server_1.21.1.0.0.14s.zip` + `dashboard_1.21.1.0.0.14s.zip` preservando segredos/`overrides/` e reiniciar (`49/49` resources).
3. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (UTF-8 **sem BOM**), confirmar **HTTP `200`** e **SHA-256** antes da virada no Supabase.
4. Rollback: restaurar `rollback/manifest.json.pre_14s_14r` + `14r/server_1.21.1.0.0.14r.zip` + `14r/dashboard_1.21.1.0.0.14r.zip`.

## Checklist de Aceite em Jogo & Dashboard

- [ ] Aba **ArcaneMP** no Dashboard abre, mostra comparativo *Publicado vs Servidor local* sem segredos, bloqueia publicação até HTTP `200` + SHA-256 e mantém histórico/undo.
- [ ] `Director Cam` (aba F4) fecha o painel automaticamente, responde a WASD/mouse look e sai com `ESC`.
- [ ] `First Person` (`F7`) alterna corretamente (ou exibe erro claro se Director Cam estiver ativa / cliente sem suporte).
- [ ] Criador de personagem exibe chips **Vanilla** e **Mods** na taxonomia.
- [ ] `ForgeFx` (ex.: `Aguamenti`, `Confundo`, `Incarceramus`, `Transfiguro`) e `ImperioCurseColors` (`Imperius`) tentam VFX do mod com fallback nativo.
- [ ] Reconstruir release do **Accio RP Launcher** para distribuir os fixes de `mod_sync.rs` (`CF Error 25` da `14m` + ordenação/latestUpdatedFile da `14s`).
