# Deploy — Pacote Cumulativo `1.20.3.0.0.12s` (Mana na Coleta, PT-BR `Corte de Madeira`, Sinergia Talentos/XP/Economia/Housing & Painel Hot-Reload)

- **Commit:** `097af9f36757c077779ad8cb54e83062e9ee4abd` (`feat(lifeskills,ui,dashboard): mana na coleta com estorno, PT-BR Corte de Madeira, sinergia talentos/XP/economia e painel (1.20.3.0.0.12s)`)
- **Base:** `9c07cd0` (`1.20.3.0.0.12r`)
- **Push:** `origin/main` fast-forward sem `--force` (`9c07cd0..097af9f`).
- **Supabase:** não virado (aguarda janela de deploy na VPS, servidor rodando, HTTP 200 e SHA-256 conferido).

## Artefatos auditados (`ALL_12S_CHECKS_PASSED`)

| Arquivo | Tamanho | Primeiros bytes | SHA-256 |
|---|---|---|---|
| `server_1.20.3.0.0.12s.zip` | `231.871.818` B (`2.726` entradas) | `PK` (ZIP válido) | `17f9c38462156470c65f434ca3a92c8b6c2da4022f2fe4dd956df3f425b2d1b2` |
| `launcher/manifest.v1.20.3.prepared.json` | `7.975` B (`47` recursos, `1.20.3.0.0.12s`) | `7b 0a 20 20 22 73` (**ZERO BOM**) | — |

Auditoria estrita: `badCrc=null`, `badSlash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `bomJson=[]`, `missingOnDisk=[]`, `mismatch=[]`, `newManifestFieldsCount=15`.
Arquivos **gitignored** incluídos e conferidos byte a byte: `hmp-inventory/dist/server.js`, `hmp-ui/dist/{index.html,client.js}`, `server/data/hmp-world.json`, `server/data/hmp-loot.json`, `server/data/viccs-zones.json`, `hmp-*`.

## Rollback preservado (`pre_12s`)

- `rollback/supabase_accio_settings_launcher_manifest.pre_12s.json`
- `rollback/manifest.json.pre_12s_12r` (`1.20.3.0.0.12r`, sem BOM)
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12r/server_1.20.3.0.0.12r.zip`

## Resumo por frente (`12s`)

- **A — Mana na coleta (`viccs-lifeskills` ↔ `viccs-needs`):** consumo por cadeia e tier (`herbology: 6`, `woodcutting: 8`, `mining: 10`, `+3/tier`), desconto de talento (`spells.manaCostMult`), pausa de regen durante canalização, recusa PT-BR (`Mana insuficiente (X / Y necessários). Aguarde recuperar mana.`), **estorno total sem duplo estorno** (`session.manaRefunded`) em movimento/dano/disconnect/resourceStop/corrida/falha de entrega, e uso de `manaRes.spent` real.
- **B — Localização PT-BR canônica:** `woodcutting` → **`Corte de Madeira`**, `Aptitude` → **`Aptidão`**, `TRADE SKILLS` → **`OFÍCIOS & ARTESANATO`**, `axe/pickaxe/sickle` → **`Machado`/`Picareta`/`Foice`**, eyebrow da estação localizado e toasts exibindo `· -X Mana` quando `manaSpent > 0`. Zero truncamento.
- **C — Sistemas conversando sem estado duplicado:** `viccs-talents.getPlayerModifiers` (`spells.manaCostMult` + `xp.sourceMult.item_collected`), `viccs-core.xp.grant` (`characterXpRatio: 0.25`), `viccs-economy.policy` (`computeStationFee` / `computeRepairCost`, Cristais 100% bloqueados), `viccs-core.calendar` (`applySeasonModifiers`) e `viccs:lifeskill:furniturePlaced` (`ref` idempotente + `furniturePlaceXp`).
- **D — Painel de balanceamento (`web_accio_adminDashboard`):** 15 novos campos (`mana.*`, `integration.*`, `gather.*`) em `default.json` + `balance.manifest.json` (`hotReload: true`, `restartRequired: false`), propagação inicial e hot-reload em `proceduralNodes.updateConfig(...)`, histórico e undo completo (3 níveis `mana.baseCostBySkill.*`) provados na suíte do dashboard (`23/23`).

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta atual e do `manifest.json`.
2. Conferir SHA-256: `17f9c38462156470c65f434ca3a92c8b6c2da4022f2fe4dd956df3f425b2d1b2`.
3. Extrair `server_1.20.3.0.0.12s.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json` e `server/data/overrides/`. *(Deixe atualizar `hmp-inventory/dist/server.js`, `hmp-ui/dist/{index.html,client.js}` e `server/data/hmp-world.json`!)*
4. Copiar `launcher/manifest.v1.20.3.prepared.json` **sem BOM** (`7b 0a ...`) para `:27080/manifest.json`.
5. Iniciar via `start-server.ps1` e validar em jogo (`1360x768` e `1920x1080`).
6. Somente após servidor online + HTTP 200 + SHA-256 conferido: virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12s`.

