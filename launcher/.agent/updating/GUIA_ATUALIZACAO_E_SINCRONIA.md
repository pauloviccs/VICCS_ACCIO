# Guia Prático de Atualização e Sincronia — Accio RP Launcher, Servidor & ArcaneMP

Este guia explica **em linguagem simples e passo a passo** como manter o **Accio RP Launcher (`launcher/`)** sempre atualizado e 100% sincronizado com o **servidor (`server/`)**, com os **mods do CurseForge**, com os **resources (`viccs-*` / `hmp-*`)** e com novas versões do **ArcaneMP (`client/` e `server/`)**.

> [!TIP]
> **Regra de ouro:** Pense no `manifest.json` (publicado no **Supabase** e/ou na **VPS**) como o **"cardápio oficial"** do servidor. Sempre que algo mudar no servidor, no ArcaneMP ou nos mods, você atualiza esse cardápio uma vez e **todos os jogadores** recebem a verificação automática ao abrir o Launcher.

---

## 1. Como a sincronia funciona (visão em 30 segundos)

Quando o jogador abre o **Accio RP Launcher**, acontecem 4 checagens automáticas antes de liberar o botão **Jogar**:

```text
[1] Launcher consulta o Manifesto Oficial
       ├─ 1º tenta: http://45.146.81.41:27080/manifest.json  (VPS, se porta 27080 ativa)
       └─ Fallback automático: Supabase → tabela public.accio_settings (key = 'launcher_manifest')

[2] Launcher compara versões e hashes (SHA-256) no PC do jogador
       ├─ launcher/           → versão instalada (ex: 0.0.2.a) vs Manifesto (VPS / Supabase)
       ├─ client/             → ArcaneMPLauncher.exe, ArcaneMPClient.dll, files/paks/RemoteAvatar_P.*
       ├─ Mods CurseForge     → Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>\ + library.json
       └─ Custom .pak (se houver) → client\files\paks\<arquivo>

[3] Servidor (45.146.81.41:27016) valida na conexão do jogo
       ├─ Scripts/WebViews (30 hmp-* + 5 viccs-*) → baixados pelo próprio ArcaneMP ao entrar
       └─ Mods obrigatórios → definidos em server.json ("mod.curseforge.mods": ["1520949"])

[4] Tudo verde e online?
       └─ Botões (Entrar com Discord, Sincronizar, Atualizar, Jogar) são liberados.
```

### Entenda onde fica cada peça importante

