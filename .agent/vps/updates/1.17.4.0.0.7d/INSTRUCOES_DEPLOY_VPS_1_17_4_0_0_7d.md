# Pacote Cumulativo VPS — Versão `1.17.4.0.0.7d`

Atualização cumulativa para servidor **ArcaneMP `1.17.4` (FW `44.3.0`)**, empacotada em `server/` e `server.zip` (`621` arquivos de `server/server.json`, `server/data/` e `server/resources/`, verificados byte a byte com SHA-256 `0` divergências e `0` arquivos secretos de banco/webhooks incluídos).

- **Arquivo ZIP:** `server.zip` (`15.644.182` bytes)
- **SHA-256 (`server.zip`):** `7ca70a82138a2364490d71be718ed9edfa5d92e6a15c5e8dea39d34fd7420bcf`
- **Suíte de testes automatizados validada antes do empacotamento:** `193 / 193` aprovados (`0` falhas).

## Novidades incluídas na `1.17.4.0.0.7d` (cumulativo sobre `1.17.4.0.0.7a` / `7b` / `7c`)

1. **Modais e Formulários do Studio 100% orientados por Listas (`viccs-builder`):**
   - Aba **4. Diálogos & Recompensas**: removida a necessidade de memorizar IDs brutos (`sealed_letter:1`, `lumos`, flags, animações). Itens usam seletor pesquisável integrado ao catálogo real (`hmp-inventory`), feitiços puxam o catálogo do `viccs-spells`, flags usam lista unificada com opção rápida de criação, e cada opção conta agora com construtor visual de **Condições** em listas (`house`, `hasItem`, `hasSpell`, `flag`, `minGalleons`, `group`, `era`, `notClaimed`) e opção **Abrir Loja**.
   - Nós de diálogo suportam seleção em listas para **Animação HL**, **SFX (Hogwarts Legacy / Wwise)** e **VFX (Niagara `/Game/VFX/...`)** com botão de prévia instantânea.
   - Aba **3. NPCs & Funções**: campo de texto `shopId` substituído pelo seletor em lista `#sel-npc-shop` (lojas criadas no Studio + `hmp-shops`) com botão direto **"+ Criar / Editar Loja deste NPC"**, além do novo **Sub-sistema de Funções & Imersão** (ação ao interagir `F`, cargo mínimo, SFX/VFX de abertura e de transação).

2. **Sub-sistema "Create a Shop" & UI Diegética de Loja de NPC (`viccs-builder` + `hmp-shops`):**
   - Nova migration automática **`version: 3`** em MariaDB (`viccs_npc_shops`) para persistir lojas criadas no Studio e registrá-las dinamicamente no `hmp-shops` (`resource: 'viccs-builder'`, até 24 ofertas por loja em **Galeões**).
   - Nova aba **5. Criar Lojas (Comércio)** no `/builder`: seletor pesquisável com todos os itens cadastrados no `hmp-inventory` (filtros por categoria, ícones locais HL e preço sugerido), definição simples se o NPC **Vende ao Jogador**, **Compra do Jogador** ou **Ambos**, estoque ilimitado ou finito, vinculação direta ao NPC, personalização de mensagens (saudação + agradecimento de compra e venda) e botão **Testar Loja (NUI)**.
   - Nova NUI diegética do jogador (`ui/shop/` + `client/shop-view.js`): câmera suave no comerciante (`Camera.lookAt` / `Camera.restore`), balão vivo de fala/agradecimento, abas Comprar/Vender/Todos, filtro por categoria, controle de quantidade, saldo de Galeões em tempo real, gesto de agradecimento do NPC (`playClip`), SFX HL (`Audio.playSound` / `ViccsUi.audioCue`) e partículas Niagara (`Fx.spawn` / `Fx.destroy`).

3. **Correções de Integração Backend (`viccs-builder`):**
   - Corrigida chamada `shops?.open` para o fluxo `viccs-builder/server/shops.js` conectado a `hmp-shops` (`shops.register`, `transactions.buy`, `transactions.sell`).
   - Corrigidas chamadas `viccsUiApi.audioCue(player, { event })` em `dialogues.js` e `rewards.js` para passarem strings válidas (evitando `[object Object]`).
   - Corrigida entrega e checagem de itens em diálogos/recompensas para usar `hmp-inventory` (`inventory.add/remove/has`) com suporte completo a itens custom e `native:*`.

4. **Redesign do Menu Superior do Livro ESC (`viccs-ui/ui/book/`):**
   - Substituída a barra fixa de abas em múltiplas linhas (que deixava apenas 2 botões na linha inferior) por um **Botão Compacto de Menu do Livro** central no cabeçalho com ícone de grade, título da seção atual, contador de páginas e botões rápidos `< Q` / `E >`.
   - Ao clicar, expande o painel `.book-menu-drawer` em grade adaptativa simétrica com cantoneiras arcanas, mantendo equilíbrio visual em qualquer resolução de monitor e fechando ao selecionar a página, clicar fora ou pressionar `ESC`.

5. **Fechamento do Mapa Mundial (`M`) também com `ESC` (`viccs-ui/client/main.js`):**
   - Registrado atalho `native-world-map-close-esc` (`priority: 72`) e estado de transição/grace (`nativeMapCloseGraceUntil`) para que pressionar **`ESC`** enquanto o mapa nativo estiver aberto feche o mapa via `Game._closeMap()` / `Game._menuTabToggle('map', false)` **sem abrir** o Livro do Jogador.

## Arquivos preservados na VPS (NÃO incluídos no ZIP)

- `server/data/hmp-mysql.json`
- `server/data/hmp-webhooks.json`
- `server/data/viccs-characters.json`
- `server/data/viccs-core.json`
- Pastas `test/`, `node_modules/`, `.agent/`, logs e binários (`ArcaneMPServer`)

## Passos de Deploy na VPS

1. Parar o processo `ArcaneMPServer` na VPS.
2. Enviar `server.zip` (`15.644.182` bytes, SHA-256 `7ca70a82138a2364490d71be718ed9edfa5d92e6a15c5e8dea39d34fd7420bcf`) para a pasta raiz acima de `server/` na VPS e extrair sobrescrevendo os arquivos sob `server/`.
3. Iniciar `ArcaneMPServer`: o resource `viccs-builder` aplicará automaticamente a migration SQL **`version: 3`** criando `viccs_npc_shops` no MariaDB sem afetar tabelas existentes.
4. Confirmar nos logs inicialização limpa de `hmp-inventory`, `hmp-shops`, `viccs-ui` e `viccs-builder`.

## Validação Rápida Pós-Deploy

1. Abrir o Livro com `ESC` e clicar no botão central **Menu do Livro** para verificar a expansão limpa da grade sem sobra de linha inferior; navegar com `Q`/`E`.
2. Abrir o Mapa com `M` e pressionar `ESC`: o mapa deve fechar diretamente sem abrir o Livro do Jogador.
3. Abrir `/builder`: conferir aba **4** com listas de itens/feitiços/flags/condições e aba **5. Criar Lojas (Comércio)** criando uma loja, vinculando a um NPC na aba **3**, interagindo em jogo e comprando/vendendo com VFX, SFX e gesto de agradecimento do NPC.

