# Deploy — Pacote Cumulativo `1.20.3.0.0.12i` (Life Skill v1)

- **Commit:** `6933aa6e0d89e638ca24ef40365c45d9a18f1514` (`feat(lifeskills): implementar Life Skill v1 com 3 cadeias, UI premium e fixes QA (1.20.3.0.0.12i)`)
- **Base:** `ced5c59` (`1.20.3.0.0.12h` + fix `/api/item-assets` no painel, testado e aprovado em jogo)
- **Push:** `origin/main` atualizado sem `--force` (`ced5c59..6933aa6`).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`1.20.1` / Framework `46.0.0` / `launcher 0.0.10.a`). Sem SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.
- **Dashboard:** `web_accio_adminDashboard` não precisou de novo pacote de runtime além do `12h` (`dashboard_1.20.3.0.0.12h.zip` SHA-256 `21623be118304158c841ed34286534b4d97e7200da4a22b53451c9d504ac585c`); apenas o teste `fix-post-deploy-conflicts.test.mjs` foi atualizado para **10 manifestos** (incluindo `viccs-lifeskills`). O painel descobre automaticamente `viccs-lifeskills/config/balance.manifest.json`.

## Artefatos auditados (`ALL_12I_CHECKS_PASSED`)

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12i.zip` | `227.495.172` B (`2.670` entradas) | `8d0d6320a19885f3aafce94d55c5e3cdb62bde979f423f2d6e8916f774d7e132` |
| `launcher/manifest.v1.20.3.prepared.json` | `47` recursos (inclui `viccs-lifeskills 1.0.0`) — **não virado** | — |

Auditoria estrita: `bad_crc=None`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `lifeskills_pngs=38`.
Todos os patches `gitignored` (`server/resources/hmp-ui/dist/server.js`, `hmp-progression/dist/server.js`, `hmp-inventory/dist/client.js`, `hmp-blips/dist/client.js`, `server/resources/LOCAL_HMP_PATCHES.md`) preservados dentro do zip.

## Rollback preservado

- `rollback/supabase_accio_settings_launcher_manifest.pre_12i.json`
- `rollback/manifest.json.pre_12i`
- `rollback/latest.json.pre_12i`
- Pacote anterior aprovado em jogo: `.agent/vps/updates/1.20.3.0.0.12h/server_1.20.3.0.0.12h.zip`

## Resumo da leva `12i`

1. **Motor `viccs-lifeskills` (`priority: 32`):** 6 ofícios (`herbology`, `potions`, `mining`, `blacksmithing`, `woodcutting`, `carpentry`), escala `1..50` travada por `academic_year`, Aptitude pós-50, máximo `2` especializações de topo `> 30`, taxa Hogwarts `0 G` / Hogsmeade `> 0 G` com estorno, `sellToNpc`, 4 tabelas MySQL via `hmp-mysql`, `crystalAllowed: false` forçado, interação **`Alt+F` (`standalonePrompt: false`)**.
2. **3 cadeias completas:** Herbologia → Poções (incl. hook Wiggenweld protegido), Mineração → Forja (com `canRepairAtStation`), Woodcutting → Marcenaria (com `insertFurniture` / Housing).
3. **Catálogo unificado `viccs-items`:** **54** novos itens adicionados (`141` totais, `0` duplicatas, `0` colisão de alias, `100% crystalAllowed: false`).
4. **38 ícones HL raw PNG** copiados em `server/resources/viccs-ui/ui/assets/hl/lifeskills/`.
5. **UI premium (IDV bordô/ouro, zero `backdrop-filter`, zero emojis):**
   - Mochila: pills de estágio em **grid `2×2`** com ícones `UI_T_Category_*` originais e CSS duplicado removido.
   - Livro: aba **Ofícios & Especializações** com os 6 cards canônicos em PT-BR, `academicYear`/`capForYear`, pips de especialização `X/2`, Aptitude, Cartografia de Campo e ações `specialize`/`respec`/`mark-route`.
   - Estação: modal completo com `T1–T2` / `T3–T5`, taxa em Galeões, chances de qualidade, ingredientes, durabilidade da ferramenta, aviso `Cristais proibidos` e handler autoritativo `lifeskill:station:craft`.
6. **Correções de QA fechadas antes do pacote (5 BLOCKERs + 4 WARNs):**
   - `main.js`: `createLifeSkillsDatabase` (plural), `service.updateConfig`, `getCoreApi`, `canRepairAtStation(stationId)`, filtro `recipeMatchesStation` sem `undefined === undefined`, `Events.onClient('lifeskill:station:craft')`, export `getDiscoveredNodeIds` na raiz.
   - `service.js`: normalizadores unificados (`skill`/`skillId`, `inputs`/`ingredients`, `outputs`/`output`, `tierMax`/`maxTier`/`tier`, `requiredLevel`/`minLevel`, `area`/`hub`/`region`/`location`/`zone`, wildcard/tier de ferramentas, `stage`/`refine`).
   - `viccs-items/server/main.js`: `checkRequiredTool` com suporte a wildcard (`ls_sickle_t*`), família e tier superior.
   - `woodcutting-carpentry.js`: usa `database.insertFurniture || database.recordFurniture`.
   - `worldmap-bridge.js`: suporta `lsApi?.skills?.getDiscoveredNodeIds || lsApi?.getDiscoveredNodeIds`.
   - `lifeskills-tab.js` + `station/app.js`: IDs canônicos e normalização de `inputs`/`ingredients`, `yearCap`, `stations`/`discoveredNodeIds` e ações.

## Passo a passo na janela de deploy (VPS)

1. Fazer backup da pasta do servidor (`12h` preservado para rollback).
2. Conferir SHA-256 de `server_1.20.3.0.0.12i.zip` (`8d0d6320a19885f3aafce94d55c5e3cdb62bde979f423f2d6e8916f774d7e132`).
3. Extrair `server_1.20.3.0.0.12i.zip` preservando `server/server.json` e `server/data/*.json` / `server/data/overrides/`.
4. Iniciar o servidor via `start-server.ps1` e confirmar no log:
   - `viccs-items pronto (141 itens unificados, Alt+F em nós/estações, watcher 5s ativo).`
   - `viccs-lifeskills pronto (...)` com estações, nós, receitas, `Alt+F` e Cristais proibidos.
   - Criação/verificação das 4 tabelas `viccs_lifeskill_*` no MySQL.
   - Zero erro de dependência circular ou colisão de `exports`/items.
5. Somente **após** servidor rodando e pacote/runtime HTTP 200 com SHA-256 conferido:
   - Exportar backup atual de `public.accio_settings.launcher_manifest` no Supabase.
   - Virar `manifest.json`, `latest.json` e `public.accio_settings.launcher_manifest` usando `launcher/manifest.v1.20.3.prepared.json` (`47` recursos).
6. **Rollback imediato se algo falhar:** restaurar `12h` na VPS, reiniciar servidor e restaurar `rollback/supabase_accio_settings_launcher_manifest.pre_12i.json` se já tiver havido virada.

