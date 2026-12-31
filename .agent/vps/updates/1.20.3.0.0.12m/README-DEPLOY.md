# Deploy — Pacote Cumulativo `1.20.3.0.0.12m` (AutoSeason Server-Authoritative, Relógio Don't Starve & Painel)

- **Commit:** `b837ee0cc485ad32e5da85e37b0b83f9ec186ae3` (`feat(calendar,hud,dashboard): AutoSeason server-authoritative, relogio Don't Starve e painel (1.20.3.0.0.12m)`)
- **Base:** `f7bd3a6` (`1.20.3.0.0.12l`)
- **Push:** `origin/main` sem `--force` (`f7bd3a6..b837ee0`).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`0.5.0` / `1.20.1` / Framework `46.0.0` / `42` recursos). Sem SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.
- **Arquitetura provada no binário `ArcaneMP 1.20.3`:** 100% server-authoritative (`World.setSeason`, `World.setDecor`, `World.setWeather`, `World.setDate`, `World.setTime`, `World.setTimeScale`). Nenhum mod cliente externo (e o CurseForge *IfOnly AutoSeason* é `All Rights Reserved`).

## Artefatos auditados (`ALL_12M_CHECKS_PASSED`)

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12m.zip` | `230.171.972` B (`2.711` entradas) | `3f974ad57e8852734eee41b75cad937b40fa460e14ede7556571c227eb5abad1` |
| `dashboard_1.20.3.0.0.12m.zip` | `545.803` B (`42` entradas, **sem `dist/` e sem `.env`**) | `ceb39b8076108b58f16125595011e7f124d23e52aeb26b17b29852b10522413e` |
| `launcher/manifest.v1.20.3.prepared.json` | `47` recursos (`serverVersion: 1.20.3.0.0.12m`) — **não virado** | — |

Auditoria estrita (ambos os zips): `bad_crc=None`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `missing=[]`, `dist_hits=[]`.
Patches `gitignored` incluídos: `LOCAL_HMP_PATCHES.md`, `hmp-ui`, `hmp-audio`, `hmp-progression`, `hmp-inventory`, `hmp-blips`.

## Rollback preservado (`pre_12m`)

- `rollback/supabase_accio_settings_launcher_manifest.pre_12m.json` (`serverVersion: 0.5.0`, `count: 42`)
- `rollback/manifest.json.pre_12m`
- `rollback/latest.json.pre_12m`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12l/server_1.20.3.0.0.12l.zip`

## Resumo por frente (`12m`)

- **Worker 1 — Calendário único (`viccs-core/server/calendarService.js`):** Season 1 `Dez 2000 → Fev 2001`, regra AutoSeason (`set–nov` outono + Halloween em outubro, `dez–fev` inverno + Natal em dezembro, `mar–mai` primavera, `jun–ago` verão), override hot-reload `5s` em `data/overrides/viccs-calendar.json`, persistência opcional em `hmp-worldstate` (`viccs_calendar` em 4 chaves compactas `< 256` chars), `crystalAllowed: false` sempre, evento `viccs:calendar:changed`, export `calendar` em `viccs-core`.
- **Worker 2 — Relógio Don't Starve + Config Sistema (`viccs-ui`):** `season-clock.{css,js}` (bordô/ouro, anel SVG de 4 estações, ponteiro giratório do dia, miolo dia/noite, ícone HL original de Natal/Halloween/AllSeasons, transição animada, tooltip completo sem truncamento), widget `#hud-season-clock` reposicionável no Editor de HUD, card **`Relógio de Estações`** em `system-settings.js` (`enabled`, `scale`, `opacity`), atalho **`Alt+E`** para exibir data/estação e forçar `viccs:calendar:refresh`.
- **Worker 3 — Integração sazonal (`viccs-lifeskills`, `viccs-builder`, `viccs-zones`):** rendimento/bonus raro sazonal em `gatherFromNode`, filtro `seasons`/`events` + `resolveSeasonalPrice` em `shops.js` (Cristais bloqueados), `getCurrentWorldHour`/`getCurrentSeasonContext` lendo `viccs-core.calendar` com fallback para `hmp-world`.
- **Worker 4 — Painel (`web_accio_adminDashboard`):** `calendarEngine.mjs` + `CalendarSection.tsx` (`/api/calendar`, `/reset`, `/history`, `/undo`, RBAC, zero `backdrop-filter`/emojis/truncamento, hot-reload `5s` sem restart).

## Passo a passo na janela de deploy (VPS)

1. Fazer backup das pastas do servidor e do dashboard (`12l`/`12k` preservados).
2. Conferir SHA-256 acima de `server_1.20.3.0.0.12m.zip` e `dashboard_1.20.3.0.0.12m.zip`.
3. **Servidor:** extrair `server_1.20.3.0.0.12m.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json` e `server/data/overrides/`.
4. **Dashboard (OBRIGATÓRIO):** extrair `dashboard_1.20.3.0.0.12m.zip` preservando `.env`, apagar `dist/` antigo, rodar **`npm ci && npm run build`** e reiniciar o serviço (`:27090`).
5. Iniciar via `start-server.ps1` e validar log de boot (`viccs-core`, `viccs-ui`, `viccs-lifeskills`, `viccs-builder`, zero warnings novos).
6. Somente **após** servidor rodando + pacote/runtime HTTP 200 e hash conferido: virar `manifest.json`, `latest.json` e Supabase `public.accio_settings.launcher_manifest` com `launcher/manifest.v1.20.3.prepared.json`.
7. **Rollback imediato:** restaurar `12l`, reiniciar servidor/painel e restaurar `rollback/supabase_accio_settings_launcher_manifest.pre_12m.json` se já tiver havido virada.

