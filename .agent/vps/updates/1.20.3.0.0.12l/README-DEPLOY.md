# Deploy — Pacote Cumulativo `1.20.3.0.0.12l` (Coleta com Varinha/Foco, Procedural Real, Anti-Flicker, SFX Suave & PTT Mouse 4)

- **Commit:** `f7bd3a638da5f024a6326382ae35842f4ac3331d` (`feat(lifeskills,ui,audio): coleta com varinha/foco, procedural real, anti-flicker, SFX suave e PTT Mouse 4 (1.20.3.0.0.12l)`)
- **Base:** `6e35c5f` (`1.20.3.0.0.12k`)
- **Push:** `origin/main` sem `--force` (`6e35c5f..f7bd3a6`).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`0.5.0` / `1.20.1` / Framework `46.0.0` / `42` recursos). Sem SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.
- **Boot local:** `start-server.ps1 -CheckOnly` OK (`exe=True`, `ram_mb=16312`, `cpus=12`, `v8_old_mb=11092`, `uv_pool=16`, porta `27016` livre); MySQL local `:3306` estava parado durante a sessão (boot completo dependente de subir MariaDB/MySQL).

## Artefatos auditados (`ALL_12L_CHECKS_PASSED`)

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12l.zip` | `228.647.192` B (`2.700` entradas) | `07ecbc84ceb9d73ac4c04c8bf44b7c2270e490e45c48034807dd96e2d1e6f686` |
| `launcher/manifest.v1.20.3.prepared.json` | `47` recursos (`serverVersion: 1.20.3.0.0.12l`) — **não virado** | — |

Auditoria estrita: `bad_crc=None`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `missing=[]`, `com38_cfg=[]`, `has_server_json=False`, `has_hmp_mysql_json=False`.
Patches `gitignored` incluídos: `LOCAL_HMP_PATCHES.md`, `hmp-ui`, `hmp-audio`, `hmp-progression`, `hmp-inventory`, `hmp-blips`.

## Rollback preservado (`pre_12l`)

- `rollback/supabase_accio_settings_launcher_manifest.pre_12l.json` (exportado de `siwjyavftankitbdagzo`, `updated_at: 2026-12-29 16:54:48.523889+00`, `serverVersion: 0.5.0`, `count: 42`)
- `rollback/manifest.json.pre_12l`
- `rollback/latest.json.pre_12l`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12k/server_1.20.3.0.0.12k.zip`

## Resumo por frente (`12l`)

- **A — Motor de coleta com varinha/foco (`viccs-lifeskills/server`):** `gather-ritual.js` (T1–T2 `hand` `3,2 m`, T3–T4 `orbit` `6,5 m`, T5/Mestre `wand_only` `9,5 m` halo duplo em área 2–3 nós, `crystalAllowed: false`, `equipPropReady` Degrau 1); `gatherFromNode` com desgaste proporcional, `checkWandReady` opcional e `requiredToolLabel` PT-BR.
- **B — VFX/SFX/Animação (`viccs-lifeskills/client` + `viccs-spells`):** `gather-vfx.js` (auto-equip varinha, `LocalPlayer.playAbility`, `Shapes`, `Fx.spawn`, Wwise com gate de áudio e `owner`, cleanup rígido); **blocker corrigido no QA:** `viccs-lifeskills/server/main.js` agora emite `player.emit('viccs:lifeskill:gatherStarted' | 'gathered' | 'gatherCancelled')` para o cliente; `owner` corrigido em `viccs-spells/client/main.js`.
- **C — UI diegética (`viccs-ui`):** `gather-bridge.js` (`Camera.worldToScreen` 30 Hz apenas em coleta ativa), `gather-focus.{css,js}` (medalhão circular GPU-only com `mix-blend-mode: screen` nos halos HL, sem tool no modo `wand_only`), `gather-fly.{css,js}` (arco Bézier até `#hud-inv-hint`), `damage-numbers.js` (`kind: 'loot' | 'xp'`), `world-drops.js` (`[Alt+F]` nós/estações).
- **D — Procedural real & diagnóstico (`viccs-lifeskills`):** `hit.levelObject` (não `levelObjectKey`), `{ complex: false, ignoreSelf: true }`, `instances: true`, sem `visible: true`, `limit: 64`, regex separando `[a-z][0-9]` e plurais, `class`/`component`/`key`, `normalizeMapId`, telemetria `[procedural-diag]`. Nota do binário `ArcaneMPClient.dll 1.20.3`: sem API de `Foliage`/`HISM` — nós curados com respawn seguem como espinha dorsal.
- **E — Anti-flicker (estação e Livro) + SFX suave + PTT `Mouse 4`:** estação sem `opacity: 0` / `filter:` e com `Web.emit` antes de `Web.showView`; Livro reconciliado in-place (`WeakMap`, `'Lenha'`, sem reflow `offsetWidth`); `playToastChime` WebAudio celesta/harpa com 4 variações anti-enjoo (zero `COM_38_Chest_Appearing_Stinger` nos configs ativos); `keybinds` exibindo **`Mouse 4`** com guard de `userVoicePttOverride` corrigido no QA.

## Passo a passo na janela de deploy (VPS)

1. Fazer backup das pastas do servidor (`12k` preservado).
2. Conferir SHA-256 acima de `server_1.20.3.0.0.12l.zip`.
3. Extrair `server_1.20.3.0.0.12l.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json` e `server/data/overrides/`.
4. Iniciar via `start-server.ps1` e validar log: `viccs-lifeskills pronto`, zero erros em `viccs-ui`/`viccs-lifeskills`/`viccs-items`.
5. Somente **após** servidor rodando + pacote/runtime HTTP 200 e hash conferido: virar `manifest.json`, `latest.json` e Supabase `public.accio_settings.launcher_manifest` com `launcher/manifest.v1.20.3.prepared.json`.
6. **Rollback imediato:** restaurar `12k` na VPS, reiniciar servidor e restaurar `rollback/supabase_accio_settings_launcher_manifest.pre_12l.json` se já tiver havido virada.

