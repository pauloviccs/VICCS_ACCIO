# Inventário e Itens — Sistema Futuro (Accio)

> Referência de comportamento: vídeo do Chronix (`~/workspace/accio-video/`, sheets e frames lidos, ex. `f0006.jpg`, hub `f0002.jpg`). Descrição em palavras próprias, sem copiar layout, textos ou identidade do Chronix. Destino visual: Nova IDV Accio. Estado do Accio verificado no repo local em 2026-12-17 (leitura de arquivos, sem executar o servidor).

## 1. O que o vídeo mostra (palavras próprias)

- O inventário abre como painel central sobre o mundo, com o minimapa ainda visível no canto — o jogador não sai da cena.
- No topo há abas que separam contextos: uma bolsa principal, equipamento e uma área de espaços rápidos. Ao lado, contadores resumem moeda, ocupação e peso carregado sobre o limite.
- A grade é de células quadradas uniformes: cada item ocupa um quadrado com ícone renderizado do próprio jogo (comida, ingredientes, frascos, materiais), alguns com número de pilha no canto. Há busca, um seletor de ordenação e contador de espaços usados.
- À esquerda, uma coluna estreita de espaços verticais sugere itens fixados/equipados separados da bolsa.
- Ao selecionar um item, o rodapé mostra nome e descrição curta e um botão de uso direto. Numa variação da tela, o detalhe vai para uma coluna à direita com imagem maior do item, nome, peso e o mesmo botão de usar.
- A aba de espaços rápidos troca a grade por uma roda circular de atalhos: o item selecionado fica no centro e os espaços ao redor recebem itens para acesso rápido durante o jogo.
- No hub de pausa, o inventário é um atalho de primeira classe (tecla dedicada exibida ao lado do nome), junto de moeda, percentuais de vida/fome/sede/mana e nível.

Leitura de design: o valor não está na grade em si, e sim em três coisas — ícones nativos reconhecíveis, detalhe+uso sem sair da tela, e a roda de espaços rápidos ligada ao mesmo inventário.

## 2. Estado atual do Accio (verificado no repo)

O Accio já tem inventário espacial mais profundo que o do vídeo. Não é um sistema a criar do zero; é um sistema a completar.

| Peça | Onde | Estado |
|---|---|---|
| Grade espacial 2D autoritativa | `server/resources/viccs-ui/ui/inventory/` + `grid-engine.js` (UMD Node/CEF) | Itens com `w×h`, rotação 90° com `R`, colisão AABB, ghost válido/inválido, auto-pack largest-first, arrastar com Pointer Events |
| Serviço autoritativo | `viccs-ui/server/inventory-grid-service.js` | Valida `place`/`rotate`/`organize`, compartimento seguro (`safe`), processa `magic_bag_expander`, emite consumo com VFX/SFX |
| Persistência | `viccs-ui/server/database.js`, migration v2 | `viccs_inventory_layouts` por `character_id`: `bonus_rows`, `bonus_weight_kg`, `placements_json`, `safe_pins_json` |
| Balanceamento | `viccs-ui/config/inventory-grid.default.json` (+ override `server/data/viccs-inventory.json`) | Grade 10×5 base até 10×10, peso base 35 kg até 85 kg, categorias PT-BR, aliases, raridade, VFX/SFX de uso por item |
| UI | `viccs-ui/ui/inventory/index.html` | Duas abas (Mochila Tática / Equipamento 3D com `AvatarPreview`), busca, filtros por categoria, barras de peso e células, compartimento seguro de 4, painel de inspeção 2.5D com nome/descrição/metadados, botões Girar/Seguro/Usar |
| Itens e ícones | `viccs-ui/server/hl-collectibles.js`, `viccs-needs/config/default.json`, `ui/assets/hl/items/` | Catálogo de colecionáveis HL com `w/h/peso/raridade/ícone`, consumíveis (bolo de caldeirão, sapo de chocolate, suco de abóbora, cerveja amanteigada…) com deltas de fome/sede/mana e ícones `fw://resources/viccs-ui/ui/assets/hl/items/*.png` |
| Economia | `viccs-economy` + skill `.agent/skills/economy-system.md` | Galeões/Sicles/Knuts, transações validadas e logadas no servidor, anti-exploit e rate limit |
| Documentação interna | `.agent/context/inventory-grid-system.md`, `.agent/skills/tarkov-dayz-grid-inventory.md` | Arquitetura, eventos e regras matemáticas já descritas |

Eventos atuais (não renomear sem migração): `invgrid:request|place|organize|safe` (WebView→servidor via ponte `hmp-inventory`), `viccs:inventory:grid:state`, `viccs:inventory:consumed`, `viccs:inventory:consumeFx`.

