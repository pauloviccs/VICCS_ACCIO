# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7m`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`677` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências, `0` entradas com barra invertida `\` e `0` arquivos secretos ou arquivos `*.test.js` incluídos).

- **Arquivo ZIP:** `server.zip` (`29.831.917` bytes)
- **SHA-256 (`server.zip`):** `5f9c947712b74208b32a766d1453cd58abb057d881ff08aac368bb2c984823d0`
- **Suíte de testes automatizados validada após todas as edições de código:** `212 / 212` aprovados em `11` arquivos `.test.js` (`0` falhas, `0` ignorados, `0` cancelados) + `node --check` em todos os `7` scripts JS alterados + validação JSON dos manifests e configurações.

## Novidades e Correções da `1.17.4.0.0.7m` (cumulativa com `1.17.4.0.0.7l`)

1. **Conserto definitivo do Mapa Mundial `M` e clique no Minimapa (Handshake CEF real) — [`viccs-ui/ui/worldmap/`](../../../server/resources/viccs-ui/ui/worldmap/app.js), [`viccs-ui/ui/hud/app.js`](../../../server/resources/viccs-ui/ui/hud/app.js), [`viccs-ui/client/main.js`](../../../server/resources/viccs-ui/client/main.js):**
   - **Causa raiz nos logs ([`logs/46/ArcaneMP.log`](../../../server/.agent/logs/46/ArcaneMP.log)):** `ui/worldmap/app.js` chamava `window.hmp.emit` / `window.hmp.on`, inexistentes no WebView CEF do ArcaneMP, impedindo o disparo de `viccs:ui:worldmap:ready` e mantendo a view oculta ao pressionar `M`. Além disso, `ui/worldmap/index.html` importava `../theme.css` inexistente (gerando bloqueio estrito de MIME), e o clique no minimapa da HUD usava `window.hmp.emit` em vez de `callEvent`.
   - **Correção:** Substituída a ponte CEF para `callEvent(...)` + `window.addEventListener(ev, e => e.detail)` no mapa mundial e `send('worldmap:toggle', {})` na HUD (`Web.on(hudView, 'worldmap:toggle', ...)` em `viccs-ui/client/main.js`), além de corrigir o import CSS para `../tokens.css`.

2. **Rework 1:1 Completo do Atlas Topográfico Medieval (Overland + Castelo de Hogwarts por Andares + Hogsmeade & Estação + Masmorras) — [`ui/assets/maps/`](../../../server/resources/viccs-ui/ui/assets/maps/), [`ui/worldmap/projection.js`](../../../server/resources/viccs-ui/ui/worldmap/projection.js), [`server/hl-world-atlas.json`](../../../server/resources/viccs-ui/server/hl-world-atlas.json):**
   - **Terras Altas 1:1 (`highlands-medieval.jpg`, `832x1248`, proporção `2:3`):** Gerado com Nano Banana sobre a topografia oficial 1:1 completa de *Hogwarts Legacy* (do Pântano do Vau do Norte até a Costa de Clagmar, Cabo da Mansão, Lago Marunweem e Costa de Poidsear — corrigindo o corte do sul existente na versão anterior), com matriz afim exata `UE4 <-> UV` calibrada contra pontos reais (`Arena Costa Norte`, `Arena Artes das Trevas`, `Estação de Hogsmeade`, `Arena Feldcroft`, `Hogwarts`), mais rótulos caligráficos sutis das 14 regiões e `60` marcos oficiais (`11` vilarejos, `3` arenas, masmorras e Chamas de Flu).
   - **Castelo de Hogwarts 1:1 + 4 Níveis/Andares (`hogwarts-castle-medieval.jpg` e `hogwarts-floor-{subsolo,terreo,salas,torres}.jpg`, `1024x1024`):** Planta arquitetônica estilo *Mapa do Maroto* calibrada em 1:1 sobre os 9 pontos reais de Hogwarts (`Grande Salão`, `Pátio do Viaduto`, `Grifinória`, `Sonserina`, `Corvinal`, `Lufa-Lufa`, `Ala Hospitalar`, `Gabinete do Diretor`, `Undercroft`) e populada com **58 aposentos, alas, pontes, pátios e Chamas de Flu** divididos pelos 4 andares verticais (`Subsolo & Masmorras`, `Térreo & Pátios`, `Biblioteca & Salas`, `Torres & Astronomia`), com troca interativa no mapa `M` e troca automática pela coordenada `Z` no Radar da HUD.
   - **Vila & Estação de Hogsmeade 1:1 (`hogsmeade-medieval.jpg`, `832x1248`, proporção `2:3`):** Composto em 1:1 ligando as ruas, pontes, rios e lojas da Vila de Hogsmeade (`23` locais e comércios oficiais) até o vale sul, linha férrea e **Estação de Hogsmeade** (`x=399893.84, y=-486100.69`), eliminando o borrão de zoom baixo no minimapa visto na versão anterior.
   - **Pergaminho Tático para Masmorras/Interiores (`dungeon-parchment.jpg`, `1024x1024`):** Textura cartográfica medieval aplicada automaticamente atrás da grade tática em interiores e masmorras sem mapa próprio (mantendo `diagon-medieval.jpg` para o Beco Diagonal).

