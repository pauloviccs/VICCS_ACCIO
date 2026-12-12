# Pacote Cumulativo VPS — `1.17.4.0.0.7o_specs_update` (Otimização de Hardware, Memória & Inicialização)

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, calibrada diretamente a partir do relatório físico real da VPS ([`WIN-TVJFV24LUKT.txt`](../../../server/.agent/logs/48%20-%20VPS%20SPECS/WIN-TVJFV24LUKT.txt)):
- **CPU detectada:** `AMD Ryzen 9 7900X` · `3` vCPUs (`~4.69 GHz`, AVX2/AVX-512/AES/SHA, `32 MB L3`)
- **Memória física total da VPS:** `4.424 MB` (`~4.32 GB` RAM)
- **SO & Disco:** `Windows Server 2019 Datacenter x64` (`Build 17763`), disco `64 GB Red Hat VirtIO SCSI`

Empacotamento verificado byte a byte em `server/` e `server.zip` (`698` arquivos de scripts de inicialização, `server.json`, `data/` e `resources/`, com `0` divergências SHA-256, `0` entradas com `\` e `0` segredos/logs/`*.test.js` incluídos).

- **Arquivo ZIP:** `server.zip` (`60.894.839` bytes)
- **SHA-256 (`server.zip`):** `89b085ec24c695f300473058d28ac922976d87c033713e9e157ff2c04e33f387`
- **Validação completa após todas as alterações:**
  - `start-server.ps1 -CheckOnly` & `server-manager.ps1 -CheckOnly`: aprovados (`exit=0`)
  - Simulação determinística do perfil `4424 MB / 3 vCPUs`: `--max-old-space-size=2524 --max-semi-space-size=16`, `UV_THREADPOOL_SIZE=6`, InnoDB Pool `384M`, MaxConn `64`
  - Suíte Node automatizada: `214 / 214` testes aprovados em `11` suítes (`0` falhas, `0` ignorados) + validação JSON completa

## Otimizações Aplicadas na `1.17.4.0.0.7o_specs_update`

1. **Módulo Central de Auto-Tuning — [`server/runtime-tuning.ps1`](../../../server/runtime-tuning.ps1):**
   - **Orçamento de Heap V8 calibrado para a RAM real (`NODE_OPTIONS`):** Em VPS de `4424 MB` (`<= 4800 MB`), reserva `1900 MB` de folga para Windows Server 2019 + MariaDB e libera **`2524 MB`** para `--max-old-space-size` + **`16 MB`** de `--max-semi-space-size` (evitando *swapping* lento em disco VirtIO e pausas longas de GC; escala automaticamente até `12.288 MB` se a VPS receber upgrade de RAM).
   - **Threadpool Assíncrono Libuv (`UV_THREADPOOL_SIZE`):** Sobe de `4` (padrão) para **`6`** (`cpus * 2` com limite seguro `[4..16]`), aproveitando ao máximo as `3` threads de `4.69 GHz` para leitura de `.fwpak`, arquivos e rede sem criar contenção de CPU.
   - **Prioridade de Processo & Plano de Energia:** Define prioridade **`High`** no `ArcaneMPServer.exe` logo após subir o processo, **`AboveNormal`** no `mysqld.exe` e ativa plano de energia **Alto Desempenho** (`powercfg`).
   - **Rotação automática de Log (`25 MB`):** Logs antigos acima de `25 MB` são rotacionados para `hogwarts-mp.prev.log` antes do boot, evitando gargalo de escrita em disco VirtIO.

2. **Iniciadores Otimizados & Novo Modo Turbo Unattended — [`start-server.ps1`](../../../server/start-server.ps1), [`server-manager.ps1`](../../../server/server-manager.ps1), [`Start_Server_VPS_Turbo.bat`](../../../server/Start_Server_VPS_Turbo.bat):**
   - **`Start_Server_VPS_Turbo.bat`:** Novo atalho direto para a VPS com `-AutoRestart` automático e aplicação imediata do tuning de memória, threadpool e prioridade `High`.
   - **`start-server.ps1`:** Suporta `-AutoRestart`, `-AutoTuneMysql`, `-NoHighPriority`, `-RestartDelaySeconds` e leitura confiável de `ExitCode` no PowerShell 5.1.
   - **`server-manager.ps1`:** Exibe no cabeçalho o perfil detectado (`vCPUs`, `RAM`, `V8 Heap`, `UV Pool`, `MySQL Pool`) e adiciona a opção **`[T]`** no menu para otimizar automaticamente o `C:\xampp\mysql\bin\my.ini` com backup (`.viccs.bak`) para `innodb_buffer_pool_size = 384M`, `innodb_flush_log_at_trx_commit = 2`, `skip-name-resolve = 1`, `thread_cache_size = 16` e `max_connections = 64`.

3. **Ajuste de Overrides de Runtime (`server/data/` & `viccs-ui`):**
   - [`server/data/viccs-ui.json`](../../../server/data/viccs-ui.json) & [`viccs-ui.example.json`](../../../server/data/viccs-ui.example.json): corrigido `worldMap.showNativeMapIcons: false` no override ativo da VPS (estava `true`!) e ajustados intervalos CEF/HUD (`hud.pollIntervalMs: 220`, `eye.syncIntervalMs: 500`) mantendo a mesma fluidez com menor consumo de CPU por jogador.
   - [`server/data/hmp-mysql.example.json`](../../../server/data/hmp-mysql.example.json): referência de pool atualizada para `connectionLimit: 12`.
   - Cumulativo integral com todas as correções da **`1.17.4.0.0.7n`** (Atlas 4K, Radar, Ícones Nano Banana HL, Beco Diagonal, Blips Admin, AvatarPreview 1:1 e animação configurável de NPCs).

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json` *(recomendado conferir manualmente `"connectionLimit": 12` sem perder sua senha)*
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Pastas `test/`, `tests/`, `node_modules/`, `.agent/`, `.packages/`, `*.test.js`, `hl-world-atlas.json`, logs e binários (`ArcaneMPServer.exe`, `libnode.dll`)

## Passos de Deploy na VPS

1. Pare o servidor `ArcaneMPServer.exe` na VPS.
2. Envie e extraia `server.zip` (`60.894.839` bytes, SHA-256 `89b085ec24c695f300473058d28ac922976d87c033713e9e157ff2c04e33f387`) sobrescrevendo os arquivos na pasta pai de `server/`.
3. Remova `server/.packages/` para regenerar os `.fwpak` atualizados.
4. Na primeira vez após atualizar, abra `Accio_Server_Manager.bat` e aperte **`T`** para calibrar o `C:\xampp\mysql\bin\my.ini` (`384M` InnoDB + `skip-name-resolve`) — depois reinicie o MySQL pela opção **`5`**.
5. Para rodar em produção contínua na VPS com auto-restart e prioridade máxima, use **`Start_Server_VPS_Turbo.bat`** (ou opção **`3`** no `Accio_Server_Manager.bat`).

