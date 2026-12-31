# Deploy — Pacote Cumulativo `1.20.3.0.0.12o` (Guia de Colecionáveis no Livro + Revelio/Accio + Celebração)

- **Commit:** `599562faded8c20dac46907aeda7eb3081022a9d` (`feat(collectibles,ui): Guia de Colecionaveis no Livro com Revelio/Accio, busca, silhuetas e celebracao (1.20.3.0.0.12o)`)
- **Base:** `0edb22f` (`1.20.3.0.0.12n`)
- **Push:** `origin/main` sem `--force` (`0edb22f..599562f`).
- **Rótulo no Hub:** `Guia de Colecionáveis` (`id: 'collectibles'`, `group: 'collections'`, `order: 54`, sem colisão com `album`).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`0.5.0` / `1.20.1` / `42` recursos, `updated_at: 2026-12-29 16:54:48.523889+00`). Sem SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.

## Artefato auditado (`ALL_12O_CHECKS_PASSED`)

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12o.zip` | `231.850.743` B (`2.726` entradas) | `c965be28271676020c5034dc41f07a73ce087eecb79f1e822ee5e8553172087d` |
| `launcher/manifest.v1.20.3.prepared.json` | `serverVersion: 1.20.3.0.0.12o` — **não virado** | — |

Auditoria estrita: `badCrc=null`, `badSlash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `missing=[]`, `com38Active=[]`.
Patches `gitignored` incluídos: `LOCAL_HMP_PATCHES.md`, `hmp-ui`, `hmp-audio`, `hmp-progression`, `hmp-inventory`, `hmp-blips`.

## Rollback preservado (`pre_12o`)

- `rollback/supabase_accio_settings_launcher_manifest.pre_12o.json`
- `rollback/manifest.json.pre_12o`
- `rollback/latest.json.pre_12o`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12n/server_1.20.3.0.0.12n.zip`

## Resumo por frente (`12o`)

- **A — Dados (`viccs-collectibles`):** zero tabela MariaDB nova. `balance.manifest.json` expõe `xp.fieldGuidePage` (`45`) e `xp.fieldGuideCollection` (`50`). `catalog.js` adiciona a 5ª categoria `field_guide` (18 páginas curadas Hogwarts/Hogsmeade/Terras Altas, `revelio`/`accio`) + metadados (`region`, `hint`, `method`) para combate, exploração, feras e coletáveis + inferência para `fgpage:*`/`fgcol:*` dinâmicos. `service.js` propaga `firstDiscoveredAt`, `source`, `region`, `hint`, `method`, `completed`, expõe `buildBookPayload`, envia toast `collectible_new` apenas quando `isNew === true`, e dispara `viccs:collectibles:categoryCompleted` de forma idempotente (`catcomplete:<catId>` em `viccs_challenge_claims`).
- **B & C — UI do Livro (`viccs-ui/ui/book/collectibles-tab.{css,js}`):** bordô e ouro (`tokens.css`), zero `backdrop-filter`, zero `innerHTML`, zero emoji, zero preview 3D (`AVATAR_PAGE_IDS` permanece `['character']`), zero texto truncado, `prefers-reduced-motion`. Hero com progresso GPU `scaleX`, pills (`Páginas do Guia`, `Desafios`, `Baús`), abas por categoria, busca instantânea anti-spoiler (não vaza `label` de item bloqueado), chips (`Todos`, `Coletados`, `Faltando`, `Revelio`, `Accio`), cards coloridos (data pt-BR + região + `xN`) vs. silhueta com pista, e painel de detalhe animado (com preservação de foco entre re-renders). `arcane`/`arcano` mapeado como **Arcano**.
- **D — Integração, Celebração & SFX:** `viccs-collectibles/server/main.js` registra `collectibles` via `book.registerPageProvider` (com retry em `resourceStart('viccs-ui')` e cleanup no `resourceStop`). `viccs-ui/ui/book/app.js` ignora ações puramente locais (`select-category`, `select-entry`, `filter`, `clear-filters`) sem gastar `bookRateLimiter` e usa `.ct-empty` no fallback. `viccs-ui/server/main.js` escuta `viccs:collectibles:categoryCompleted` e exibe o banner cerimonial `hud-levelup-banner.variant-collectible` (`17/18 → 18/18` / `Categoria 100% concluída`) com chime suave `'collectible'` em `ui/hud/app.js` respeitando `notificationPrefs.enabled`/`sfxEnabled`/`volume`.

## Assets raw FModel copiados (13 PNGs)

- `challenges/`: `UI_T_FGC_Pages_Hogwarts.png`, `UI_T_FGC_Pages_Hogsmeade.png`
- `collectibles/`: `UI_T_Collections_{Brooms,Conjurations,Gear,Generic,Plants,PointsOfInterest,Potions,Traits,Wands}.png`
- `icons/`: `UI_T_FG_IndexIconBorder.png`, `UI_T_PagesofAncientMagic.png`

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta atual (`12n` preservado).
2. Conferir SHA-256: `c965be28271676020c5034dc41f07a73ce087eecb79f1e822ee5e8553172087d`.
3. Extrair `server_1.20.3.0.0.12o.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json` e `server/data/overrides/`.
4. Iniciar via `start-server.ps1` e validar boot limpo.
5. Somente após servidor rodando + HTTP 200 e SHA-256 conferido: virar `manifest.json`, `latest.json` e Supabase com `launcher/manifest.v1.20.3.prepared.json`.
6. **Rollback imediato:** restaurar `12n` e `rollback/supabase_accio_settings_launcher_manifest.pre_12o.json` caso já tenha havido virada.

