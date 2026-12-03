# Deploy Cumulativo — Versão `1.62.1.0.0.5l`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5l`), com o **rework completo da cerimônia da varinha no Olivaras** (minigame estilo Hogwarts Legacy + câmera em 2 momentos sem mostrar só a testa + separação entre varinha canônica e modelo in-game + gatilho Staff no painel F4).

## Novidades e Correções desta versão (`1.62.1.0.0.5l`)

1. **Rework da Cutscene do Olivaras (Câmera na Altura do Peito + Clímax Heroico em 2 Estágios)** ([resources/viccs-quests/client/main.js](../../../../server/resources/viccs-quests/client/main.js)):
   - **Causa raiz corrigida:** `LocalPlayer.getPosition().z` (`pz`) retorna o centro da cápsula (~90 cm acima do chão). As offsets anteriores (`pz + 106` / `pz + 122`) miravam acima da cabeça do personagem. Agora `buildCollisionSafeWandPose` usa offsets reais de peito/ombros (`targetZOffset: 24..42`, `camZOffset: 10..30`) com validação `World.lineTrace(..., { channel: 'camera', ignoreSelf: true })`.
   - **Momento 1 (`0–2.7s`):** plano médio na altura do peito recebendo a varinha (`WAND_ACQUIRE_CLIP`), `Camera.animateTo` / `Camera.playPath` + `Camera.lookAt` e fala 1 de **Gerbold Olivaras** em legenda diegética sutil na base da tela.
   - **Momento 2 (`2.7–6.5s`):** flourish (`WAND_FLOURISH_CLIP` / `WAND_WAVE_CLIP`), fagulha dourada na ponta (`VFX_NS_Lumos_LensFlare_Muzzle`), push-in heroico de baixo para cima (`camZOffset: 10`, `targetZOffset: 42`, `dist: 108`), aura azul-dourada (`VFX_NS_Accio_AOE`, `VFX_NS_Fireflies`, `VFX_NS_DustMotes_Local`), áudio `COM_38_Chest_Appearing_Stinger` e fala final de **Gerbold Olivaras** (`[ESC]` para pular cena).

2. **Minigame Completo Estilo Hogwarts Legacy + Palco Isolado & Retorno Suave** ([resources/viccs-quests/ui/wand/](../../../../server/resources/viccs-quests/ui/wand/index.html), [resources/viccs-quests/server/main.js](../../../../server/resources/viccs-quests/server/main.js), [data/viccs-locations.json](../../../../server/data/viccs-locations.json)):
   - **Palco fixo isolado:** transição suave com fade curto para `interactions.ollivandersStage` (`x: 4196.0, y: 6993.0, z: 189.12`, `yaw: -39.0`), Virtual World temporário (`20000 + player.id`) e isolamento visual (`setVisibleFor`), retornando ao ponto, `yaw`, mapa e Virtual World originais ao concluir ou cancelar.
   - **UI CEF em 3 etapas (`ui/wand`):** escolha de estilo 3D real (`LocalPlayer.wand.styles()` / `setStyle` com filtros por família e busca), Madeira/Comprimento/Flexibilidade com opção **Restaurar Ficha**, e Núcleos (clássicos e raros), mantendo o requisito da Quest 2 (`diagon_apprentice_wand`).

3. **Separação Entre Varinha Canônica (Ficha) e Modelo In-Game (Olivaras)** ([resources/viccs-characters/server/database.js](../../../../server/resources/viccs-characters/server/database.js), [resources/viccs-characters/server/handlers.js](../../../../server/resources/viccs-characters/server/handlers.js), [resources/viccs-ui/server/main.js](../../../../server/resources/viccs-ui/server/main.js)):
   - Migration `version: 7` automática no boot em `viccs_character_wands` adicionando `ingame_style_id`, `ingame_wood`, `ingame_core`, `ingame_length`, `ingame_flexibility` e `ollivanders_completed_at` via `saveIngameWandModel`, sem sobrescrever os campos canônicos da ficha.
   - Reaplicação automática do `ingame_style_id` no spawn do personagem e exibição diferenciada no Livro/Ficha.

4. **Gatilho Exclusivo para Staff no Painel F4 (`viccs-admin`)** ([resources/viccs-admin/server/main.js](../../../../server/resources/viccs-admin/server/main.js), [resources/viccs-admin/ui/panel/index.html](../../../../server/resources/viccs-admin/ui/panel/index.html)):
   - Permissão `'admin.quests.testWand'` e botão **Testar Varinha** na aba Poderes (com seletor de jogador alvo, checkbox **"Pular minigame"** e registro de auditoria `'admin.quests.test_wand'`).

## Verificação de Integridade do Pacote

- **Testes automatizados (`node --test server\resources\viccs-*\test\*.test.js`):** `120/120` aprovados (`0` falhas, `0` pulados)
- **Sintaxe JS (`node --check`):** `16` scripts validados sem erros
- **Validação JSON (`JSON.parse`):** `4` configs/manifests validados sem erros
- **Arquivos empacotados:** `348` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local)
- **`server.zip`:** `12.857.599` bytes · `348` entradas · SHA-256 `696488c6e286f7f83e4bb5b36c73fc0d9ecd0e1bcf8180c11b8411bc48a3b75a`

> Nota: arquivos com credenciais sensíveis (`hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json`) não são incluídos no pacote, preservando as configurações de produção na VPS.

## Passos de Deploy na VPS

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS (`45.146.81.41`).
2. Extraia o arquivo `server.zip` da pasta `1.62.1.0.0.5l` na pasta pai da pasta `server/` na VPS (ou copie o conteúdo de `1.62.1.0.0.5l\server\` sobre a pasta `server/` da VPS), **sobrescrevendo** todos os arquivos.
3. Inicie novamente o `ArcaneMPServer.exe` e confirme no log:
   - `viccs-characters` aplicando automaticamente a migration `v7` na tabela `viccs_character_wands`;
   - Todos os resources carregados sem erros.
4. Valide em jogo usando o painel **F4 > Poderes > Testar Varinha** (com e sem *"Pular minigame"*) e depois comprando a varinha pela Quest 2 no Olivaras.

