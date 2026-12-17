# Resgate com Cristais (Loja Premium) — Accio (Hogwarts Legacy RP · ArcaneMP)

> Sistema futuro da seção **Sistemas Futuros** do dashboard Accio. Referência: vídeo Chronix, frames `f0023`–`f0024` (aberto a partir do hub) em `~/workspace/accio-video/frames/`. Descrição em palavras próprias. Estado atual verificado no repo `~/workspace/repos/VICCS_ACCIO` em 2026-12-17 (leitura de arquivos, sem execução). **Regra do Paulo:** Cristais são a currency premium do Accio — compram cosméticos, conveniências e itens da loja premium; **nunca convertem em Galeões** (nem o caminho inverso como atalho de economia: Galeão é moeda de RP, Cristal é moeda premium, os dois circuitos não se misturam). Depende do hub ([menu-pausa-hub.md](menu-pausa-hub.md)) para o atalho e saldo.

---

## 1. O que o vídeo mostra (referência Chronix)

Uma vitrine de resgate em tela cheia sobre o mundo escurecido:

- **Cabeçalho:** título do serviço, abas de categoria (destaques, vassouras, montarias, minha coleção) e, à direita, o **saldo de Cristais** do jogador (na referência, zero) com botão de fechar.
- **Destaque principal:** um item-herói ocupando a largura — na referência, uma montaria Testrálio — com imagem grande à esquerda, nome em serifada, descrição curta indicando que é uma montaria voadora **vinculada à conta**, informação de escassez/edição (quantas restam de um total, e qual seria o número do exemplar do jogador), preço em Cristais (**8.000**) e botão de resgatar.
- **Fileira de mais vendidos:** cartões menores roláveis horizontalmente, cada um com imagem do item, selo de estado no topo (esgotado, ou quantas unidades restam de um total), nome e preço em Cristais. Na referência aparecem vassouras cosméticas/colecionáveis entre 1.500 e 6.000 Cristais (duas esgotadas) e um hipogrifo de ônix por 8.000.
- Leitura de design: loja de colecionador, não de utilidade — escassez numerada, edição limitada, vínculo à conta, preço alto em moeda premium. O jogador com saldo zero vê tudo, mas não resgata nada: a vitrine também é aspiracional.

## 2. Estado atual no Accio (verificado no repo)

**Não existe Cristal, loja premium nem coleção.** O que existe:

| Peça | Onde está | Reuso / limite |
|---|---|---|
| Economia em Galeões | `viccs-economy` (config central de preços, `creditWithGuardrail`, mint guardrail diário, taxa de transferência, auditoria de alto valor) sobre `hmp-banking`/`hmp-shops` | Modelo de governança e auditoria; **não** reaproveitar a moeda: Cristal precisa de ledger próprio, fora do circuito de Galeões |
| Lojas de NPC (builder) | `viccs-builder/server/shops.js` (`viccs_npc_shops`, ofertas com `buyPrice`/`stock`, moeda fixa `galleons`, compra/venda via `hmp-shops`) | Padrão de estoque limitado e transação; mas é loja de mundo em Galeões, não vitrine premium |
| Vassouras no catálogo | `viccs-economy/config/default.json`: 9 vassouras nativas (`native:broommoontrimmer` … `native:broomsilverarrow`, 140–650 Galeões) + imagens em `viccs-ui/ui/assets/hl/brooms/*.jpg` (9 arquivos) | Itens e imagens já existem para a aba Vassouras — a versão premium deve ser **cosmética/variante**, sem invalidar a compra em Galeões nas lojas de RP |
| Criaturas/montarias | serviceTarget `beasts` (mala de criaturas) detectado no livro; sem sistema de montaria premium | Testrálio/hipogrifo como resgate vinculado à conta é novo; entrega precisa conversar com o sistema de criaturas/montaria que existir |
| Inventário/equipamento | `viccs-ui` inventory grid + `hmp-inventory` | Destino de cosméticos resgatáveis como item; coleção vinculada à conta **não** deve virar item negociável |
| Auditoria/registry | `viccs-core` (`audit.record`, registry, config em camadas) | Auditar concessão/débito de Cristais e resgates |
| Website/launcher | `website/` (nova IDV, subtree) e `launcher/` (manifesto, `.exe`) | Compra de Cristais com dinheiro real, se um dia existir, é fluxo web/launcher — fora do cliente do jogo; este doc trata saldo, concessão e resgate |

