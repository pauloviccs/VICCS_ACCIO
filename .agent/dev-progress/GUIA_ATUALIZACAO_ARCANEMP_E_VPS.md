# Tutorial Completo: Como Atualizar o ArcaneMP (Servidor, Client ZIP, Manifesto e VPS)

> **Cenário deste guia:** Saiu uma nova versão do **ArcaneMP** (como a atualização atual para a **`1.62.1`**) e você precisa atualizar tudo manualmente para que **o seu Servidor Local**, **a VPS (`45.146.81.41`)**, **o Backup no Supabase** e **todos os jogadores via Accio RP Launcher** fiquem na mesma versão sem erros.

---

## 1. Entendendo o Fluxo em 30 Segundos

Pense no servidor e no jogo como uma **fechadura e uma chave**:
* Se o servidor (`ArcaneMPServer.exe`) estiver na versão nova e o PC do jogador ainda estiver com o cliente antigo (`ArcaneMPClient.dll`), o jogo bloqueia a entrada com erro de versão (**build mismatch**).
* Quem garante que todos os jogadores recebam os arquivos novos automaticamente é o **Accio RP Launcher (`v0.0.4.a`)**, olhando para o arquivo **`manifest.json`** (na VPS `:27080` e espelhado no **Supabase**).

```text
Você atualiza local (server/ + client/)
       │
       ▼
Gera o ZIP limpo: arcanemp-client-1.62.1.zip  ──►  Calcula SHA-256 do ZIP
       │
       ▼
Edita launcher/manifest.example.json  ──►  Roda: npm --prefix launcher run manifest
       │                                   (gera launcher/manifest.json com os hashes novos)
       ▼
Sobe para a VPS (45.146.81.41):
  ├── Pasta do Servidor (:27016) ──► Novos binários do ArcaneMPServer (SEM apagar server.json/data/)
  └── Pasta da CDN HTTP (:27080) ──► arcanemp-client-1.62.1.zip + manifest.json
       │
       ▼
Atualiza backup no Supabase (tabela accio_settings -> key = 'launcher_manifest')
       │
       ▼
Jogador abre o Accio RP Launcher ──► Detecta SHA-256 diferente ──► Baixa e extrai sozinho!
```

---

## 2. Mapa Exato dos Arquivos (O Que Trocar vs O Que NUNCA Apagar)

### A. Pasta `server/` (Local e na VPS)