### Gap real (o que falta em relação ao vídeo e ao uso RP)

1. **Espaços rápidos em roda**: existe compartimento seguro de 4 fixados, mas não há roda radial de atalhos atribuível (item → espaço da roda → uso por tecla/roda no mundo). É o maior gap funcional.
2. **Prévia de efeito no detalhe**: a inspeção mostra peso/dimensões/categoria, mas não os deltas que o uso causa (fome/sede/mana/vida de `viccs-needs`), nem aviso de desperdício quando a barra já está cheia.
3. **Ordenação nomeada**: há auto-pack, mas não ordenação por critério escolhido (nome, peso, categoria, raridade, recente) preservando posições manuais quando o jogador quer.
4. **Cobertura de ícones nativos**: parte do catálogo usa ícones próprios em `ui/assets/hl/`; itens nativos `native:*` do `hmp-inventory` (ícones oficiais em `fw://resources/hmp-inventory/dist/icons/...`) precisam de auditoria de cobertura — item sem ícone cai em genérico e quebra a leitura.
5. **Ações sociais do item**: entregar a jogador próximo e largar no chão como prop interativo não aparecem como fluxo fechado na UI atual (a skill de economia prevê comércio P2P, mas a ação a partir do tile não está especificada).
6. **Peso como consequência**: peso é exibido e limitado, mas não há regra de sobrecarga (lentidão, impossibilidade de correr/voar) nem comunicação disso na HUD.

## 3. Implementação proposta (viccs-core / viccs-ui)

Princípio: estender `viccs-ui` (dono atual do inventário) e expor contratos pelo `viccs-core`; nenhum resource novo. Servidor é a única fonte da verdade; a WebView só pede e desenha.

### 3.1 Roda de espaços rápidos

- Modelo: 8 espaços por personagem, cada um referencia uma `key` de instância já existente no inventário (mesma chave `c:<nome>:<slot>` / `n:<itemId>:<variação>` do layout). A roda não duplica item; se a pilha zera, o espaço esvazia sozinho.
- Atribuir: arrastar do tile para a roda dentro do inventário, ou botão "Atribuir à roda" na inspeção. Remover: arrastar para fora / botão limpar. Trocar dois espaços: arrastar um sobre o outro.
- Usar no mundo: segurar tecla da roda abre overlay radial sem foco total (ver §6), soltar sobre o espaço usa o item pelo mesmo caminho autoritativo do botão Usar. Teclas numéricas opcionais por configuração (ver `configuracoes-chat-voz.md`).
- Validação no servidor: item pertence ao personagem, é usável, cooldown por item respeitado, distância/estado (morto, em duelo, em aula) conforme regra do item.

### 3.2 Detalhe do item completo

- Inspeção passa a mostrar: ícone grande, nome, categoria, raridade, peso unitário e da pilha, dimensões `w×h`, quantidade, descrição, e bloco de efeitos (deltas de necessidades/mana/vida lidos da config de `viccs-needs`, nunca hardcoded na UI).
- Se o efeito seria desperdiçado (ex.: fome em 100%), o botão Usar continua disponível, mas com aviso discreto "efeito reduzido" — decisão do jogador, sem bloqueio silencioso.
- Ações contextuais por tipo: Usar/Consumir, Equipar (vai para a aba Equipamento), Atribuir à roda, Fixar no seguro, Entregar (jogador próximo), Largar. Ação indisponível aparece desabilitada com motivo em tooltip, não some.

### 3.3 Ordenação e busca

- Ordenar por: personalizada (manual, padrão), nome, categoria, peso, raridade. Ordenação automática roda o auto-pack existente com critério de desempate trocado; voltar para "personalizada" restaura o último layout manual salvo.
- Busca filtra por nome e categoria sem mover itens (destaque visual, resto esmaecido), para não destruir a organização espacial do jogador.

### 3.4 Entregar e largar (server-authoritative)

- Entregar: servidor verifica distância máxima, inventário do destinatário (espaço na grade + peso) antes de mover; transferência atômica com log (mesma disciplina da economia). Sem espaço no destino, nada se move e o remetente recebe o motivo.
- Largar: cria prop no mundo com o asset nativo do item quando existir mapeamento; sem mapeamento, usa prop genérico discreto (saco/pacote) — nunca inventar modelo. Item largado tem dono temporário e expiração configurável; pegar exige espaço+peso validados.

### 3.5 Eventos (convenção `viccs:{resource}:{ação}`)

Novos, sem quebrar os atuais:

