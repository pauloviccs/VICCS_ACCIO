# Plano de implementação — Gringottes · Baú, Armazenamento e Conta por Personagem

> Accio Roleplay | HL · registrado em 31/12/2026 a partir das regras fechadas pelo Paulo.
> Destino no repositório: `.agent/implementation-plans/gringottes/plano-implementacao-gringottes.md`
> Arquivos irmãos: `contexto-gringottes.md`, `prompt-antigravity-gringottes.md`,
> `estrutura-e-contratos-gringottes.md`, `checklist-aceite-gringottes.md`.

**Palavras de precisão: character-bound storage, atomic transfer, invariant.**

- **Character-bound storage** — armazenamento vinculado ao personagem, não à conta do jogador.
- **Atomic transfer** — transferência tudo-ou-nada entre mochila e baú; o item nunca existe nos
  dois lugares nem em nenhum.
- **Invariant** — o que nunca pode quebrar, com prova ou contraexemplo: sem dupe, sem capacidade
  negativa, sem baú órfão, sem morte tocando no cofre.

## 1. O que é

Gringottes é o **checkpoint do jogador**: o banco onde ele guarda itens com segurança, em escala
considerável desde o começo, crescendo com o nível do personagem e com expansão vendável por
Cristais. Não é um baúzinho de emergência nem um segundo inventário portátil: é um destino no
mundo, com ritual de abertura e confiança absoluta de que nada some.

## 2. Regras fechadas pelo Paulo (31/12/2026) — não reabrir sem ele

1. **Capacidade:** começa com **300** de armazenamento; libera **+100 três vezes até o nível 60**
   (teto de 600 pela progressão). Base, degraus e nível-teto são **configuráveis** no painel de
   balanceamento, sem mexer em código.
2. **Expansão com Cristais:** além da progressão, o jogador pode **comprar expansão** de banco com
   Cristais. A venda futura na loja já nasce prevista no desenho. Cristais são conveniência, nunca
   poder, e **nunca convertem para Galeões**.
3. **Abertura presencial:** para abrir a conta (baú/storage), o jogador precisa **ir até Gringottes
   e falar com o NPC**. Sem conta automática ao criar o personagem.
4. **Conta unitária por personagem:** uma conta por personagem — baú, capacidade e expansões
   separados por personagem. Nada vaza entre personagens do mesmo jogador pelo banco.
5. **Morte não toca no baú:** ao morrer (e no desmaio), tudo que está em Gringottes fica guardado,
   intacto. O que o personagem carrega segue as regras de morte de sempre.
6. **Exclusão só com o personagem:** os itens de Gringottes apenas são deletados se o personagem
   dono da conta também for. Sem expiração, sem limpeza automática, sem sumiço silencioso.
7. **Uma conta só, sem estado duplicado:** o baú conversa com o que já existe — o Cofre de
   Gringottes do ESC (piloto da wave 12u: saldo, conversão e extrato) e o `hmp-banking` — sem criar
   uma segunda verdade de saldo ou de itens.

## 3. Estado atual conferido (base para a Fase 0, não presunção)

- **Cofre do ESC existe** (12u, commit `bfcf239`; payload e atalho ajustados na 12v):
  `server/resources/viccs-ui/ui/book/gringottes-tab.js` + `gringottes-tab.css`, fechadura mecânica
  de latão em SVG, saldo/conversão Galeões/Sicles/Nuques e extrato real de `hmp-banking`, com
  apoio de `server/resources/viccs-economy/server/main.js`. **Baú de itens ainda não existe** —
  é este sistema.
- **Economia e Cristais:** `server/resources/viccs-economy/` (`server/main.js`, `server/service.js`,
  `server/crystals.js`, `config/default.json`, `config/balance.manifest.json`,
  `test/service.test.js`). As RPCs de crédito/débito de Cristais no Supabase têm `EXECUTE`
  revogado de `anon`/`authenticated` — débito passa pelo servidor, com guardrail.
- **Inventário:** grade em `server/resources/viccs-ui/ui/inventory/` (`app.js`, `grid-engine.js`),
  serviço em `server/resources/viccs-ui/server/inventory-grid-service.js`, config em
  `server/resources/viccs-ui/config/inventory-grid.default.json` e patch local do `hmp-inventory`
  documentado em `.agent/context/hmp-inventory-local-patch.md`. Como espaço, peso e pilha (stack)
  são contados hoje é pergunta da Fase 0, com prova no código.
- **Personagens:** `server/resources/viccs-characters/` (`server/database.js`, `server/service.js`,
  `server/handlers.js`, `server/supabaseBridge.js`) — onde a exclusão de personagem mora e onde o
  baú precisa ser apagado junto, na mesma operação.
