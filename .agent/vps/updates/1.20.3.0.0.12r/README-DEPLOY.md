# Deploy — Pacote Cumulativo `1.20.3.0.0.12r` (Tooltip `Alt`, Brilho HUD, VFX Niagara & Varinha, Peso PT-BR, Cooldown Visível, Hero Card Notificações & Bússola)

- **Commit:** `9c07cd0e651bf3967e8f68564ec13f1358d4c911` (`feat(lifeskills,ui,items): tooltip Alt, brilho HUD, VFX Niagara/varinha, peso PT-BR, cooldown, hero notify e bussola (1.20.3.0.0.12r)`)
- **Base:** `bfc04c7` (`1.20.3.0.0.12q`)
- **Push:** `origin/main` fast-forward sem `--force` (`bfc04c7..9c07cd0`).
- **VPS `:27080/manifest.json` (checagem antes da janela):** timeout (8s) — Supabase **não** foi virado.

## Artefatos auditados (`ALL_12R_CHECKS_PASSED`)

| Arquivo | Tamanho | Primeiros bytes | SHA-256 |
|---|---|---|---|
| `server_1.20.3.0.0.12r.zip` | `231.866.141` B (`2.726` entradas) | `PK` (ZIP válido) | `4b273b09ce06d3dac42be309dbfb74d0ed1a375a628232de544a1fe7b60995f7` |
| `launcher/manifest.v1.20.3.prepared.json` | `7.955` B (`47` recursos, `1.20.3.0.0.12r`) | `7b 0a 20 20 22 73` (**ZERO BOM**) | — |

Auditoria estrita: `badCrc=null`, `badSlash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `bomJson=[]`, `missingOnDisk=[]`, `mismatch=[]`, `oldEnInPackagedInv=false`.
Arquivos **gitignored** incluídos e conferidos byte a byte: `server/resources/hmp-inventory/dist/server.js`, `server/resources/hmp-ui/dist/index.html`, `server/resources/hmp-ui/dist/client.js`, `server/data/hmp-world.json`, `server/data/hmp-loot.json`, `server/data/viccs-zones.json`, `hmp-*`.

## Rollback preservado (`pre_12r`)

- `rollback/supabase_accio_settings_launcher_manifest.pre_12r.json`
- `rollback/manifest.json.pre_12r_12q` (`1.20.3.0.0.12q`, sem BOM)
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12q/server_1.20.3.0.0.12q.zip`

## Resumo por frente (`12r`)

- **A — Tooltip só com `Alt`:** `world-drop-bridge.js` respeita `isAltHeld` (passado por `viccs-ui/client/main.js:7182`); sem `Alt`, `aimed: false` (só brilho).
- **B — Brilho configurável no Editor de HUD:** `enabled`, `color`, `opacity`, `size` persistidos via `systemPrefs:save` e aplicados via CSS vars em `world-drops.{js,css}`.
- **C — VFX Niagara real sem `Asset load failed`:** removidos todos os `Shapes.create` e as 4 `ABILITY_*` quebradas (`ABL_WandCast`, `ABL_WandCast_Diffindo`, `ABL_WandEquip`, `ABL_WandTwirl`); substituídos por camadas `VFX_NS_*` interpoladas `muzzle → target`.
- **D — Ponta da varinha sem fala:** `setSelectionGlow` via `viccs:worldDrops:nodeAimed` / `viccs:ui:eye:close` aciona `VFX_NS_Lumos_LensFlare_Muzzle` (`scale: 0.42`, throttle `220 ms`, zero `Spells.castRecord`, zero fala/nome duplicado).
- **E — Peso e inventário PT-BR:** traduzidas todas as `12` `inventoryError` + `12` `transferError` em `hmp-inventory/dist/server.js` (códigos `HMP_INVENTORY_*` preservados) e `translateInventoryError(err)` em `viccs-lifeskills/server/service.js`.
- **F — Cooldown visível:** `worldInteractionService.js`, `procedural-nodes.js` e `world-drop-service.js` preservam brilho em cooldown (`cooldown: true, depleted: true, respawnAt, cooldownTotalMs`) com autocura temporal; `world-drops.{js,css}` exibem `.is-cooldown` azulado + `Recarga: XXs` / `MM:SS` com `Alt`.
- **G — Notificações Hero Card no Editor de HUD:** `#toasts` em `hmp-ui/dist/index.html` redesenhado como hero card central compacto (`top: 112px; left: 50%`), GPU-only, ícone `fw://`, zero `backdrop-filter`, zero emoji, zero truncamento; `'notifications'` em `HUD_LAYOUT_WIDGETS` + âncora arrastável no Editor.
- **H — Bússola:** `collectRadarBlips()` + `renderCompassSecondaryMarkers()` exibem nós descobertos (`nodes`/`lifeskill`) e **waypoint manual do mapa** mesmo com quest ativa.

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta atual e do `manifest.json`.
2. Conferir SHA-256: `4b273b09ce06d3dac42be309dbfb74d0ed1a375a628232de544a1fe7b60995f7`.
3. Extrair `server_1.20.3.0.0.12r.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json` e `server/data/overrides/`. *(Deixe atualizar `hmp-inventory/dist/server.js`, `hmp-ui/dist/{index.html,client.js}` e `server/data/hmp-world.json`!)*
4. Copiar `launcher/manifest.v1.20.3.prepared.json` **sem BOM** (`7b 0a ...`) para `:27080/manifest.json`.
5. Iniciar via `start-server.ps1` e validar em jogo (`1360x768` e `1920x1080`).
6. Somente após servidor online + HTTP 200 + SHA-256 conferido: virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12r`.

