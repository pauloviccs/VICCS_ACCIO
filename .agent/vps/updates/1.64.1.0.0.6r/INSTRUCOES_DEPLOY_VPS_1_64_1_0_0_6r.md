# Deploy Cumulativo — Versão `1.64.1.0.0.6r`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6q` para **ArcaneMP `1.64.1`**) e aplica as correções da análise de [`logs/29`](../../../server/.agent/logs/29) + o sistema unificado de **NoClip Invisível com Preservação Exata de Aparência e Roupas**:

1. **Sistema Unificado de NoClip Invisível & Preservação Exata de Roupas (`viccs-core` + `viccs-characters` + `viccs-admin` + `viccs-zones` + `viccs-builder` + `viccs-ui`):**
   - Criada ponte central `ViccsCore.noclip` ([`viccs-core/server/noclipBridge.js`](../../../server/resources/viccs-core/server/noclipBridge.js)) com contagem de fontes ativas (`viccs-admin`, `viccs-zones`, `viccs-builder`), aplicando `player.setVisible(false)` + `player.setInvulnerable(true)` no servidor e `viccs:core:noclipVisibility` / `viccs:core:noclipPeer` no cliente.
   - Adicionado snapshot temporário pré-noclip (`captureStealthAppearance` / `restoreStealthAppearance`) em [`viccs-characters/server/handlers.js`](../../../server/resources/viccs-characters/server/handlers.js): pausa a persistência transitória enquanto o personagem está escondido e, ao sair do noclip (`player.setVisible(null)` + `LocalPlayer.setVisibility(true)`), revalida em ondas (`0ms`, `250ms`, `900ms`) os **6 slots de roupas** (incluindo slots vazios `null` e `variation`), **`hoodUp`**, **`look` (`presets`, `gear`)** e **`wand.style`**.
   - Ativado `hideLocal: true` por padrão em [`viccs-admin/config/default.json`](../../../server/resources/viccs-admin/config/default.json) e [`server/data/viccs-admin.example.json`](../../../server/data/viccs-admin.example.json); integrados `LocalPlayer.setVisibility(false/true)` + `ViccsCore.noclip` também no Voo Noclip do `/poly` (`viccs-zones`) e do `/builder` (`viccs-builder`), além de supressão automática de `Nametags` de voz em [`viccs-ui/client/main.js`](../../../server/resources/viccs-ui/client/main.js).
2. **Correção da Morte/Respawn no Voo Noclip do `viccs-builder` (`logs/29` `21:28:35` / `16:28:36`):**
   - Corrigida transição em [`viccs-builder/client/main.js`](../../../server/resources/viccs-builder/client/main.js): trocar para o modo **Gizmo** (`ENTER`) ou **Painel** (`TAB`) durante o voo não desliga mais o noclip no meio do ar — o personagem permanece suspenso com segurança em `flyPos` até o pouso ou desligamento explícito do voo (`N` / fechar Studio).
   - Corrigida API server-side em [`viccs-builder/server/events.js`](../../../server/resources/viccs-builder/server/events.js) e [`viccs-zones/server/events.js`](../../../server/resources/viccs-zones/server/events.js) (removido `player.stateInfo.setInvulnerableToDamage` inexistente no servidor em favor de `player.setInvulnerable` + `ViccsCore.noclip`) e reforçado `LocalPlayer.stateInfo.setGodMode` + `resetFall` + `watchFlyLanding` (`12s`) no cliente.
3. **Eliminação de Duplo Spawn de Props & Otimização Canvas2D (`logs/29`):**
   - Atualizado [`viccs-builder/server/props.js`](../../../server/resources/viccs-builder/server/props.js) com cache de assinatura espacial (`handleSignatures` / `handleStaticSignatures`) e atualização in-place quando disponível, evitando destruir/recriar `WorldObject` no `commitProp` sem alteração espacial.
   - Incluído `{ willReadFrequently: true }` no minimapa ilustrado em [`viccs-ui/ui/hud/app.js`](../../../server/resources/viccs-ui/ui/hud/app.js#L227) eliminando o warning de readback Canvas2D.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` de `server/resources/viccs-*` válidos (`JS_ERRORS=0`)
- **JSONs (`79/79`):** todos os manifests/configs válidos (`bad: 0`)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`184/184` aprovados** (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `594` arquivos (`MISMATCHES=0` vs. `server/` local; testes `*.test.js`, `*.bak`, `.log`, `server.json`, `viccs-admin-builder-requests.json` e credenciais excluídos)
- **`server.zip`:** `15.559.877` bytes · `594` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `8D85B4A90DDB93F103DBD7C8417CFA60257B86CFB3C078DC7400C0F39FF10220`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6r` sobre a pasta raiz na VPS, preservando `server/server.json` e credenciais (`hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json`).
3. Atualize a versão exibida na listagem `ACCIO RP` no painel da **MafiaHub** para `Versão: 1.64.1.0.0.6r` e inicie o servidor.
4. Valide em jogo:
   - Ativar NoClip em `F4` (`viccs-admin`), `/poly` (`viccs-zones`) e `/builder` (`viccs-builder`): personagem some tanto localmente quanto para outros jogadores (inclusive nametag de voz);
   - Colocar prop no `/builder` voando (`ENTER` → Gizmo / `TAB` → Painel): personagem continua em hover seguro sem cair nem morrer;
   - Desativar NoClip / fechar Studio: personagem reaparece no chão exatamente com as mesmas roupas, variações, capa/capuz e varinha anteriores.

