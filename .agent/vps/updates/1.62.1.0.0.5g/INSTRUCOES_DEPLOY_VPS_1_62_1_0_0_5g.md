# Deploy Cumulativo — Versão `1.62.1.0.0.5g`

Este pacote contém todas as atualizações acumuladas (`1.62.1.0.0.5b` → `1.62.1.0.0.5g`), sincronizando a economia entre lojas e o banco de Gringotts, renovando a HUD com ícones reais do jogo, corrigindo mapa `M`, minimapa e interação `ALT + F` do Olho Mágico sem prompts duplicados.

## Novidades desta versão (`1.62.1.0.0.5g`)

1. **Sincronização de Moeda (`hmp-shops` ↔ `hmp-banking` Gringotts)**:
   - Adicionado `createSyncedShopCurrencyProvider` em `viccs-economy` registrando o provedor unificado `galleons` no `hmp-shops` (suportado via opção `replace: true` no `hmp-shops`).
   - Lojas (ex.: *Caldeirões & Poções do Beco*, *Olivaras*, *Floreios e Borrões*, *Madame Malkin*, *Quadribol*, *Pippin*, *Spintwitches*) passam a ler o saldo real do cofre pessoal em Gringotts (`hmp-banking`) somado a eventuais galeões físicos em espécie no inventário (`native:galleons`), debitando o banco primeiro em compras e creditando vendas direto em Gringotts.
   - `viccs-ui/server/main.js` agora escuta `hmp:banking:transaction`, `hmp:banking:deposited`, `hmp:banking:withdrawn`, `hmp:banking:transferred`, `hmp:shop:purchased` e `hmp:shop:sold` para atualizar HUD e Livro do Jogador em tempo real.
2. **Correções na HUD, Minimapa e Mapa Mundial (`M`)**:
   - **Ícones nos vitais (sem texto/emojis)**: substituídos `VID`, `MAN`, `FOM` e `SED` por ícones vetoriais dedicados (`ui/assets/hud/vital-health.svg`, `vital-mana.svg`, `vital-hunger.svg`, `vital-thirst.svg`).
   - **Minimapa (fim da "bolinha azul" dupla e eixos alinhados)**: calibrada a projeção de `.hud-minimap-target` para o padrão exato do `MapCapture` (`+X` para Norte / cima e `+Y` para Leste / direita dentro do raio `minimapCaptureSpanCm`), substituindo o ponto azul circular por um marcador discreto dourado em losango para o objetivo da missão.
   - **Botão `M` para Mapa Mundial nativo**: adicionado desbloqueio explícito da aba nativa `map` (`ensureNativeMapUnlocked()` via `Game.setPauseMenuEnabled(true)`, `Game.setMenuPageEnabled('map', true)` e `Game._menuTabToggle('map', true)` quando oculta por progresso de história), além de atalho `M` com disparo seguro de `Game._menuPageHotkey('map')`.
3. **Assets Oficiais de Hogwarts Legacy nas Interfaces**:
   - Integrados 59 ícones oficiais de Hogwarts Legacy em `viccs-ui/ui/assets/hl/` (`spells/`, `potions/`, `brooms/`, `items/`, `icons/`) aplicados nas magias (`viccs-spells`), catálogo de itens/vassouras/poções (`hmp-inventory`), materiais/lojas (`viccs-quests` / `viccs-locations.json`), consumíveis (`viccs-needs`) e HUD.
4. **Olho Mágico (`ALT + F`) + Remoção do Prompt Duplicado**:
   - **Prompt duplicado removido**: configurado `"standalonePrompt": false` em `server/data/hmp-interact.json` e suporte em `hmp-interact` (`server.js`/`client.js`) para que pontos interativos apareçam exclusivamente pelo Olho Mágico (`ALT`), mantendo as zonas de interação ativas no servidor.
   - **Tecla `F` funcionando com `ALT` pressionado**: como no Windows segurar `ALT` gera `WM_SYSKEYDOWN` em vez de `WM_KEYDOWN`, adicionado polling de alta frequência (`40 ms`) em `Key.isDown('f')` e `Key.isDown('enter')` enquanto `eyeOpen` está ativo (com trava anti-disparo duplo e soltura segura do `ALT`), acionando a loja/alvo imediatamente e fechando o Olho em seguida para não sobrepor a UI.

## Passos de Deploy na VPS

1. Pare o servidor (`ArcaneMPServer.exe`).
2. Extraia o `server.zip` sobre a raiz do servidor na VPS, substituindo os arquivos existentes em `resources/` e `data/` (atenção para `data/hmp-interact.json` e `data/viccs-locations.json`).
3. Caso ainda não tenha aplicado em deploys anteriores, execute `scripts/migration_accio_rp.sql` no MariaDB e atualize o manifesto do launcher com `launcher/manifest.json`.
4. Inicie o `ArcaneMPServer.exe` e valide:
   - Comprar/vender em lojas usando o saldo de Gringotts (ex.: `40 Galeões`);
   - HUD com ícones nas barras vitais, minimapa sem ponto azul duplicado e tecla `M` abrindo o mapa;
   - Segurar `ALT` e apertar `F` diante dos pontos do Beco Diagonal sem mensagem duplicada acima.

