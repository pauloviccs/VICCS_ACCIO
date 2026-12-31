# Deploy — Pacote Cumulativo `1.20.3.0.0.12g`

- **Commit:** `3ee066e` (`fix(combate,loot): playerDamaged real, escala/critico proporcional, manifestos e toast reward PT-BR`)
- **Base:** `1d02275` (pacote `1.20.3.0.0.12f`)
- **Push:** `origin/main` atualizado sem `--force` (`1d02275..3ee066e`).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`1.20.1` / Framework `46.0.0` / `launcher 0.0.10.a`). Não houve SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.

## Artefatos

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12g.zip` | `225.945.747` B (`2.604` entradas) | `886c5fc2c31c2b5cce9af5a0bd40e4654db0cb7db5c29658b1752d6f93636222` |
| `dashboard_1.20.3.0.0.12g.zip` | `598.071` B | `7d1c5f41ea4e8c9b133b1c3c83e72740a8c5d07c2f6efab5def74dbf5dfec33f` |
| `launcher/manifest.v1.20.3.prepared.json` | preparado (não virado) | — |

Auditoria: `bad_crc=null`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `leaks=[]` (audit estrito; falso positivo `AKia` em certificado público CA de `hmp-mysql/dist/main.js` descartado), `11` arquivos runtime de `3ee066e` sobrepostos + todos os patches `gitignored` preservados (`hmp-ui/dist/{index.html,client.js,server.js}`, `hmp-progression/dist/server.js`, `hmp-inventory/dist/client.js`, etc.).

## Rollback preservado

- `rollback/supabase_accio_settings_launcher_manifest.pre_12g.json` (idêntico ao live `updated_at: 2026-12-29 16:54:48.523889+00`)
- `rollback/manifest.json.pre_12g`
- `rollback/latest.json.pre_12g`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12f/server_1.20.3.0.0.12f.zip`

## Conteúdo da leva `12g`

1. **Frente A — Dano flutuante na escala real + manifestos:**
   - `playerDamaged` corrigido para a assinatura real do `ArcaneMPServer.exe` (`player, amount, npcId, enemyId`) — elimina o `-4294967308` vermelho.
   - Guarda anti-anomalia (`droppedAnomalies`), dedupe de 40 ms (`droppedDuplicates`), `clearPlayer` em desconexão.
   - Crítico proporcional ao `maxHp` real (`0.18` NPC, `0.20` player; fallbacks `55` / `25`).
   - Empilhamento visual em leque/coluna + clamping seguro ao viewport (`damage-number-bridge.js`, `damage-numbers.js`).
   - Manifestos: `"damageNumbers"` declarado em `viccs-core/package.json` e `hmp-loot` `0.13.0` em `viccs-ui/package.json`.
2. **Frente B — Feedback de coleta de loot (sem duplicar auto-loot):**
   - `LeapingToadstool_Byproduct@ResourceInventory` liberado em `nativeAdoptionBridge.js` + `viccs-core/config/default.json`.
   - `Spider_Fang` mantido no auto-loot de `viccs-zones` (fora da allowlist nativa para zero duplicação); `BroomDarkWizard1` segue desabilitado.
   - Novo `viccs-ui/server/loot-feedback-service.js`: toast `tone: 'reward'` em PT-BR com nome e quantidade/Galeões (`+1 Galeão` / `+9 Galeões`), aviso único `warning` throttled (10 s) em recusa, supressão anti-dupe com `viccs:loot:autoGranted` (15 s), dedupe `onTaken`/`spotTaken` (3 s) e `detachLootApi()` no restart de `hmp-loot`.
   - `viccs-zones/server/procedural-engine.js`: `tone: 'reward'` + labels PT-BR + `viccs:loot:autoGranted` em `onNpcDied` e `completeNodeHarvest`.

## Passo a passo na janela de deploy (VPS)

1. Fazer backup da pasta atual do servidor na VPS (manter `12f` intacto para rollback).
2. Confirmar que o `server_1.20.3.0.0.12g.zip` enviado bate o SHA-256 `886c5fc2c31c2b5cce9af5a0bd40e4654db0cb7db5c29658b1752d6f93636222`.
3. Parar o servidor graciosamente, extrair `server_1.20.3.0.0.12g.zip` preservando `server/server.json` e `server/data/*.json` locais (sem sobrescrever segredos nem `server/data/overrides/`).
4. Iniciar o servidor via `start-server.ps1` e validar no log de boot:
   - Zero warning `Registering undeclared export 'damageNumbers'`
   - Zero warning `Importing from 'hmp-loot' without declaring dependency`
   - `viccs-core` e `viccs-ui` `ready`
5. Somente **após** o servidor rodando e o pacote/runtime baixável com **HTTP 200 e SHA-256 conferido**:
   - Exportar backup atual de `public.accio_settings.launcher_manifest` no Supabase.
   - Virar `manifest.json`, `latest.json` e `public.accio_settings.launcher_manifest` usando `launcher/manifest.v1.20.3.prepared.json`.
6. **Rollback imediato se algo falhar:** restaurar backup `12f` na VPS, reiniciar servidor e restaurar `rollback/supabase_accio_settings_launcher_manifest.pre_12g.json` se já tiver havido virada.

