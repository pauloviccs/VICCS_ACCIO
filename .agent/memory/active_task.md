# Tarefa Ativa — VICCS Accio HL Server

**Estado:** `SYNC 2026-12-30 — Fechamento do dia: Overview/README atualizados, working tree separado em commits isolados, suítes verdes (548 servidor + 14 painel + 14 shared/web/launcher TS) e push limpo em origin/main`

## Artefatos & Estado Atual

- **ArcaneMP local:** `v1.20.3` · `Framework-46.1.0` (`max-script-ms: 10000`, `max-script-heap-mb: 1024`, `max-script-workers: 64`).
- **ArcaneMP live (VPS/Supabase/manifest):** `1.20.1` · `46.0.0` · `42` resources (não virado até deploy remoto da `12e`).
- **Pacote VPS mais recente:** [server_1.20.3.0.0.12e.zip](../vps/updates/1.20.3.0.0.12e/server_1.20.3.0.0.12e.zip) (`2.592` entradas / `225.892.834` B / SHA-256 `b4de151e7d1616d2eecdd892a0fe3c1da682d2464e74bc0b59a3a6204d69c691`), dashboard `dashboard_1.20.3.0.0.12e.zip` (`598.071` B / `7d1c5f41…`), rollback `1.20.3.0.0.12d`.
- **Launcher `v0.0.10.a` (`0.0.10`) LIVE:** `launcher-updates/latest.json` e VPS `:27080` + Edge Function `submit-client-log` v2 (`ACTIVE`, `verify_jwt: true`, Vault `0.3.2`).
- **Painel da equipe (`web_accio_adminDashboard/`):** React 19 + Vite 6 + `node:http`, hot-reload `5s`, cache JWT SHA-256 `20s`, rate limit, CSP/HSTS, conflitos 3 vias, órfãos e `/api/server/*` restart programado.

## Entregas Consolidando no Fechamento (`2026-12-30`)

- Commits anteriores já em `origin/main`: `eeaf5c1` (reteste 12d), `b8cea12` (pós-deploy fb07b9b), `fb07b9b` (desmaio/PvP/painel hot-reload), `7325431`, `c6849f9` (progressão/collectibles/talents/dashboard), `30ea10f` (migração ArcaneMP 1.20.3).
- Commits isolados desta finalização:
  - Cargos escolares e profissões no `viccs-admin` (`F4`) + export `professions` em `viccs-classes` + catálogo `viccs-professions.example.json`
  - Recompensas de XP configuráveis em diálogos/quests (`viccs-builder`, `viccs-quests`, `viccs-xp.example.json`)
  - Brasão neutro de Hogwarts (`seals/hogwarts-crest.png`) para personagens `Sem Casa` (`viccs-ui`, `viccs-characters`) + formatação `worldmap` + `logs64-fixes.test.js`
  - Bump de versão do Launcher para `v0.0.10.a` / `0.0.10`
  - Atualização completa de `README.md`, `.agent/overview/PROJECT_STATUS.md` e contexto do Cortex

## Verificação (`2026-12-30`)

- **Servidor (`63` arquivos `*.test.js`):** **`548/548` verde** (`14.04s`).
- **Painel (`web_accio_adminDashboard`):** **`14/14` verde** (`3` suítes, `0.76s`).
- **Shared + Website + Launcher TS:** **`14/14` verde** (`0.38s`).
- **`scripts/sync-news-content.mjs --check`:** **OK (`7` arquivos)**.

## Próximos Passos

1. Subir `server_1.20.3.0.0.12e.zip` na VPS (`45.146.81.41`), validar `45/45` resources + `:27090/health` e só então virar manifest/latest/Supabase para `1.20.3` / `46.1.0`.
2. Reteste em jogo da `12e`: desmaio nos 3 caminhos, loadouts I–IV após relog, glifo em mobs nativos/procedurais e minigame do professor.
3. Ajuste opcional de UX no glifo de mob (`+130cm` acima da cabeça e `32–36px`).
