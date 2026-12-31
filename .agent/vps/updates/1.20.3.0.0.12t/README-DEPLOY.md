# Deploy — Pacote Cumulativo `1.20.3.0.0.12t` (Spawn Overland/Hogsmeade, VFX na Varinha, Drops Atômicos, Inventário no Painel, Notificações à Esquerda & Blindagem Transfiguração)

- **Commit:** `834a0fb96a088f7c4bd2678f8d0eb77d8a8d07a2` (`fix(12t): creator Overland spawn, wand-tip VFX, atomic drops, inventory manifest, left notifications and Transformation guard`)
- **Base:** `097af9f` (`1.20.3.0.0.12s`)
- **Push:** `origin/main` fast-forward sem `--force` (`097af9f..834a0fb`, `VICCS_SKIP_WEBSITE_SUBTREE_HOOK=1`).
- **Supabase:** não virado (aguarda janela de deploy na VPS, servidor rodando, HTTP 200 e SHA-256 conferido).
- **VPS probe atual (`http://45.146.81.41:27080/manifest.json`):** timeout em 8s (sem SSH configurado neste workspace).

## Artefatos auditados (`ALL_12T_CHECKS_PASSED`)

| Arquivo | Tamanho | Primeiros bytes | SHA-256 |
|---|---|---|---|
| `server_1.20.3.0.0.12t.zip` | `231.887.652` B (`2.728` entradas) | `PK` (ZIP válido) | `c89f7f2b45950f77eebd40fcaae6dd2828f1fb0383d6ef29080c0b0f4c6181aa` |
| `launcher/manifest.v1.20.3.prepared.json` | `7.975` B | `7b 0a 20 20 22 73` (**ZERO BOM**) | — |

Auditoria estrita: `bad_crc=null`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `bom_json=[]`, `missing_in_zip=[]`, `mismatch=[]`, `updated_count=19`.
Arquivos **gitignored** incluídos e conferidos byte a byte: `hmp-inventory/dist/server.js`, `hmp-ui/dist/{index.html,client.js}`, `data/hmp-world.json`, `data/hmp-loot.json`, `data/viccs-zones.json`.

## Rollback preservado (`pre_12t`)

- `rollback/manifest.json.pre_12t_12s` (`1.20.3.0.0.12s`, sem BOM)
- `rollback/supabase_accio_settings_launcher_manifest.pre_12t.json`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12s/server_1.20.3.0.0.12s.zip`

## Resumo por frente (`12t`)

- **A — Spawn criador + aba no dashboard sem segredo:** `viccs-characters` agora usa `Overland` / `RegionNameHogsmeade` (`587189.69, -632313.69, -74909.13`, `yaw: 105.66`, `virtualWorld: 0`, câmera de referência) e expõe `balance.manifest.json` gravando em `viccs-characters-balance.json` (fora da denylist, zero segredos, hot-reload apenas em `creatorBackdrop`).
- **B — VFX calibrado na varinha + badge `FOCO FLUTUANTE`:** `gather-vfx.js` usa vetor `right` (`selection`: `fwd 26, right 26, z 74`; `channel`: `fwd 56, right 22, z 106`, sem APIs inventadas) e `gather-focus.css` desce `.viccs-gf-badge` para `top: 130px` (+12 px abaixo do ícone orbital).
- **C — Drop atômico coletável por qualquer jogador:** botão `Largar` (`#ins-btn-drop`) com seletor de stack (`- / qty / + / Tudo`), bloqueio Seguro/equipado PT-BR, remoção antes de `worldDropService.registerDrop`, estorno automático se falhar, pickup atômico `[F]` (`<= 4,5 m`, lock `inFlightPickups`, sem colidir com `Alt+F`, mantém drop se cheio + aviso PT-BR).
- **D — Peso e grade da mochila no dashboard:** `viccs-ui/config/balance.manifest.json` (`overrideFile: "viccs-inventory.json"`, 10 campos PT-BR) + `reloadConfig()` + watcher hot-reload.
- **E — Notificações de volta à esquerda:** `#toasts` em `hmp-ui/dist/index.html` revertido para `top-left` (`24px`, `translate3d(0,0,0)`, entrada esquerda → direita `translate3d(-32px,0,0)`) e `.hud-notify-anchor` alinhado 1:1.
- **F — Blindagem `Transformation` fantasma + telemetria:** `[cast-diag]` com throttle (server/client), supressão pós-loadout (`700ms`), durante coleta (`gathering_active` para `Transformation`), eco nativo duplicado (`< 450ms`) e remoção do fallback perigoso `Number(data.slot) - 1` quando `diamondSlot === -1`.

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta atual e do `manifest.json`.
2. Conferir SHA-256: `c89f7f2b45950f77eebd40fcaae6dd2828f1fb0383d6ef29080c0b0f4c6181aa`.
3. Extrair `server_1.20.3.0.0.12t.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json`, `server/data/viccs-characters.json` e `server/data/overrides/`. *(Deixe atualizar `hmp-inventory/dist/server.js`, `hmp-ui/dist/{index.html,client.js}` e `server/data/hmp-world.json`!)*
4. Copiar `launcher/manifest.v1.20.3.prepared.json` **sem BOM** (`7b 0a ...`) para `:27080/manifest.json`.
5. Iniciar via `start-server.ps1` e validar em jogo (`1360x768` e `1920x1080`).
6. Somente após servidor online + HTTP 200 + SHA-256 conferido: virar `public.accio_settings.launcher_manifest` no Supabase para `1.20.3.0.0.12t`.

