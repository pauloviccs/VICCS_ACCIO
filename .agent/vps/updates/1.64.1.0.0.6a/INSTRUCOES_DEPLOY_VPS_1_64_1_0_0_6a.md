# Deploy Cumulativo — Versão `1.64.1.0.0.6a`

Este pacote inaugura a série **`1.64.1.*`** (acompanhando o runtime **ArcaneMP `1.64.1`**) e acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6a`), trazendo a **correção definitiva do bug em que o item `"Sobretudo reforçado (Comum)"` (`Back`) voltava equipado em personagens novos e existentes**, além da limpeza de inicialização vista em `server/.agent/logs/21`.

## Correções e Entregas desta Versão (`1.64.1.0.0.6a`)

1. **Causa Raiz 1 — Crash no Onboarding Pós-Spawn (`GEAR_SLOTS is not defined`, `logs/21`):**
   - **Nos logs (`04:00:49` e `04:42:25`):** [viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js) falhava com `ReferenceError: GEAR_SLOTS is not defined` na linha de sanitização de `restoreSavedCharacterGearOnSpawn` por ausência da importação em `require('./service')`. Com isso, o hot-fix da `5q` nunca chegava a executar ao logar no servidor.
   - **Correção:** Importados `GEAR_SLOTS` e `sanitizeLookGearWithSnapshot` no topo de [viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js).

2. **Causa Raiz 2 — Chave de Aparência Real (`"look"`) & Limpeza em Personagens Novos e Existentes:**
   - **Descoberta crítica:** O `hmp-characters` salva e aplica a aparência (incluindo o array `look.gear`) sob a chave de metadado **`"look"`** (`LOOK_KEY = "look"`), enquanto `viccs-characters` usava `'hmp-characters:look'`. Por isso, entradas antigas de capa/sobretudo (`GA_Back_*`) permaneciam gravadas no banco e eram reaplicadas pelo `applyAppearance` no relog!
   - **Correção dupla (`viccs-characters` + `hmp-characters`):**
     - Corrigido `HMP_LOOK_KEY = 'look'` em [viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js) + função pura `sanitizeLookGearWithSnapshot` em [viccs-characters/server/service.js](../../../../server/resources/viccs-characters/server/service.js) removendo entradas fantasma `Back_*`/`GA_Back_*` (e zerando `hoodUp: false`) sempre que o slot `Back` salvo estiver vazio;
     - Na **criação de novos personagens** em [hmp-characters/dist/server.js](../../../../server/resources/hmp-characters/dist/server.js), `onAppearanceChanged` agora filtra `look.gear` com base em `chosenWardrobe` antes de gravar `"look"`, e `startingGear.loaded` executa `gear.unequip('Back')` quando `starterWardrobe.back` estiver vazio;
     - No **spawn/relog** em [viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js), quando `savedSnapshot.slots.Back` for nulo, `runGearUnequipSlot(player, 'Back')` roda **incondicionalmente** (mesmo quando `currentEquipped` não listar `Back`), o banco `"look"` é higienizado e uma **revalidação após `1200ms`** remove o sobretudo caso o cliente HL termine de spawnar o pawn tardiamente;
     - Adicionado `unaffiliatedBackItemId: ""` em [viccs-characters/config/default.json](../../../../server/resources/viccs-characters/config/default.json), [viccs-characters.example.json](../../../../server/data/viccs-characters.example.json) e [viccs-characters.json](../../../../server/data/viccs-characters.json) garantindo que personagens Sem Casa não recebam `Back_001_Basic`.

3. **Limpeza de Inicialização `[hmp-loot]` nos Logs `logs/21`:**
   - Como o build `1.64.1` do ArcaneMP não possui `Lootables` builtin ativado, removidos os 2 exemplos (`courtyard-chest` e `courtyard-eggs`) de [server/data/hmp-loot.json](../../../../server/data/hmp-loot.json) (`"lootables": []`), eliminando o `[error]` e `[warning]` de boot.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** Arquivos `.js` modificados validados sem erros
- **Validação JSON:** `99/99` arquivos `.json` válidos em `server/data/` e `server/resources/`
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`135/135` aprovados** (`0` falhas, `0` pulados), incluindo teste real ponta-a-ponta de `handlers.registerEvents()` → `hmp:spawn:complete` + `hmp-characters` `onAppearanceChanged`
- **Arquivos empacotados:** `355` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local; segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `12.895.382` bytes · `355` entradas POSIX (`/`, `0` caminhos inválidos, CRC válido) · SHA-256 `676892d3b8b9c19335b6a8d1534f09d34a5e1eeedf87155785e85ecc833b995e`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS (`45.146.81.41`).
2. Extraia o `server.zip` de `.agent/vps/updates/1.64.1.0.0.6a` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (mantenha intactos apenas seus arquivos secretos locais `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Confira em `server/data/viccs-characters.json` na VPS se `"unaffiliatedBackItemId": ""` está definido em `houseRobes` (caso exista esse bloco).
4. Inicie o `ArcaneMPServer.exe` e valide em jogo:
   - Entre com o personagem `"Teste E"` (`#23`) e também crie um personagem novo sem selecionar capa na etapa de Vestes: em ambos, o **"Sobretudo reforçado (Comum)"** deve ser removido e a aparência `GA_Back_*` não deve reaparecer em relogs seguintes;
   - Confira o `hogwarts-mp.log`: não deve haver mais `[error] Falha no onboarding pós-spawn #23: GEAR_SLOTS is not defined` nem `[hmp-loot] This server build has no Lootables builtin`.

