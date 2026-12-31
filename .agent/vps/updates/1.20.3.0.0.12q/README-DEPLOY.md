# Deploy — Pacote Cumulativo `1.20.3.0.0.12q` (Árvores na Base, `Shapes.create` `{from,to}`, `Alt+F` 10,5 m/Parede, Relógio Vivo & Camada Nós no Mapa)

- **Commit:** `bfc04c75fb6674dcb02b2e6d3d8df6e0e200fc28` (`fix(lifeskills,ui,core,items): arvores na base, Shapes from/to, Alt+F 10.5m/parede, relogio vivo e nos no mapa (1.20.3.0.0.12q)`)
- **Base:** `1a7e3de` (código `1be4336` / `1.20.3.0.0.12p`)
- **Supabase ao vivo (ANTES da virada):** `1.20.3.0.0.12o` (rollback `pre_12q` salvo).
- **VPS `:27080/manifest.json` (ANTES da janela):** `HTTP 200`, `7.790` B, **sem BOM** (`7b 0a 20 20 22 73`), atualmente em `1.20.3.0.0.12p` (`47` recursos).

## Artefatos auditados (`ALL_12Q_CHECKS_PASSED`)

| Arquivo | Tamanho | Primeiros bytes | SHA-256 |
|---|---|---|---|
| `server_1.20.3.0.0.12q.zip` | `231.856.709` B (`2.726` entradas) | `PK` (ZIP válido) | `cbdf6ac5c2372e9ec8e49a406267975d3d4766c57f7922baae04eda2bd4fe342` |
| `launcher/manifest.v1.20.3.prepared.json` | `7.891` B (`47` recursos, `1.20.3.0.0.12q`) | `7b 0a 20 20 22 73` (**ZERO BOM**) | — |

Auditoria estrita: `badCrc=null`, `badSlash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `missingOnDisk=[]`, `mismatch=[]`, `bomJson=[]`.
Gitignored incluídos e conferidos byte a byte: `server/data/hmp-world.json` (`2000-12-01`, `winter`, `09:00:00`, `scale: 1`), `server/data/hmp-loot.json`, `server/data/viccs-zones.json`, `hmp-*`.

## Rollback preservado (`pre_12q`)

- `rollback/supabase_accio_settings_launcher_manifest.pre_12q.json` (estado pré-12q)
- `rollback/manifest.json.pre_12q_12p` (`1.20.3.0.0.12p`, sem BOM)
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12p/server_1.20.3.0.0.12p.zip`

## Resumo por frente (`12q`)

- **A — Árvores, base & `gather-vfx.js` (`viccs-lifeskills`):** filtro `IGNORED_ACTOR_RE` + `infraSkipped` antes do orçamento de `describe()`, `nearLimit: 192`, `maxDescribePerScan: 24`, tokens HL expandidos (`SM_`/`OL_`), `anchorToGround()` via trace vertical + cache para ancorar nó na base (não no topo), `gather-vfx.js` corrigido de `{start,end}` para `{from,to}` com guarda `>= 2 cm` e anéis de `woodcutting` em `[8, 42, 78]`, `radius/promptDistance: 1050` / `promptOffsetZ: 35` e `stationsApi.listProceduralNodes(player)`.
- **B — Raio `Alt+F` até 10,5 m & parede (`viccs-items` + `viccs-ui`):** `BASE_DEFAULTS` em `1050/1050/35` (`alt+f` / `standalonePrompt: false` imutáveis), `registerDiegetic` ajusta `distanceM >= ceil(promptDistance/100)`, `evaluateEyeTarget` explica distância vs limite (`Fora do alcance (X m / máx. Y m)`), `selectMagicEyeTarget` não bloqueia por oclusão de parede e relaxa cone (`0.55` ≤ 4 m / `0.72` ≤ 10,5 m), `world-drop-bridge` usa `z+18` / `10.5 m` para `node`/`station` (preservando `drop` em `z+28` / `2.8 m`).
- **C — Relógio vivo (`viccs-core` + `hmp-world.json`):** `changeSignature` inclui `h`/`mi`/`dp` (sem `second`), `tickTimer` agendado em `start()` (`5000 ms`, `.unref()`) e limpo em `stop()`, fallback `accumulatedSeconds` quando `worldClock` está nulo/congelado/espelhando `setTime`, `server/data/hmp-world.json` alinhado em `2000-12-01` (`winter`, `09:00:00`, `scale: 1`). Taxa atual com `timeScale: 1`: `60s` reais = `1 min` in-game (`1h` real = `1h` in-game).
- **D — Mapa (`viccs-ui/worldmap`):** camada dedicada **"Nós Descobertos"** (`category: 'nodes'`, isolada por jogador — zero radar global), mescla nós estáticos + procedurais via `listProceduralNodes(player)`, ícones HL originais já presentes em `ui/assets/hl/lifeskills/` (`UI_T_WoodResource.png`, `UI_T_Moonstone.png`, `UI_T_Dittany.png`, `UI_T_Category_Forage.png`), zero truncamento, zero `backdrop-filter`, zero emoji.

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta atual (`12p`) e do `manifest.json` atual.
2. Conferir SHA-256: `cbdf6ac5c2372e9ec8e49a406267975d3d4766c57f7922baae04eda2bd4fe342`.
3. Extrair `server_1.20.3.0.0.12q.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json` e `server/data/overrides/`. *(Deixe atualizar `server/data/hmp-world.json`!)*
4. Copiar `launcher/manifest.v1.20.3.prepared.json` **sem BOM** (`7b 0a ...`) por cima do `manifest.json` servido em `:27080`.
5. Iniciar via `start-server.ps1` e validar em jogo (`1360x768` e `1920x1080`):
   - Vídeo coleta em árvore na base a **10 m**, **5 m** e **3 m** (e nó dentro de parede).
   - `[procedural-diag]` com `infraSkipped`, `accepted`, e `[gather]` sem erros `Shapes.create`.
   - Relógio avançando no HUD e camada **Nós Descobertos** no Mapa (`M`).
6. Somente após servidor rodando + HTTP 200 e SHA-256 conferido: virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12q`.