- `viccs:ui:inventory:quickslotAssign` — cliente→servidor `{ slot, key|null }`
- `viccs:ui:inventory:quickslotUse` — cliente→servidor `{ slot }`
- `viccs:ui:inventory:quickslotsState` — servidor→cliente `{ slots: [{slot,key,itemId,amount,icon}] }`
- `viccs:ui:inventory:giveRequest` — `{ key, amount, targetPlayerId }`
- `viccs:ui:inventory:dropRequest` — `{ key, amount }`
- `viccs:ui:inventory:actionResult` — `{ ok, action, reason? }` para toda ação nova (sucesso também confirma, para a UI sair do estado "aguardando")
- Manter `viccs:inventory:consumed` / `consumeFx` como fonte do feedback de consumo, inclusive quando o uso vem da roda.

Toda ação: rate limit por jogador, validação de posse, log de auditoria para entregar/largar (quem, o quê, quanto, para quem/onde).

## 4. Migrations incrementais

Seguir o padrão existente (`mysql.migrate('viccs-ui', [...])`, versões sequenciais, nunca editar versão já aplicada):

- **v3** — `viccs_inventory_quickslots`: `character_id`, `slot_index` (0–7), `item_key`, `updated_at`; PK `(character_id, slot_index)`. Sem FK rígida para o item (a instância vive no `hmp-inventory`); limpeza preguiçosa quando a chave some.
- **v4** — coluna `sort_mode` em `viccs_inventory_layouts` (`custom|name|category|weight|rarity`, padrão `custom`) + `manual_placements_json` para restaurar o layout manual após ordenação automática.
- **v5** (se largar for aprovado) — `viccs_world_drops`: `id`, `item_key`, `item_id`, `amount`, posição, `dropped_by`, `expires_at`, índice por expiração. Limpeza por job do servidor, não por cliente.

Cada migration com fallback em memória equivalente ao já existente em `database.js` (sem MySQL, o sistema degrada sem quebrar a abertura do inventário).

## 5. Assets nativos HL (conforme guias do repo)

Fontes: `.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md` e `contexto_de_arquitetura_e_assets_arcanemp_chronix.md`.

- Ícone de item na WebView é PNG extraído (FModel, `Phoenix/Content/UI/Icons/...` → exportar `.png` com alpha), nunca `.uasset`/`.dds` no HTML. Preferir o ícone oficial já servido pelo `hmp-inventory` (`fw://resources/hmp-inventory/dist/icons/...`) para itens `native:*`; ícone próprio em `viccs-ui/ui/assets/hl/items/` só para item customizado do Accio.
- Asset de mundo (prop do item largado, VFX de consumo) não se extrai: referencia-se o caminho `/Game/<pasta>/<Nome>.<Nome>` e o cliente carrega do jogo instalado. Caminho ainda não confirmado entra no catálogo central com marcação de pendência de extração, nunca como chute em código de gameplay.
- Catálogo centralizado: item → ícone, prop, VFX, SFX num único registro (config/registry), servidor envia só o ID semântico; cliente resolve o caminho.
- Áudio de uso/abertura: eventos Wwise one-shot via `hmp-audio` (cliques de menu, moeda, página), com teto de duração como já faz `viccs-ui` (`audio.maxCueDurationSeconds`).
- Equipamento 3D continua com `AvatarPreview` e `backdrop: { match: true }` para a cor de fundo casar com o painel (ver §6).

## 6. UI na Nova IDV e regras do ArcaneMP

- Tokens: fundo bordô/quase-preto `#0A0808`, superfícies `#141010`/`#1D1515`, ouro `#D89B35` e ouro claro `#F5D276`, tinta `#f3ede2`. Títulos em Cinzel maiúsculas com respiro; corpo em Plus Jakarta Sans; números tabulares. Fontes locais empacotadas no resource (CEF pode estar sem CDN).
- Sem emoji: ícones são os PNG nativos do HL ou SVG de traço próprio (como os `ui/assets/hud/*.svg` atuais). Contenção: um acento dourado por estado, sem brilho em tudo.
- Tema por casa via `[data-house-theme]` no root da view, tingindo acentos e ghost de arrasto — sem trocar a base bordô/ouro.
- WebView CEF sem GPU (docs.arcane.mp, "Web views"): nada de WebGL/Three.js na página; animar só `transform`/`opacity`; pausar canvas/rAF com a view oculta; arquivos da página listados em `files` do manifest (`package.json` → `mafiahub.files`, hoje `ui/**/*`) e servidos por `fw://resources/viccs-ui/ui/...`, com caminhos relativos dentro da página.
- Foco/input: inventário aberto é view focada — recebe todo teclado/mouse, inclusive Esc, e os keybinds do jogo não disparam. A página não devolve foco sozinha: Esc e botão fechar pedem ao script cliente, que desfoca/oculta. A roda de espaços rápidos é o oposto: overlay sem foco enquanto a tecla está segurada, para não travar movimento nem câmera; a seleção é por direção do mouse, confirmada ao soltar.
- `AvatarPreview`: figura desenhada um ou dois frames atrás da página; não animar o retângulo transparente (`#hole`) enquanto visível — revelar depois que a transição assenta, com `backdrop.match: true` para o fundo acompanhar o painel em qualquer hora do dia. Um preview por vez; abrir outro substitui.

