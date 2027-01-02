# Deploy — Wave `1.21.1.0.0.14o` (Housing Sala Precisa / `Sanctuary`)

## Artefato Auditado

- **Servidor:** `server_1.21.1.0.0.14o.zip`
  - **Tamanho:** `242.929.296` bytes (`3.136` entradas, `82` overrides sobre `14n`)
  - **SHA-256:** `688a368da6df6aa33aa44e9993d2b10845b6bd0ab3868faeabd1e5957f45513b`
  - **Auditoria:** `CRC=OK` · `LEAKS=0` · `BOM=0` · `MANIFEST_NO_BOM=True` · `RES_COUNT=49` · `CF_MODS=16`
- **Manifesto sem BOM:** `launcher/manifest.v1.21.1.prepared.json` (`serverVersion = "1.21.1.0.0.14o"`)
- **Rollback preservado:** `rollback/manifest.json.pre_14o_14n` (além de `14n/server_1.21.1.0.0.14n.zip`)
- **Dashboard:** `dashboard_1.21.1.0.0.14m.zip` mantido (descobre dinamicamente os `25` novos campos de `Sala Precisa` e `Expansões` em `viccs-housing/config/balance.manifest.json`)

## Escopo da Wave `14o`

1. **Frente A (`sanctuaryDb.js`, `sanctuaryService.js`):** 13 locks nativos sempre explícitos (`normalizeAllLocks`), `roomId = "house:" + houseId`, tabelas próprias (`viccs_house_sanctuary_layouts`, `viccs_house_sanctuary_history`, `viccs_house_expansion_ops`), debounce `2000 ms`, rollback para última versão boa, `backupLegacyLayout` somente leitura (`viccs_house_layouts` intacto), `getRoomId`, `updateConfig` e `deleteExpansionOp`.
2. **Frente B (`sanctuaryAccess.js`):** ACL `owner`/`decorator`/`visitor`, `returnDoor` real obrigatório (zero coordenada inventada), desconexão do dono apenas revoga editor sem expulsar visitante nem transferir posse, `unloadIfEmpty` na última saída.
3. **Frente C (`config/recipes.default.json`, `sanctuaryRecipes.js`, `client/sanctuary-locks.js`):** starter locks + loja/Marcenaria sincronizados no login via `Doors.setLock`, Moonstone (`maxStack: 999`, `dailyCap: 200`, `15 G`, somente Galeões), `guardNoCrystalProgression`.
4. **Frente D (`config/sanctuary.default.json`, `sanctuaryConfig.js`, `config/balance.manifest.json`):** `interiorMode: 'legacy'|'sanctuary'`, `wallpaperFloorPromised: false`, quotas `120/300/600` (`1/2/3` alas, `1/2/4` viveiros), `25` novos campos no Dashboard com hot-reload `5s`.
5. **Frente E (`sanctuaryScore.js`):** prestígio puro (`allowHouseCupPoints: false`), anti-spam (`1..3`=100%, `4..6`=40%, `7+`=0%), validação de escala (`0.5..2.0`) e bounds, `enforceAntiAbuse` revogando editor.
6. **Frente F (`config/expansions.default.json`, `sanctuaryExpansions.js`):** escrituras sobre os 13 locks (`Ala I→II→III`, `4` viveiros com zero criaturas de brinde, `dressing_01..04`, `lighting_unlock`, `3` presets com preços alinhados `6500/14500/22000`), Galeões apenas em progressão, Mercado Global `5%` escrow somente antes de aplicar, aplicação atômica/idempotente com `refundItem` em falha.
7. **Correções QA Read-Only integradas:** export direto de `sanctuaryExpansions` (blocker de boot resolvido), contrato único de `db.recordExpansionOp(opPayload)` + `deleteExpansionOp`, `sanctuaryService.{getRoomId,updateConfig}`, `galleonsCurrencyAdapter` injetado antes de `createSanctuaryRecipes` e preços de presets alinhados.

## Procedimento de Janela VPS (Somente com Autorização)

1. Fazer backup de `server.json`, `data/` (incl. `data/overrides/`, `viccs-core.json`, `viccs-characters.json`, `viccs-housing-villages.json`), `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-admin.json` e do manifesto atual.
2. Parar o servidor com segurança; extrair `server_1.21.1.0.0.14o.zip` preservando segredos e `data/overrides/`.
3. Subir o servidor (`start-server.ps1`), validar `49/49` resources e boot limpo de `viccs-housing` (`sanctuaryAvailable`, `sanctuaryLocksCount: 13`, `wallpaperFloorPromised: false`, `houseCupIntegration: false`).
4. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (UTF-8 **sem BOM**), confirmar **HTTP `200`** e **SHA-256** antes de qualquer virada no Supabase.
5. Em caso de regressão imediata no modo Sala Precisa, alternar `sanctuary.interiorMode` para `"legacy"` no Dashboard (hot-reload `5s`, sem apagar `viccs_house_layouts`) ou restaurar `rollback/manifest.json.pre_14o_14n` + `server_1.21.1.0.0.14n.zip`.

## Checklist de Aceite em Jogo (`1360x768` e `1920x1080`)

- [ ] Entrar na casa pela porta real -> Sala Precisa carrega e todos os 13 locks ficam explícitos.
- [ ] Sair pela porta -> retorna exatamente à `returnDoor` real; última saída descarrega e faz flush.
- [ ] Comprar escritura `Ala I` em Galeões (Cristais bloqueados), listar/trocar antes de aplicar e aplicar -> `Nurture_SancExpansion01` abre preservando layout.
- [ ] Tentar aplicar `Ala II` sem `Ala I` -> recusado sem consumir item.
- [ ] Visita + desconexão do dono -> visitante fica read-only e nunca vira dono.
- [ ] Dashboard exibe seções `Sala Precisa` e `Expansões` e `interiorMode: 'legacy'` faz rollback instantâneo.
- [ ] Confirmar `wallpaperFloorPromised: false`, zero pontos na Taça das Casas e `1360x768` / `1920x1080` sem truncamento.
- [ ] Reconstruir release do **Accio RP Launcher** quando for distribuir o fix `14m` de `CF Error 25` (`mod_sync.rs`).
