# Deploy — Pacote Cumulativo `1.20.3.0.0.12p` (Telemetria Scanner Viva, Guia com Dados, Pedra da Lua Rota Única `Alt+F` & Dedup Olho Mágico)

- **Commit:** `1be43365376558ca770ff087d7484c2329f63718` (`fix(lifeskills,ui,zones): scanner procedural vivo, collectiblesView no Livro, Pedra da Lua rota unica Alt+F e dedup Olho Magico (1.20.3.0.0.12p)`)
- **Base:** `599562f` (`1.20.3.0.0.12o`)
- **Push:** `origin/main` sem `--force` (`599562f..1be4336`).
- **Supabase ao vivo:** `1.20.3.0.0.12o` (virado e limpo, **sem BOM**). Rollback `pre_12p` salvo antes da virada da `12p`.

## Artefatos auditados (`ALL_12P_CHECKS_PASSED`)

| Arquivo | Tamanho | Primeiros bytes | SHA-256 |
|---|---|---|---|
| `server_1.20.3.0.0.12p.zip` | `231.851.679` B (`2.726` entradas) | `PK` (ZIP válido) | `ed6de73092ca5cccc81c3e12fe44666fe2bb84848098e466ec68a009958d6bcc` |
| `launcher/manifest.v1.20.3.prepared.json` | `7.790` B (`47` recursos, `1.20.3.0.0.12p`) | `7b 0a 20 20 22 73` (**ZERO BOM**) | — |

Auditoria estrita: `badCrc=null`, `badSlash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `missing=[]`, `bomJsonFiles=[]`, `com38Active=[]`.
Patches/configs `gitignored` incluídos: `LOCAL_HMP_PATCHES.md`, `hmp-*`, `server/data/hmp-loot.json` (`suppressGameLoot.moonstones: true`, `gameLoot.moonstones: "suppressed"`), `server/data/viccs-zones.json`.

## Rollback preservado (`pre_12p`)

- `rollback/supabase_accio_settings_launcher_manifest.pre_12p.json` (`1.20.3.0.0.12o`)
- `rollback/manifest.json.pre_12p` (`1.20.3.0.0.12o` sem BOM)
- `rollback/latest.json.pre_12p`
- `rollback/supabase_accio_settings_launcher_manifest.pre_12o_base.json` (`0.5.0` / `1.20.1`)
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12o/server_1.20.3.0.0.12o.zip`

## Resumo por frente (`12p`)

- **A — Telemetria viva (`viccs-lifeskills`):** `procedural-nodes.js` agora auto-inicia mesmo com `module.exports` + `LocalPlayer` presentes, expõe `ensureStarted({ logger })` idempotente, emite o **1º `[procedural-diag]` imediato** (mesmo se `not_overland`, `menu_open`, `no_position` ou `nearCount=0`) e `client/main.js` chama `ensureStarted` com retry `setTimeout(..., 0)`. `hmp-audio` (`0.12.0`) declarado em `package.json`.
- **B — Guia com dados (`viccs-ui/server/service.js:660`):** `collectiblesView` adicionado à whitelist de `buildPlayerBookPayload`. Provado ponta a ponta no screenshot `guia-12p_1360x768.png`.
- **C — Árvores/nós reais:** sem fingir `Foliage`/`HISM` (não existe na API `ArcaneMP 1.20.3`). Agora o `[procedural-diag]` mostrará no próximo log real exatamente o que `LevelObjects.near` + `World.lineTrace` retornam perto das árvores/rochas/ervas em jogo.
- **D — Pedra da Lua rota única `Alt+F` + dedup Olho Mágico:**
  - `server/data/hmp-loot.json`: `suppressGameLoot.moonstones = true`, `gameLoot.moonstones = "suppressed"` (sem quebra nativa paralela).
  - `viccs-zones`: presets `moonstone_{small,medium,large}` e pools `moonstone_veins_forest` (`default.json`, `viccs-zones.json`, `viccs-zones.example.json`) forçados para `harvestMethod: 'interact'`, `requiredSpells: []`, `hitsRequired: 1`, descrição `'Pressione Alt+F (Olho Mágico) para coletar'`, `handleSpellCastOnNodes` ignora `moonstone`, e `viccs:worldDrops:register` só emite se `!node.unregisterInteract`.
  - `viccs-ui/ui/eye/app.js`: `showFeedback` e `renderTarget` deduplicam `targetReason` vs `feedbackEl` (`"Aproxime-se para interagir"` só aparece 1 vez!) e `renderNearbyPoints` agrupa glints idênticos dentro de `±4%`.

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta atual (`12o`).
2. Conferir SHA-256: `ed6de73092ca5cccc81c3e12fe44666fe2bb84848098e466ec68a009958d6bcc`.
3. Extrair `server_1.20.3.0.0.12p.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json` e `server/data/overrides/`. *(Deixe substituir `server/data/hmp-loot.json` e `server/data/viccs-zones.json` para ativar a rota única da Pedra da Lua!)*
4. Copiar `launcher/manifest.v1.20.3.prepared.json` **sem BOM** (`7b 0a ...`) por cima do `manifest.json` servido em `:27080`.
5. Iniciar via `start-server.ps1` e validar no log:
   - `[procedural-diag] scanner started` e 1º diagnóstico com `nearCount`, `traceHits`, `accepted`, `rejected`, `sample`.
   - Guia de Colecionáveis abrindo com grade completa.
   - Pedra da Lua coletando apenas por `Alt+F` (sem quebra nativa paralela e sem `"Aproxime-se para interagir"` duplicado).
6. Somente após servidor rodando + HTTP 200 e SHA-256 conferido: virar o Supabase `public.accio_settings.launcher_manifest` para `1.20.3.0.0.12p`.

