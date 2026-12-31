# Pacote Cumulativo VPS — `1.20.1.0.0.11d` (`ArcaneMP v1.20.1` · `FW 46.0.0` · Hotfix boot `viccs-classes` `0a8027c`)

> **Status:** **PACOTE COMPILADO E AUDITADO — DEPLOY REMOTO PENDENTE (SEM ACESSO SSH/RDP À VPS NESTA MÁQUINA).**  
> **Base:** `main` local em **`0a8027c`** (cumulativo sobre `11a` Hub + `11b` fixes `logs/62` + `11c` Ciclo Escolar + **`0a8027c` hotfix boot `viccs-classes`**).  
> **Compatibilidade:** cliente e servidor permanecem em **`ArcaneMP 1.20.1` (`FW 46.0.0`)** — sem rebuild de cliente nem do Launcher desktop.

---

## 1. Artefatos e Hashes Verificados (`2026-12-28`)

| Artefato | Arquivos | Tamanho (bytes) | SHA-256 | Destino |
| --- | ---: | ---: | --- | --- |
| `.agent/vps/updates/1.20.1.0.0.11d/server_1.20.1.0.0.11d.zip` | `928` | `125.352.428` | `6cd34e805eb6afb125a4f1293d0fe56d92f52c10ceec2e0914c0c309ebcbf70f` | Pasta pai de `server/` na VPS |
| `server/ArcaneMPServer.exe` *(dentro do zip)* | `1` | `22.401.904` | `ca87f9f3b11ff5554535e6bff8e5af64065bc660900866234216971920319b83` | `server/ArcaneMPServer.exe` (`1.20.1`) |
| `.agent/vps/updates/1.20.1.0.0.11d/launcher/manifest.json` | `1` | `7.730` | `56dc0bb7b73c48101e0220dfb2b9b271694d94199f18f15d4e6cd96fb3aec4c2` | CDN `:27080/manifest.json` (se subindo de `1.20.0`) |

### Auditoria Automática Aprovada
- `BAD_CRC = None`, `BAD_SLASH = 0`, `LEAKED_SECRETS = []`, `TEST_LEAKS = []`
- `RESOURCE_COUNT = 43` (`30` `hmp-*` + `13` `viccs-*`, incluindo `viccs-classes`)
- `SRV_NO_EXPORTS_IMPORT = True` · `SRV_USES_IMPORTS_GET = True` (`Imports.get` + `Hmp.logger.create`)
- `CLI_USES_REAL_WEB_API = True` (`Web.createView`/`showView`/`focusView`/`hideView` + `Hmp.input.controls.acquire`)
- Suíte pré-commit (`0a8027c`): **`414/414` verde (`0` falhas)**

---

## 2. Delta sobre `1.20.1.0.0.11c` (`0a8027c`)

Apenas 2 arquivos de runtime atualizados:
- `server/resources/viccs-classes/server/main.js` (`Imports.get` + `Hmp.logger.create`)
- `server/resources/viccs-classes/client/main.js` (`Web.createView`/`showView`/`focusView`/`hideView` + `Hmp.input.controls.acquire` + `viccs:ui:menuState`)

*(Sem nova migration: `viccs-core:2` já aplicado no boot anterior; `viccs-classes:1` será aplicado automaticamente assim que subir.)*

---

## 3. Ordem de Deploy na VPS (`45.146.81.41`)

1. Pare `ArcaneMPServer.exe` e faça backup de `server/` atual para `server_backup_1.20.1.0.0.11c/`.
2. Extraia `server_1.20.1.0.0.11d.zip` na pasta pai de `server/` (nenhum segredo será tocado). *(Atalho rápido se a VPS já está em `11c`: pode substituir apenas os 2 arquivos `viccs-classes/server/main.js` e `viccs-classes/client/main.js`.)*
3. Apague `server/.packages/` e suba com `Start_Server_VPS_Turbo.bat`.
4. Confirme no log:
   - **`43/43` resources iniciados** (`0` falhas)
   - Migration **`viccs-classes:1`** aplicada sem erro e `Inicializado (6 matérias, 18 lições)`.

### Rollback
- Pare `ArcaneMPServer.exe`, restaure `server_backup_1.20.1.0.0.11c/`, apague `server/.packages/` e suba `Start_Server_VPS_Turbo.bat`.

