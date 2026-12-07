# Deploy Cumulativo — Versão `1.64.1.0.0.6k`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6j` para **ArcaneMP `1.64.1`**) e corrige os 4 problemas identificados na análise de `server/.agent/logs/24` + captura visual do servidor, além da falha crítica de comprimento de ID no `hmp-interact`:

1. **Degradê suave do ritual de desconexão (`viccs-ui` Logout):**
   - `server/resources/viccs-ui/ui/logout/styles.css`: movido o `radial-gradient` do bloco limitado `.logout-card` para o palco em tela cheia `.logout-stage` com transição suave de múltiplos pontos até `0%` de opacidade antes das bordas, eliminando o corte quadrado em torno do card de countdown.

2. **Menus `<select>` escuros em CEF (`viccs-ui`, `viccs-zones`, `viccs-admin`):**
   - `server/resources/viccs-ui/ui/tokens.css`, `server/resources/viccs-zones/ui/styles.css` e `server/resources/viccs-admin/ui/panel/styles.css`: adicionado `color-scheme: dark`, fundo opaco `#0b101b` e estilização explícita de `select option` e `select optgroup` para eliminar o fundo branco nativo do popup no Windows CEF.

3. **Catálogo completo de entidades e recursos nativos de Hogwarts Legacy (`viccs-zones`):**
   - `server/resources/viccs-zones/shared/constants.js` + `server/events.js`: incluídas todas as **39 entidades verificadas de `hmp-npcs`** (organizadas por categoria: Criaturas & Feras, Goblins, Caçadores Furtivos, Bruxos de Rookwood, Chefes & Únicos e Plantas de Combate) com sincronização automática via `hmp-npcs.catalog.list()`, além de **14 presets de recursos/forrageáveis/suprimentos nativos de `hmp-inventory`** (`moonstone`, `horklump_juice`, `lacewing_flies`, `ashwinder_eggs`, `leech_juice`, `mallowsweet`, `fertiliser`, `chomping_cabbage`, `mandrake`, `venomous_tentacula`, `wiggenweld_potion`, `focus_potion`, `galleons`);
   - `server/resources/viccs-zones/ui/index.html` + `ui/app.js`: seleção rápida agrupada por `<optgroup>` nas abas **3. Mobs Hostis** e **4. Minérios & Recursos**, com autopreenchimento inteligente de `spawnerId`, `displayName`, status/loot e `nodePoolId`/`label`/variantes.

4. **Preview 3D no Mundo + Altura Z de Overland + IDs do `hmp-interact`:**
   - `server/resources/viccs-zones/client/main.js` + `ui/styles.css` + `ui/app.js`: alterado `overlayView` para `zIndex: 235` (acima do backdrop escurecido do modal, que atenua quando `Preview 3D` está ativo) e disparo imediato de frame ao ativar o preview;
   - `server/resources/viccs-zones/client/debug-renderer.js`: corrigido descarte indevido de altitudes negativas menores que `-50000` (Overland fica próximo de `Z = -85296`), adicionado recorte 3D no near-plane da câmera (`clipSegmentToNearPlane`) para que arestas atrás da câmera continuem visíveis até a borda da tela, validação segura de `Camera.worldToScreen`, perímetro-guia no plano do jogador quando `minZ..maxZ` está distante verticalmente e badge de distância/status no HUD;
   - `server/resources/viccs-zones/config/default.json`, `server/data/viccs-zones.json` e `server/data/viccs-zones.example.json`: `minZ`/`maxZ` da zona `forbidden_forest_spider_hollow` ajustados para o solo real da Floresta Proibida (`-86800.0` .. `-83500.0`);
   - `server/resources/viccs-zones/server/procedural-engine.js`: corrigida geração de `nodeId` (`vz_<zone>_<pool>_<seq>`) limitada estritamente a **64 caracteres** para cumprir o regex de `hmp-interact` e eliminar o erro `interaction id is invalid`.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** `100%` dos `.js` alterados válidos sem erros
- **Validação JSON:** `default.json`, `viccs-zones.json` e `viccs-zones.example.json` válidos (`JSON_OK`)
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`168/168` aprovados** (`0` falhas, `0` cancelados, `0` pulados)
- **Arquivos empacotados:** `561` arquivos (`MISMATCHES=0` vs. `server/` local; arquivos de teste `*.test.js`, `*.bak`, `.log`, `server.json` e credenciais `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`, `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `15.419.868` bytes · `561` entradas POSIX (`/`, `CRC_BAD: None`) · SHA-256 `52FD99CAF24CF2B34C2E0DEEE4AAFF613AEC7E57F72FEBC6D50BF0A8A6704941`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia `server.zip` de `.agent/vps/updates/1.64.1.0.0.6k` na pasta raiz do projeto na VPS (sobrescrevendo os arquivos em `server/resources/` e `server/data/` sem sobrescrever `server/server.json` nem credenciais).
3. No **`server/server.json` da VPS**, garanta `"password": "159159"` e `"server-token"` configurado.
4. No painel **`https://mafiahub.dev/dashboard/servers`**, atualize a descrição oficial da listagem **`ACCIO RP`** para exibir a nova versão:
   `[ALFA] Servidor brasileiro de Roleplay no universo de Hogwarts Legacy (anos 2000, pós-Batalha de Hogwarts). Sistema autoral VICCS Accio com Chapéu Seletor, varinhas canônicas, grimório, missões, economia e zonas procedurais. | Versão: 1.64.1.0.0.6k`
5. Inicie o `ArcaneMPServer.exe` e valide:
   - Ritual de logout com degradê contínuo (sem borda quadrada);
   - Todos os `<select>` de `/poly` e `F4` abrindo em tema escuro;
   - Catálogo completo das entidades HL + recursos nativos e spawn sem warnings de `interaction id is invalid`;
   - Checkbox **`Preview 3D no Mundo`** em `/poly` exibindo o wireframe 3D e badge da zona ao redor do personagem.

