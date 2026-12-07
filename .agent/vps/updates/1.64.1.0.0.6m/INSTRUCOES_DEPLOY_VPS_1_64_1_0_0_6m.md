# Deploy Cumulativo — Versão `1.64.1.0.0.6m`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6l` para **ArcaneMP `1.64.1`**) e corrige o crash do cliente relatado ao ativar a visualização dos Nodes procedurais (`server/.agent/logs/26`):

1. **Remoção de chamadas nativas `Camera.worldToScreen` do loop contínuo (`client/debug-renderer.js`):**
   - `buildProjectedDebugFrame` e `clipSegmentToNearPlane` agora utilizam exclusivamente projeção matemática Unreal Z-up baseada em `Camera.capture()` (mesmo método estável do Wall Lines de `viccs-admin`), evitando dezenas de chamadas/tick para `UE4/FSceneView::ProjectWorldToScreen` em Rajadas que podiam causar Access Violation nativo no `HogwartsLegacy.exe` (principalmente ao projetar vários nós simultâneos ou após `LoadMap`/respawn).
   - Adicionado limite de `30` nodes mais próximos por frame e descarte de coordenadas projetadas inválidas (`NaN`, `Infinity` ou projeções extremas `|nx|, |ny| > 6`).

2. **Blindagem de Noclip, Transição de WebView CEF e Canvas (`client/main.js` + `ui/app.js`):**
   - `client/main.js`: invulnerabilidade do lado do cliente (`LocalPlayer.stateInfo.setInvulnerableToDamage(true)`) durante todo o voo Noclip + descida segura (`watchFlyLanding`), evitando mortes por queda registradas nos logs;
   - Controle de estado `overlayVisible` para chamar `Web.showView`/`Web.hideView` apenas na transição (sem floodar o message pump CEF), taxa de quadro ajustada para `50ms` (20 Hz), reset seguro em `worldReady` pós-respawn/teleporte e emissão de `viccs:zones:nodesSnapshot` para o painel apenas quando `dashboardOpen === true`;
   - `ui/app.js`: removida emissão redundante ao marcar `Ver Nodes Procedurais` e adicionada validação estrita de finitude/limites nas coordenadas antes de desenhar no `<canvas>`.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` alterados válidos sem erros
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`168/168` aprovados** (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `561` arquivos (`MISMATCHES=0` vs. `server/` local; arquivos de teste `*.test.js`, `*.bak`, `.log`, `server.json` e credenciais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `15.429.104` bytes · `561` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `F15E0F3E6B00EBDD8BC5C859A1F10563E71C3045D91A77414015914E74141ED6`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6m` sobre a pasta raiz na VPS, preservando `server/server.json` e as credenciais em `server/data/`.
3. Atualize a descrição no painel da **MafiaHub** (`ACCIO RP`) para `Versão: 1.64.1.0.0.6m`.
4. Inicie o servidor e valide o toggle **Ver Nodes Procedurais** no `/poly` e `/polynodes`, confirmando que os marcadores `[REC]` e `[MOB]` aparecem sem nenhum crash no cliente.

