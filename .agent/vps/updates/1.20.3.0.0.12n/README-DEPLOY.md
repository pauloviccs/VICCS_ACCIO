# Deploy — Pacote Cumulativo `1.20.3.0.0.12n` (Gathering Real, Ritual Imediato, Prompt Alt+F, SFX Limpo, Modal Aguarde GPU & Relógio no Editor)

- **Commit:** `0edb22f894e6599b42c55c6488a8216983d7f305` (`fix(lifeskills,ui,audio): gathering real, ritual imediato, prompts Alt+F, modal Aguarde GPU e Relogio no Editor (1.20.3.0.0.12n)`)
- **Base:** `b837ee0` (`1.20.3.0.0.12m`)
- **Push:** `origin/main` sem `--force` (`b837ee0..0edb22f`).
- **Dashboard:** sem alterações nesta leva (use `dashboard_1.20.3.0.0.12m.zip` se ainda não tiver sido aplicado na VPS).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`0.5.0` / `1.20.1` / `42` recursos). Sem SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.

## Artefato auditado (`ALL_12N_CHECKS_PASSED`)

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12n.zip` | `230.179.675` B (`2.711` entradas) | `e74e6d6d2bb239f61c0d82fda482b3e6b0db3121e645aa59b4a6645bd17edb49` |
| `launcher/manifest.v1.20.3.prepared.json` | `47` recursos (`serverVersion: 1.20.3.0.0.12n`) — **não virado** | — |

Auditoria estrita: `bad_crc=None`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `missing=[]`, `com38_active=[]`.
Patches `gitignored` incluídos: `LOCAL_HMP_PATCHES.md`, `hmp-ui` (com fix GPU `scaleX` do modal `Aguarde`!), `hmp-audio`, `hmp-progression`, `hmp-inventory`, `hmp-blips`.

## Rollback preservado (`pre_12n`)

- `rollback/supabase_accio_settings_launcher_manifest.pre_12n.json`
- `rollback/manifest.json.pre_12n`
- `rollback/latest.json.pre_12n`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12m/server_1.20.3.0.0.12m.zip`

## Resumo por frente (`12n`)

- **A — Detecção real + Telemetria (`viccs-lifeskills`):** `client/procedural-nodes.js` agora usa **`Hmp.logger.create('viccs-lifeskills')`** (o `console.info` anterior era mudo no `ArcaneMP.log`), loga startup + `[procedural-diag]` com `area`, `menuOpen`, `reason`, `nearCount`, `traceHits`, `accepted`, `rejected`, `sample` e `err`. Os 4 `node_herb_*` receberam `skillId`/`radius`/`promptDistance`/`progressMs` e os 4 `node_wood_*` receberam `skillId: 'woodcutting'`.
- **B — Começo intuitivo (`viccs-items` + `viccs-ui`):** `checkRequiredTool` agora auto-equipa ferramenta compatível não-quebrada do inventário (maior tier → maior durabilidade) ou retorna recusa explicada com `requiredToolLabel`. `world-drops.{js,css}` exibe badge bordô/ouro com ícone HL, nome, `T<tier>`, `[Alt+F]` em destaque ouro e `Requer: <ferramenta>` (tolerância `0.13` / `3.6m`). `world-drop-service.js` propaga todos os metadados novos.
- **C — Ritual correto (ordem desinvertida!):** `progress` removido do `hmp-interact` para `kind === 'node'` (mantido em `station`). `viccs-lifeskills/server/main.js` agora pré-valida (varinha, ferramenta, nível, respawn), emite **`gatherStarted` imediatamente** no 1º `Alt+F`, loga `[gather] started/cancelled/completed`, monitora movimento (`150ms`, `> 90 cm` cancela com `moved`), dano (`playerDamaged` → `damaged`) e disconnect. `gather-focus.{js,css}` interpola suavemente via `requestAnimationFrame` em GPU `scaleX` com `contain: layout paint` e `cancel()`.
- **D — Recompensa:** `service.gatherFromNode` entrega itens (com `gather-fly.js`), toast suave, XP, desgaste de durabilidade proporcional, respawn e modificadores sazonais (`calendar.getModifiers()`), `crystalAllowed: false`.
- **E — SFX limpo:** `world-drop-bridge.js` silencia `fgb_magic_item_pickup_Play` ao entrar na área de `node`/`station` (`allowNodeProximitySfx: false`) e respeita `isAudioAllowed()` de Sistema. Zero `COM_38_Chest_Appearing_Stinger` ativo em todo o servidor (`com38_active: []`), incluindo `viccs-builder` e `viccs-spells`.
- **Modal `Aguarde` sem tremer (`hmp-ui/dist/index.html`):** `.panel` e `.progress-track` com `contain: layout paint`; `#progress-fill` usa `transform: scaleX(...)` GPU-only (sem `transition: width`); `#progress-time` atualiza texto só quando o segundo inteiro muda (`tabular-nums`).
- **Relógio de Estações no Editor de HUD (`viccs-ui/ui/hud/app.js`, `season-clock.css`, `server/service.js`):** adicionado em `WIDGET_LABELS`, `getWidgetMap()` e `HUD_LAYOUT_WIDGETS` (aparece na lista `ELEMENTOS VISÍVEIS NA HUD` e persiste nos 5 slots!), com `RELÓGIO DE ESTAÇÕES · ARRASTE` + `OCULTAR` posicionados à esquerda do dial `90×90` sem sobreposição.

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta atual (`12m`/`12l` preservados).
2. Conferir SHA-256: `e74e6d6d2bb239f61c0d82fda482b3e6b0db3121e645aa59b4a6645bd17edb49`.
3. Extrair `server_1.20.3.0.0.12n.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json` e `server/data/overrides/`.
4. Iniciar via `start-server.ps1` e validar no log:
   - `[viccs-lifeskills][procedural-diag] scanner started ...` e diagnósticos periódicos no cliente.
   - `[gather] started` / `[gather] completed` ou `[gather] cancelled` ao pressionar `Alt+F`.
5. Somente após servidor rodando + HTTP 200 e hash conferido: virar `manifest.json`, `latest.json` e Supabase com `launcher/manifest.v1.20.3.prepared.json`.
6. **Rollback imediato:** restaurar `12m` e `rollback/supabase_accio_settings_launcher_manifest.pre_12n.json` se já tiver havido virada.