| Peça | Onde fica | Quem atualiza no PC do jogador |
| :--- | :--- | :--- |
| **Cardápio oficial (Manifesto)** | `launcher/manifest.json` + Supabase (`accio_settings.launcher_manifest`) | Baixado automaticamente ao abrir o Launcher |
| **Código e instalador do Launcher** | `launcher/` (`src/`, `src-tauri/`) | Botão **Atualizar** (baixa instalador direto da VPS `http://45.146.81.41:27080/launcher/...`) |
| **Runtime do cliente ArcaneMP** | `client/` (`ArcaneMPLauncher.exe`, `ArcaneMPClient.dll`, `files/paks/*`) | Botão **Sincronizar & Preparar** (via `clientRuntime.archiveUrl`) |
| **Mods do CurseForge** | `Documents\Hogwarts Legacy\Mods\87986\` + `library.json` | Botão **Sincronizar & Preparar** (via `curseforgeMods`) |
| **Servidor & Scripts/UIs** | `server/` (`ArcaneMPServer.exe`, `server.json`, `resources/*`) | Na VPS manualmente; scripts vão pela rede do ArcaneMP ao entrar |

---

## 2. Qual cenário é o seu? (Consulta Rápida)

Use esta tabela para saber exatamente o que fazer sem precisar adivinhar:

| O que mudou? | O que você precisa fazer |
| :--- | :--- |
| **A. Só mexi em scripts/UIs** (`viccs-*` ou `hmp-*`) sem trocar versão do ArcaneMP nem mods | 1. Subir os resources na VPS e reiniciar o servidor.<br>2. *(Se criou/renomeou resource ou subiu versão do servidor)*: rodar `npm run manifest` e publicar no Supabase. |
| **B. Adicionei ou troquei um mod do CurseForge** (ex.: Beco Diagonal `#1520949`) | 1. Atualizar `server/server.json` (local + VPS) com array de **strings**.<br>2. Instalar o mod no seu PC de referência.<br>3. Rodar `npm run manifest` em `launcher/` e ajustar `curseforgeMods`.<br>4. Publicar `launcher/manifest.json` no Supabase (e VPS se porta `27080` ativa). |
| **C. Saiu atualização do ArcaneMP** (`ArcaneMPServer.exe`, `ArcaneMPClient.dll`, etc.) | 1. Atualizar `server/` (local + VPS) e `client/` (local).<br>2. Atualizar `arcanempVersion` e `frameworkVersion` em `launcher/manifest.example.json`.<br>3. Gerar o `.zip` do cliente e rodar `npm run manifest`.<br>4. Subir o `.zip` e publicar `manifest.json` no Supabase/VPS. |
| **D. Atualizei o código/visual do próprio Accio RP Launcher** | 1. Subir a versão nos **5 arquivos** de versão.<br>2. Rodar testes e gerar o `.exe` com `npm run tauri:build`.<br>3. Copiar o instalador para `C:\launcher\dist-assets\launcher\` na VPS.<br>4. Rodar `npm run manifest`, atualizar `C:\launcher\manifest.json` na VPS e publicar no Supabase. |

---

## 3. Cenário A — Atualizando Scripts / Resources do Servidor (`viccs-*` / `hmp-*`)

O próprio **ArcaneMP** já envia automaticamente todos os arquivos de `server/resources/` para os jogadores quando eles conectam no servidor (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin` e os `30` módulos `hmp-*`).

1. Rode os testes automatizados antes de subir para a VPS (no PowerShell, na raiz `c:\Games\VICCS_Accio_HL_Server`):
   ```powershell
   node --test server/resources/viccs-*/test/service.test.js
   ```
2. Copie as pastas alteradas de `server/resources/` para a pasta `resources/` da **VPS** e reinicie o servidor lá.
3. **Quando atualizar o manifesto do Launcher também?**
   - Sempre que você **adicionar/remover um resource**, mudar `"version"` no `package.json` de algum módulo ou quiser incrementar o número exibido no card **Notas da Versão** (ex: de `0.4.5` para `0.4.6`).
   - Para isso, edite `"serverVersion"` em `launcher/manifest.example.json`, gere o manifesto com `npm run manifest` e publique no Supabase (veja a **Seção 7**).

> [!NOTE]
> Se algum jogador ficar com cache antigo de UI CEF (`.fwpak`), ele pode ir na aba **Mods & Resources** do Launcher e clicar em **Limpar Cache .fwpak** (com o jogo fechado).

---

## 4. Cenário B — Adicionando, Atualizando ou Removendo Mods

> [!IMPORTANT]
> **Nunca coloque número solto em `server.json`!**
> O `ArcaneMPServer.exe` exige **texto (string)** dentro de `mods`. Se colocar `[1520949]` sem aspas, o servidor ignora todos os mods e o teleporte F4 falha dizendo que o mapa não existe no cliente.
> - Errado: `"mods": [1520949]`
> - Certo: `"mods": ["1520949"]`

### Passo 1 — Configurar o servidor local e a VPS
1. Abra `server/server.json` (local) e o `server.json` da **VPS** (`45.146.81.41`).
2. Liste os IDs do CurseForge como **strings**:
   ```json
   "mod": {
     "curseforge": {
       "mods": ["1520949"]
     },
     "autoRespawn": true
   }
   ```
3. Reinicie o `ArcaneMPServer.exe` na VPS após salvar.

### Passo 2 — Ter o mod instalado no seu PC de referência
O script gerador de manifesto lê automaticamente a pasta oficial de mods do jogo no Windows:
- `C:\Users\<SEU_USUARIO>\Documents\Hogwarts Legacy\Mods\87986\<modId>_<fileId>\`

Confira se dentro dessa pasta existe o arquivo `.uplugin` (ex.: `Sil_LondonDungeon.uplugin`).

### Passo 3 — Compactar o mod (se hospedado na sua CDN/VPS)
Se você hospeda os arquivos de mods em `http://45.146.81.41:27080/mods/`:
1. Compacte a pasta do mod em `<modId>_<fileId>.zip` (pode colocar a pasta `<modId>_<fileId>\` na raiz do ZIP ou os arquivos direto dentro do ZIP — o extrator do Launcher detecta e ajusta automaticamente usando o `.uplugin`).
2. Se quiser incluir a assinatura `sha256` automática no manifesto, coloque esse `.zip` em:
   `launcher/dist-assets/mods/<modId>_<fileId>.zip`

### Passo 4 — Gerar e revisar o `manifest.json`
No PowerShell:
```powershell
cd c:\Games\VICCS_Accio_HL_Server\launcher
npm run manifest
```
Abra `launcher/manifest.json` e verifique o bloco `curseforgeMods`:
- `modId`, `fileId`, `folderName` e `requiredFile` (`.uplugin`) batem com a pasta do mod;
- `downloadUrl` aponta para o `.zip` hospedado (ou deixe `fallbackUrl` apontando para o link direto do CurseForge, ex.: `https://edge.forgecdn.net/...`, para caso o link primário falhe);
- Se quiser garantir verificação mais estrita, preencha `sha256`.

### Passo 5 — E se for um `.pak` customizado (fora do CurseForge)?
Para arquivos `.pak`, `.ucas` e `.utoc` próprios do servidor que vão em `client/files/paks/`:
1. Coloque os arquivos em `client/files/paks/`.
2. Adicione cada arquivo no array `"customPaks"` do `launcher/manifest.example.json`:
   ```json
   {
     "filename": "MeuPacote_P.pak",
     "downloadUrl": "https://SUA_URL/paks/MeuPacote_P.pak",
     "sha256": "HASH_SHA256_EM_HEX_MINUSCULO",
     "size": 123456
   }
   ```
   *(Para pegar o SHA-256 rápido no PowerShell: `(Get-FileHash .\MeuPacote_P.pak -Algorithm SHA256).Hash.ToLower()`).*
3. Rode `npm run manifest` e publique (Seção 7).

---

## 5. Cenário C — Atualizando a Versão do ArcaneMP (Servidor + Cliente + Launcher)

Sempre que a equipe do **ArcaneMP** lançar uma nova versão (ex.: sair da `1.15.1` para `1.16.0`), o **servidor** e o **cliente** precisam estar na **mesma versão** — senão o cliente é barrado na tela de conexão (*build mismatch*).

### Passo 1 — Atualizar o Servidor (`server/`)
1. Faça backup de `server/server.json` e da pasta `server/data/` (especialmente `server/data/hmp-mysql.json`).
2. Substitua os executáveis e DLLs oficiais do servidor em `server/`:
   - `ArcaneMPServer.exe`
   - `crashpad_handler.exe`
   - `libnode.dll`
   - Outros binários novos que vierem no pacote do ArcaneMP Server.
3. Se o update trouxer atualização dos módulos oficiais `hmp-*` (`server/resources/hmp-*`), atualize-os **sem apagar** os 5 resources autorais (`viccs-core`, `viccs-ui`, `viccs-characters`, `viccs-sorting`, `viccs-admin`) e sem sobrescrever traduções/customizações que você fez nos `hmp-*`.
4. Repita o processo na **VPS** (`45.146.81.41`), teste o boot do servidor e confirme nos logs `HogwartsMP Server successfully started`.

### Passo 2 — Atualizar a Pasta Base do Cliente (`client/`)
1. Substitua os arquivos atualizados do **ArcaneMP Client** dentro de `client/`:
   - `ArcaneMPLauncher.exe`
   - `ArcaneMPClient.dll`
   - `FrameworkLoaderData.dll`, `libcef.dll`, `libnode.dll`, `*.patterns`, `files/paks/RemoteAvatar_P.*` e demais arquivos que vierem no pacote novo do ArcaneMP Client.
2. **Importante:** preserve qualquer `.pak` customizado do Accio RP que esteja em `client/files/paks/`.

### Passo 3 — Atualizar o Manifesto para o Launcher distribuir o novo ArcaneMP
1. Abra `launcher/manifest.example.json` e atualize o bloco `clientRuntime`:
   - `"arcanempVersion"`: nova versão do ArcaneMP (ex.: `"1.16.0"`)
   - `"frameworkVersion"`: se tiver mudado nas notas da versão do ArcaneMP
   - `"archiveUrl"`: URL onde ficará hospedado o `.zip` do cliente completo (ex.: `"http://45.146.81.41:27080/client/arcanemp-client-1.16.0.zip"` ou URL de release/CDN)
2. Crie o `.zip` da pasta `client/` inteira com o nome definido em `archiveUrl`:
   - Certifique-se de que `ArcaneMPLauncher.exe` fique na **raiz do ZIP** (ou dentro de uma única subpasta, como `client/ArcaneMPLauncher.exe`).
   - Tire o SHA-256 do `.zip` no PowerShell e coloque em `"archiveSha256"` no `launcher/manifest.example.json`:
     ```powershell
     (Get-FileHash .\arcanemp-client-1.16.0.zip -Algorithm SHA256).Hash.ToLower()
     ```
3. Rode o gerador de manifesto para recalcular automaticamente o **SHA-256** e o **tamanho exato** de `ArcaneMPLauncher.exe`, `ArcaneMPClient.dll` e `files/paks/RemoteAvatar_P.*`:
   ```powershell
   cd c:\Games\VICCS_Accio_HL_Server\launcher
   npm run manifest
   ```
   > **Como os jogadores recebem isso?** Quando o jogador abrir o Accio RP Launcher, o código em `mod_sync.rs` compara o hash do `ArcaneMPLauncher.exe` / `ArcaneMPClient.dll` no PC dele com o hash novo do `manifest.json`. Como vai dar diferença (`outdated`), o botão principal troca automaticamente para **Sincronizar & Preparar**, baixa `clientRuntime.archiveUrl` e extrai os novos binários antes de deixar o jogador clicar em **Jogar**.
4. Suba o `.zip` para o endereço de `archiveUrl` e publique o `launcher/manifest.json` (Seção 7).

---

## 6. Cenário D — Lançando uma Nova Versão do Próprio Accio RP Launcher

Use este passo a passo sempre que alterar a interface (`launcher/src/`) ou o código Rust (`launcher/src-tauri/`).

### Passo 1 — Atualizar a versão em TODOS os 5 pontos obrigatórios

> [!WARNING]
> **Não esqueça o arquivo Rust `manifest.rs`!**
> O auto-updater (`updater.rs`) compara a versão disponível contra a constante `LAUNCHER_DISPLAY_VERSION` compilada dentro do executável. Se você só mudar o `package.json`, o Launcher continuará se achando na versão antiga e oferecendo update em loop!

Suponha que você vai subir de `0.0.1.a` para `0.0.2.a` (ou `0.0.1.b`, `0.1.0`):

1. **`launcher/package.json`**:
   - `"version": "0.0.2"` *(SemVer de 3 números)*
   - `"displayVersion": "0.0.2.a"`
2. **`launcher/src-tauri/tauri.conf.json`**:
   - `"version": "0.0.2"` *(o Tauri/NSIS não aceita letras como `.a` aqui — use apenas `X.Y.Z`)*
3. **`launcher/src-tauri/Cargo.toml`**:
   - `version = "0.0.2"`
4. **`launcher/src-tauri/src/manifest.rs`** (linhas iniciais):
   - `pub const LAUNCHER_DISPLAY_VERSION: &str = "0.0.2.a";`
   - `pub const LAUNCHER_SEMVER: &str = "0.0.2";`
5. **`launcher/manifest.example.json`**:
   - `"displayVersion": "0.0.2.a"`
   - `"semver": "0.0.2"`
   - `"channel": "alpha"` *(ou `"beta"` / `"stable"`)*
   - `"releaseTag": "launcher-v0.0.2.a"` *(sempre começando com `launcher-v`!)*
   - `"installerUrl"`: URL direta do `.exe` da nova release
   - `"releaseNotes"`: lista curta das novidades (as 3 primeiras aparecem na tela Início)

> **Como o Launcher decide qual versão é mais nova?**
> Em `updater.rs` (`parse_version_tuple`), a ordem é: `major.minor.patch` + canal (`a`/`alpha` = 1 < `b`/`beta` = 2 < `rc` = 3 < sem sufixo = 4).
> Exemplo válido em ordem crescente: `0.0.1.a` → `0.0.1.b` → `0.0.2.a` → `0.1.0`.

### Passo 2 — Gerar manifesto, validar testes e compilar o instalador
No PowerShell, dentro de `launcher\`:
```powershell
npm run manifest
npm run build
Push-Location src-tauri; cargo test; $c = $LASTEXITCODE; Pop-Location; if ($c -ne 0) { exit $c }
npm run tauri:build
```
Ao terminar, os arquivos gerados estarão em:
- Executável: `launcher/src-tauri/target/release/accio-rp-launcher.exe`
- Instalador Windows: `launcher/src-tauri/target/release/bundle/nsis/Accio RP Launcher_<SEMVER>_x64-setup.exe`

*(Opcional)* Tire o SHA-256 do instalador para colocar em `"installerSha256"` no `manifest.example.json` / `manifest.json`:
```powershell
(Get-FileHash ".\src-tauri\target\release\bundle\nsis\Accio RP Launcher_0.0.2_x64-setup.exe" -Algorithm SHA256).Hash.ToLower()
```

### Passo 3 — Publicar o instalador na VPS (sem depender de GitHub Releases)
Com `"githubRepo": ""` no manifesto, o auto-updater consulta **diretamente** `launcher.installerUrl`, `launcher.displayVersion` e `launcher.installerSha256` vindos da VPS (`http://45.146.81.41:27080/manifest.json`) ou do Supabase:
1. Copie o instalador compilado para `C:\launcher\dist-assets\launcher\Accio.RP.Launcher_<SEMVER>_x64-setup.exe` na VPS (equivalente à URL `http://45.146.81.41:27080/launcher/Accio.RP.Launcher_<SEMVER>_x64-setup.exe`).
2. Preencha `installerUrl` e `installerSha256` em `launcher/manifest.example.json` e rode `npm run manifest`.
3. Copie o novo `launcher/manifest.json` para `C:\launcher\manifest.json` na VPS e publique também no Supabase (Seção 7).

---

## 7. Como Publicar o `manifest.json` na VPS e no Supabase

> [!CAUTION]
> Rodar `npm run manifest` atualiza apenas o arquivo local `launcher/manifest.json` no seu computador. Para os jogadores receberem a mudança, você precisa atualizar **`C:\launcher\manifest.json` na VPS** e enviar o conteúdo dele para o **Supabase** (backup em nuvem).

### Passo 1 — Publicar na VPS (`45.146.81.41:27080`)
O servidor [scripts/manifest-server.mjs](../../../scripts/manifest-server.mjs) (em `C:\scripts\manifest-server.mjs` na VPS) serve automaticamente:
- `GET http://45.146.81.41:27080/manifest.json` → `C:\launcher\manifest.json`
- `GET http://45.146.81.41:27080/launcher/<arquivo>.exe` → `C:\launcher\dist-assets\launcher\<arquivo>.exe`
- `GET http://45.146.81.41:27080/mods/<modId>_<fileId>.zip` → `C:\launcher\dist-assets\mods\<modId>_<fileId>.zip`
- `GET http://45.146.81.41:27080/client/arcanemp-client-<VERSAO>.zip` → `C:\launcher\dist-assets\client\arcanemp-client-<VERSAO>.zip`

Basta copiar os novos arquivos para `C:\launcher\` na VPS e reiniciar apenas se alterar o script `.mjs` (o `manifest.json` e os `.zip`/`.exe` são lidos direto do disco).

### Passo 2 — Atualizar o backup em nuvem no Supabase
1. Copie **todo o conteúdo JSON** do arquivo `launcher/manifest.json` já atualizado.
2. Abra o painel do projeto **ACCIO_Rp** no Supabase → **SQL Editor**.
3. Rode o comando abaixo colando o JSON do `manifest.json` entre os delimitadores `$manifest$ ... $manifest$`:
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
   RETURNING key, updated_at, value->'launcher'->>'displayVersion' AS version;
   ```
4. *(Boa prática)* Se quiser deixar o repositório 100% alinhado para futuras reinstalações do zero, cole esse mesmo JSON também no bloco de seed em `scripts/migration_accio_rp.sql`.

---

## 8. Checklist Final Antes de Liberar para os Jogadores

Antes de anunciar a atualização no Discord:

- [ ] **VPS sincronizada:** `server.json` da VPS tem `"mods": ["..."]` como strings e `resources/` atualizados com servidor reiniciado.
- [ ] **Manifesto publicado:** comando `INSERT ... ON CONFLICT` rodado no Supabase com sucesso.
- [ ] **Teste rápido da API pública do Supabase** (rodando no PowerShell local):
  ```powershell
  $anon = "SUA_CHAVE_ANON_DO_SUPABASE"
  Invoke-RestMethod `
    -Uri "https://siwjyavftankitbdagzo.supabase.co/rest/v1/accio_settings?key=eq.launcher_manifest&select=value" `
    -Headers @{ apikey = $anon; Authorization = "Bearer $anon" } |
    ForEach-Object { $_.value.launcher.displayVersion; $_.value.clientRuntime.arcanempVersion; $_.value.resources.serverVersion }
  ```
- [ ] **Testes automatizados verdes:**
  - `node --test server/resources/viccs-*/test/service.test.js` → todos passando
  - `cargo test` em `launcher/src-tauri` → todos passando
  - `npm run build` em `launcher/` → zero erros
- [ ] **Teste real no Launcher:**
  - Sem banner de aviso de manifesto offline;
  - Indicador exibe **"Todos Sistemas Online"** antes de liberar **Jogar**;
  - Se mudou mod ou versão do ArcaneMP, botão muda para **Sincronizar & Preparar** e baixa/instala corretamente;
  - Ao fechar o `HogwartsLegacy.exe`, o botão volta sozinho de **"Hogwarts Aberto"** para **"Jogar"** em ~2 segundos.

