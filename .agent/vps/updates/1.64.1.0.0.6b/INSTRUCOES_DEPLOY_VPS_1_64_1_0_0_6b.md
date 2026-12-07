# Deploy Cumulativo — Versão `1.64.1.0.0.6b`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6b` para **ArcaneMP `1.64.1`**) e corrige dois pontos críticos reportados em jogo: as **notificações quebradas de cooldown** e a **restrição do `F10` / Menu Nativo exclusivamente à Staff e ao Painel ADM `F4`**.

## Correções e Entregas desta Versão (`1.64.1.0.0.6b`)

1. **Notificações de Cooldown & Reconhecimento de Feitiços HL (`viccs-spells` + `hmp-ui`):**
   - **Causa raiz:** O ArcaneMP `1.64.1` envia o caminho completo Unreal em `playerSpellCast` / `hmp:spells:cast` (ex.: `/Game/Gameplay/ToolSet/Spells/Lumos/DA_LumosSpellTool`). Como `normalizeSpellId` em [viccs-spells/server/service.js](../../../../server/resources/viccs-spells/server/service.js) não extraía o nome do feitiço desse caminho, o cooldown mostrava `/GAME/GAMEPLAY/TOOLSET/SPELLS/LUMOS/...` no título, estourava o container do toast no canto superior esquerdo e impedia o disparo correto das regras de `Lumos` em [viccs-spells-balance.json](../../../../server/data/viccs-spells-balance.json).
   - **Correção:**
     - Adicionada `extractSpellSlug` em `normalizeSpellId` ([viccs-spells/server/service.js](../../../../server/resources/viccs-spells/server/service.js)), normalizando caminhos `/Spells/<Nome>/`, `DA_*SpellTool`, `BP_*SpellTool` e prefixos `Spells:` diretamente para o catálogo oficial (`Lumos`, `Accio`, etc.);
     - Adicionada deduplicação de notificações de recarga (`1200ms` por feitiço) em [viccs-spells/server/main.js](../../../../server/resources/viccs-spells/server/main.js);
     - Adicionados `overflow-wrap: anywhere` e `word-break: break-word` em `.toast strong` / `.toast p` de [hmp-ui/dist/index.html](../../../../server/resources/hmp-ui/dist/index.html) (`width: min(340px, calc(100vw - 48px))`) para evitar cortes horizontais em qualquer alerta.

2. **Menu Padrão (`F10`) Exclusivo para Staff & Painel ADM `F4` (`viccs-ui` + `viccs-admin`):**
   - **Removido do front-end do `ESC` e HUD pública:**
     - Removidos o botão `#btn-native-settings` (`F10 Menu Nativo`), a dica `F10 Nativo` do rodapé de [viccs-ui/ui/book/index.html](../../../../server/resources/viccs-ui/ui/book/index.html), o atalho/handler `open-native-settings` em [viccs-ui/ui/book/app.js](../../../../server/resources/viccs-ui/ui/book/app.js) e a ação/estatística `Ativar Menu Nativo (F10)` / `[F10]` da aba `Sistema` em [viccs-ui/server/service.js](../../../../server/resources/viccs-ui/server/service.js);
     - A dica `F10 Nativo` em [viccs-ui/ui/hud/index.html](../../../../server/resources/viccs-ui/ui/hud/index.html) agora inicia oculta (`.hidden`) e só aparece em [viccs-ui/ui/hud/app.js](../../../../server/resources/viccs-ui/ui/hud/app.js) quando `allowNativeMenuToggle` for `true` (Staff).
   - **Bloqueio de permissão Staff + Botão no `F4`:**
     - [viccs-ui/server/main.js](../../../../server/resources/viccs-ui/server/main.js) consulta `viccs-admin.permissions.getAccess` (e `hmp-admin`/`Core.groups.effective`) em `hmp:character:loaded` e `hmp:groups:changed`, emitindo `viccs:ui:nativeMenu:auth`;
     - [viccs-ui/client/main.js](../../../../server/resources/viccs-ui/client/main.js) mantém `allowNativeMenuToggle = false` por padrão, bloqueando o atalho `F10`, `setNativeMenuMode` e `viccs:ui:nativeMenu:toggle` para jogadores comuns;
     - Adicionado card/botão **Abrir Menu Nativo (`F10`)** na aba **Poderes** do Painel Administrativo (`F4`) em [viccs-admin/ui/panel/index.html](../../../../server/resources/viccs-admin/ui/panel/index.html) e [viccs-admin/ui/panel/app.js](../../../../server/resources/viccs-admin/ui/panel/app.js).

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** Todos os `11` arquivos `.js` editados validados sem erros
- **Validação JSON:** `99/99` arquivos `.json` válidos em `server/data/` e `server/resources/`
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`138/138` aprovados** (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `355` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local; segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `12.897.555` bytes · `355` entradas POSIX (`/`, `0` caminhos inválidos, CRC válido) · SHA-256 `daedb4df9e96b1035d5077b6f0b8fc22d323ae29ced3fd963b3fa1ebaa2429cc`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS (`45.146.81.41`).
2. Extraia o `server.zip` de `.agent/vps/updates/1.64.1.0.0.6b` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (mantenha intactos seus segredos locais `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Conjure e apague **Lumos**: a mana drena suavemente e, ao tentar reconjurar durante os `4s` de recarga, o toast exibe título limpo `Lumos` e mensagem `Aguarde Xs para conjurar Lumos novamente.` sem cortes nem caminhos `/Game/...`;
   - Entre como jogador comum: o Livro `[ESC]` não exibe `F10 Menu Nativo`, a HUD não exibe `F10 Nativo` e pressionar `F10` não abre o menu padrão do jogo;
   - Entre como Staff: pressione `F4` → **Poderes** → **Abrir Menu Nativo (F10)** (ou `F10`) para alternar livremente para o menu nativo e retornar pressionando `F10`.

