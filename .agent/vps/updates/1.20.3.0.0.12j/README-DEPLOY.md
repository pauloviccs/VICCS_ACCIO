# Deploy — Pacote Cumulativo `1.20.3.0.0.12j` (Fixes Reteste Life Skill v1)

- **Commit:** `9091f3bb59608eaaccccbd74c87e8dd0b074551b` (`fix(lifeskills,ui,builder): corrigir blips, Livro, client estacao, toast/SFX, Wiggenweld e lojas (1.20.3.0.0.12j)`)
- **Base:** `6933aa6` (`1.20.3.0.0.12i`)
- **Push:** `origin/main` atualizado sem `--force` (`6933aa6..9091f3b`).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`1.20.1` / Framework `46.0.0` / `launcher 0.0.10.a`). Sem SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.

## Artefatos auditados (`ALL_12J_CHECKS_PASSED`)

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12j.zip` | `227.504.267` B (`2.671` entradas) | `8a907611acddb77b735444c893eda47ea96144e2ab0f17f1bab50893c4911e07` |
| `dashboard_1.20.3.0.0.12j.zip` | `513.231` B (`39` entradas, **sem `dist/` e sem `.env`**) | `4371c25d82c11c1f76087302662a2ffd03ea3d1dc17e8be09dc1896933aaa9bf` |
| `launcher/manifest.v1.20.3.prepared.json` | `47` recursos (`serverVersion: 1.20.3.0.0.12j`) — **não virado** | — |

Auditoria estrita em ambos os zips: `bad_crc=None`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `missing=[]`.
Todos os patches `gitignored` (`hmp-ui/dist/server.js`, `hmp-progression/dist/server.js`, `hmp-inventory/dist/client.js`, `hmp-blips/dist/client.js`, `server/resources/LOCAL_HMP_PATCHES.md`) preservados dentro de `server_1.20.3.0.0.12j.zip`.

## Rollback preservado

- `rollback/supabase_accio_settings_launcher_manifest.pre_12j.json`
- `rollback/manifest.json.pre_12j`
- `rollback/latest.json.pre_12j`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12i/server_1.20.3.0.0.12i.zip`

## Resumo das correções (`12j`)

1. **Frente A — Mapa & Blips:** `kind: 'marker'`, `areaId` e omissão de `fw://` em `hmp-blips` (`service.js`); `worldmap-bridge.js` mescla diretamente as **13** estações públicas (`alwaysVisible: true`) e os **12** nós (`requiresDiscovery: true`); `viccs-ui/client/main.js` agora propaga `discoveredNodeIds` ao Atlas.
2. **Frente B — Livro Ofícios:** `viccs-ui/server/service.js` preserva `lifeskillsView` e `statusText` na whitelist de `buildPlayerBookPayload`; `ui/book/app.js` e `lifeskills-tab.js` nunca silenciam erro/estado vazio e logam falhas de ícone.
3. **Frente C — Estação em jogo, Toast/SFX, Wiggenweld & Beacon `Alt+F`:** novo `viccs-lifeskills/client/main.js` abrindo a WebView `ui/station/index.html` e repassando `craft`/`close`/`result`; re-emissão de contadores após craft; listener `CustomEvent('lifeskill:station:result')`; `promptDistance: 320cm` + `radius: 350cm` + `beacon: true` + evento `viccs:worldInteraction:denied`; 10 listeners PT-BR (`reward`/`success`/`warning`) em `viccs-ui/server/main.js`; suporte completo (leitura, bônus, consumo e rollback) a `ls_wiggenweld_refined_t2`/`t3` no `inventory-grid-service.js`.
4. **Frente D — Manifestos & 3 lojas `viccs-builder`:** `viccs-items` declara `hmp-interact`; `viccs-lifeskills` declara `clientScripts`, `getDiscoveredNodeIds` e `hmp-blips`; `viccs-ui` declara `hmp-core`/`hmp-inventory`/`hmp-blips`/`viccs-items` (zero ciclos nos 47 resources); `viccs-builder` adia registro das 3 lojas (`diagon_spellbook_y1`, `diagon_school_robes`, `diagon_pewter_cauldron`) até `viccs-quests` subir, com flush de segurança em 15 s (sem mascarar erro real).
5. **Adendo — Ícones do Painel Itens:** `141/141` itens verificados HTTP 200 no proxy `/api/item-assets/...`; `ItemsSection.tsx` e `inventory/app.js` agora logam `console.warn` por item e mostram badge âmbar explícito se falhar. Hash de `dashboard_1.20.3.0.0.12h.zip` corrigido em `12h/README-DEPLOY.md`.

## Passo a passo OBRIGATÓRIO na janela de deploy (VPS)

> **ATENÇÃO — PAINEL ITENS (`dist/` antigo é a causa provável dos 141 ícones genéricos na VPS):**
> `dashboard_1.20.3.0.0.12j.zip` **não contém `dist/`**. Após extrair na VPS, é **obrigatório** apagar `dist/` antigo e rodar **`npm ci && npm run build`** antes de reiniciar o processo Node do painel!

1. Fazer backup das pastas do servidor e do dashboard (`12i` preservado para rollback).
2. Conferir os SHA-256 acima de `server_1.20.3.0.0.12j.zip` e `dashboard_1.20.3.0.0.12j.zip`.
3. **Servidor:** extrair `server_1.20.3.0.0.12j.zip` preservando `server/server.json` e `server/data/*.json` / `server/data/overrides/`.
4. **Dashboard (CRÍTICO):**
   - Extrair `dashboard_1.20.3.0.0.12j.zip` preservando o `.env` da VPS.
   - Remover `dist/` antigo (ex.: `Remove-Item -Recurse -Force dist` ou `rm -rf dist`).
   - Executar **`npm ci && npm run build`** com as variáveis `VITE_*` de produção da VPS.
   - Reiniciar o serviço Node do painel (`:27090`) e conferir no DevTools → `Network` que `GET /api/item-assets/viccs-ui/ui/assets/...` retorna **HTTP 200** (sem auth no reverse proxy para `/api/item-assets/`).
   - Confirmar que `ACCIO_SERVER_ROOT` no `.env` do painel aponta para a pasta `server` extraída acima.
5. **Boot do servidor:** iniciar via `start-server.ps1` e validar no log:
   - `0` warnings de `blip kind must be marker or circle`.
   - `0` warnings de `Importing from 'hmp-interact' without declaring dependency`.
   - `0` warnings de `Registering undeclared export 'getDiscoveredNodeIds'`.
   - `0` warnings de `unknown item 'diagon_spellbook_y1' / 'diagon_school_robes' / 'diagon_pewter_cauldron'`.
   - `viccs-lifeskills` pronto (`13` estações, `12` nós, `35` receitas).
6. Somente **após** servidor rodando e pacote/runtime HTTP 200 com SHA-256 conferido:
   - Exportar backup atual de `public.accio_settings.launcher_manifest` no Supabase.
   - Virar `manifest.json`, `latest.json` e `public.accio_settings.launcher_manifest` usando `launcher/manifest.v1.20.3.prepared.json` (`47` recursos).
7. **Rollback imediato:** restaurar `12i` na VPS, reiniciar servidor/painel e restaurar `rollback/supabase_accio_settings_launcher_manifest.pre_12j.json` se já tiver havido virada.

