# VICCS Accio RP — Servidor Base ArcaneMP (`server/`)

Estrutura base preparada para **ArcaneMP `1.20.1` local / `1.20.0` live (`Framework 46.0.0`)** + **HMP Foundations (`29` módulos `0.12.0` + `hmp-loot 0.13.0` + patch local `hmp-inventory`)** (`https://arcane.mp/hosting` e `https://docs.arcane.mp/`).

## O que está configurado neste servidor

- **Runtime Windows ArcaneMP `1.20.1` local / `1.20.0` live (`FW 46.0.0`):** (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll`) instalado em `server/`, e launcher base do jogador em `../client/ArcaneMPLauncher.exe` (além do **Accio RP Launcher `v0.0.9.a`** em `../launcher/`).
- **`server.json` (e `server.example.json`):** Porta `27016` (UDP + TCP), `maxplayers: 128`, masterlist token configurado, `"mods": ["1520949"]` (**Diagon Alley London & Knockturn Alley**) e `mod.autoRespawn: true`.
- **HMP Foundations + `13` Resources Autorais VICCS:** **`43` resources ativos** (`30` `hmp-*`: `29` em `0.12.0` incl. patch local documentado em `hmp-inventory` + `hmp-loot 0.13.0`; `13` módulos `viccs-core`, `viccs-ui`, `viccs-economy`, `viccs-needs`, `viccs-spells`, `viccs-characters`, `viccs-sorting`, `viccs-quests`, `viccs-classes`, `viccs-admin`, `viccs-zones`, `viccs-builder` e **`viccs-voice@0.1.0` server-authoritative `cast: true`** — `18` feitiços aprendidos), com **`65` arquivos JSON** em `server/data/` (incluindo `viccs-worldmaps.json`, `viccs-xp.json` e `viccs-professions.json`).
- **Iniciadores Otimizados para VPS & Memória (`runtime-tuning.ps1`):**
  - Detectam CPU e RAM físicas automaticamente (`Get-VpsHardwareSpecs` / `Get-RecommendedRuntimeProfile` em [`runtime-tuning.ps1`](runtime-tuning.ps1)).
  - Para VPS de **`4.424 MB` RAM / `3 vCPUs`** (Ryzen 9 7900X): configura `NODE_OPTIONS=--max-old-space-size=2524 --max-semi-space-size=16`, `UV_THREADPOOL_SIZE=6`, prioridade **`High`** em `ArcaneMPServer.exe`, **`AboveNormal`** em `mysqld.exe`, plano de energia **Alto Desempenho**, rotação de log acima de `25 MB` e ajuste **`[T]`** de `my.ini` no MariaDB (`innodb_buffer_pool_size = 384M`, `skip-name-resolve = 1`).
- **Banco de Dados (`hogwartsmp`):** Credenciais em `data/hmp-mysql.json` (`127.0.0.1:3306`) + referência `connectionLimit: 12` em `data/hmp-mysql.example.json`. Dumps SQL disponíveis em `server/.agent/banco-de-dados/`.

---

## Como iniciar no dia a dia e na VPS

### Modo Produção / VPS Turbo (recomendado)
1. Garanta que o **MariaDB/MySQL** está ativo (porta `3306`).
2. Na primeira vez na VPS, abra **`Accio_Server_Manager.bat`** e pressione **`[T]`** para calibrar o `C:\xampp\mysql\bin\my.ini` (com backup automático `.viccs.bak`) e depois reinicie o MySQL pela opção **`[5]`**.
3. Dê duplo clique em **`Start_Server_VPS_Turbo.bat`** (ou execute `powershell -File start-server.ps1 -AutoRestart`), que aplica o tuning de memória, threadpool, prioridade `High` e reinício automático em produção.

### Modo Gerenciador Interativo (Local / Staff)
1. Execute **`Accio_Server_Manager.bat`**:
   - **`[1]` Iniciar Servidor (Modo Padrão)**
   - **`[2]` Iniciar Servidor com SUPER ADMIN** (`/admin Bootstrap Secret`)
   - **`[3]` Iniciar com Auto-Restart (Modo Vigia VPS)**
   - **`[T]` Otimizar MariaDB & Energia VPS**
2. Aguarde `HogwartsMP Server successfully started` no terminal e conecte via `client/ArcaneMPLauncher.exe` ou Direct Connect.

---

## Testes Automatizados

```powershell
Get-ChildItem -Path "resources" -Recurse -Filter "*.test.js" | ForEach-Object { node --test $_.FullName }
```
*(Última validação `2026-12-29`: **`431/431` testes aprovados** no working tree / **`428/428` isolado em `e3adf04`**, `41` arquivos `*.test.js`, `0` falhas.)*
