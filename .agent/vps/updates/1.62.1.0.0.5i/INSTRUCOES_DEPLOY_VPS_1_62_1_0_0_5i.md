# Deploy Cumulativo — Versão `1.62.1.0.0.5i`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5i`), padronizando todos os ícones restantes no estilo Hogwarts Legacy, escondendo a HUD enquanto o Mapa (`M`) está aberto, garantindo spawn automático na última posição exata de logout, clareando o minimapa, adicionando ícones nos atalhos da HUD, entregando a vassoura inicial ao chegar a Hogsmeade com tela animada/sonora de recompensa e adicionando o Editor Visual de HUD com slots nomeados salvos em banco de dados na aba Sistema do Livro (`ESC`).

## Novidades desta versão (`1.62.1.0.0.5i`)

1. **Ícones no Estilo Hogwarts Legacy em Todos os Itens Restantes**:
   - Gerados 5 novos ícones pintados (`256x256` RGBA PNG) em `resources/viccs-ui/ui/assets/hl/items/`:
     - `pewter-cauldron.png` (*Caldeirão de Estanho Nº 2*, substituindo o pin de loja em `viccs-quests/config/default.json`)
     - `apprentice-wand.png` (*Varinha Escolar de Aprendiz*)
     - `school-robe.png` (*Túnica Escolar Simples*, substituindo thumbnail reduzido anterior)
     - `galleons.png` (*Galeões / Moedas de Ouro*)
     - `item-generic.png` (*Item / Artefato Genérico*, substituindo `item.svg` e `item-generico.svg`)
   - Corrigido `resources/viccs-ui/ui/inventory/app.js` para remover referências `.svg` antigas (`bolo-caldeirao.svg`, `suco-abobora.svg`, `pastel-cornish.svg`, `cantil-agua.svg`, `livro-feiticos.svg`, `chave-portal-hogsmeade.svg`, `varinha-aprendiz.svg`, `caldeirao-estanho.svg`, `tunica-escolar.svg`, `sapo-chocolate.svg`, `cerveja-amanteigada.svg`), apontando tudo para `hl/items/*.png`.
   - Atualizado `resources/hmp-inventory/dist/server.js` (`HL_NATIVE_ICONS` + `defaultHlIcon`) e `resources/hmp-inventory/dist/index.html` para que `galleons`/`knuts`, `mallowsweet`, `butterbeer`, `chocolate_frog` e fallbacks usem ícones PNG/JPG no estilo Hogwarts Legacy em vez de `.svg`.

2. **HUD Oculta Durante o Mapa Mundial (`M`)**:
   - `resources/viccs-ui/client/main.js` (`isNativeMapOpen`) agora verifica também `ms.standInHeld`, `ms.uiManager && ms.possessedIsBody === false`, `ms.possessedClass` (`MapPawn`), `st.pauseLock` e `st.tabIndex >= 0` em `Game._mapState()` e `Game._menuPagesState()`.
   - Adicionada janela de graça (`nativeMapOpenGraceUntil` de `700 ms`) em `shouldShowHud()` ao pressionar `M` e vigilância contínua (`startNativeMenuWatcher`) a cada `50 ms` para esconder a HUD imediatamente durante todo o mapa aberto e reexibi-la assim que fechado.

3. **Spawn Automático na Última Posição de Logout (Sem Seletor de Spawn)**:
   - Atualizado `resources/hmp-spawn/dist/server.js` e `data/hmp-spawn.json` (`autoSaveMs: 10000`, `showSelector: false`):
     - Registra snapshot imediato no evento `playerDisconnect` além de `hmp:character:unloading`, `playerLocationChanged` e auto-save a cada `10 s`.
     - Salva e resolve o caminho de mapa (`map`) a partir do `areaId` (incluindo mapeamento dinâmico com `data/viccs-locations.json`).
     - No `autoSpawn`, caso o último local salvo esteja em outro mapa (ex.: `Sil_LondonDungeon_DungeonMap` ↔ `Overland`), realiza `travelToMap` direto para a coordenada salva sem abrir a tela de seleção de spawn.

