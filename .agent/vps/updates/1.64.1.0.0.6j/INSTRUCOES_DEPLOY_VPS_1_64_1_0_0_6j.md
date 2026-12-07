# Deploy Cumulativo — Versão `1.64.1.0.0.6j`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6i` para **ArcaneMP `1.64.1`**) e entrega as correções da análise de `server/.agent/logs/23`, integração com o Painel `F4` e configuração da listagem oficial:

1. **Correção do `/poly` e IPC CEF do `viccs-zones`:**
   - `server/resources/viccs-zones/server/commands.js`: conectado `events.on('chatCommand', router.handle)` que faltava no roteador `hmp-lib` (motivo do `/poly` ser registrado nos logs sem disparar o handler);
   - `server/resources/viccs-zones/server/main.js` + `package.json`: adicionado fallback de sincronia `ViccsCore.roles.syncPlayerRole` em `hasDashboardAccess` e export público `openDashboard` para abertura programática pelo Painel `F4`;
   - `server/resources/viccs-zones/ui/overlay.html`, `ui/index.html`, `ui/app.js` e `client/main.js`: removidas query strings `?layer=...` das URLs `fw://` (separação em `overlay.html` e `index.html` para leitura garantida no `.fwpak`) e corrigido envio CEF → V8 para `callEvent(...)` + escuta `ESC` dentro do CEF.

2. **Botão Exclusivo `Polyzone` no Painel `F4` (`viccs-admin`) para `super_admin`:**
   - `server/resources/viccs-admin/server/service.js`: adicionada capability `admin.zones.manage` concedida **estritamente** a `super_admin` e Sessão Super Admin bootstrap (oculta para `mod` e `admin` comuns);
   - `server/resources/viccs-admin/ui/panel/index.html` + `app.js` + `server/main.js`: card **PolyZone Studio · Zonas & Spawners** com botão **`Polyzone`**, que fecha o `F4` liberando foco/controles e abre imediatamente o dashboard do `viccs-zones`.

3. **Listagem Oficial ArcaneMP, Versão e Senha (`159159`):**
   - `server/server.json` local atualizado com `"password": "159159"`;
   - **Nota Técnica (`ArcaneMPServer.exe 1.64.1`):** O executável só anuncia o servidor para a masterlist oficial (`https://masterlist.mafiahub.dev/ping`) quando `"server-token"` está preenchido em `server.json`, e **não possui** campos `name` ou `description` no `server.json` — o nome e a descrição públicos são definidos diretamente no painel da **MafiaHub** vinculados ao `"server-token"`.

## Arquivos Alterados na `1.64.1.0.0.6j`

- `server/resources/viccs-zones/package.json`
- `server/resources/viccs-zones/server/commands.js`
- `server/resources/viccs-zones/server/main.js`
- `server/resources/viccs-zones/client/main.js`
- `server/resources/viccs-zones/ui/overlay.html` *(novo)*
- `server/resources/viccs-zones/ui/index.html`
- `server/resources/viccs-zones/ui/app.js`
- `server/resources/viccs-admin/server/service.js`
- `server/resources/viccs-admin/server/main.js`
- `server/resources/viccs-admin/ui/panel/index.html`
- `server/resources/viccs-admin/ui/panel/app.js`

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` de `viccs-zones` e `viccs-admin` validados sem erros (`JS_SYNTAX_OK`)
- **Validação JSON (`ConvertFrom-Json`):** `server.json`, `viccs-zones/package.json` e `viccs-admin/package.json` válidos (`JSON_OK`)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`167/167` aprovados** em `10` arquivos de teste (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `399` arquivos em `server/` (`30` arquivos em `server/data/` e `16` resources em `server/resources/`, `MISMATCHES=0` vs. `server/` local; arquivos de teste `*.test.js`, `server.json` e credenciais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `14.498.109` bytes · `399` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `336DF1D207B60689B65753B77E89F8A303D194951D12BD9D851E7BC9DC22B395`

## Passos de Deploy e Listagem Oficial na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6j` sobre a pasta `server/` na VPS, sobrescrevendo os arquivos (preservando `server/server.json`, `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. No **`server/server.json` da VPS**, configure:
   - `"password": "159159"`
   - `"server-token": "<SEU_TOKEN_DO_PAINEL_MAFIAHUB>"` (obtido em `https://mafiahub.dev/dashboard/servers`)
   - Certifique-se de que a porta configurada (ex.: `27015` ou `27016` UDP+TCP) está liberada no firewall da VPS.
4. No painel **`https://mafiahub.dev/dashboard/servers`**, configure a listagem oficial com:
   - **Nome:** `ACCIO RP`
   - **Descrição sugerida (pronta para copiar):**
     `[ALFA] Servidor brasileiro de Roleplay no universo de Hogwarts Legacy (anos 2000, pós-Batalha de Hogwarts). Sistema autoral VICCS Accio com Chapéu Seletor, varinhas canônicas, grimório, missões, economia e zonas procedurais. | Versão: 1.64.1.0.0.6j`
5. Inicie o `ArcaneMPServer.exe` e valide:
   - O servidor aparece na lista oficial como **`ACCIO RP`** exigindo senha **`159159`**;
   - O comando `/poly` abre o PolyZone Studio normalmente;
   - No `F4`, apenas **`super_admin`** (ou Sessão Super Admin bootstrap) visualiza e abre o botão **`Polyzone`**.