- **NPCs e mundo:** `viccs-builder` cria NPCs, diálogos e lojas; o blip de banco (`blip_bank`) já
  entrou nos 12 blips em tinta sobre papel da 12u.
- **Painel de balanceamento:** `web_accio_adminDashboard/` com hot-reload, histórico, undo e RBAC;
  cada resource declara o que é balanceável no seu `config/balance.manifest.json`.
- **Testes:** suíte do servidor em `server/tests/fix-30*.test.js` mais os testes por resource.

## 4. Fase 0 — somente leitura, zero código alterado

Antes de codar, provar contra o disco (arquivo e linha, não memória):

1. Onde a conta mora sem duplicar estado: estender `viccs-economy` ou resource novo
   (`viccs-gringottes`)? Critério: dono único do estado, sem ciclo de dependência, no padrão dos
   resources `viccs-*` existentes. Checar upstream do ArcaneMP antes de qualquer patch em `hmp-*`.
2. Como o inventário conta espaço, peso e pilha hoje (`inventory-grid-service.js`,
   `inventory-grid.default.json`, patch do `hmp-inventory`) e qual unidade a capacidade 300 usa.
3. Como um item é identificado e movido hoje (id, quantidade, metadados/durabilidade, item
   vinculado, item de quest) e onde a transferência mochila ↔ baú pode ser atômica de verdade —
   inclusive com desconexão no meio da operação.
4. Como Cristais debitam hoje (`viccs-economy/server/crystals.js` + RPCs) e como a expansão debita
   uma vez só, soma uma vez só e registra no extrato.
5. Como a exclusão de personagem funciona hoje (`viccs-characters`) e onde o baú entra na mesma
   operação, sem órfão.
6. Como morte e desmaio tratam o inventário hoje, provando que nenhum caminho alcança o baú.
7. Como o NPC banqueiro é criado e posicionado (builder, diálogo, prompt diegético) e qual modelo
   de duende banqueiro existe nos assets HL originais.
8. O que o Cofre do ESC já mostra e o que ele passaria a consultar, sem virar atalho de
   movimentação se a decisão for acesso presencial.

**Saída da Fase 0:** relatório curto e denso com prova por arquivo, as decisões da seção 5 com
proposta fundamentada e o desenho final de tabelas, eventos e config. **Parar e aguardar a
aprovação do Paulo antes de implementar.**

## 5. Decisões abertas — fechar com o Paulo a partir da Fase 0

| Decisão | Proposta inicial (não é regra fechada) |
|---|---|
| Níveis exatos de cada +100 | 20 → 400, 40 → 500, 60 → 600 (um degrau por terço da jornada) |
| Unidade da capacidade | Mesma unidade da mochila; pilha ocupa um espaço só |
| Expansão com Cristais | +100 por expansão; preço e teto de compras a fechar (economia de Cristais, proposta v2 aguardando cofundador e gateway — não inventar preço) |
| Onde compra a expansão | No NPC e, futuramente, na loja; débito e registro idênticos nos dois |
| Acesso depois de aberta | Movimentação só presencial; ESC, se entrar, só consulta |
| O que pode guardar | Definir exceções: item de quest, vinculado, móvel de Housing, moeda física (Galeões são saldo do `hmp-banking`, não pilha no baú) |
| NPC banqueiro | Nome, modelo, posição em Gringottes e horário, se houver |
| Guichês futuros | Gringottes único para sempre ou outros pontos no futuro |

## 6. Desenho proposto (confirmar ou corrigir na Fase 0)

Detalhe de arquivos, tabelas, eventos e chaves de config em
`estrutura-e-contratos-gringottes.md`. Resumo:

- **Conta:** uma linha por personagem (`character_id` como chave), com data de abertura e
  expansões compradas. Capacidade total = base configurável + degraus de nível liberados +
  expansões × tamanho da expansão — calculada no servidor, nunca confiada ao cliente.
- **Itens do baú:** linhas por personagem com id do item, quantidade e metadados, na mesma
  representação que o inventário usa — sem formato paralelo que precise de tradução.
- **Transferência atômica:** depositar e retirar são operações do servidor, validadas (conta
  aberta, capacidade, item permitido, distância do NPC) e tudo-ou-nada; retry e desconexão não
  duplicam nem apagam. Toda recusa volta com motivo em PT-BR.
- **Expansão:** débito de Cristais pelo caminho existente, com guardrail; sem saldo ou no teto,
  recusa honesta sem debitar; sucesso soma capacidade na hora e entra no extrato.