| O que fazer | Arquivos / Pastas | Observação importante |
| :--- | :--- | :--- |
| ✅ **SUBSTITUIR** (binários novos do ArcaneMP Server) | `ArcaneMPServer.exe`<br>`crashpad_handler.exe`<br>`libnode.dll`<br>*(e qualquer DLL nova que vier no pacote oficial)* | Feche o servidor antes de substituir. |
| 🛡️ **NUNCA SOBRESCREVER** | `server.json`<br>`data/` (`hmp-mysql.json`, `viccs-*.json`, `hmp-*.json`)<br>`resources/viccs-*` (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`)<br>`Accio_Server_Manager.bat`, `server-manager.ps1`, `start-server.ps1` | Faça backup de `server.json` e `data/` antes! |
| ⚠️ **ATUALIZAR COM CUIDADO** | `resources/hmp-*` (os `30` módulos HMP Foundations) | Só atualize se o release do ArcaneMP trouxer atualização obrigatória de `hmp-*`. Lembre que os `hmp-*` do projeto já têm tradução PT-BR e rework visual CEF — se atualizar, faça merge para não perder as customizações. |

### B. Pasta `client/` (Seu PC de Referência → Vai Virar o `.zip`)

| O que fazer | Arquivos / Pastas | Observação importante |
| :--- | :--- | :--- |
| ✅ **SUBSTITUIR** (arquivos novos do ArcaneMP Client) | `ArcaneMPLauncher.exe`<br>`ArcaneMPClient.dll`<br>`FrameworkLoaderData.dll`<br>`libcef.dll`, `libnode.dll`, `cef_subprocess.exe`, `crashpad_handler.exe`, `MafiaHubUpdater.exe`<br>`discord_game_sdk.dll`, `dxcompiler.dll`, `d3dcompiler_47.dll`, `epic_sign_in.exe`, `fw_steam_api64.dll`<br>`hogwarts.patterns`, `hogwarts-gdk.patterns`<br>`icudtl.dat`, `resources.pak`, `chrome_100_percent.pak`, `chrome_200_percent.pak`, `chrome_elf.dll`, `v8_context_snapshot.bin`, `vk_swiftshader*`, `vulkan-1.dll`, `steam_appid.txt`<br>`files/paks/RemoteAvatar_P.pak`, `.ucas`, `.utoc`<br>`.mafiahub/build-manifest.json`, `.mafiahub/channel` | O Launcher valida obrigatoriamente por SHA-256 os **5 arquivos principais**:<br>1. `ArcaneMPLauncher.exe`<br>2. `ArcaneMPClient.dll`<br>3. `files/paks/RemoteAvatar_P.pak`<br>4. `files/paks/RemoteAvatar_P.ucas`<br>5. `files/paks/RemoteAvatar_P.utoc` |
| ❌ **NÃO COLOCAR NO `.zip`** | `ArcaneMP_launcher.json`<br>`cache/`<br>`.mafiahub/logs/`<br>`.mafiahub/updater/` | `ArcaneMP_launcher.json` guarda o caminho da pasta do jogo **do seu PC** (`game_path`). O Accio RP Launcher gera esse arquivo automaticamente no PC de cada jogador via [game_launcher.rs](file:///c:/Games/VICCS_Accio_HL_Server/launcher/src-tauri/src/game_launcher.rs). |

### C. Arquivos de Manifesto, CDN e Nuvem

| Onde | Arquivo / Registro | Função |
| :--- | :--- | :--- |
| **Repositório Local** | [launcher/manifest.example.json](file:///c:/Games/VICCS_Accio_HL_Server/launcher/manifest.example.json) | Modelo base lido pelo gerador (`arcanempVersion`, `frameworkVersion`, `archiveUrl`, `archiveSha256`). |
| **Repositório Local** | `launcher/dist-assets/client/arcanemp-client-1.62.1.zip` | O pacote ZIP do cliente (ignorado no `.gitignore`, enviado direto para a VPS). |
| **Repositório Local** | [launcher/manifest.json](file:///c:/Games/VICCS_Accio_HL_Server/launcher/manifest.json) | Gerado pelo script `npm --prefix launcher run manifest` com hashes e tamanhos reais. |
| **Repositório Local** | [scripts/migration_accio_rp.sql](file:///c:/Games/VICCS_Accio_HL_Server/scripts/migration_accio_rp.sql) *(opcional)* | Seed oficial de `launcher_manifest` para manter o repositório sincronizado. |
| **VPS (`45.146.81.41:27080`)** | `dist-assets/client/arcanemp-client-1.62.1.zip` + `manifest.json` | Servidos em HTTP pelo [scripts/manifest-server.mjs](file:///c:/Games/VICCS_Accio_HL_Server/scripts/manifest-server.mjs). |
| **Supabase (`ACCIO_Rp`)** | Tabela `public.accio_settings` → chave `launcher_manifest` | Espelho oficial na nuvem caso a porta `27080` esteja ocupada/inacessível. |

---

## 3. Passo a Passo Prático (Atualizando para `1.62.1`)

> **Dica:** Substitua `1.62.1` nos comandos abaixo caso o nome exato do build/release seja outro (ex.: `1.16.2` — confira no título/changelog do ArcaneMP ou no boot log do `ArcaneMPServer.exe`).

### Passo 1 — Fazer Backup Rápido Antes de Mexer
No PowerShell, na raiz `c:\Games\VICCS_Accio_HL_Server`:
```powershell
$bak = "backups_manuais\pre_arcanemp_1.62.1_$(Get-Date -Format 'yyyyMMdd_HHmm')"
New-Item -ItemType Directory -Force -Path "$bak\server", "$bak\client" | Out-Null
Copy-Item "server\server.json", "server\ArcaneMPServer.exe", "server\libnode.dll" "$bak\server\" -Force
Copy-Item "server\data" "$bak\server\data" -Recurse -Force
```

### Passo 2 — Atualizar o Servidor Local (`server/`) e Testar o Boot
1. Extraia os novos binários do **ArcaneMP Server (`1.62.1`)** para uma pasta temporária e copie **apenas os executáveis e DLLs** (`ArcaneMPServer.exe`, `crashpad_handler.exe`, `libnode.dll` e novos binários se houver) para `c:\Games\VICCS_Accio_HL_Server\server\`, sobrescrevendo os antigos.
2. **Não toque** em `server\server.json` nem em `server\data\`. Confira se `server\server.json` continua com `"port": 27016` e `"mods": ["1520949"]`.
3. Rode os testes unitários dos resources `viccs-*` e teste o boot local:
   ```powershell
   node --test server/resources/viccs-*/test/*.test.js
   ```
   Depois abra [server/Accio_Server_Manager.bat](file:///c:/Games/VICCS_Accio_HL_Server/server/Accio_Server_Manager.bat) → opção `[1]` e verifique:
   * Aparece `HogwartsMP Server successfully started`?
   * Todos os `35` resources carregaram sem erro?
   * **Anote a versão do Framework** que aparecer no console/log do servidor (ex.: `44.1.6` ou `44.1.7`) — você vai colocá-la em `frameworkVersion` no Passo 5.

### Passo 3 — Atualizar a Pasta `client/` Local e Validar Conexão
1. Atualize os arquivos do **ArcaneMP Client** dentro de `c:\Games\VICCS_Accio_HL_Server\client\`:
   * Se você baixou o pacote ZIP novo do ArcaneMP Client, extraia substituindo os arquivos em `client\`.
   * Ou, se você atualiza rodando o `client\ArcaneMPLauncher.exe` diretamente para ele baixar o update pelo `MafiaHubUpdater.exe`, aguarde terminar a atualização e feche o `ArcaneMPLauncher.exe`.
2. Confira que `client\files\paks\` contém os novos `RemoteAvatar_P.pak`, `RemoteAvatar_P.ucas` e `RemoteAvatar_P.utoc` (e qualquer `.pak` customizado seu, se houver).
3. **Teste rápido local:** Abra `client\ArcaneMPLauncher.exe` → **Play → Direct Connect → `127.0.0.1:27016`** e confirme que entra no seu servidor local atualizado sem erro de versão! Depois feche o jogo.

### Passo 4 — Criar o `.zip` Limpo do Cliente (`arcanemp-client-1.62.1.zip`)
O Accio RP Launcher espera que `ArcaneMPLauncher.exe` esteja na **raiz do ZIP** (como em `arcanemp-client-1.16.1.zip`), **sem** pastas temporárias (`cache/`, `.mafiahub/logs/`, `.mafiahub/updater/`) e **sem** `ArcaneMP_launcher.json`.

Rode este bloco pronto no PowerShell (na raiz `c:\Games\VICCS_Accio_HL_Server`):
```powershell
$ArcaneVersion = "1.62.1"
$StageDir = "$env:TEMP\accio_client_stage_$ArcaneVersion"
$OutZip = "c:\Games\VICCS_Accio_HL_Server\launcher\dist-assets\client\arcanemp-client-$ArcaneVersion.zip"

if (Test-Path $StageDir) { Remove-Item $StageDir -Recurse -Force }
if (Test-Path $OutZip) { Remove-Item $OutZip -Force }
New-Item -ItemType Directory -Force -Path $StageDir, (Split-Path $OutZip) | Out-Null

# Copia client/ excluindo cache, logs pessoais e ArcaneMP_launcher.json
robocopy "c:\Games\VICCS_Accio_HL_Server\client" $StageDir /E /XD cache logs updater .git /XF ArcaneMP_launcher.json .gitkeep | Out-Null

# Compacta direto da raiz de $StageDir para que ArcaneMPLauncher.exe fique na raiz do ZIP
Compress-Archive -Path "$StageDir\*" -DestinationPath $OutZip -CompressionLevel Optimal
Remove-Item $StageDir -Recurse -Force

# Imprime o tamanho e o SHA-256 exato do ZIP
$item = Get-Item $OutZip
$hash = (Get-FileHash $OutZip -Algorithm SHA256).Hash.ToLower()
Write-Host "ZIP gerado: $($item.FullName)" -ForegroundColor Green
Write-Host "Tamanho (bytes): $($item.Length)" -ForegroundColor Cyan
Write-Host "archiveSha256: $hash" -ForegroundColor Yellow
```
**Guarde o `archiveSha256`** que aparecer em amarelo no terminal!

### Passo 5 — Atualizar o Manifesto (`manifest.example.json` → `manifest.json`)
1. Abra [launcher/manifest.example.json](file:///c:/Games/VICCS_Accio_HL_Server/launcher/manifest.example.json) e atualize **somente os 4 campos** do bloco `"clientRuntime"`:
   ```json
   "clientRuntime": {
     "arcanempVersion": "1.62.1",
     "frameworkVersion": "44.1.6",
     "archiveUrl": "http://45.146.81.41:27080/client/arcanemp-client-1.62.1.zip",
     "archiveSha256": "COLE_AQUI_O_HASH_GERADO_NO_PASSO_4",
     "requiredFiles": [ ... ]
   }
   ```
   *(Ajuste `"frameworkVersion"` se ela tiver mudado nesta versão do ArcaneMP; o bloco `"requiredFiles"` será preenchido automaticamente pelo comando a seguir!)*
2. Rode o gerador automático de manifesto:
   ```powershell
   npm --prefix launcher run manifest
   ```
   O script [generate-manifest.mjs](file:///c:/Games/VICCS_Accio_HL_Server/launcher/scripts/generate-manifest.mjs) lê a sua pasta `client/` atualizada, recalcula o **SHA-256** e o **tamanho exato** de `ArcaneMPLauncher.exe`, `ArcaneMPClient.dll` e `files/paks/RemoteAvatar_P.*`, lê `server/server.json` + mods e grava o [launcher/manifest.json](file:///c:/Games/VICCS_Accio_HL_Server/launcher/manifest.json) final.
3. Abra [launcher/manifest.json](file:///c:/Games/VICCS_Accio_HL_Server/launcher/manifest.json) e confira rapidamente se:
   * `clientRuntime.arcanempVersion` é `"1.62.1"`
   * `clientRuntime.archiveUrl` é `"http://45.146.81.41:27080/client/arcanemp-client-1.62.1.zip"`
   * `clientRuntime.archiveSha256` bate com o hash do Passo 4
   * Os 5 itens de `clientRuntime.requiredFiles` estão com `sha256` preenchido (64 caracteres hex)
   * *(Opcional)* Copie os `requiredFiles` atualizados para `manifest.example.json` para manter ambos espelhados.

### Passo 6 — Subir Tudo para a VPS (`45.146.81.41`)

#### 6A. Atualizar o Servidor de Jogo na VPS (`:27016`)
1. Conecte na VPS (`45.146.81.41`, RDP/SSH) e **pare o servidor `ArcaneMPServer.exe`**.
2. Faça um backup da pasta `server/` da VPS (`server.json`, `data/` e o `.exe` anterior).
3. Copie da sua máquina para a pasta do servidor na VPS os **novos binários**:
   * `ArcaneMPServer.exe`
   * `crashpad_handler.exe`
   * `libnode.dll`
   * *(e eventuais novas DLLs do pacote ArcaneMP Server)*
4. **Confirme na VPS** que:
   * `server.json` continua preservado com `"mods": ["1520949"]` e a porta configurada (`27016`).
   * Caso ainda não tenha aplicado a entrega anterior na VPS, aproveite para subir os resources `viccs-characters` e `viccs-sorting` atualizados e rodar `viccs_accio_hogwartsmp_character_delete_sync_20261201.sql` no MariaDB da VPS.
5. Inicie novamente o `ArcaneMPServer.exe` na VPS e confirme `HogwartsMP Server successfully started` no log.

#### 6B. Subir o `.zip` do Client e o `manifest.json` para a CDN HTTP da VPS (`:27080`)
O servidor leve [scripts/manifest-server.mjs](file:///c:/Games/VICCS_Accio_HL_Server/scripts/manifest-server.mjs) (rodando na VPS na porta `27080`) serve direto do disco:
* `http://45.146.81.41:27080/manifest.json` ← arquivo `launcher/manifest.json`
* `http://45.146.81.41:27080/client/arcanemp-client-1.62.1.zip` ← arquivo `launcher/dist-assets/client/arcanemp-client-1.62.1.zip`

1. Copie para a pasta equivalente na VPS (por padrão `C:\launcher\dist-assets\client\` — ou o diretório configurado em `ACCIO_DIST_ASSETS_DIR`):
   * **`arcanemp-client-1.62.1.zip`**
2. Copie o novo **`manifest.json`** para a VPS (por padrão `C:\launcher\manifest.json` — ou `ACCIO_MANIFEST_FILE`).
3. *(Não precisa reiniciar o `manifest-server.mjs` se ele já estiver rodando, pois lê os arquivos do disco a cada requisição. Se não estiver rodando, inicie na VPS com `node scripts/manifest-server.mjs`.)*
4. **Teste no PowerShell do seu PC** se a VPS já está entregando os novos arquivos com HTTP 200:
   ```powershell
   Invoke-RestMethod "http://45.146.81.41:27080/health"
   (Invoke-RestMethod "http://45.146.81.41:27080/manifest.json").clientRuntime | Select-Object arcanempVersion, frameworkVersion, archiveUrl, archiveSha256
   Invoke-WebRequest -Method Head "http://45.146.81.41:27080/client/arcanemp-client-1.62.1.zip" | Select-Object StatusCode, @{N='Bytes';E={$_.Headers['Content-Length']}}
   ```

### Passo 7 — Atualizar o Backup no Supabase (`ACCIO_Rp`)
Como o Accio RP Launcher consulta a VPS e o Supabase em paralelo (usando o Supabase como fallback caso a porta `27080` esteja indisponível), atualize também `public.accio_settings`:

1. Copie **todo o conteúdo JSON** do seu [launcher/manifest.json](file:///c:/Games/VICCS_Accio_HL_Server/launcher/manifest.json) atualizado.
2. Abra o painel do projeto **ACCIO_Rp** (`siwjyavftankitbdagzo`) no Supabase → **SQL Editor**.
3. Execute o comando abaixo colando o JSON entre `$manifest$` e `$manifest$`:
   ```sql
   INSERT INTO public.accio_settings (key, value, updated_at)
   VALUES (
       'launcher_manifest',
       $manifest$
       -- COLE AQUI TODO O CONTEUDO DE launcher/manifest.json --
       $manifest$::jsonb,
       now()
   )
   ON CONFLICT (key) DO UPDATE
   SET value = EXCLUDED.value,
       updated_at = EXCLUDED.updated_at
   RETURNING
       key,
       updated_at,
       value->'launcher'->>'displayVersion' AS launcher_version,
       value->'clientRuntime'->>'arcanempVersion' AS arcanemp_version;
   ```
4. *(Boa prática)* Atualize também o seed no final de [scripts/migration_accio_rp.sql](file:///c:/Games/VICCS_Accio_HL_Server/scripts/migration_accio_rp.sql) e faça commit/push no Git.

---

## 4. Verificação Final (Como Testar Igual a um Jogador Real)

Antes de anunciar no Discord que a atualização `1.62.1` está no ar:

1. **Valide os endpoints públicos:**
   * `http://45.146.81.41:27080/manifest.json` mostra `"arcanempVersion": "1.62.1"`?
   * `HEAD http://45.146.81.41:27080/client/arcanemp-client-1.62.1.zip` retorna `200` com o tamanho exato em bytes?
   * O `SQL Editor` no Supabase retornou `arcanemp_version = 1.62.1`?
2. **Simule um jogador desatualizado (teste definitivo no Launcher):**
   * Feche o jogo, abra o **Accio RP Launcher** na aba **Mods & Resources** ou **Início**.
   * Em um PC com a versão `1.16.1` antiga (ou renomeando temporariamente `client/ArcaneMPClient.dll` em um teste), o Launcher deve acusar `outdated` / `missing` e trocar o botão para **Sincronizar & Preparar**.
   * Ao clicar em **Sincronizar & Preparar**, ele baixa `arcanemp-client-1.62.1.zip`, valida o SHA-256, extrai na pasta do cliente e libera **Jogar**.
   * Clique em **Jogar** conectado no servidor **Accio RP · Oficial** (`45.146.81.41:27016`) e confirme que entra no mundo normalmente.

---

## 5. Erros Comuns e Como Resolver na Hora

| Sintoma | Causa mais provável | Solução |
| :--- | :--- | :--- |
| **"SHA-256 divergente do pacote do cliente ArcaneMP"** no Launcher | O `archiveSha256` do `manifest.json` (VPS ou Supabase) não bate com o `.zip` hospedado em `/client/`. | Rode `(Get-FileHash <zip> -Algorithm SHA256).Hash.ToLower()`, corrija `archiveSha256`, gere `npm --prefix launcher run manifest` e suba o `manifest.json` novo na VPS + Supabase. |
| **Build mismatch / versão incompatível** ao entrar no servidor | Servidor na VPS foi atualizado para `1.62.1`, mas o jogador ainda está com `1.16.1` (ou vice-versa). | Verifique se **both** `ArcaneMPServer.exe` na VPS e `arcanemp-client-1.62.1.zip` no `/manifest.json` são exatamente da mesma versão. |
| **Launcher não oferece atualização para os jogadores** | Você atualizou o `manifest.json` só no seu PC, mas esqueceu de subir para a VPS ou atualizar `accio_settings` no Supabase (ou `requiredFiles` ficou com os hashes antigos). | Re-execute `npm --prefix launcher run manifest` (com os novos arquivos já em `client/`) e suba para VPS + Supabase. |
| **Jogo tenta abrir pasta errada do Hogwarts Legacy** | `ArcaneMP_launcher.json` do seu PC foi parar dentro do `.zip` e sobrescreveu o caminho de outros jogadores. | Gere o `.zip` novamente usando o script do **Passo 4** (que exclui `ArcaneMP_launcher.json`). |
| **Erro de UI antiga após atualizar** | Cache `.fwpak` antigo do cliente. | No Launcher, aba **Mods & Resources**, clique em **Limpar Cache .fwpak** com o jogo fechado. |