**Gaps:** ledger de Cristais (saldo por conta, não por personagem — item é vinculado à conta), catálogo premium com edição/estoque numerado, resgate transacional e idempotente, coleção do jogador, concessão administrativa/eventos (temporada concede Cristais — ver [temporada-passe.md](temporada-passe.md)), e a vitrine CEF.

## 3. Implementação proposta

Novo resource **`viccs-crystals`** (server + client + ui), com o catálogo em config versionada e o ledger no banco. Server-authoritative: preço, estoque, saldo e posse só existem no servidor.

### 3.1 Regras de moeda (inegociáveis)

- Cristal é **por conta** (account), não por personagem; resgate vincula o item à conta e todos os personagens dela enxergam a coleção.
- **Sem conversão:** nenhum evento, export ou tela troca Cristal↔Galeão, em nenhum sentido, nem via item intermediário revendável por Galeões. Item premium é intransferível e invendável (`sellPrice: 0`/sem oferta de venda nas lojas do builder).
- **Sem poder de RP:** cosméticos, montarias/vassouras variantes visuais, conveniências que não quebram a economia nem o duelo (nada de atributo, dano, XP ou Galeão). Se uma conveniência tocar gameplay, ela precisa de decisão explícita do Paulo registrada na config do item.
- Concessão só por: compra web/launcher (futuro), recompensa de temporada/evento, ou admin auditado. Todo crédito/débito grava linha no ledger com motivo e referência idempotente.

### 3.2 Tabelas / migrations (stream novo `viccs-crystals`, version 1)

