# Deploy Cumulativo — Versão `1.64.1.0.0.6d`

Este pacote acumula todas as entregas anteriores (`1.62.1.0.0.5b` → `1.64.1.0.0.6d` para **ArcaneMP `1.64.1`**) e adiciona o **Sistema Completo de Sentar e Deitar em Móveis Default de Hogwarts Legacy via Olho Mágico (`Alt` + `F`)**.

## Novidade Principal (`1.64.1.0.0.6d`) — Sentar e Deitar via Olho Mágico

1. **Catálogo Configurável de Móveis, Modelos e Animações de Hogwarts Legacy:**
   - [server/data/viccs-seating.json](../../../../server/data/viccs-seating.json) (e espelhos [viccs-seating.example.json](../../../../server/data/viccs-seating.example.json) e [seating.default.json](../../../../server/resources/viccs-ui/config/seating.default.json)) centralizam:
     - Todas as **10 categorias** (`bed`, `desk`, `chair`, `armchair`, `bench`, `couch`, `stool`, `stairs`, `wall`, `ground`) com ações (`Sentar`, `Sentar na Carteira`, `Deitar`), `yawOffset`, `positionOffset`, `exitOffset` e animações `enter` / `loop` / `exit` reais do *Hogwarts Legacy* diferenciadas por gênero (`male` / `female` / `neutral`);
     - Todos os **`PropTypeIDs`** nativos de móveis (`bed`, `chair1p`, `chair1x1p`, `loungechair`, `teachair`, `studydesk`, `desk1x1p`, `desk2p`, `officedesk`, `bench2p`, `bench2x2p`, `fireside`, `firesidebench2p`, `couch`, `couch2p`, `couch2x2p`, `couch3p`, `stooltall`, `stairssit`, `stairssit2p`, `stairs1p`, `wallsit`, `wall1x3p`, `groundsit`, `greathalltable*`, `table*p`);
     - Todos os modelos `SM_*` conhecidos do jogo (carteiras escolares `SM_HW_TableChair_C`, `SM_Desk_GRF`, `SM_Desk_Transfig_Flat_2s`, cadeiras de aula/biblioteca, poltronas comunais, bancos de pedra/madeira, banquetas de taverna, camas `SM_Bed_HM_Twin_B` e padrões regex fallback).

2. **Detecção Nativa, Direção Exata e Ocupação Autoritativa (`viccs-ui`):**
   - **Cliente ([`viccs-ui/client/main.js`](../../../../server/resources/viccs-ui/client/main.js)):** Enquanto segura `Alt`, `collectLocalSeatCandidates()` consulta `LevelObjects.seats()` (obtendo posição exata no chão `AnimStart` e orientação `yaw` do assento/cama) com fallback via `World.lineTrace` + `LevelObjects.describe` + `LevelObjects.objects` para móveis estáticos sem *StationComponent*. Ao aprovar, executa `LocalPlayer.anchor({ x, y, z, yaw, camera, seated })`, anima `enterClip` -> `loopClip` (`hold: true` replicado a todos os jogadores), exibe indicador diegético na HUD ([`hud/index.html`](../../../../server/resources/viccs-ui/ui/hud/index.html), [`hud/styles.css`](../../../../server/resources/viccs-ui/ui/hud/styles.css), [`hud/app.js`](../../../../server/resources/viccs-ui/ui/hud/app.js)) e permite levantar suavemente pressionando **`Espaço`**, **`W`** ou **`Alt` + `F` (`Levantar`)** com `exitClip` + `LocalPlayer.releaseAnchor(exitPos)`.
   - **Servidor ([`viccs-ui/server/seating.js`](../../../../server/resources/viccs-ui/server/seating.js), [`viccs-ui/server/service.js`](../../../../server/resources/viccs-ui/server/service.js), [`viccs-ui/server/main.js`](../../../../server/resources/viccs-ui/server/main.js)):** Carrega `viccs-seating.json`, resolve gênero do personagem, impede sentar/deitar em pontos em pé (`stand1p`, `vendor`, `patrol` etc.), bloqueia assentos já ocupados por outro jogador (`SeatingOccupancyTracker`) e limpa automaticamente ao levantar, desconectar ou descarregar personagem.

## Verificação de Integridade do Pacote

- **Sintaxe JS (`node --check`):** Todos os `.js` de `viccs-ui` validados sem erros
- **Validação JSON (`python -m json.tool`):** `viccs-seating.json`, `viccs-seating.example.json` e `seating.default.json` válidos
- **Testes automatizados (`node --test server/resources/viccs-*/test/*.test.js`):** **`144/144` aprovados** (`0` falhas, `0` pulados), validando todos os caminhos de animações contra `hmp-emotes/dist/emote_assets.json`
- **Arquivos empacotados:** `359` arquivos em `server/` (`0` divergências de SHA-256 em relação ao `server/` local; segredos `hmp-mysql.json`, `hmp-webhooks.json`, `viccs-characters.json` e `viccs-core.json` excluídos do pacote)
- **`server.zip`:** `12.938.527` bytes · `359` entradas POSIX (`/`, CRC válido) · SHA-256 `fe3f5e415a7d344ba5d602416e6d30e87b7f88a360cc40f289fd4c39be973895`

## Passos de Deploy na VPS (`ArcaneMP 1.64.1`)

1. Pare completamente o servidor (`ArcaneMPServer.exe`) na VPS.
2. Extraia o `server.zip` de `.agent/vps/updates/1.64.1.0.0.6d` sobre a raiz do servidor na VPS, sobrescrevendo todos os arquivos (mantenha intactos seus segredos locais `server/data/hmp-mysql.json`, `server/data/hmp-webhooks.json`, `server/data/viccs-characters.json` e `server/data/viccs-core.json`).
3. Inicie o `ArcaneMPServer.exe` e teste em jogo:
   - Aproxime-se de uma carteira de aula, cadeira, sofá, banqueta ou banco e segure `Alt`: deve exibir **`[F] Sentar · ...`** e, ao confirmar com `F`, posicionar e rotacionar o personagem na direção correta da mobília;
   - Aproxime-se de uma cama nos dormitórios e segure `Alt`: deve exibir **`[F] Deitar · Cama`** e deitar o personagem alinhado à cama;
   - Pressione **`Espaço`**, **`W`** ou use **`Alt` + `F` (`Levantar`)** para levantar na direção segura fora do móvel.

