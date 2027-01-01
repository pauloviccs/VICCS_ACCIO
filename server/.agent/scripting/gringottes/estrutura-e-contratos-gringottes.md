# Estrutura e contratos — Gringottes · Baú e Conta por Personagem

> Desenho proposto para a Fase 0 confirmar ou corrigir contra o disco. Nada aqui é regra
> fechada além do que está marcado como tal. Destino no repositório:
> `.agent/implementation-plans/gringottes/estrutura-e-contratos-gringottes.md`

**Palavras de precisão: character-bound storage, atomic transfer, invariant.**

## 1. Onde o sistema mora — decisão da Fase 0

Duas opções, uma verdade só:

- **Estender `viccs-economy`** — a conta nasce ao lado de saldo, extrato e Cristais, reaproveitando
  config, `balance.manifest.json` e testes existentes. Risco: resource crescer demais e misturar
  moeda com item.
- **Resource novo `viccs-gringottes`** — dono único do baú, dependendo de `viccs-economy` (Cristais
  e extrato), do inventário (`viccs-ui`) e de `viccs-characters` (exclusão). Risco: mais um
  resource para pacote, boot e painel.

Critério: dono único do estado, sem ciclo de dependência, no padrão dos resources `viccs-*`.
A Fase 0 decide com prova; o restante deste arquivo vale para qualquer uma das duas.

## 2. Arquivos novos e alterados (proposta por frente)

| Frente | Arquivos |
|---|---|
| A · Conta e NPC | Diálogo e spawn do banqueiro via `viccs-builder` (config do NPC, posição em Gringottes, blip `blip_bank` já existente) |
| B · Persistência e transferência | Módulo do baú no resource dono (servidor), integração com `viccs-ui/server/inventory-grid-service.js` |
| C · Capacidade e expansão | Motor de capacidade no resource dono, débito via `viccs-economy/server/crystals.js`, chaves novas no `config/default.json` e no `balance.manifest.json` |
| D · Interface | Tela do baú em `viccs-ui/ui/` (página própria ou evolução de `ui/book/gringottes-tab.js`, conforme a decisão de acesso), ícones HL originais de nome raw em `ui/assets/hl/` |
| E · Painel | Seção de Gringottes em `web_accio_adminDashboard/` lendo o `balance.manifest.json` do resource dono |
| F · Ciclo de vida | Gancho na exclusão em `viccs-characters/server/` e prova de que morte/desmaio não alcançam o baú |
| QA · Testes | `server/tests/fix-30<wave>-gringottes-*.test.js` no padrão da wave, mais testes do resource dono |

## 3. Estado persistido (proposta de tabelas)

Nomes a confirmar com o padrão real do banco na Fase 0 (o contexto do projeto registra 91
tabelas; seguir a convenção vigente, sem inventar prefixo novo).

- **Contas** — uma linha por personagem: `character_id` (chave primária), `opened_at`,
  `expansions_purchased`. Sem linha = conta não aberta; abrir de novo nunca duplica nem apaga.
- **Itens do baú** — linhas por personagem: `id`, `character_id`, `item_id`, `quantity`,
  metadados na mesma representação do inventário (durabilidade, vínculo, origem), posição na
  grade se a UI guardar ordenação manual.
- **Extrato** — reaproveitar o extrato existente (`hmp-banking` / economia) para abertura,
  expansão e movimentações relevantes; não criar segundo extrato.

Capacidade **não** é coluna gravada como verdade: é calculada no servidor a partir de nível do
personagem, config e expansões compradas. Se algum cache existir, ele se reconstrói da fonte.

## 4. Configuração (painel de balanceamento)

Chaves propostas, todas editáveis com histórico, undo e RBAC:

| Chave | Valor inicial | Observação |
|---|---|---|
| `gringottes.baseCapacity` | 300 | Regra fechada pelo Paulo |
| `gringottes.levelSteps` | nível 20 +100, 40 +100, 60 +100 | Níveis propostos; +100 três vezes até o 60 é regra fechada |
| `gringottes.expansion.size` | +100 | Proposta, a fechar |
| `gringottes.expansion.priceCrystals` | a fechar | Preço é decisão de economia do Paulo; sem valor inventado |
| `gringottes.expansion.maxPurchases` | a fechar | Teto de expansões por personagem |
| `gringottes.access.escReadOnly` | ligado/desligado | Só existe se a decisão aprovar consulta pelo ESC |

## 5. Contratos cliente ↔ servidor (proposta)

Cliente pede, servidor valida e responde. Nenhum número do cliente é confiado.

- `gringottes:openAccount` — só perto do NPC, só sem conta; responde capacidade inicial ou o
  motivo da recusa em PT-BR.
- `gringottes:getState` — conta, capacidade (usado, total, origem de cada parcela), itens do baú
  e preço da próxima expansão, se houver.
- `gringottes:deposit` / `gringottes:withdraw` — item e quantidade; servidor valida conta,
  distância do NPC, capacidade e item permitido; transferência atômica, resposta com o estado
  novo ou recusa com motivo.
- `gringottes:buyExpansion` — servidor valida saldo de Cristais e teto, debita uma vez, soma uma
  vez, registra no extrato e responde a capacidade nova.
- Eventos do servidor para o cliente: degrau de nível liberado, capacidade alterada por config
  do painel, conta aberta. Sem polling da UI.

## 6. Regras de validação no servidor

- Sem conta aberta, nada deposita, retira ou compra — a resposta ensina o caminho: ir a
  Gringottes e falar com o NPC.
- Longe do NPC, movimentação recusada (se a decisão for acesso presencial), com motivo em PT-BR.
- Baú cheio, item não permitido, quantidade inválida e saldo insuficiente recusam sem mudar
  estado nenhum — nem item, nem Cristal, nem capacidade.
- Retry da mesma operação não duplica: idempotência ou validação de estado que torna a segunda
  chamada inofensiva, provada em teste.
- Personagem de outro jogador nunca é alcançável: toda operação resolve o personagem pela sessão,
  nunca por id vindo do cliente.

## 7. O que a Fase 0 precisa confirmar neste desenho

1. Nome e formato reais das tabelas e da representação de item do inventário.
2. Se a transferência atômica cabe numa transação só ou precisa de operação compensatória — e a
   prova com desconexão no meio.
3. Se o extrato existente aceita os eventos do baú ou se abertura/expansão bastam nele.
4. Se a tela do baú é página própria ou evolução do Cofre do ESC, conforme a decisão de acesso.
5. Quais arquivos gitignored novos precisam entrar no pacote da VPS.
