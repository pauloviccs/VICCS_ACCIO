# Pacote Cumulativo VPS — `1.20.3.0.0.12d` (`ArcaneMP v1.20.3` · `Framework-46.1.0` · Correções Pós-Deploy `fb07b9b`)

> **Status:** **COMMITADO, PUSHADO, EMPACOTADO E AUDITADO LOCALMENTE — DEPLOY REMOTO NÃO EXECUTADO** *(esta máquina não possui SSH/WinRM/SCP/RDP configurado para `45.146.81.41`).*  
> **Regra respeitada:** `manifest.json`, `latest.json` e Supabase `public.accio_settings.launcher_manifest` **não** foram virados antes de o servidor na VPS subir a `1.20.3.0.0.12d` e o pacote estar baixável com HTTP `200` + hash conferido.

---

## 1. Commits no `origin/main` (`7325431..b8cea12`, sem `--force`)
- **`fb07b9b`** — `feat(servidor): desmaio, PvP global, painel com hot-reload e correções de integridade`
- **`b8cea12`** — `fix(servidor): correções pós-deploy de minigame, talentos, atalhos, loadouts, PvP e indicador de mob`

---

## 2. Artefatos e Hashes (`2026-12-30`)

| Artefato | Entradas | Tamanho (bytes) | SHA-256 |
| --- | ---: | ---: | --- |
| `server_1.20.3.0.0.12d.zip` | `2.591` | `225.875.886` | `e110e288e549a7c5c3c436e1304c860cffe02d2dbe201ba1fba671abe33ba7a9` |
| `dashboard_1.20.3.0.0.12d.zip` | `23` | `598.071` | `7d1c5f41ea4e8c9b133b1c3c83e72740a8c5d07c2f6efab5def74dbf5dfec33f` |
| `launcher/manifest.v1.20.3.prepared.json` | `1` | `7.995` | `0734d894cc2de5b99a1fbd826b400c738af2f1979723bc1ca0d9cde4ce433a44` |
| `arcanemp-client-1.20.3.zip` *(em `launcher/dist-assets/client/`)* | `257` | `363.806.157` | `33b0e302c15ab512a40eaeba3b1a76c2f76b7a80af429e7ffc4df8f835c5ea3b` |

### Auditoria Automática (`ALL_12D_CHECKS_PASSED`)
- **`server_1.20.3.0.0.12d.zip`:** `bad_crc=None`, `bad_slash=0`, `leaks=[]`, `tests=[]`, `overrides=[]`, **`45` resources** (`30` `hmp-*` + `15` `viccs-*`), **`8` manifestos**, inclui gitignored necessários (`viccs-locations.json`, `LOCAL_HMP_PATCHES.md`, `hmp-blips/dist/client.js`, `hmp-{progression,interact,doors}/package.json`).
- **`dashboard_1.20.3.0.0.12d.zip`:** `bad_crc=None`, `bad_slash=0`, `leaks=[]`, `tests=[]`, `service_role_jwt=[]` (JWT em `dist/` confirmado `role: anon`).
- **Suítes:** **`527/527`** servidor + **`14/14`** painel = **`541/541` verdes**, `npm run build` OK, QA somente leitura **`APROVADO`**.

---

## 3. Snapshot de Rollback Preservado
| Item | Tamanho (bytes) | SHA-256 |
| --- | ---: | --- |
| `rollback/latest.json.pre_12d` | `1.231` | `6601061c47611500488c3de91e0031e66dc58011771925c0e8c9850e920bbf2c` |
| `rollback/manifest.json.pre_12d` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` |
| `../1.20.3.0.0.12c/server_1.20.3.0.0.12c.zip` | `225.864.323` | `f2f19ab491c3c4b8b19a94077dcae576524b6bca07297b2a55a9aee5c49d81e3` |
| `../1.20.3.0.0.12c/dashboard_1.20.3.0.0.12c.zip` | `597.744` | `7c8d8ce3ed71ba39305365baf80d321fcd99551b77a4aa07da3c2315341d8f41` |

*Antes de alterar o Supabase na VPS:* exporte `SELECT * FROM public.accio_settings WHERE key = 'launcher_manifest';` para backup local.

---

## 4. Sequência de Deploy na VPS (`45.146.81.41`) + Virada na Janela
1. Faça backup de `C:\server\`, `C:\web_accio_adminDashboard\.env`, `:27080/manifest.json`, `:27080/latest.json` e `public.accio_settings.launcher_manifest`.
2. Pare `ArcaneMPServer.exe` e o painel `:27090`.
3. Extraia `server_1.20.3.0.0.12d.zip` em `C:\` (preserva `server.json`, segredos e `C:\server\data\overrides\`).
4. Extraia `dashboard_1.20.3.0.0.12d.zip` em `C:\` (preserva `.env`).
5. Apague `C:\server\.packages\` e inicie com `C:\server\Start_Server_VPS_Turbo.bat` + painel `:27090`.
6. Confirme no log da VPS:
   - `45/45` resources, `0` erros, `0` warnings `undeclared export`
   - `viccs-core` sem `mobHealthState.stop is not a function` no restart/stop
   - `[downedService] Pvp.configure aplicado: {"who":"everyone","defeat":"kneel","kneelHp":1,"kneelSeconds":0}` (e **não** sobrescrito por `viccs-zones`)
   - Painel `:27090/health` = `200`, `0` falsos conflitos (se restar conflito nos `.dashboard/*.meta.json` da VPS, inspecione quais overrides reais divergem do default novo).
7. **Somente após passo 6 verde:** confirme HTTP `200` + SHA-256 em `:27080/client/arcanemp-client-1.20.3.zip`, vire `:27080/manifest.json` e Supabase `public.accio_settings.launcher_manifest` com `launcher/manifest.v1.20.3.prepared.json`.

### Ordem de Rollback
1. Reverter `:27080/manifest.json`, `latest.json` e `public.accio_settings.launcher_manifest` para os backups `pre_12d`.
2. Parar `ArcaneMPServer.exe` e restaurar `server_1.20.3.0.0.12c.zip` (ou `C:\server_backup_pre_1.20.3.0.0.12d\`).
3. Parar painel `:27090` e restaurar `dashboard_1.20.3.0.0.12c.zip`.
4. Apagar `C:\server\.packages\` e reiniciar `Start_Server_VPS_Turbo.bat`.

