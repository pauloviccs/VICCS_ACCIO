# Deploy — Pacote Cumulativo `1.20.3.0.0.12h` (Pré-Update Life Skill v1)

- **Commit:** `ed39525` (`feat(pre-lifeskill): registro unico viccs-items, secao Itens, materiais, Alt+F, durabilidade e economia`)
- **Base:** `3ee066e` (`1.20.3.0.0.12g` testado e aprovado em jogo)
- **Push:** `origin/main` atualizado sem `--force` (`3ee066e..ed39525`).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`1.20.1` / Framework `46.0.0` / `launcher 0.0.10.a`). Sem SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.

## Artefatos auditados (`ALL_12H_CHECKS_PASSED`)

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12h.zip` | `225.996.141` B (`2.614` entradas) | `4981ab06dcdf9dea992382d1c1e5b48721e657516716d016bbecbda7fb60b396` |
| `dashboard_1.20.3.0.0.12h.zip` | `514.888` B (`40` entradas, sem `dist/`/`.env`) | `21623be118304158c841ed34286534b4d97e7200da4a22b53451c9d504ac585c` |
| `launcher/manifest.v1.20.3.prepared.json` | `46` recursos (inclui `viccs-items 1.0.0`) — **não virado** | — |

Auditoria estrita: `bad_crc=null`, `bad_slash=0`, `leaks=[]`, `tests=[]`, `overrides=[]`, `envs=[]`. Todos os patches `gitignored` (`hmp-ui/dist/*`, `hmp-progression/dist/server.js`, `hmp-inventory/dist/client.js`, etc.) preservados dentro do zip.

## Rollback preservado

- `rollback/supabase_accio_settings_launcher_manifest.pre_12h.json`
- `rollback/manifest.json.pre_12h`
- `rollback/latest.json.pre_12h`
- Pacote anterior aprovado em jogo: `.agent/vps/updates/1.20.3.0.0.12g/server_1.20.3.0.0.12g.zip`

## Conteúdo da leva `12h` (sem implementar Life Skill v1 ainda)

1. **Frente A — `viccs-items` (`priority: 21`) + seção `Itens` no painel:**
   - Fonte Única da Verdade com **87 itens únicos reconciliados** (sem ID duplicado, `diagon_cauldron` como alias de `diagon_pewter_cauldron`, PT-BR unificado, `horklump_juice` alinhado com `viccs-economy.json`, `crystalAllowed: false` forçado).
   - Seção **`Itens`** em `web_accio_adminDashboard` com busca, filtros (`category`, `stage`, `tier`, `rarity`, `owner`), criação/edição completa com preview de ícone/imagem, validação, escrita atômica em `server/data/overrides/viccs-items-catalog.json`, histórico, undo, RBAC e watcher de 5 s (sem tabela nova no Supabase).
2. **Frente B — Inventário pronto para material:**
   - Categorias `Materiais` e `Ferramentas`, pills de estágio (`Bruto`/`Refinado`/`Final`), ordenação manual, badge `T1..T5`, raridade incl. `legendary`, barra de durabilidade/estado `QUEBRADA`, e `itemInstanceKey` priorizando `metadata.instanceId` (fallback `c:<name>:<slot>`).
3. **Frente C — Interação de mundo genérica (`worldInteractionService.js`):**
   - Contrato declarativo `node`/`station` travado em **`Alt+F` (`standalonePrompt: false`)** consistente com o Olho Mágico + brilho diegético (`viccs:worldDrops:register/remove`) e respawn.
   - `procedural-engine.js` atualizado para texto `Alt+F` e emissão de beacon diegético.
4. **Frente D — Ferramenta equipável com durabilidade (`toolDurabilityService.js`):**
   - Slot separado (`viccs:equippedTools`, zero alteração nos 6 slots HL `Head..Back`), desgaste preservando `instanceId`, **raras/arcanas/lendárias nunca quebram definitivamente**, reparo com Galeões (`debitWithGuardrail`) + material e rollback completo.
5. **Frente E — Economia e balanceamento:**
   - `type: "integer"` adicionado em `balanceManifest.js`.
   - `viccs-economy`: `debitWithGuardrail` (Cristais bloqueados por padrão), `dailyMintStore` persistido em MySQL (`viccs_economy_daily_mint`, fallback memória) e hot-reload de `viccs-economy.json`.
   - `viccs-items/config/balance.manifest.json` descoberto automaticamente pelo painel (**9 manifestos**, zero lista manual).

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta do servidor e do dashboard (`12g` preservado para rollback).
2. Conferir SHA-256 de `server_1.20.3.0.0.12h.zip` e `dashboard_1.20.3.0.0.12h.zip`.
3. Extrair `server_1.20.3.0.0.12h.zip` preservando `server/server.json` e `server/data/*.json` / `server/data/overrides/`.
4. Extrair `dashboard_1.20.3.0.0.12h.zip` preservando `.env`, rodar `npm ci && npm run build` com as variáveis de ambiente da VPS e reiniciar o serviço do painel.
5. Iniciar o servidor via `start-server.ps1` e validar no log:
   - `viccs-items pronto (87 itens unificados, Alt+F em nós/estações, watcher 5s ativo).`
   - `viccs-economy` pronto com `dailyMintPersisted` e `hotReloadActive`.
   - Zero erro de dependência circular ou colisão `is already owned by`.
6. Somente **após** servidor rodando e pacote/runtime HTTP 200 com SHA-256 conferido:
   - Exportar backup atual de `public.accio_settings.launcher_manifest` no Supabase.
   - Virar `manifest.json`, `latest.json` e `public.accio_settings.launcher_manifest` usando `launcher/manifest.v1.20.3.prepared.json`.
7. **Rollback imediato se algo falhar:** restaurar `12g` na VPS, reiniciar servidor/painel e restaurar `rollback/supabase_accio_settings_launcher_manifest.pre_12h.json` se já tiver havido virada.