3. **Correção do Radar da HUD e Nome da Região em Tempo Real — [`ui/hud/app.js`](../../../server/resources/viccs-ui/ui/hud/app.js), [`client/main.js`](../../../server/resources/viccs-ui/client/main.js):**
   - `client/main.js` agora lê `minimapState?.areaId || minimapState?.map || LocalPlayer?.location?.()?.areaId || 'Overland'`.
   - `projection.js` (`resolveRegionLabel` e `isSameWorldSpace`) identifica automaticamente **Estação de Hogsmeade**, **Vila de Hogsmeade**, **Hogwarts + Andar atual** e todas as **14 regiões das Terras Altas**, eliminando o fallback genérico `"Mundo Bruxo"` e mantendo blips/rotas de missões e waypoints consistentes entre Overland, Hogwarts e Hogsmeade.

4. **Correções de Inicialização e Banco de Dados no `viccs-admin` (`logs/46`) — [`blips-store.js`](../../../server/resources/viccs-admin/server/blips-store.js), [`package.json`](../../../server/resources/viccs-admin/package.json):**
   - Adicionado `name: 'create_viccs_map_blips'` na migration `version: 1` de `viccs-admin-blips` para `hmp-mysql.migrate` criar a tabela MariaDB `viccs_map_blips` sem cair no fallback JSON.
   - Declarado o export `'blips'` no array `mafiahub.exports` de `viccs-admin/package.json` para eliminar o aviso `Registering undeclared export 'blips'`.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- `server/data/viccs-admin-blips.json`
- Pastas `test/`, `tests/`, `node_modules/`, `.agent/`, `.packages/`, arquivos `*.test.js`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Pare o processo `ArcaneMPServer` na VPS e confirme que não há outra instância ativa na porta `27016`.
2. Envie `server.zip` (`29.831.917` bytes, SHA-256 `5f9c947712b74208b32a766d1453cd58abb057d881ff08aac368bb2c984823d0`) para a pasta pai de `server/` na VPS e extraia sobrescrevendo (`unzip -o server.zip`, preservando os arquivos secretos em `server/data/`).
3. Remova a pasta `server/.packages/` antes de iniciar para forçar a regeneração dos `.fwpak` de `viccs-ui` e `viccs-admin`.
4. Inicie o servidor e confira nos logs ausência dos avisos de migration/`blips` no `viccs-admin`; em jogo, pressione `M` e clique no minimapa para validar a abertura do Atlas 1:1 (Terras Altas, Castelo por andares, Hogsmeade + Estação e Beco Diagonal) e o rótulo de região em tempo real no canto inferior esquerdo.
