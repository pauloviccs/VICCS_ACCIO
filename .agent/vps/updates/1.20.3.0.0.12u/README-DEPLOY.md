# Deploy — Pacote Cumulativo `1.20.3.0.0.12u` (Rework HUD Chronix-Accio, Sem F10, Barra XP, Mapa Medieval + Áreas + Blips, Build Icons Reais HL, Gringottes ESC & Launcher Upload/Download)

- **Commit:** `bfcf239b495f2f5d03c60948031d2fd6c2e0c1d9` (`feat(12u): Chronix-Accio HUD + XP bar, no F10, medieval zones map + paper blips, real builder HL icons, Gringottes ESC and launcher upload/download`)
- **Base:** `1b82857` (sobre `834a0fb` / `1.20.3.0.0.12t`)
- **Push:** `origin/main` fast-forward sem `--force` (`1b82857..bfcf239`, `VICCS_SKIP_WEBSITE_SUBTREE_HOOK=1`).
- **VPS ao vivo agora:** `http://45.146.81.41:27080/manifest.json` → `HTTP 200`, `7.975` B, sem BOM, servindo **`1.20.3.0.0.12t`**.
- **Supabase:** `public.accio_settings.launcher_manifest.resources.serverVersion` em `1.20.3.0.0.12o` (não virado; aguarda janela de deploy de `12u`, HTTP 200 e SHA-256 conferido).

## Artefatos auditados (`ALL_12U_CHECKS_PASSED`)

| Arquivo | Tamanho | Primeiros bytes | SHA-256 |
|---|---|---|---|
| `server_1.20.3.0.0.12u.zip` | `236.048.278` B (`2.813` entradas) | `PK` (ZIP válido) | `bfe95b90bb9bbb3dcaaa2bc09b02f41bfa73c8eabbb51b1e610d643a3d179d4a` |
| `launcher/manifest.v1.20.3.prepared.json` | `7.975` B | `7b 0a 20 20 22 73` (**ZERO BOM**) | — |

Auditoria estrita: `bad_crc=null`, `bad_slash=0`, `tests=[]`, `overrides=[]`, `envs=[]`, `leaks=[]`, `bom_json=[]`, `missing_in_zip=[]`, `mismatch=[]`, `updated_count=109`, `blips_count=12`, `hl_props_count=78`.
Arquivos **gitignored** incluídos e conferidos byte a byte: `hmp-inventory/dist/server.js`, `hmp-ui/dist/{index.html,client.js}`, `data/hmp-world.json`, `data/hmp-loot.json`, `data/viccs-zones.json`.

## Rollback preservado (`pre_12u`)

- `rollback/manifest.json.pre_12u_12t` (`1.20.3.0.0.12t`, sem BOM)
- `rollback/supabase_accio_settings_launcher_manifest.pre_12u.json`
- Pacote anterior: `.agent/vps/updates/1.20.3.0.0.12t/server_1.20.3.0.0.12t.zip`

## Resumo por frente (`12u`)

- **A — Remoção do F10 nativo:** `settingsKey: ""`, `native-settings-bypass` removido, `allowNativeMenuToggle: false` travado em client/server e `#hud-native-hint` removido da HUD.
- **B + E — HUD Chronix-Accio + Barra de XP:** minimapa circular (`border-radius: 50%`, clip e tiques de astrolábio), núcleo alado com brasão central (Vida/Fome à esquerda, Mana/Sede à direita), `#hud-action-bar` diegética efêmera, `#hud-xp-bar`/`#hud-xp-fill` dourada ligada ao badge `Nv. X` (`xpCurrent`/`xpNextLevel`/`xpPercent`), cluster direito compacto, 6 `data-hud-widget` intactos e `.hud-notify-anchor` da `12t` preservado.
- **C + D — Mapa Medieval + Áreas `viccs-zones` + Blips de papel:** `worldmap-bridge.js` projeta `viccs-zones.listZones()` (`polygon`/`circle`/`box`), bordas tracejadas carmim/ouro + `Cinzel` com progressive disclosure, legenda retrátil em pergaminho, rosa-dos-ventos SVG e **12 blips `256×256`** em tinta sobre papel (incluindo `bank`, `mail`, `lifeskill`, `nodes`).
- **F — Build Menu ícones reais HL:** `231 / 410` props (`56.3%`) mapeados para **78 PNGs 3D raw** copiados de `FModel` para `ui/assets/hl-props/` (`prop-icon-map.json` sem BOM), filtro dourado/bordô no fallback.
- **G — Download/Upload do Launcher:** botão `Baixar Launcher` no `website/` (`Hero` + `Navbar`) lendo `public.accio_settings.launcher_manifest.launcher`; aba `Launcher` no `web_accio_adminDashboard/` (`super_admin`) com SHA-256 local, upload direto via signed URL no bucket existente **`launcher-updates`**, bloqueio de `latest.json` e patch atômico preservando `resources`.
- **Piloto ESC — Cofre de Gringottes:** fechadura mecânica SVG de latão (GPU `transform`), saldo/conversão real (`Galeões`/`Sicles`/`Nuques`), extrato real de `hmp-banking`, tabela econômica em progressive disclosure e feedback PT-BR honesto para guichê físico.

## Passo a passo na janela de deploy (VPS)

1. Backup da pasta atual e do `manifest.json` (`1.20.3.0.0.12t`).
2. Conferir SHA-256: `bfe95b90bb9bbb3dcaaa2bc09b02f41bfa73c8eabbb51b1e610d643a3d179d4a`.
3. Extrair `server_1.20.3.0.0.12u.zip` preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-admin.json`, `server/data/viccs-characters.json` e `server/data/overrides/`. *(Deixe atualizar `hmp-inventory/dist/server.js`, `hmp-ui/dist/{index.html,client.js}`, `data/hmp-world.json`, `blips/*` e `hl-props/*`!)*
4. Copiar `launcher/manifest.v1.20.3.prepared.json` **sem BOM** (`7b 0a ...`) para `:27080/manifest.json`.
5. Iniciar via `start-server.ps1` e validar em jogo (`1360x768` e `1920x1080`).
6. *(Web/Painel)* Publicar build atualizado de `website/` e reiniciar `web_accio_adminDashboard/` com `VICCS_SUPABASE_URL` e `VICCS_SUPABASE_SERVICE_KEY`.
7. Somente após servidor online + HTTP 200 + SHA-256 conferido: virar `public.accio_settings.launcher_manifest.resources.serverVersion` no Supabase para `1.20.3.0.0.12u`.