```sql
CREATE TABLE IF NOT EXISTS viccs_crystal_accounts (
  account_id BIGINT NOT NULL PRIMARY KEY,
  balance BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS viccs_crystal_ledger (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_id BIGINT NOT NULL,
  delta BIGINT NOT NULL,                          -- + concessão, - resgate
  balance_after BIGINT NOT NULL,
  reason VARCHAR(32) NOT NULL,                    -- purchase|season|event|admin|redeem|refund
  reference VARCHAR(96) NOT NULL,                 -- idempotente por (account_id, reference)
  character_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ledger_ref (account_id, reference),
  INDEX idx_ledger_account (account_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS viccs_crystal_catalog (
  item_id VARCHAR(64) NOT NULL PRIMARY KEY,       -- slug estável, ex.: mount_thestral
  category VARCHAR(24) NOT NULL,                  -- featured|broom|mount|cosmetic|convenience
  price_crystals BIGINT NOT NULL,
  edition_total INT NULL,                         -- NULL = sem edição limitada
  edition_claimed INT NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  starts_at TIMESTAMP NULL,
  ends_at TIMESTAMP NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS viccs_crystal_collection (
  account_id BIGINT NOT NULL,
  item_id VARCHAR(64) NOT NULL,
  edition_number INT NULL,                        -- nº do exemplar, se edição limitada
  acquired_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  source VARCHAR(32) NOT NULL DEFAULT 'redeem',   -- redeem|season|admin|event
  PRIMARY KEY (account_id, item_id),
  INDEX idx_collection_item (item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

Catálogo editorial (nome, descrição, imagem, entrega) fica em `config/default.json` do resource + `server/data/viccs-crystals.example.json`; preço/edição/estoque **operacionais** ficam na tabela para a vitrine refletir escassez real sem redeploy. Seed inicial da tabela a partir da config no boot (só insere o que falta; nunca sobrescreve `edition_claimed`).

### 3.3 Resgate transacional (o coração do sistema)

Um único caminho no servidor, em transação `mysql.transaction`:

1. Travar/ler conta e item (`SELECT ... FOR UPDATE` onde o driver permitir; senão, updates condicionais).
2. Validar: item ativo e dentro da janela, conta ainda não possui (coleção é 1 por item, salvo consumível/conveniência repetível marcada na config), saldo ≥ preço, edição não esgotada.
3. Débito condicional: `UPDATE viccs_crystal_accounts SET balance = balance - ? WHERE account_id = ? AND balance >= ?` — 0 linhas = saldo insuficiente, aborta.
4. Edição: `UPDATE viccs_crystal_catalog SET edition_claimed = edition_claimed + 1 WHERE item_id = ? AND (edition_total IS NULL OR edition_claimed < edition_total)` — o novo `edition_claimed` é o número do exemplar.
5. Inserir coleção + ledger (`reference = 'redeem:' + item_id + ':' + account_id`, único) e auditar via `viccs-core`.
6. Entregar: cosmético/montaria entra na coleção (equipar é ação separada); item de inventário, se houver, é concedido depois da transação com retry idempotente — nunca antes do débito.
7. Responder com saldo novo, exemplar e estado do item; vitrine atualiza sem reabrir.

Duplo clique, lag ou reenvio do CEF não duplicam: a chave única do ledger + PK da coleção tornam o segundo resgate um "já é seu" limpo. Estorno só por admin, com ledger `refund` e remoção/registro na coleção, tudo auditado.

### 3.4 Eventos e exports (`viccs:{resource}:{ação}`)

| Evento / export | Direção | Uso |
|---|---|---|
| `viccs:crystals:open` | server → client | abre a vitrine a partir do hub, com snapshot inicial |
| `viccs:crystals:catalog` | CEF → server | `{ category }` → `viccs:crystals:catalog:result` (itens, preço, restantes, já possui, saldo) |
| `viccs:crystals:redeem` | CEF → server | `{ itemId }` → `viccs:crystals:redeem:result` (ok/motivo, saldo, exemplar) — preço **nunca** vem do cliente |
| `viccs:crystals:collection` | CEF → server | minha coleção (itens, exemplar, data, equipado?) |
| `viccs:crystals:equip` | CEF → server | equipar/desequipar cosmético ou montaria possuída (valida posse) |
| `viccs:crystals:balanceChanged` | server interno | hub/HUD atualizam saldo; temporada concede por aqui |
| export `crystals.grant(accountId, amount, {reason, reference})` | server → server | concessão idempotente (temporada, evento, admin, compra web futura) |
| export `crystals.balance(accountId)` / `crystals.owns(accountId, itemId)` | server → server | leitura para hub e outros sistemas |

Destino no hub: "Resgate com Cristais" com saldo no cartão de perfil; badge opcional quando houver destaque novo ou saldo suficiente para item da lista de desejos (fase 2).

### 3.5 Catálogo inicial sugerido (a confirmar com o Paulo)

Espelhar a estrutura do vídeo sem copiar a loja dele: destaque Testrálio **8.000** (edição limitada, ex.: 25 exemplares como na referência — número final é decisão do Paulo), hipogrifo variante 8.000, vassouras cosméticas variantes das 9 já catalogadas entre 1.500–6.000 (as de RP continuam compráveis em Galeões; a premium é visual/colecionável), e uma fileira de cosméticos menores (cachecol/capa/selo de perfil) para quem tem saldo baixo. Preços são config, não código.

### 3.6 Assets nativos HL e como obtê-los (guia do repo)

Conforme `.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md` e `.agent/skills/hl-native-assets-extraction.md` (FModel `GAME_UE4_27` + `.usmap`, Loading Mode All):

- **Vassouras:** imagens já extraídas em `viccs-ui/ui/assets/hl/brooms/*.jpg`; variantes premium reaproveitam a base com tratamento de cor na IDV ou nova extração de `Phoenix/Content/UI/Icons/Brooms/` via Export Texture (.png) com alpha.
- **Montarias/criaturas:** retratos de `Phoenix/Content/UI/Icons/Beasts/` (Testrálio, hipogrifo) exportados como PNG para a vitrine; o modelo em jogo é asset nativo referenciado por path `/Game/...` (converter `Phoenix/Content/Pasta/Nome.uasset` → `/Game/Pasta/Nome.Nome`) pelo sistema de montaria/criaturas, centralizado em config com `// TODO [FModel]:` até confirmar o path — a loja nunca hardcoda path de engine.
- **Ícone de Cristal:** desenho próprio SVG na IDV (losango ouro) — não existe "cristal premium" canônico no HL; não fingir asset nativo. Selo de esgotado/edição também SVG/CSS.
- **Sons:** brilho/resgate via Wwise (`audioCue` do `viccs-ui`), paths `/Game/Audio/...` em config, fallback silencioso. Imagens da vitrine declaradas em `files` do `package.json`, servidas via `fw://resources/...`, otimizadas (a vitrine não pode pesar o CEF).

## 4. UI na nova IDV

- Vitrine bordô/obsidiana (`#0A0808`/`#2B080A`) com ouro `#D89B35`/`#F5D276` — **não** o azul da referência; destaque-herói com imagem à esquerda e preço/botão à direita, abas Cinzel uppercase, saldo de Cristais sempre visível no cabeçalho com ícone losango.
- Cartões da fileira: imagem contida (`object-fit: contain`, fundo radial bordô), selo de estado no topo (esgotado esmaecido com faixa; restantes em chip ouro; já possui com selo de coleção), nome em Cinzel, preço em Plus Jakarta Sans com ícone.
- Confirmação de resgate em modal próprio (item, preço, saldo após, exemplar se houver) — resgatar é irreversível e não pode ser um clique acidental; saldo insuficiente mostra quanto falta, sem botão de compra com dinheiro real dentro do jogo (se houver compra, é no website/launcher).
- **Contenção:** fileira com scroll horizontal interno e cartões de largura fixa, destaque com altura máxima e descrição truncada, nomes longos com ellipsis; teste 1360×768/1920×1080 sem overlap, sem vazamento, sem `backdrop-filter`. Sem emoji. Alvos ≥44px, teclado (setas na fileira, Enter confirma, `Esc` volta/fecha), `prefers-reduced-motion`.

## 5. Riscos / bugs a evitar

- **Conversão disfarçada:** item premium revendável, trocável ou desmontável em Galeões quebra a regra — coleção intransferível, `sellPrice` inexistente, sem oferta nas lojas do builder.
- **Corrida por edição limitada:** dois resgates simultâneos pelo último exemplar — updates condicionais + transação (3.3); quem perde recebe "esgotou" e **não** é debitado.
- **Saldo negativo/duplicado:** débito condicional `balance >= preço`, ledger com referência única, concessão idempotente por referência (compra web/temporada podem reenviar webhook).
- **Preço do cliente:** CEF só manda `itemId`; preço/estoque/posse são do servidor. Catálogo inativo/fora da janela não resgata nem por evento forjado.
- **Conta vs personagem:** trocar de personagem não duplica coleção nem saldo; equipar valida posse da conta do personagem ativo.
- **Pay-to-win por conveniência:** qualquer item que toque atributo/economia/duelo exige decisão registrada do Paulo; padrão é cosmético.
- **Foco preso / modal duplo:** mesmo cuidado do hub (um modal focado, liberar controles em `try/finally`/`resourceStop`).

## 6. Critérios de aceite

1. Hub abre a vitrine com abas (destaques/vassouras/montarias/minha coleção) e saldo real da conta; item esgotado, item possuído e item fora da janela aparecem com estado correto.
2. Resgatar com saldo suficiente debita uma única vez, grava ledger + coleção (com exemplar em edição limitada), entrega/equipa e atualiza saldo e vitrine sem reabrir; duplo clique não duplica.
3. Saldo insuficiente, esgotado ou já possuído: nenhum débito, mensagem clara com o motivo (e quanto falta, se for saldo).
4. Concessão via `crystals.grant` (temporada/admin) é idempotente por referência e aparece no saldo/hub; nenhuma tela ou evento converte Cristal em Galeão ou vice-versa.
5. Coleção é da conta: outro personagem da mesma conta vê e equipa os itens; item premium não pode ser vendido/trocado/dropado.
6. Nova IDV bordô/ouro, sem emoji, contenção em 1360×768/1920×1080.
7. Testes do resource (transação, corrida de edição, idempotência, saldo insuficiente) passam; migration version 1 sobe em banco vazio e existente.

## 7. Prompt pronto para o Antigravity (Gemini High)

```text
Você é o agente de implementação do Accio (Hogwarts Legacy RP no ArcaneMP 1.18.2 / FW 44.4.0),
rodando em Gemini High. Leia antes de codar: .agent/skills/create-ui-panel.md,
.agent/skills/inter-resource-communication.md, .agent/skills/database-persistence.md,
.agent/skills/economy-system.md, .agent/skills/hl-native-assets-extraction.md,
.agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md e
sistemas-futuros/resgate-cristais-loja.md + menu-pausa-hub.md. Consulte docs.arcane.mp (WebViews/foco)
como fonte principal de API. Não quebre o back-end nem a economia em Galeões (viccs-economy/hmp-banking
continuam intocados).

Regra inegociável do Paulo: Cristais são currency premium por CONTA, para cosméticos/conveniências/loja
premium, e NUNCA convertem em Galeões (nem Galeões em Cristais). Item premium é intransferível e
invendável. Nada de atributo/dano/XP/Galeão na loja sem decisão registrada do Paulo na config do item.

Tarefa: crie o resource viccs-crystals (server/client/ui, files client+ui, dependências hmp-lib,
hmp-mysql, hmp-core, viccs-core, viccs-ui).
1. Banco: stream viccs-crystals version 1 com viccs_crystal_accounts, viccs_crystal_ledger (referência
   única por conta), viccs_crystal_catalog (preço/edição/estoque operacional) e viccs_crystal_collection
   (PK conta+item, exemplar), exatamente como no documento. Seed do catálogo a partir de
   config/default.json sem sobrescrever edition_claimed. Prepared statements, utf8mb4.
2. Server autoritativo: resgate em transação com débito condicional (balance >= preço), edição com
   update condicional, ledger+coleção+auditoria (viccs-core) atômicos, idempotência total contra duplo
   clique/reenvio. Eventos viccs:crystals:open/catalog/redeem/collection/equip (+ :result); o CEF só
   manda itemId/categoria, preço nunca vem do cliente. Exports crystals.grant (idempotente por
   reference), crystals.balance, crystals.owns; evento viccs:crystals:balanceChanged; destino no hub
   com saldo. Catálogo inicial em config: destaque Testrálio 8000 edição limitada, hipogrifo 8000,
   vassouras cosméticas variantes 1500-6000 reaproveitando ui/assets/hl/brooms, cosméticos menores.
3. CEF: vitrine na nova IDV (#0A0808/#2B080A, ouro #D89B35/#F5D276, Cinzel + Plus Jakarta Sans locais,
   sem emoji, ícone de Cristal em SVG próprio). Abas destaques/vassouras/montarias/minha coleção, saldo
   no cabeçalho, destaque-herói, fileira rolável com selos (esgotado/restantes/já possui), modal de
   confirmação mostrando saldo após o resgate. Contenção em 1360x768/1920x1080, sem backdrop-filter,
   alvos >=44px, teclado, prefers-reduced-motion. Sem botão de compra com dinheiro real no jogo.
4. Assets: retratos de criaturas de Phoenix/Content/UI/Icons/Beasts via FModel (Export Texture .png)
   conforme o guia do repo; paths /Game/... de montaria só em config com TODO [FModel] até confirmar.
5. Testes (transação, corrida pelo último exemplar, idempotência de grant/redeem, saldo insuficiente,
   coleção por conta) e atualização de .agent/context/architecture.md/database_schema.md se o padrão
   pedir.

Finalização (quando o Paulo pedir o pacote): pacote cumulativo em .agent/vps/updates/<versão>/ conforme
.agent/skills/vps-deploy-and-tuning.md (sem segredos/test/.agent), com INSTRUCOES_DEPLOY_VPS_<versão>.md
(tamanho, SHA-256, passo a passo); se a compra de Cristais entrar no website, push do subtree
accio_rp_website.git; se o launcher mudar, npm run manifest em launcher/, espelho do manifesto e novo
.exe. Não invente estado de deploy. Entregue resumo, arquivos, testes e bloqueios com motivo.
```
