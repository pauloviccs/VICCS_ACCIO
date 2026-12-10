# Deploy Cumulativo — Versão `1.64.1.0.0.6q`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6p` para **ArcaneMP `1.64.1`**) e corrige em definitivo o **bloqueio de login/join no cliente ArcaneMP** causado pela inicialização do `viccs-builder`:

1. **Correção do Crash no Boot Client (`Events.onServer` / `Input` / `Hmp.input.shortcuts`):**
   - Substituído `Events.onServer(...)` (exclusivo do servidor Node.js) por `Events.on(...)` em [`viccs-builder/client/main.js`](../../../../server/resources/viccs-builder/client/main.js), eliminando o erro `TypeError: Events.onServer is not a function` (`1 of 34 resources failed to start: viccs-builder`) que fazia o cliente ArcaneMP recusar o login;
   - Substituído `Input.isKeyDown(...)` por `Key.isDown(...)` no modo de voo noclip e corrigido `Hmp.input.shortcuts.register(...)` com `id`, `state: 'down'` e `handler`.

2. **Correção de Contrato WebView (`Web.on(viewId, ...)`, `Web.showView` / `Web.hideView` e `Web.emit`):**
   - Vinculados todos os eventos `Web.on(viewId, ...)` passando o `viewId` como primeiro argumento logo após `Web.createView(..., { visible: false, focus: false, zIndex })` em [`viccs-builder/client/main.js`](../../../../server/resources/viccs-builder/client/main.js) e [`viccs-builder/client/dialogue-view.js`](../../../../server/resources/viccs-builder/client/dialogue-view.js);
   - Substituídos `Web.showView(id, false)` e `Web.showView(id, true)` por `Web.hideView(id)` e `Web.showView(id)`, além de `Web.focusView(id)` / `Web.focusView(id, false)`;
   - Ajustado `Web.emit(viewId, eventName, payload)` para enviar objeto direto (consistente com `viccs-admin` e `viccs-zones`), garantindo recebimento correto em `ev.detail` nas UIs CEF.

3. **Proteção Preventiva nos Testes (`viccs-builder/test/builder.test.js`):**
   - Adicionado teste de contrato client-side bloqueando `Events.onServer`, `Input.*`, `Web.showView(..., bool)` e `Web.on('...')` sem `viewId`.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` de `viccs-builder/client/*.js` válidos sem erros
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`177/177` aprovados** (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `593` arquivos (`MISMATCHES=0` vs. `server/` local; testes `*.test.js`, `*.bak`, `.log`, `server.json`, `viccs-admin-builder-requests.json` e credenciais excluídos)
- **`server.zip`:** `15.551.984` bytes · `593` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `B298A7FF860154A4B611C96E9FCD79ABBC5730FC574C4F986D8DE5E71E95CDC2`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6q` sobre a pasta raiz na VPS, preservando `server/server.json` e credenciais (`hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`).
3. Atualize a versão exibida na listagem `ACCIO RP` no painel da **MafiaHub** para `Versão: 1.64.1.0.0.6q` e inicie o servidor.

