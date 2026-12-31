# Deploy — Pacote Cumulativo `1.20.3.0.0.12k` (Rework Esc, Level Up, Anti-Flicker, Estações, Nós Procedurais & Ícones HL)

- **Commit:** `6e35c5fd3d548ccf99adb775fcb22a754695021c` (`feat(ui,lifeskills,dashboard): rework Esc sem avatar, levelup animado, anti-flicker, estacoes, procedurais e icones HL (1.20.3.0.0.12k)`)
- **Base:** `9091f3b` (`1.20.3.0.0.12j`)
- **Push:** `origin/main` atualizado sem `--force` (`9091f3b..6e35c5f`).
- **Estado ao vivo (VPS / Supabase):** **intocado** (`1.20.1` / Framework `46.0.0` / `launcher 0.0.10.a`). Sem SSH/WinRM/SCP/RDP configurado nesta máquina para `45.146.81.41`.

## Artefatos auditados (`ALL_12K_CHECKS_PASSED`)

| Arquivo | Tamanho | SHA-256 |
|---|---|---|
| `server_1.20.3.0.0.12k.zip` | `228.585.669` B (`2.690` entradas) | `9c3c8c8908e94fdedbdcd00dc7858c64a5e2195814495909abeb2522105c8cc5` |
| `dashboard_1.20.3.0.0.12k.zip` | `527.302` B (`41` entradas, **sem `dist/` e sem `.env`**) | `8567759d37a15cc4f83e832e64aa867e4291d763d1d1a98a4db83463d30101a1` |
| `launcher/manifest.v1.20.3.prepared.json` | `47` recursos (`serverVersion: 1.20.3.0.0.12k`) — **não virado** | — |

Auditoria estrita (ambos os zips): `bad_crc=None`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `missing=[]`.
Patches `gitignored` (`hmp-ui`, `hmp-progression`, `hmp-inventory`, `hmp-blips`, `LOCAL_HMP_PATCHES.md`) preservados.

## Rollback preservado

- `rollback/supabase_accio_settings_launcher_manifest.pre_12k.json`
- `rollback/manifest.json.pre_12k`
- `rollback/latest.json.pre_12k`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12j/server_1.20.3.0.0.12j.zip`

## Resumo das 7 Frentes (`12k`)

- **A — Esc sem preview 3D:** whitelist estrita `AVATAR_PAGE_IDS = new Set(['character'])` (fora do Livro permanece em Inventário/Equipamento 3D); `.book-layout.is-no-avatar` em `1fr`; `A/D/R` e legenda `A / D girar modelo` restritos; transição GPU (`bookPageEnter`) com `prefers-reduced-motion`.
- **B — Ofícios na lista do Esc:** `registerPageProvider` ganhou opção `hubDestination` (fonte única sem duplicação); `Ofícios & Artesanato` aparece no dropdown `#book-nav` e em `DESTINOS & SISTEMAS` (`#diamond-grid`).
- **C — Atalho de voz verdadeiro (`Mouse 4`):** `viccs-voice` (`viccs.voice.pttKey`) é a fonte única; `getKeybinds()` retorna `effective`; payload `viccs:voice:pttChanged` corrigido (`{ key, pttKey }`); `applyEffectiveKeybinds` atualiza `voiceConfig.pushToTalkKey` + `Voice.setPushToTalkKey(...)`; `formatKeyLabel` padronizado em Atalhos e HUD (`Mouse 4`).
- **D — Animação de Level Up:** camada dedicada `#hud-levelup-banner` (Personagem, Ofício, Aptidão), fila serializada sem sobrepor `+XP`, pulável por clique/`Esc`/`Enter`/`Espaço`, pulse em `.hud-level-badge`, arpejo WebAudio respeitando `enabled`/`sfxEnabled`/`volume` propagados de `viccs:ui:notifications:prefs`, zero `backdrop-filter`, zero emojis.
- **E — Flickering e sobreposição nas estações:** zero `innerHTML` em `ui/station/app.js`; reconciliação DOM in-place (`recipeCardMap`, `detailIngMap`, `qualityRefs`, `resultRefs`); `stRecipeIn` apenas na abertura inicial; `client/main.js` não re-executa `openStation` em refresh; contenção CSS completa (`auto-fit minmax(260px, 1fr)`, `line-clamp: 2`, `overflow-wrap: anywhere`, `tabular-nums`, `scrollbar-gutter: stable`).
- **F — Coordenadas editáveis + Nós procedurais:** novo `stationsEngine.mjs` + `StationsSection.tsx` no painel (`/api/stations*`, agrupado em **Hogwarts / Hogsmeade / Outros**, `X/Y/Z/mapId`, histórico/undo/RBAC, watcher 5s sem restart em `viccs-lifeskills-stations.json`). Novos `client/procedural-nodes.js` e `server/procedural-nodes.js` usando apenas APIs reais **`LevelObjects.near`/`describe` + `World.lineTrace`**, teto rígido **`24`** nós ativos, LRU eviction, `Alt+F`, zero radar global (`avgMs=0.2089` / `p99Ms=1.6059` em 1.000 ciclos).
- **G — Itens e ícones Life Skill:** **10 PNGs originais coloridos do FModel** + **7 PNGs gerados estilo HL `256×256`** (`ls_gen_pickaxe`, `ls_gen_axe`, `ls_gen_sickle`, `ls_gen_ingot`, `ls_gen_stone`, `ls_gen_plank`, `ls_gen_handle`); **6 IDs duplicados removidos** em `mining-blacksmithing.json`; **37 itens** e **68 refs** atualizados; zero brasão "H" ou silhueta branca de planta em itens/nós `ls_*`.

## Passo a passo na janela de deploy (VPS)

1. Fazer backup das pastas do servidor e do dashboard (`12j` preservado).
2. Conferir SHA-256 acima de `server_1.20.3.0.0.12k.zip` e `dashboard_1.20.3.0.0.12k.zip`.
3. **Servidor:** extrair `server_1.20.3.0.0.12k.zip` preservando `server/server.json` e `server/data/*.json` / `server/data/overrides/`.
4. **Dashboard (OBRIGATÓRIO):** extrair `dashboard_1.20.3.0.0.12k.zip` preservando `.env`, **apagar `dist/` antigo**, rodar **`npm ci && npm run build`** e reiniciar o serviço Node (`:27090`).
5. Iniciar o servidor via `start-server.ps1` e validar no log:
   - `viccs-lifeskills pronto (13 estações, 12 nós, 35 receitas, Alt+F, nós procedurais, Cristais proibidos).`
   - `0` warnings novos em `viccs-lifeskills`, `viccs-ui`, `viccs-items`, `viccs-builder`.
6. Somente **após** servidor rodando e pacote/runtime HTTP 200 com SHA-256 conferido: exportar backup atual de `public.accio_settings.launcher_manifest` no Supabase e virar `manifest.json`, `latest.json` e Supabase com `launcher/manifest.v1.20.3.prepared.json` (`47` recursos).
7. **Rollback imediato:** restaurar `12j` na VPS, reiniciar servidor/painel e restaurar `rollback/supabase_accio_settings_launcher_manifest.pre_12k.json` se já tiver havido virada.

