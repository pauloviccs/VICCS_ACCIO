# Deploy Cumulativo — Versão `1.62.1.0.0.5m`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5m`), com correções baseadas na análise quadro a quadro do vídeo gravado em jogo e na imagem enviada do minigame do Olivaras.

## Correções desta versão (`1.62.1.0.0.5m`)

1. **Câmera Calibrada para Horizontal FOV 16:9 + Foco Real na Varinha** ([resources/viccs-quests/client/main.js](../../../../server/resources/viccs-quests/client/main.js)):
   - **Causa raiz identificada no vídeo e screenshot:** No Unreal/ArcaneMP, o campo `fov` é **Horizontal FOV**. Com `fov: 44` a `148 cm`, a cobertura vertical em `16:9` era de apenas `±33,6 cm`, cortando a cabeça no topo e cortando a varinha abaixada na mão direita (`z ≈ pz - 12 cm`). Além disso, no Momento 2 da cutscene, `dist: 108` com `fov: 39` (`±21,5 cm`) fechava na axila/ombro do personagem.
   - **Correção no Minigame:**
     - **Corpo Inteiro (`body`):** `fov: 58`, `dist: 225`, `targetZOffset: 16`, `camZOffset: 14`, `angleOffsetDeg: 26`, `lateralShiftCm: 44` — enquadra da **cabeça inteira até abaixo dos joelhos/ponta da varinha** no lado direito da tela.
     - **Foco na Varinha (`hand`):** `buildCollisionSafeWandPose` agora aceita `targetForwardCm: 18` e `targetRightCm: 20` com `targetZOffset: -12`, `camZOffset: -4`, `dist: 98`, `fov: 48`, `angleOffsetDeg: 38` — crava a câmera diretamente na mão direita segurando a varinha inteira.
     - Novo controle **`✦ Erguer Varinha`** (`wand:flourishPreview`) para levantar a varinha à altura do peito durante a escolha.
   - **Correção na Cutscene em 2 Estágios:**
     - **Momento 1 (`0–2.7s`):** `fov: 56 -> 54`, `dist: 180 -> 164`, `targetZOffset: 30..32`, `camZOffset: 24..22` — mostra rosto completo, ombros e as duas mãos segurando a varinha.
     - **Momento 2 (`2.7–6.5s`):** `fov: 55`, `dist: 160`, `targetZOffset: 34`, `camZOffset: 10`, `angleOffsetDeg: 18` — mantém ângulo heroico levemente de baixo para cima exibindo rosto, braço erguido, ponta iluminada (`pz + 42`) e aura azul-dourada inteira sem cortar a cabeça nem fechar na axila.

2. **Grade Numerada Estilo Criador de Personagem na UI do Minigame** ([resources/viccs-quests/ui/wand/index.html](../../../../server/resources/viccs-quests/ui/wand/index.html), [styles.css](../../../../server/resources/viccs-quests/ui/wand/styles.css), [app.js](../../../../server/resources/viccs-quests/ui/wand/app.js)):
   - Substituídos os cartões com texto interno cru (`T000 M01 H000 M02`) e truncamento em `80` itens pelo layout idêntico ao **Criador de Personagem** (`hmp-characters`): grade de **5 colunas** (`.tile-grid` / `.tile-btn`) com botões numerados **`01`, `02`, `03`...**, seletor `‹ 01/1034 ›` no cabeçalho do card e paginação (`50` itens por página) cobrindo todos os `1.034` modelos nativos.
   - Categorias limpas por **Haste (`Haste I`..`Haste VIII`)** e **Clássicas**, com busca rápida por número (ex.: `42`) e pill superior exibindo `Modelo #042`.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** validada nos arquivos alterados (`client/main.js`, `ui/wand/app.js`, `test/service.test.js`) sem erros
- **Testes automatizados (`node --test server\resources\viccs-*\test\*.test.js`):** `120/120` aprovados (`0` falhas, `0` pulados)
- **Arquivos empacotados:** `348` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local)
- **`server.zip`:** `12.859.527` bytes · `348` entradas · SHA-256 `a5fbc64509201e78d1f5b8301491d796782d74270248b9e24faa5d7085cb41ad`

## Passos de Deploy na VPS

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS (`45.146.81.41`).
2. Extraia o `server.zip` de `.agent/vps/updates/1.62.1.0.0.5m` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (ou copie o conteúdo de `1.62.1.0.0.5m\server\` sobre `server/` na VPS).
3. Inicie o `ArcaneMPServer.exe` e teste pelo painel **F4 > Poderes > Testar Varinha**:
   - Na Etapa 1, confira a grade numerada (`01`, `02`, `03`...), alterne **✦ Foco na Varinha** / **✦ Corpo Inteiro** / **✦ Erguer Varinha** e veja a varinha nítida na tela;
   - Ao confirmar, confira os 2 momentos da cutscene mantendo o rosto e a varinha inteiros dentro do quadro durante o clímax azul-dourado.

