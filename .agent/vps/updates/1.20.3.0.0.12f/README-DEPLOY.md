# Pacote Cumulativo VPS — `1.20.3.0.0.12f` (`ArcaneMP v1.20.3` · `Framework-46.1.0` · Frentes A–F pré-Life Skill)

> **Status:** **COMMITADO (`4be145c`, `1d02275`), EMPACOTADO E AUDITADO LOCALMENTE — DEPLOY REMOTO NÃO EXECUTADO** *(esta máquina não possui SSH/WinRM/SCP/RDP configurado para `45.146.81.41`).*
> **Regra de ouro cumprida:** `manifest.json`, `latest.json` e Supabase `public.accio_settings.launcher_manifest` **continuam em `1.20.1` / `46.0.0` / `42` resources** (verificado ao vivo via Supabase MCP, `updated_at: 2026-12-29 16:54:48.523889+00`) e **não** devem ser virados antes de a VPS subir a `1.20.3.0.0.12f` e o pacote estar baixável com HTTP `200` + hash conferido.

---

## 1. Commits Locais (`main`)
- **`4be145c`** — `docs(cortex): sincronizar overview, arquitetura, stack, schema (86 tabelas) e memória` (`7` arquivos, `+107 / -55`)
- **`1d02275`** — `fix(servidor): dano flutuante, notificações IDV, desmaio seguro, XP Guia, drops diegéticos e equipáveis comprados` (`39` arquivos, `+7.173 / -90`)
- Base anterior em `origin/main`: **`0589490`**, **`eeaf5c1`**, **`b8cea12`**, **`fb07b9b`**.

---

## 2. Artefatos e Hashes (`2026-12-30`)

| Artefato | Entradas | Tamanho (bytes) | SHA-256 |
| --- | ---: | ---: | --- |
| `server_1.20.3.0.0.12f.zip` | `2.603` | `225.936.657` | `ef63345feee3969cde8ccfa30ccd41887415a23035b22e41f55680b6e304d9f1` |
| `dashboard_1.20.3.0.0.12f.zip` *(inalterado desde `12e`)* | `23` | `598.071` | `7d1c5f41ea4e8c9b133b1c3c83e72740a8c5d07c2f6efab5def74dbf5dfec33f` |
| `launcher/manifest.v1.20.3.prepared.json` | `1` | `7.995` | `0734d894cc2de5b99a1fbd826b400c738af2f1979723bc1ca0d9cde4ce433a44` |
| `arcanemp-client-1.20.3.zip` *(em `launcher/dist-assets/client/`)* | `257` | `363.806.157` | `33b0e302c15ab512a40eaeba3b1a76c2f76b7a80af429e7ffc4df8f835c5ea3b` |

### Auditoria (`ALL_12F_CHECKS_PASSED`)
- **`server_1.20.3.0.0.12f.zip`:** CRC OK (`null`), `bad_slash=0`, `leaks=[]`, `tests=[]`, `overrides=[]`, `missing_overlay=[]`, **`45` resources** (`30` `hmp-*` + `15` `viccs-*`), **`8` manifestos**, **`34` arquivos sobrepostos** (incl. gitignored aplicados: `hmp-ui/dist/{index.html,client.js,server.js}`, `hmp-progression/dist/server.js`, `hmp-inventory/dist/client.js`, além dos de `12e`: `viccs-locations.json`, `LOCAL_HMP_PATCHES.md`, `hmp-blips/dist/client.js`, `hmp-{progression,interact,doors}/package.json`).
- **Suítes pré-pacote:** **`584/584`** servidor (`69` arquivos, `13.40s`) + **`14/14`** painel (`0.42s`) + **`14/14`** Shared/Website/Launcher TS (`0.23s`) + **`sync-news-content --check` OK**.
- **QA somente leitura:** `2` bloqueadores reais encontrados e corrigidos antes do pacote (`reference <= 96 chars` em `viccs-collectibles` e `{ allowAllEmpty: true }` em `purgeUnsafeItems` + `persistPlayerGear`).
- **Screenshots headless (`1360x768` e `1920x1080`):** `damage-numbers`, `notifications`, `equipment-bought-robe`, `world-drops`.

---

## 3. Snapshot de Rollback Preservado
- `rollback/supabase_accio_settings_launcher_manifest.pre_12f.json` *(export real do Supabase `siwjyavftankitbdagzo`, `1.20.1` / `46.0.0` / `42` resources, `updated_at: 2026-12-29T16:54:48.523889+00`)*
- `rollback/latest.json.pre_12f`
- `rollback/manifest.json.pre_12f`
- `../1.20.3.0.0.12e/server_1.20.3.0.0.12e.zip` (`225.892.834 B`, `b4de151e7d1616d2eecdd892a0fe3c1da682d2464e74bc0b59a3a6204d69c691`)
- `../1.20.3.0.0.12e/dashboard_1.20.3.0.0.12e.zip` (`598.071 B`, `7d1c5f41ea4e8c9b133b1c3c83e72740a8c5d07c2f6efab5def74dbf5dfec33f`)

---

## 4. Deploy na VPS (`45.146.81.41`) + Virada na Janela
1. Parar `ArcaneMPServer.exe` e fazer backup de `C:\server\` (preservando `server.json`, `hmp-mysql.json`, `viccs-core.json`, `.env` e `C:\server\data\overrides\`).
2. Extrair `server_1.20.3.0.0.12f.zip` em `C:\` sobrescrevendo `C:\server\`.
3. Atualizar `C:\server\data\viccs-notifications.json` com o bloco `notifications` de `viccs-notifications.example.json` (`volume: 0.7`, `sounds.reward`).
4. Apagar `C:\server\.packages\` e iniciar via `C:\server\Start_Server_VPS_Turbo.bat`.
5. Confirmar no log da VPS:
   - `45/45` resources, `0` erros, `0` warnings `undeclared export`
   - Migration `v6` em `viccs-ui` (`system_prefs_json` em `viccs_hub_preferences`)
   - Migration `v3` em `viccs-spells` (`active_loadout_index`) e reativação automática das `18` lições em `viccs-classes` (se arquivadas)
   - `[native-adoption]` aceitando `WoundCleaning@HealthPotionStorage` e recusando `BroomDarkWizard1`
   - Painel `:27090/health` = `200`
6. **Somente após passo 5 verde:** confirmar HTTP `200` + SHA-256 em `:27080/client/arcanemp-client-1.20.3.zip`, virar `:27080/manifest.json`, `:27080/latest.json` e `public.accio_settings.launcher_manifest` no Supabase com `launcher/manifest.v1.20.3.prepared.json`.

### Ordem de Rollback
1. Restaurar `public.accio_settings.launcher_manifest` com `rollback/supabase_accio_settings_launcher_manifest.pre_12f.json` + `:27080/{manifest,latest}.json` com `rollback/*.pre_12f`.
2. Parar `ArcaneMPServer.exe` e restaurar `server_1.20.3.0.0.12e.zip` (ou backup pré-`12f`).
3. Apagar `C:\server\.packages\` e iniciar `Start_Server_VPS_Turbo.bat`.

