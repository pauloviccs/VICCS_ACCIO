# Deploy Cumulativo — Versão `1.62.1.0.0.5f`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5f`) com ajustes de coordenadas reais do Beco Diagonal, botão de cópia global no painel Admin (`F4`) e reformulação do Olho Mágico (`ALT`).

## Novidades desta versão (`1.62.1.0.0.5f`)

1. **Botão "Copiar Todas" na aba Coordenadas do Painel Admin (`F4`)**:
   - Adicionado botão `Copiar Todas` ao lado de `Atualizar Agora` em `viccs-admin/ui/panel/index.html` e `app.js`, copiando de uma só vez todos os formatos de coordenadas ativos (JSON, X/Y/Z, metros, Spawn+Yaw, Rotação, Área/VW, Câmera, Raycast 3D, Snippet Interact e Marcação no Mapa quando existir).
2. **Coordenadas reais das lojas do Beco Diagonal e Banco de Gringotts**:
   - Atualizados `server/data/viccs-locations.json`, `server/data/viccs-locations.example.json` e `viccs-quests/config/default.json` com as medições reais de `Sil_LondonDungeon_DungeonMap`:
     - **Banco Gringotts (`gringottsCounter`)**: `x: 7465.54, y: 11738.5, z: 186.48, yaw: 78.33`
     - **Olivaras (`ollivanders_diagon`)**: `x: 4171.29, y: 7013.47, z: 189.12, yaw: 151.11`
     - **Loja de Caldeirões (`potages_diagon`)**: `x: 4181.95, y: 3876.6, z: 217.51, yaw: 52.62`
     - **Floreios e Borrões (`flourish_blotts_diagon`)**: `x: 3787.28, y: 10629.5, z: 168.51, yaw: -173.32`
     - **Loja de Roupas / Madame Malkin (`malkin_diagon`)**: `x: 4687.3, y: 4671.28, z: 210.15, yaw: -37`
     - **Loja de Vassouras (`quality_quidditch_diagon`)**: `x: 3116.23, y: 5941.55, z: 209.01, yaw: 122.72`
   - Adicionados presets de teleporte direto para cada ponto no painel `F4` e suporte automático a novas lojas definidas em `viccs-locations.json`.
3. **Olho Mágico (`ALT` somente enquanto pressionado + HUD preservada + Visual Sutil)**:
   - Modo padrão alterado para `hold` em `viccs-ui/config/default.json`, `server/data/viccs-ui.json`, `server/data/viccs-ui.example.json`, `viccs-ui/server/main.js` e `viccs-ui/client/main.js` (com proteção contra soltura rápida antes do retorno do servidor).
   - Removido o bloqueio `eyeOpen` em `shouldShowHud()`: a HUD do jogador permanece visível ao pressionar `ALT`.
   - Novo visual sutil (`viccs-ui/ui/eye/`): sem caixa escura no centro; exibe um pequeno ponto focal em forma de olho mágico translúcido, revela pontos de interação próximos projetados na visão (`nearbyPoints`) e mostra etiqueta compacta apenas ao mirar em um alvo.

## Passos de Deploy na VPS

1. Pare o servidor (`ArcaneMPServer.exe`).
2. Extraia o `server.zip` sobre a raiz do servidor na VPS, substituindo os arquivos existentes em `resources/` e `data/` (atenção para `data/viccs-locations.json` e `data/viccs-ui.json`).
3. Caso ainda não tenha aplicado em deploys anteriores, execute `scripts/migration_accio_rp.sql` no MariaDB e atualize o manifesto do launcher com `launcher/manifest.json`.
4. Inicie o `ArcaneMPServer.exe` e valide:
   - Aba Coordenadas do `F4` (`Copiar Todas`);
   - Lojas + Gringotts no mapa `Sil_LondonDungeon_DungeonMap`;
   - Tecla `ALT` segurada exibindo o ponto focal sutil + pontos ao redor sem esconder a HUD, fechando imediatamente ao soltar `ALT`.

