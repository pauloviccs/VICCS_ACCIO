# Pacote Cumulativo VPS — `1.20.3.0.0.12e` (`ArcaneMP v1.20.3` · `Framework-46.1.0` · Correções do Reteste `12d`)

> **Status:** **COMMITADO, PUSHADO, EMPACOTADO E AUDITADO LOCALMENTE — DEPLOY REMOTO NÃO EXECUTADO** *(esta máquina não possui SSH/WinRM/SCP/RDP configurado para `45.146.81.41`).*  
> **Regra de ouro cumprida:** `manifest.json`, `latest.json` e Supabase `public.accio_settings.launcher_manifest` **continuam em `1.20.1` / `46.0.0` / `42` resources** (verificado ao vivo via Supabase MCP!) e **não** devem ser virados antes de a VPS subir a `1.20.3.0.0.12e` e o pacote estar baixável com HTTP `200` + hash conferido.

---

## 1. Commit & Push (`origin/main`, sem `--force`)
- **`eeaf5c1`** — `fix(servidor): desmaio que resolve, conjuntos persistentes, glifo em todos os mobs e minigame gerenciável` (`31` arquivos, `+4.441 / -337`)
- Base anterior já em `origin/main`: **`b8cea12`**, **`fb07b9b`**, **`7325431`**.

---

## 2. Artefatos e Hashes (`2026-12-30`)

| Artefato | Entradas | Tamanho (bytes) | SHA-256 |
| --- | ---: | ---: | --- |
| `server_1.20.3.0.0.12e.zip` | `2.592` | `225.892.834` | `b4de151e7d1616d2eecdd892a0fe3c1da682d2464e74bc0b59a3a6204d69c691` |
| `dashboard_1.20.3.0.0.12e.zip` | `23` | `598.071` | `7d1c5f41ea4e8c9b133b1c3c83e72740a8c5d07c2f6efab5def74dbf5dfec33f` |
| `launcher/manifest.v1.20.3.prepared.json` | `1` | `7.995` | `0734d894cc2de5b99a1fbd826b400c738af2f1979723bc1ca0d9cde4ce433a44` |
| `arcanemp-client-1.20.3.zip` *(em `launcher/dist-assets/client/`)* | `257` | `363.806.157` | `33b0e302c15ab512a40eaeba3b1a76c2f76b7a80af429e7ffc4df8f835c5ea3b` |

### Auditoria (`ALL_12E_CHECKS_PASSED`)
- **`server_1.20.3.0.0.12e.zip`:** CRC OK, `bad_slash=0`, `leaks=[]`, `tests=[]`, `overrides=[]`, **`45` resources** (`30` `hmp-*` + `15` `viccs-*`), **`8` manifestos**, inclui gitignored necessários (`viccs-locations.json`, `LOCAL_HMP_PATCHES.md`, `hmp-blips/dist/client.js`, `hmp-{progression,interact,doors}/package.json`).
- **`dashboard_1.20.3.0.0.12e.zip`:** CRC OK, `bad_slash=0`, `leaks=[]`, `tests=[]`, `service_role_jwt=[]` (`dist/` com JWT `role: anon` apenas).
- **Suítes pré-pacote:** **`548/548`** servidor + **`14/14`** painel = **`562/562` verdes** (`0` falhas).
- **Benchmark CPU do glifo (`1000×30` mobs):** `avg=0.0166ms`, `p99=0.1001ms`, `max=0.4523ms`, `active=12/12`.

---

## 3. Snapshot de Rollback Preservado
- `rollback/supabase_accio_settings_launcher_manifest.pre_12e.json` *(export real do Supabase `siwjyavftankitbdagzo`, `1.20.1` / `46.0.0` / `42` resources, `updated_at: 2026-12-29T16:54:48.523889+00`)*
- `rollback/latest.json.pre_12e` (`1.231 B`, `6601061c47611500488c3de91e0031e66dc58011771925c0e8c9850e920bbf2c`)
- `rollback/manifest.json.pre_12e` (`7.730 B`, `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2`)
- `../1.20.3.0.0.12d/server_1.20.3.0.0.12d.zip` (`225.875.886 B`, `e110e288e549a7c5c3c436e1304c860cffe02d2dbe201ba1fba671abe33ba7a9`)
- `../1.20.3.0.0.12d/dashboard_1.20.3.0.0.12d.zip` (`598.071 B`, `7d1c5f41ea4e8c9b133b1c3c83e72740a8c5d07c2f6efab5def74dbf5dfec33f`)

---

## 4. Deploy na VPS (`45.146.81.41`) + Virada na Janela
1. Parar `ArcaneMPServer.exe` + fazer backup de `C:\server\` (e garantir `server.json`, `hmp-mysql.json`, `viccs-core.json`, `.env` e `C:\server\data\overrides\` intactos).
2. Extrair `server_1.20.3.0.0.12e.zip` em `C:\` sobrescrevendo `C:\server\`. *(Dashboard não teve alteração de código desde `12d`, mesmo SHA-256 `7d1c5f41…`.)*
3. Apagar `C:\server\.packages\` e iniciar via `C:\server\Start_Server_VPS_Turbo.bat`.
4. Confirmar no log da VPS:
   - `45/45` resources, `0` erros, `0` warnings `undeclared export`
   - Migration v3 em `viccs-spells` (`active_loadout_index`)
   - Reativação automática das `18` lições arquivadas em `viccs-classes` (caso `activeCount === 0 && totalCount > 0`)
   - `[native-adoption]` aceitando `WoundCleaning@HealthPotionStorage` e recusando `BroomDarkWizard1`
   - Painel `:27090/health` = `200`
5. **Somente após passo 4 verde:** confirmar HTTP `200` + SHA-256 em `:27080/client/arcanemp-client-1.20.3.zip`, virar `:27080/manifest.json`, `:27080/latest.json` e `public.accio_settings.launcher_manifest` no Supabase com `launcher/manifest.v1.20.3.prepared.json`.

### Ordem de Rollback
1. Restaurar `public.accio_settings.launcher_manifest` com `rollback/supabase_accio_settings_launcher_manifest.pre_12e.json` + `:27080/{manifest,latest}.json` com `rollback/*.pre_12e`.
2. Parar `ArcaneMPServer.exe` e restaurar `server_1.20.3.0.0.12d.zip` (ou backup `C:\server_backup_pre_1.20.3.0.0.12e\`).
3. Apagar `C:\server\.packages\` e iniciar `Start_Server_VPS_Turbo.bat`.

