# Deploy VPS — Wave `1.21.1.0.0.14n` (PvP HUD + Debuffs Pesados)

**Data:** `2027-01-01`  
**Base anterior:** `1.21.1.0.0.14m` (`4325ef8`, rollback preservado em `rollback/manifest.json.pre_14n_14m`)  
**Runtime:** ArcaneMP `v1.21.1` · FW `46.1.0` (`49` resources · `16` mods CurseForge · `14` manifests)

## Artefatos Auditados

| Arquivo | Tamanho | Entradas | SHA-256 | Auditoria |
| --- | --- | --- | --- | --- |
| `server_1.21.1.0.0.14n.zip` | `241.127.635` B | `3.078` | `8edaf4160e59483eb0d11bd3a9b8258e4ae37e6033c66445bf08f3c6224db715` | `CRC=OK LEAKS=0 BOM=0` |
| `dashboard_1.21.1.0.0.14m.zip` (mantido — lê `debuffs` automaticamente) | `1.271.141` B | `76` | `2b9a25f89d82dd7002838639a48e2a629f04c4b2b5e4ed9ec8cf6d6c74464f37` | `DASH_CRC=OK DASH_LEAKS=0` |
| `launcher/manifest.v1.21.1.prepared.json` | — | `49` resources / `16` mods | UTF-8 **sem BOM** | `MANIFEST_NO_BOM=True` |
| `arcanemp-client-1.21.1.zip` (mantido de `14f`) | `325.728.215` B | `260` | `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704` | `CRC=OK` |

## Entregas (`14n`)

1. **Indicador de vida morrendo & dano flutuante em PvP igual aos mobs:**
   - Causa raiz: `mob-glyph-bridge.js` só consultava `NPC.getById`/`World.getEntity` (`Number('player:<id>') === NaN`); `mobHealthState.js` não fazia refresh periódico de posição para players `wounded`/`critical` nem marcava `isSelf`; `damageNumberService.js` priorizava `meta.pos` stale antes da posição viva e `meta.attackerPlayerId` antes de `sourcePlayer`.
   - Fix: resolução ao vivo de jogadores remotos + offset `Z+20` + ocultação de `isSelf` em `mob-glyph-bridge.js`; refresh de posição + `isSelf`/`excludeSelf` em `mobHealthState.js`; posição viva + `sourcePlayer` emitindo `kind: 'dealt'` em `damageNumberService.js`.
2. **Debuffs pesados, `Imperius` (`Mente Controlada`), VFX no alvo para todos e balanceáveis no Dashboard:**
   - Coleção `debuffs` (`16` entradas) adicionada em `viccs-spells/config/balance.{default,manifest}.json` (`enabled`, `label`, `durationMs`, `damagePerTick`, `tickIntervalMs`, `moveSpeedMultiplier`, `scaleMultiplier`, `silenceCast`, `ragdoll`, `vfxPreset`, `vfxColor`, `screenIntensity`) com hot-reload `5s`.
   - `Imperius` (`control_curse`) renomeado para **`Mente Controlada`** (`9000ms`, `12/1500ms`, `violet_mind`).
   - Broadcast `viccs:spells:targetDebuffVfx` (`apply`/`clear`, mesmo VW até `4500 cm`) renderizado periodicamente (`450ms`) em `viccs-spells/client/main.js` sobre a posição viva do alvo para **todos** verem enquanto durar.
3. **Notificação de debuff ajustável no Editor de Layout da HUD:**
   - Widget **`Alertas de Debuff`** (`debuffs`) adicionado em `viccs-ui/ui/hud/{index.html,app.js}`, `viccs-ui/client/main.js` (`viccs:ui:debuffLayout`), `viccs-ui/server/service.js` (`HUD_LAYOUT_WIDGETS` + `opacity`/`scale`) e `viccs-spells/ui/debuffs/{app.js,styles.css}`.

## Procedimento de Deploy (Janela VPS)

> [!CAUTION]
> **Preserve obrigatoriamente na VPS** (não vão nos ZIPs): `server/server.json`, `server/data/viccs-core.json`, `server/data/viccs-characters.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json`, `server/data/overrides/` e `.env` do Dashboard.

1. Backup do servidor `14m` e `:27080/manifest.json` (`pre_14n_14m`).
2. Extrair `server_1.21.1.0.0.14n.zip` e reiniciar o servidor (`49/49` resources).
3. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (**UTF-8 sem BOM**), confirmar HTTP `200` + SHA-256 (`8edaf416…`) e **só então** virar Supabase.

## Rollback

Restaurar backup `14m` + `rollback/manifest.json.pre_14n_14m`, reiniciar servidor e reverter `public.accio_settings.launcher_manifest` se virado.