- **Interface:** tela do baú na IDV bordô e ouro, rica como o inventário — grade com ícones
  originais HL de nome raw, busca, filtros, ordenação, capacidade sempre visível (usado de
  total), depositar/retirar com arrastar e soltar e clique, estados vazio/cheio/recusado em
  PT-BR, zero texto truncado, modal sem quebrar nem sobrepor, sem emoji no front-end.
- **Painel:** base, degraus, tamanho/preço/teto da expansão editáveis com histórico, undo e RBAC,
  declarados no `balance.manifest.json` do resource dono.
- **Ciclo de vida:** morte e desmaio ignoram o baú por construção; exclusão do personagem apaga
  conta e conteúdo na mesma operação, com aviso claro antes de confirmar.

## 7. Frentes de implementação (swarm, escopo exclusivo)

Contagem de frentes = frentes independentes de verdade. Escopo de arquivos exclusivo por frente,
integrador único, QA somente leitura. Ajustar os donos conforme a Fase 0.

- **Frente A — Conta e NPC banqueiro:** diálogo de abertura (explica capacidade, regras e
  expansão em PT-BR), abertura única da conta, visitas seguintes abrem o baú, blip e prompt
  diegético. Reabrir conversa nunca cria segunda conta nem apaga a existente.
- **Frente B — Persistência e transferência atômica:** tabelas/estado do baú, depositar/retirar
  validados no servidor, anti-dupe com desconexão e retry, integração com o inventário existente.
- **Frente C — Capacidade e expansão:** motor de capacidade (300, degraus, expansões) lido da
  config com hot-reload, aviso ao liberar degrau subindo de nível, compra de expansão com Cristais
  e registro no extrato.
- **Frente D — Interface do baú:** tela completa na IDV, gestos iguais aos da mochila, busca,
  filtros, ordenação, capacidade visível e feedback honesto; consulta pelo ESC somente se a
  decisão aprovar, e só leitura.
- **Frente E — Painel de balanceamento:** seção de Gringottes no painel da equipe com os campos
  da seção 6, histórico, undo e RBAC.
- **Frente F — Ciclo de vida:** morte/desmaio sem tocar no baú (com prova), exclusão do personagem
  apagando conta e conteúdo juntos, aviso prévio na tela de exclusão.
- **QA somente leitura:** caçar dupe, órfão, capacidade negativa, débito duplo, teste vacuously
  true e texto truncado; parecer com severidade antes da integração.

## 8. Invariantes e testes

Cada invariante vira teste automatizado na suíte do servidor (`server/tests/fix-30*.test.js`, no
padrão da wave) e item do checklist de aceite:

1. Sem dupe: depositar/retirar com desconexão e retry no meio nunca duplica nem some com item.
2. Sem capacidade negativa e sem depositar além do total — baú cheio recusa com motivo em PT-BR.
3. Uma conta por personagem: abrir de novo não cria segunda conta; personagens do mesmo jogador
   não enxergam o baú um do outro.
4. Morte e desmaio nunca tocam no conteúdo do cofre, em nenhum caminho de código.
5. Exclusão do personagem apaga conta e conteúdo juntos, sem órfão e sem ressurreição.
6. Expansão debita Cristais uma vez só, soma capacidade uma vez só e fica no extrato; sem saldo
   ou no teto, nada debita.
7. Capacidade recalcula certo ao subir de nível, ao editar a config no painel e ao relogar.
8. Suítes verdes, boot limpo, QA sem bloqueador.

## 9. Aceite em jogo (Paulo, 1360×768 e 1920×1080)

Checklist completo em `checklist-aceite-gringottes.md`: abrir a conta no NPC, depositar, retirar,
encher o baú, subir de nível e liberar degrau, comprar expansão, morrer com o baú cheio, relogar,
e excluir um personagem de teste conferindo que o baú foi junto. Cada aceite marcado no dashboard
(aba Gringottes e Testes de Fases).

## 10. Entrega

Padrão do projeto: commit isolado, push sem `--force`, pacote da wave auditado com zero segredo,
rollback `pre_<wave>`, manifest sem BOM, virada no Supabase só depois de servidor rodando e
pacote baixável com HTTP 200 e hash conferido, deploy na VPS na janela. Número da wave: a próxima
livre a partir da `1.20.3.0.0.12v`, conferida no disco. Sem burocracia dentro do Antigravity
(Trello, Notion e dashboard são depois, fora dele) — tokens vão para código, testes e evidência.

## 11. Fora de escopo desta leva

- Mercado entre jogadores e mercado global (próximo passo do Life Skill, sistema próprio).
- Loja de Cristais no website e gateway de pagamento (proposta v2 aguardando cofundador).
- Guichês fora de Gringottes, juros, empréstimo ou qualquer produto financeiro além de guardar.
- Compartilhar baú entre personagens ou com outros jogadores.
