# Contexto — Gringottes · Baú, Armazenamento e Conta por Personagem

> Arquivo de contexto para o agente (Antigravity/Gemini) trabalhar no sistema de Gringottes sem
> redescobrir o projeto a cada leva. Destino no repositório:
> `.agent/implementation-plans/gringottes/contexto-gringottes.md`
> Plano completo: `plano-implementacao-gringottes.md`, na mesma pasta.

**Palavras de precisão: character-bound storage, atomic transfer, invariant.**

## O sistema em um parágrafo

Gringottes é o checkpoint do jogador no Accio Roleplay: o banco onde o personagem guarda itens
com segurança. A conta se abre presencialmente, falando com o NPC banqueiro em Gringottes, é
unitária por personagem, começa com 300 de armazenamento, libera +100 três vezes até o nível 60
(tudo configurável no painel) e aceita expansão comprada com Cristais. Morrer não toca no baú;
o conteúdo só é deletado junto com a exclusão do personagem. O Cofre de Gringottes do ESC
(saldo, conversão e extrato, piloto da wave 12u) já existe — o que falta é o baú de itens, sem
duplicar estado com ele nem com o `hmp-banking`.

## Regras que não se reabrem sem o Paulo

- 300 de base, +100 três vezes até o nível 60, configurável. Degraus propostos: 20, 40 e 60.
- Expansão comprável com Cristais; Cristais são conveniência, nunca poder, nunca convertem
  para Galeões. Preço e teto da expansão são decisão do Paulo — não inventar valor.
- Abertura só presencial, falando com o NPC. Sem conta automática.
- Uma conta por personagem; nada vaza entre personagens do mesmo jogador.
- Morte e desmaio nunca tocam no conteúdo do cofre.
- Conteúdo só apaga junto com a exclusão do personagem. Sem expiração nem limpeza automática.
- Transferência mochila ↔ baú atômica: tudo-ou-nada, sem dupe com desconexão ou retry.

## Mapa do que já existe (conferir no disco antes de usar)

| Peça | Onde mora hoje |
|---|---|
| Cofre do ESC (saldo, conversão, extrato) | `server/resources/viccs-ui/ui/book/gringottes-tab.js` e `.css` |
| Economia, Cristais, extrato | `server/resources/viccs-economy/server/` (`main.js`, `service.js`, `crystals.js`) |
| Config e balanceamento da economia | `server/resources/viccs-economy/config/` (`default.json`, `balance.manifest.json`) |
| Inventário (grade, gestos, ícones) | `server/resources/viccs-ui/ui/inventory/` (`app.js`, `grid-engine.js`) |
| Serviço do inventário | `server/resources/viccs-ui/server/inventory-grid-service.js` |
| Config da grade | `server/resources/viccs-ui/config/inventory-grid.default.json` |
| Patch local do `hmp-inventory` | `.agent/context/hmp-inventory-local-patch.md` |
| Personagens e exclusão | `server/resources/viccs-characters/server/` (`database.js`, `service.js`, `handlers.js`, `supabaseBridge.js`) |
| NPCs, diálogos e lojas do mundo | `server/resources/viccs-builder/` |
| Blip de banco no mapa | `blip_bank`, entre os 12 blips em tinta sobre papel da wave 12u |
| Painel de balanceamento da equipe | `web_accio_adminDashboard/` (hot-reload, histórico, undo, RBAC) |
| Testes do servidor | `server/tests/fix-30*.test.js` e testes por resource |

`hmp-banking` e os demais `hmp-*` são resources vendored (parte gitignored): checar upstream do
ArcaneMP antes de qualquer patch local, e lembrar que arquivo gitignored precisa entrar no
pacote da VPS mesmo fora do Git.

## Vocabulário do sistema

- **Conta** — o registro do personagem em Gringottes (abertura, capacidade, expansões). Uma por
  personagem.
- **Baú / cofre / storage** — o conteúdo guardado. No texto para o jogador, preferir "cofre" e
  "conta"; "storage" só em código e config.
- **Capacidade** — total que cabe: base + degraus de nível + expansões. Sempre calculada no
  servidor.
- **Degrau** — cada liberação de +100 por nível do personagem.
- **Expansão** — espaço extra comprado com Cristais, somado à capacidade.
- **Checkpoint** — o papel de Gringottes no loop do jogador: voltar, guardar, sair leve.

## Convenções do projeto que valem aqui

- Identidade visual bordô e ouro (`#0A0808`, `#2B080A`, `#D89B35`, `#F5D276`, Cinzel + Plus
  Jakarta Sans), moldura dupla com cantoneiras, botões hexagonais chanfrados.
- Front-end rico, no padrão do inventário: ícones, animações e feedback — nunca tela só de texto.
- Zero texto truncado, modal sem quebrar nem sobrepor, sem `backdrop-filter`, sem emoji no
  front-end (ícones SVG e PNG original HL).
- PT-BR canônico em toda a interface e nas recusas, sempre dizendo o porquê.
- Assets HL originais (PNG, nome raw): `C:\Ferramentas\FModel\Output\Exports\Phoenix\Content` —
  procure ali antes de criar imagem/ícone; copie só o que o recurso usa, mantendo o nome raw.
- Servidor é a autoridade: cliente pede, servidor valida (conta, capacidade, item, distância,
  saldo) e responde. Nada de confiar em número vindo do cliente.
- Config de balanceamento no painel, declarada no `balance.manifest.json` do resource dono,
  com histórico e undo — número de gameplay hardcoded é bug.
- Cristais debitam pelo caminho existente, com guardrail; RPCs de crédito/débito não são
  chamáveis por `anon`/`authenticated`.
- Testes junto com a frente, no padrão `server/tests/fix-30*.test.js`; teste que passa sem
  exercitar o comportamento (vacuously true) não conta.
- Economia de tokens: nada de burocracia de produção dentro do Antigravity (Trello, Notion,
  dashboard são depois, fora dele). Tokens vão para código, testes e evidência.
- VPS é Windows Server e o relógio dela é Pacific, 5h atrás de America/Bahia — somar 5h ao ler
  log do servidor.

## O que não fazer

- Não criar conta automática, segunda conta, baú compartilhado ou acesso remoto de movimentação
  sem decisão do Paulo registrada.
- Não duplicar saldo, extrato ou itens em estado paralelo ao `hmp-banking` e ao Cofre do ESC.
- Não inventar preço de expansão, pacote de Cristais ou valor de economia.
- Não apagar, expirar ou "limpar" conteúdo do baú por nenhum caminho além da exclusão do
  personagem.
- Não prometer no diálogo do NPC o que o sistema não faz (juros, empréstimo, guichê em outra
  cidade) — feedback sempre honesto em PT-BR.
