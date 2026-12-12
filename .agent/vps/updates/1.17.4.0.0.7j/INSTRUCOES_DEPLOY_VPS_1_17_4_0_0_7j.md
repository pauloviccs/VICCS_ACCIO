# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7j` (Hotfix Studio & NPC Builder)

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`661` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências, `0` entradas com barra invertida `\` e `0` arquivos secretos de banco/webhooks incluídos).

- **Arquivo ZIP:** `server.zip` (`25.276.901` bytes)
- **SHA-256 (`server.zip`):** `6fde42d853fc0b38143c900291320d0a22a823557a624c30c02d28d544cbfb25`
- **Suíte de testes automatizados validada após todas as edições:** `204 / 204` aprovados em `11` arquivos `.test.js` (`0` falhas, `0` ignorados) + validação VM de inicialização limpa nos `25` scripts UI (`viccs-*`).

## Correções da `1.17.4.0.0.7j` (inclui toda a base `1.17.4.0.0.7i` + `1.17.4.0.0.7h`)

1. **Hotfix Urgente — Studio & Criador de NPCs (`viccs-builder`):**
   - **Causa raiz confirmada em [`server/.agent/logs/43/ArcaneMP.log`](../../../server/.agent/logs/43/ArcaneMP.log) (linhas `5945` e `7773`) e no vídeo `UnKW0p5YSwY`:** ao abrir o `/builder`, [`viccs-builder/ui/studio/app.js`](../../../server/resources/viccs-builder/ui/studio/app.js) lançava `Uncaught ReferenceError: Cannot access 'state' before initialization` na linha `81` porque `const state = { ..., npcDraft: createBlankNpc(), ... }` chamava `createBlankNpc()` durante a própria inicialização de `state` enquanto `createBlankNpc()` acessava `state` dentro da Temporal Dead Zone (TDZ). Isso abortava toda a execução do script antes de registrar listeners de botões/abas/ESC e de escutar `viccs:builder:studio:data`, deixando a tela travada em `Carregando catálogo...` e `0 props próximos`.
   - **Correção aplicada em [`viccs-builder/ui/studio/app.js`](../../../server/resources/viccs-builder/ui/studio/app.js):** `createBlankNpc(scopeOverride = null)` agora recebe o escopo explicitamente por parâmetro (`createBlankNpc(null)` na criação de `state` e `createBlankNpc(state.scope)` ao clicar em **Novo Personagem** `#btn-new-npc`), eliminando qualquer leitura de `state` em tempo de inicialização.
   - **Teste de regressão adicionado em [`viccs-builder/test/builder.test.js`](../../../server/resources/viccs-builder/test/builder.test.js):** executa `ui/studio/app.js` em VM do Node (`vm.runInNewContext`), valida `viccs:builder:studio:ready`, alternância de abas (`.tab-btn`), recepção de `viccs:builder:studio:data` com `scope` de Gringotts (`Sil_LondonDungeon_DungeonMap`), busca de preset (`Lodgok`) e cliques em `#btn-new-npc`, `#btn-mode-aim`, `#btn-fly-mode`, `#btn-save-npc` e `#btn-close-studio`.

2. **Pacote cumulativo herdado da `1.17.4.0.0.7i`:**
   - **Espaço para levantar e desprender de animações (`viccs-ui` + `hmp-emotes`)** *(confirmado funcionando em jogo)*;
   - **Catálogo completo de Coletáveis Default HL no Inventário em Grid (`viccs-ui`)**;
   - **Criador de NPCs em interiores / Gringotts (`Sil_LondonDungeon_DungeonMap`) e catálogo expandido (`viccs-builder`)**.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `tests/`, `node_modules/`, `.agent/`, arquivos `*.test.js`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Pare o processo `ArcaneMPServer` na VPS e confirme que não há outra instância rodando na porta `27016`.
2. Envie `server.zip` (`25.276.901` bytes, SHA-256 `6fde42d853fc0b38143c900291320d0a22a823557a624c30c02d28d544cbfb25`) para a pasta pai de `server/` na VPS e extraia sobrescrevendo (`unzip -o server.zip`, preservando os 4 arquivos secretos em `server/data/`).
3. Apague `server/.packages/` antes de iniciar o servidor para forçar a regeneração imediata do `.fwpak` atualizado do `viccs-builder`.
4. Validação no jogo após reiniciar:
   - Abra o Painel F4 -> **Build Mode** (ou `/builder`) e confirme que o catálogo carrega normalmente, todas as abas (`1. PROPS & ASSETS`, `2. TRANSFORMAÇÃO`, `3. NPCS & FUNÇÕES`, `4. DIÁLOGOS & RECOMPENSAS`, `5. CRIAR LOJAS`, `6. MUNDO & BACKUP`) e botões (`MIRA NO MUNDO`, `VOAR (NOCLIP)`, `GIZMO 3D`, `FECHAR ESC`) respondem ao clique.
   - **Observação sobre o NPC `Lodgok` já salvo em Gringotts (`npc_99711` em `z: 96`):** nos logs `43` (`hogwarts-mp.log`) e no vídeo (`0:39`), esse NPC existente estava salvo com coordenada vertical `z: 96` (aproximadamente no nível do piso, enquanto o jogador de pé fica em `z: 185.5`), fazendo apenas o topo da cabeça aparecer no chão; já com o Studio funcionando na `1.17.4.0.0.7j`, basta selecioná-lo ou usar "Capturar minha posição" / Gizmo 3D para ajustar seu `Z` e salvar.