4. **Editor Visual de HUD + Slots Nomeados no Banco (`ESC` → `Sistema`)**:
   - Criado `resources/viccs-ui/server/database.js` com migração automática da tabela `viccs_hud_layouts` (`MySQL.migrate`, até 5 slots nomeados por personagem + slot ativo carregado automaticamente no `hmp:character:loaded`).
   - Expandida a aba `Sistema` do Livro do Jogador (`resources/viccs-ui/ui/book/` + `server/service.js` + `server/main.js`) com a seção **Interfaces & HUDs Personalizadas**: carregamento rápido de slots salvos, renomeação inline no próprio Livro, restauração para o padrão e botão **Configurar Posição da HUD**.
   - Implementado o modo de edição arrastável em `resources/viccs-ui/ui/hud/` e `client/main.js`: o jogador arrasta `Bússola`, `Missões`, `Minimapa & Vitais` e `Magias & Atalhos` na tela e salva com nome em `Slot 1..5`.

5. **Minimapa Mais Claro e Legível**:
   - Ajustados `resources/viccs-ui/ui/hud/styles.css` (remoção do escurecimento `brightness(0.76)` / `sepia` e vinheta pesada, aplicando base `brightness(1.42) contrast(1.1) saturate(1.08)`) e `ui/hud/app.js` (ganho adaptativo automático até `2.25x` em áreas escuras/noturnas baseado na luminância da captura) + `minimapCaptureHeightCm: 1600`.

6. **Vassoura Inicial na Primeira Parte da Quest + Tela de Recompensa Animada e Sonora**:
   - Criado helper `resolveLowestPricedStarterBroom` e `buildQuestRewardPayload` em `resources/viccs-quests/server/service.js`.
   - Ao ativar a Chave de Portal na conclusão da jornada no Beco Diagonal (`handlePortkeyUse` em `viccs-quests/server/main.js`, primeira chegada em Hogsmeade), o jogador recebe a vassoura de menor valor da loja (`native:broommoontrimmer` — *Aparadora da Lua*, `140 Galeões`).
   - Criada a UI animada de notificação de recompensas (`resources/viccs-quests/ui/reward/{index.html,styles.css,app.js}` integrada em `viccs-quests/client/main.js`), com partículas douradas, brilho animado dos cards, som Wwise `stinger` + acorde harmônico suave e barra de contagem automática.

7. **Ícones nos Demais Elementos da HUD (`M`, `K`, `ALT`, `ESC`, `I`, `F10`, Varinha e Galeões)**:
   - Criados 8 ícones vetoriais em `resources/viccs-ui/ui/assets/hud/` (`action-wand.svg`, `action-galleons.svg`, `action-map.svg`, `action-spells.svg`, `action-eye.svg`, `action-book.svg`, `action-bag.svg`, `action-native.svg`) e aplicados na barra inferior direita e no rodapé de missões em `ui/hud/index.html`.

## Verificação de Integridade do Pacote

- **Testes automatizados (`node --test`):** `111/111` aprovados (`0` falhas, `0` pulados)
- **Sintaxe e JSON:** `node --check` em `13` arquivos JS e validação JSON em `4` arquivos de configuração aprovados
- **Arquivos empacotados:** `314` arquivos em `server/` e `server.zip` (`12.584.778` bytes) com `0` divergências de SHA-256 em relação ao `server/` local

## Passos de Deploy na VPS

1. Pare o servidor (`ArcaneMPServer.exe`).
2. Extraia o `server.zip` sobre a raiz do servidor na VPS, substituindo `resources/` e `data/` (atenção para `data/hmp-spawn.json`, `data/viccs-ui.json`, `resources/hmp-spawn/`, `resources/hmp-inventory/`, `resources/viccs-ui/` e `resources/viccs-quests/`).
3. Caso ainda não tenha aplicado em deploys anteriores, execute `scripts/migration_accio_rp.sql` no MariaDB; a tabela `viccs_hud_layouts` é criada automaticamente via `MySQL.migrate` no boot.
4. Inicie o `ArcaneMPServer.exe` e valide os 7 itens em jogo:
   - Abrir loja e inventário para conferir os novos ícones no padrão Hogwarts Legacy;
   - Pressionar `M` (HUD some com o mapa e retorna ao fechar);
   - Deslogar em outra coordenada/mapa e reconectar (nasce no último ponto salvo sem tela de seletor);
   - Abrir `ESC` → `Sistema` → `Configurar Posição da HUD`, arrastar blocos, salvar/renomear em slots e carregar depois;
   - Verificar nitidez do minimapa à noite e novos ícones ao lado de `Varinha`, `Galeões`, `(M) Mapa`, `(K) Magias`, etc.;
   - Ativar a Chave de Portal na estação de Hogsmeade e confirmar entrega da vassoura *Aparadora da Lua* + tela animada e sonora de recompensa.