## 7. Riscos e bugs prováveis

- **Duplicação em entregar/largar**: qualquer caminho que credite antes de debitar duplica item. Ordem obrigatória: validar destino → debitar origem → creditar destino, com log; em falha no meio, compensar e registrar.
- **Chave órfã na roda**: item consumido/vendido deixa espaço apontando para nada. Estado da roda é derivado do inventário a cada envio; espaço inválido volta vazio sem erro para o jogador.
- **Grade cheia ao receber**: entrega/coleta sem checar `w×h` + peso gera item invisível. Reusar `canPlaceItem`/`findFirstFreeSpot` do `grid-engine.js` no servidor antes de aceitar.
- **Layout legado maior que a capacidade**: já previsto na skill (células virtuais extras); ordenação automática não pode esconder item.
- **Foco preso**: fechar a view sem desfocar trava o jogador sem controles. Todo caminho de fechamento (Esc, botão, troca de personagem, morte) passa pelo mesmo `close` do cliente.
- **Ícone pesado em massa**: grade cheia com PNGs grandes degrada o CEF sem GPU. Ícones em tamanho de tile, carregamento preguiçoso fora da área visível, sem sombra/blur por tile.
- **Sobrecarga punitiva demais**: se peso passar a travar movimento, testar com a capacidade atual (35–85 kg) antes de apertar; comunicar na HUD, nunca punir em silêncio.

## 8. Critérios de aceite

- [ ] Atribuir, trocar e limpar espaços da roda persiste após relogar; usar pela roda consome do mesmo inventário e dispara o mesmo feedback de consumo do botão Usar.
- [ ] Detalhe de consumível mostra deltas reais da config de necessidades; com barra cheia, aviso de efeito reduzido aparece e o uso continua possível.
- [ ] Ordenações por nome/categoria/peso/raridade funcionam e voltar a "personalizada" restaura o layout manual anterior.
- [ ] Entregar para jogador sem espaço/peso não move nada e informa o motivo; entrega válida é atômica e aparece no log.
- [ ] Item nativo sem ícone oficial cai em ícone genérico da IDV (não quebra layout) e entra numa lista de pendências de extração.
- [ ] Abrir/fechar inventário e roda em sequência não deixa foco preso nem HUD duplicada; Esc sempre volta ao mundo.
- [ ] Grade cheia (100 células) abre e arrasta sem travamento perceptível no CEF.

## 9. Prompt para o Antigravity

```text
Contexto: Accio Roleplay (Hogwarts Legacy RP no ArcaneMP). Leia antes de codar:
- .agent/context/inventory-grid-system.md
- .agent/skills/tarkov-dayz-grid-inventory.md
- .agent/skills/visual-consistency-and-magic-motion.md
- .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md
- Docs oficiais: https://docs.arcane.mp (Web views, Avatar preview)
- Este arquivo: sistemas-futuros/inventario-itens.md

Tarefa: completar o inventário existente do viccs-ui (NÃO recriar a grade):
1) Roda de 8 espaços rápidos atribuível a partir do tile/inspeção, uso no mundo
   segurando tecla (overlay sem foco), persistência em migration v3 do viccs-ui.
2) Inspeção com deltas de necessidades/mana lidos da config do viccs-needs e
   aviso de efeito reduzido com barra cheia.
3) Ordenação por nome/categoria/peso/raridade preservando layout manual
   (migration v4).
4) Entregar a jogador próximo e largar no chão, server-authoritative,
   atômicos, com log e validação de espaço/peso via grid-engine.js.
Eventos novos no padrão viccs:ui:inventory:* descritos no arquivo; não renomear
eventos atuais. UI na Nova IDV (#0A0808, ouro #D89B35/#F5D276, Cinzel + Plus
Jakarta Sans, sem emoji, tema por casa). CEF sem GPU: sem WebGL, animar só
transform/opacity. AvatarPreview com backdrop.match e #hole sem animação.
Entregue em etapas testáveis, com testes do serviço e lista de ícones nativos
pendentes de extração. Não invente caminhos /Game/... não confirmados.
```
