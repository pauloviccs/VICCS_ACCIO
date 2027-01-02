# Deploy VPS — Wave `1.21.1.0.0.14m` (`logs/94` + `logs/95`)

**Data:** `2027-01-01`  
**Base anterior:** `1.21.1.0.0.14l` (`b9a19ed`, rollback preservado em `rollback/manifest.json.pre_14m_14l`)  
**Runtime:** ArcaneMP `v1.21.1` · FW `46.1.0` (`49` resources · `16` mods CurseForge · `14` manifests)

## Artefatos Auditados

| Arquivo | Tamanho | Entradas | SHA-256 | Auditoria |
| --- | --- | --- | --- | --- |
| `server_1.21.1.0.0.14m.zip` | `241.085.587` B | `3.072` | `95d54f2d8c4d2e0024ec17be84398f41e564bf80ddb1bb67d89941eeea8401af` | `CRC=OK LEAKS=0 BOM=0` |
| `dashboard_1.21.1.0.0.14m.zip` | `1.271.141` B | `76` | `2b9a25f89d82dd7002838639a48e2a629f04c4b2b5e4ed9ec8cf6d6c74464f37` | `DASH_CRC=OK DASH_LEAKS=0` |
| `launcher/manifest.v1.21.1.prepared.json` | — | `49` resources / `16` mods | UTF-8 **sem BOM** | `MANIFEST_NO_BOM=True` |
| `arcanemp-client-1.21.1.zip` (mantido de `14f`) | `325.728.215` B | `260` | `9c50a8608ddaa45e90aa5994e8e5bbefc107f65554510563ae88a0e65359f704` | `CRC=OK` |

## Resumo das Entregas (`14m`)

1. **Fila Indiana Invisível Pós-Carregamento (`viccs-loading`):** tempo mínimo `8000ms` (`minDisplayMs`/`minLoadScreenMs`), ritmo `1500ms`, fallback anti-trava `45000ms`, cargos `Fundador (100) > Staff (80) > VIP (50) > Padrão (0)` com FIFO dentro do mesmo cargo e hot-reload `5s` de `data/overrides/viccs-loading-queue.json`. Zero menção a fila/posição nos payloads ao cliente.
2. **Dashboard — Nova aba `Fila & Cargos` (`web_accio_adminDashboard`):** `server/queueEngine.mjs` + `src/components/QueueSection.tsx` + rotas `/api/queue/{config,roles,assignments,history}` com CRUD de cargos, assign/unassign de jogadores, busca, histórico (cap 50) e undo.
3. **Fix `CF Error 25 (FailedDeletingOutputDirectory)` (`launcher/src-tauri/src/mod_sync.rs`):** causa raiz em `register_mod_in_library()` que atualizava `pathOnDisk` sem atualizar `installedFile` nem `details.mainFileId`. Corrigido + adicionada `cleanup_stale_mod_dirs()` para remover pastas órfãs `<modId>_<oldFileId>` divergentes do manifesto antes do sync. *(Requer rebuild/release do Launcher para distribuir aos players.)*
4. **PvP HUD (`viccs-core` + `viccs-ui` + `viccs-spells`):** `mobHealthState.js` rastreia jogadores (`playerDamaged`, `viccs:combat:pvpDamage`, `playerDied`, `playerRevived`/`playerHealed`, `targetType: 'player'` sem colisão com NPCs e dedupe cross-source); `damageNumberService.js` emite `incoming` na vítima e `dealt` ao atacante PvP; `mob-state-glyph.js` renderiza `targetType: 'player'` ocultando `isSelf`.
5. **Lifeskills `ALT` & Paredes (`viccs-lifeskills`):** coleta procedural compartilhada por proximidade (`<= maxInteractDistCm`, fim do `node_not_discovered` para outros jogadores) + mensagens PT-BR específicas; cliente rejeita superfícies verticais (`normal.z < 0.65`), áreas/tokens arquitetônicos de Hogwarts/Hogsmeade e desnível de telhado (`> 220 cm`).
6. **`ABL_WandCast` (`viccs-spells/client/main.js`):** cache `failedCastAbilities` evita spam de warning `UE4Reflection` quando `playAbility('PartialBody')` falha em feitiços custom (`Incarcerous`, `Finite`), preservando 100% compatibilidade com `wand-f5.test.js`.

## Procedimento de Deploy (Janela VPS)

> [!CAUTION]
> **Preserve obrigatoriamente na VPS** (não vão nos ZIPs): `server/server.json`, `server/data/viccs-core.json`, `server/data/viccs-characters.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json`, `server/data/overrides/` e `.env` do Dashboard.

1. Backup do servidor `14l`, Dashboard `14l` e `:27080/manifest.json` (`pre_14m_14l`).
2. Extrair `server_1.21.1.0.0.14m.zip` e `dashboard_1.21.1.0.0.14m.zip`, reiniciar ambos.
3. Confirmar boot **`49/49` resources** e aba **`Fila & Cargos`** ativa no Dashboard.
4. Publicar `launcher/manifest.v1.21.1.prepared.json` em `:27080/manifest.json` (**UTF-8 sem BOM**), validar HTTP `200` + SHA-256 (`95d54f2d…` / `2b9a25f8…` / `9c50a860…`) e **só então** virar Supabase.

## Rollback

Restaurar backup `14l` + `rollback/manifest.json.pre_14m_14l`, reiniciar servidor/Dashboard e reverter `public.accio_settings.launcher_manifest` se virado.
