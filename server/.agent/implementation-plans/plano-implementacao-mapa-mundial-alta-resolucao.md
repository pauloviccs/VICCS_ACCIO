# Plano de implementação — Mapa mundial em alta resolução

## Estado analisado no repositório
- Mapa mundial em `viccs-ui/ui/worldmap` (app.js, projection.js, styles.css), configuração em `viccs-ui/config/worldmaps.default.json`, ponte em `viccs-ui/server/worldmap-bridge.js`.
- Imagens únicas por mapa em `viccs-ui/ui/assets/maps/`: highlands-medieval e hogsmeade-medieval 2730x4096; diagon, dungeon, hogwarts-castle e andares 4096x4096; versões radar 1024x1536 e 1536x1536. Blips 192x192.
- Causa da distorção: zoom estica uma imagem única; no zoom máximo cada pixel da arte cobre área grande da tela e o artefato aparece.

## Direção
Recriar a ilustração com o mesmo traço e estilo, em resolução muito maior, com os assets originais do Hogwarts Legacy como referência, servida em tiles por nível de zoom.

## Fase 0 — Validação contra o disco (sem código)
1. Mapear zoom mínimo, máximo e passos atuais, e quanto cada nível estica a imagem hoje.
2. Mapear projeção afim e limites de cada mapa e como marcadores e blips se posicionam.
3. Procurar nos assets originais exportados as texturas e referências do mapa do jogo para fidelidade de traço e geografia.
4. Propor a pirâmide de tiles: tamanho do tile, níveis, resolução total por mapa, peso estimado de download e memória, e como o cliente carrega só a área visível.
5. Retornar divergências com decisão fechada e parar para aprovação.

## Fase 1 — Arte em alta resolução
- Recriar ou elevar a ilustração de cada mapa mantendo traço, estilo e geografia, alinhada à projeção atual.
- Gerar os tiles de todos os níveis a partir da arte final, com script reproduzível no repositório.

## Fase 2 — Cliente do mapa
- Carregar tiles da área visível por nível de zoom, com cache e transição suave entre níveis.
- Marcadores, blips, radar e navegação intactos e alinhados.

## Fase 3 — Testes e evidência
- Testes de projeção e carregamento, suíte completa verde.
- Screenshots zoom mínimo, médio e máximo em 1360x768 e 1920x1080.
- Checklist de reteste em jogo.

## Riscos
- Peso de download: mitigado por tiles e carregamento só da área visível.
- Marcador desalinhado: mitigado mantendo projeção e limites, com teste de alinhamento.
- Traço diferente do atual: mitigado com referência nos assets originais e aprovação visual antes de gerar todos os tiles.
