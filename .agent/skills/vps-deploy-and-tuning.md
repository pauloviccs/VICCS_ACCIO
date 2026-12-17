# Skill: Empacotamento VPS, Auto-Tuning & Manifesto (`server/` + `scripts/`)

## Quando Usar

Sempre que preparar um pacote cumulativo em `.agent/vps/updates/`, calibrar memória/CPU/MariaDB na VPS (`WIN-TVJFV24LUKT`), operar `Start_Server_VPS_Turbo.bat` / `Accio_Server_Manager.bat`, ou atualizar o servidor HTTP de manifesto (`scripts/manifest-server.mjs`).

---

## 1. Empacotamento Cumulativo (`.agent/vps/updates/<versao>/`)

1. **Nomenclatura:** seguir a versão atual do ArcaneMP + sufixo incremental (ex.: `1.82.2.0.0.8a`, `1.82.2.0.0.8b`, `1.82.2.0.0.8c`).
2. **Conteúdo Seguro do `server.zip` (raiz `server/`):**
   - **Pacote base com upgrade de engine (ex.: `1.82.2.0.0.8a`):** inclui binários (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll`) + `launcher/manifest.json` + `arcanemp-client-<versao>.zip`, além de scripts e resources.
   - **Pacote cumulativo de scripts/configs (ex.: `1.82.2.0.0.8b`, `1.82.2.0.0.8c`):** inclui scripts de inicialização (`runtime-tuning.ps1`, `start-server.ps1`, `server-manager.ps1`, `Accio_Server_Manager.bat`, `Start_Server_VPS_Turbo.bat`), `server.json`, `data/*.example.json` + configs públicos não-secretos (`viccs-ui.json`, `viccs-worldmaps.json`, `viccs-locations.json`, `viccs-inventory.json`, etc.) e todos os resources ativos em `resources/`.
   - **NUNCA incluir:** credenciais/segredos locais da VPS (`server/data/hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`, `viccs-admin-blips.json`), `node_modules/`, `test/`, `*.test.js`, `.agent/`, `.packages/`, `hl-world-atlas.json`, logs ou binários desnecessários em patches cumulativos sem troca de versão do ArcaneMP.
3. **Verificação Obrigatória Antes de Entregar:**
   - Executar todos os `*.test.js` (`node --test`), `node --check`, validação JSON de `server/data/*.json`, verificação PowerShell (`-CheckOnly`), checagem SHA-256 e 0 caminhos com `\` no `server.zip`.
   - Gerar `INSTRUCOES_DEPLOY_VPS_<versao>.md` com tamanho, SHA-256, mudanças e passo a passo.

---

## 2. Auto-Tuning de Hardware (`server/runtime-tuning.ps1`)

Calibrado para a VPS de produção (`WIN-TVJFV24LUKT`: **`4.424 MB` RAM**, **`3 vCPUs` AMD Ryzen 9 7900X @ 4.69 GHz**, Windows Server 2019, disco Red Hat VirtIO SCSI):

| Parâmetro | Função em `runtime-tuning.ps1` | Valor Aplicado (`4424 MB / 3 vCPUs`) |
| --- | --- | --- |
| Heap V8 (`NODE_OPTIONS`) | `Get-RecommendedRuntimeProfile` | `--max-old-space-size=2524 --max-semi-space-size=16` (reserva `1900 MB` para SO + MariaDB evitando swap VirtIO) |
| Threadpool Libuv | `UV_THREADPOOL_SIZE` | `6` (`cpus * 2`, faixa `[4..16]`) |
| Prioridade & Energia | `Set-AccioProcessPriorities` | `ArcaneMPServer.exe` -> `High`, `mysqld.exe` -> `AboveNormal`, plano **Alto Desempenho** |
| Rotação de Logs | `Rotate-ServerLogIfNeeded` | Rotaciona `hogwarts-mp.log` > `25 MB` para `hogwarts-mp.prev.log` antes do boot |
| MariaDB (`my.ini` via `[T]`) | `Optimize-MariaDbIni` | Backup `.viccs.bak` + `innodb_buffer_pool_size = 384M`, `innodb_flush_log_at_trx_commit = 2`, `skip-name-resolve = 1`, `thread_cache_size = 16`, `max_connections = 64` |

---

## 3. Fluxo de Deploy na VPS & Manifesto do Launcher

1. **No Servidor de Jogo (`server/`):**
   - Parar `ArcaneMPServer.exe`.
   - Extrair `server.zip` sobrescrevendo `server/`.
   - **Apagar `server/.packages/`** para forçar recompilação limpa dos `.fwpak` dos resources.
   - Na primeira vez ou após ajuste de banco, rodar `Accio_Server_Manager.bat` → opção **`[T]`** (otimizar `my.ini`) → opção **`[5]`** (reiniciar MariaDB).
   - Iniciar em produção com **`Start_Server_VPS_Turbo.bat`** (ou `start-server.ps1 -AutoRestart`).
2. **No Launcher / CDN (`launcher/` + `scripts/manifest-server.mjs`):**
   - Sempre que atualizar cliente runtime ou resources, rodar `npm run manifest` em `launcher/`, espelhar em `accio_settings.launcher_manifest` no Supabase e manter `scripts/manifest-server.mjs` ativo na porta `27080` (`scripts/ManifestTray.ps1`).

