# Deploy VPS — VICCS Accio `1.62.1.0.0.5d` (Cumulativo com `5c`)

## Correções desta versão (`1.62.1.0.0.5d`)

1. **Fim do Overlap de Roupas no Criador de Personagens (`viccs-characters`, `hmp-characters`)**
   - **Causa raiz corrigida:** Anteriormente a prévia usava `player.setCosmetic(...)`, que adiciona peças por cima dos slots nativos de `GearManager` (fazendo a roupa padrão de início do ArcaneMP continuar vestida por baixo e atravessar a nova peça).
   - **Solução aplicada:** Em `viccs-characters/server/handlers.js` (`applyCreatorWardrobeNativePreview`), o Criador agora remove qualquer hold cosmético de `creator_*` e atualiza os **slots reais do `UGearManager` / inventário nativo** via `player.inventory.replace(...)` + `player.gear.apply({ Outfit, Back, Neck, Head, Hand, Face })` (passando `null` em qualquer slot opcional vazio para desequipar completamente a peça padrão do ArcaneMP), mantendo `setGearStatMultiplier(0)` durante a prévia. Ao finalizar criação (`hmp-characters/dist/server.js`), `gear.apply` também limpa qualquer slot não escolhido pelo jogador.

2. **Wireframe Numérico Igual à Etapa 1 & 2 (`hmp-characters/dist/creator.js`) + Catálogo Expandido (`viccs-creator-wardrobe.json`)**
   - A aba **`3. Vestes`** agora usa exatamente o mesmo padrão visual e wireframe da Etapa 1 (**Aparência**): cabeçalho `Peças por Categoria` + chips de filtro (`Todas`, `Roupa`, `Capa`, `Cachecol`, `Chapéu`, `Luvas`, `Óculos`) + botões `Limpar Acessórios` / `Sortear Peças` + checkbox de capuz, seguido por cards numerados (`cas-card` + setas `< 02/30 >` + grade 5 colunas `.tile-grid` com quadrados numerados `01`, `02`, `03`... e `∅` nos opcionais), sem nenhuma combinação pronta ou texto longo.
   - Catálogo em `server/data/viccs-creator-wardrobe.json`, `wardrobeService.js`, `hmp-characters/dist/client.js` e `server.js` expandido com peças reais verificadas em `ArcaneMPServer.exe` (mantendo uniformes de Casas, professores, raridades `Rare+` e bônus de atributos bloqueados — `0 Atq / 0 Def`):
     - **Roupa:** 30 peças (`01`..`30`)
     - **Capa:** 25 peças + opção `∅` (`00/25`)
     - **Cachecol:** 13 peças + opção `∅` (`00/13`)
     - **Chapéu:** 25 peças + opção `∅` (`00/25`)
     - **Luvas:** 9 peças + opção `∅` (`00/09`)
     - **Óculos:** 14 peças + opção `∅` (`00/14`)

> Inclui integralmente todas as correções da `1.62.1.0.0.5c` (spawn/backdrop em Londres, ocultação de jogadores no Criador, ocultação imediata da HUD nativa no spawn e `viccs-economy`).

## Como aplicar na VPS

1. Pare o servidor (`stop`).
2. Sobrescreva `server/resources/` e `server/data/` com `server/` ou `server.zip` (preservando `server/data/hmp-mysql.json` e segredos locais).
3. Atualize `manifest.json` com `launcher/manifest.json`.
4. Reinicie o servidor.

